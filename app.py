from flask import Flask, request, session, abort, send_file, jsonify
from pathlib import Path
import os, sqlite3, json, secrets, io, zipfile, csv, time, subprocess, tempfile, re, mimetypes, unicodedata, urllib.request, urllib.error
from werkzeug.security import generate_password_hash, check_password_hash
import openpyxl, docx, pymupdf
import storage

os.chdir(Path(__file__).parent)
app = Flask(__name__)
base = Path(os.getenv("DATA", "dados")).resolve()
base.mkdir(exist_ok=True)
db_path = base / "estudio.db"

# Restaura o banco do Cloudflare R2 se o container tiver reiniciado
storage.restaurar_db_do_r2(db_path)

app.config.update(
    MAX_CONTENT_LENGTH=256 * 1024**2,
    PERMANENT_SESSION_LIFETIME=30 * 24 * 3600,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.getenv("HTTPS") == "1",
)


def db():
    return sqlite3.connect(db_path, timeout=20)


with db() as c:
    c.execute(
        "create table if not exists studio(id integer primary key,secret,password,rev,state)"
    )
    # Progresso individual de cada usuário (histórico, favoritos, meta).
    c.execute(
        "create table if not exists user_state(uid integer primary key,rev integer not null default 0,data text not null)"
    )
    # Usuários liberados pelo administrador; todos acessam o mesmo conteúdo.
    c.execute(
        """create table if not exists users(
            id integer primary key,
            name text not null,
            email text not null unique collate nocase,
            phone text not null,
            password text not null,
            status text not null default 'pending',
            created_at integer not null,
            approved_at integer
        )"""
    )
    if not c.execute("select 1 from studio").fetchone():
        pw = os.getenv("SENHA") or secrets.token_urlsafe(14)
        if not os.getenv("SENHA"):
            print("Senha inicial (guarde agora):", pw, flush=True)
        c.execute(
            "insert into studio values(1,?,?,0,'null')",
            (secrets.token_hex(32), generate_password_hash(pw)),
        )
    app.secret_key, password = c.execute(
        "select secret,password from studio"
    ).fetchone()


@app.before_request
def secure():
    if request.method == "POST" and request.headers.get("X-Estudio") != "1":
        abort(403)
    if request.path in ("/", "/login", "/register") or request.path.startswith(
        "/static/"
    ):
        return
    if not session.get("ok"):
        abort(401)
    # Desativar/excluir vale na hora, mesmo com a sessão aberta.
    if session.get("role") == "user":
        with db() as c:
            row = c.execute(
                "select status from users where id=?", (session.get("uid"),)
            ).fetchone()
        if not row or row[0] != "approved":
            session.clear()
            abort(401)


@app.after_request
def headers(r):
    r.headers.update(
        {
            "Cache-Control": "private,no-store",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "SAMEORIGIN",
            "Referrer-Policy": "same-origin",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
            "Content-Security-Policy": (
                "default-src 'self'; script-src 'self' 'unsafe-inline'; "
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; "
                "connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; "
                "form-action 'self'; frame-src 'self'; object-src 'self'"
            ),
        }
    )
    if os.getenv("HTTPS") == "1":
        r.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return r


@app.get("/")
def home():
    return app.send_static_file("index.html")


# Limite de tentativas: 5 erros em 15 min bloqueiam por 15 min (por IP+e-mail).
_attempts = {}


def _attempt_key(email=""):
    return (request.remote_addr or "?", email)


def _blocked(email=""):
    now = time.time()
    hits = [t for t in _attempts.get(_attempt_key(email), []) if now - t < 900]
    _attempts[_attempt_key(email)] = hits
    return len(hits) >= 5


def _fail(email=""):
    _attempts.setdefault(_attempt_key(email), []).append(time.time())


def _succeed(email=""):
    _attempts.pop(_attempt_key(email), None)


def require_admin():
    if session.get("role") != "admin":
        abort(403)


def clean_user(data, require_password=True):
    name = str(data.get("name") or "").strip()
    email = str(data.get("email") or "").strip().lower()
    phone = str(data.get("phone") or "").strip()
    pw = str(data.get("pw") or "")
    if len(name) < 2:
        return None, "Informe o nome completo."
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        return None, "Informe um e-mail válido."
    if len(re.sub(r"\D", "", phone)) < 8:
        return None, "Informe um telefone válido com DDD."
    if require_password and len(pw) < 8:
        return None, "A senha precisa ter pelo menos 8 caracteres."
    return {"name": name, "email": email, "phone": phone, "pw": pw}, None


@app.post("/register")
def register():
    """Solicitação de acesso: nasce pendente até o administrador liberar."""
    time.sleep(0.4)
    if _blocked():
        return jsonify(erro="Muitas tentativas. Aguarde alguns minutos e tente de novo."), 429
    user, erro = clean_user(request.json or {})
    if erro:
        _fail()
        return jsonify(erro=erro), 400
    try:
        with db() as c:
            c.execute(
                "insert into users(name,email,phone,password,status,created_at)"
                " values(?,?,?,?,'pending',?)",
                (
                    user["name"],
                    user["email"],
                    user["phone"],
                    generate_password_hash(user["pw"]),
                    int(time.time()),
                ),
            )
            c.commit()
    except sqlite3.IntegrityError:
        return jsonify(erro="Este e-mail já tem um cadastro. Tente entrar."), 409
    storage.salvar_db_no_r2(db_path)
    return jsonify(True)


@app.post("/login")
def login():
    time.sleep(0.4)
    data = request.json or {}
    email = str(data.get("email") or "").strip().lower()
    pw = str(data.get("pw") or "")
    if _blocked(email):
        return jsonify(erro="Muitas tentativas. Aguarde alguns minutos e tente de novo."), 429
    # Administrador: e-mail em branco (ou "admin") + a senha pessoal atual.
    if email in ("", "admin") and check_password_hash(password, pw):
        _succeed(email)
        session.clear()
        session.permanent = bool(data.get("remember", True))
        session.update(ok=True, role="admin", name="Administrador", email="")
        return jsonify(role="admin", name="Administrador")
    with db() as c:
        row = c.execute(
            "select id,name,email,password,status from users where email=?", (email,)
        ).fetchone()
    if not row or not check_password_hash(row[3], pw):
        _fail(email)
        return jsonify(erro="E-mail ou senha incorretos."), 401
    if row[4] != "approved":
        msg = {
            "pending": "Seu cadastro ainda aguarda liberação do administrador.",
            "rejected": "Seu cadastro não foi liberado. Fale com o administrador.",
            "disabled": "Seu acesso foi desativado. Fale com o administrador.",
        }.get(row[4], "Acesso não liberado.")
        return jsonify(erro=msg), 403
    _succeed(email)
    session.clear()
    session.permanent = bool(data.get("remember", True))
    session.update(ok=True, role="user", uid=row[0], name=row[1], email=row[2])
    return jsonify(role="user", name=row[1])


@app.get("/me")
def me():
    return jsonify(
        role=session.get("role", "user"),
        name=session.get("name", ""),
        email=session.get("email", ""),
        uid=session.get("uid", 0),
    )



def my_overlay(c, uid):
    row = c.execute("select rev,data from user_state where uid=?", (uid,)).fetchone()
    if row:
        return row[0], json.loads(row[1])
    # Primeira vez: aproveita o histórico já carimbado com este usuário.
    state_row = c.execute("select state from studio").fetchone()
    state = json.loads(state_row[0]) if state_row and state_row[0] != "null" else {}
    history = [
        r for r in state.get("history", []) if r.get("uid", 0) == uid
    ]
    data = {
        "history": history,
        "run": None,
        "favQ": [q["id"] for q in state.get("q", []) if q.get("fav")] if uid == 0 else [],
        "favF": [f["key"] for f in state.get("files", []) if f.get("fav")] if uid == 0 else [],
        "goal": state.get("goal", 10),
    }
    c.execute(
        "insert into user_state(uid,rev,data) values(?,0,?)",
        (uid, json.dumps(data, ensure_ascii=False)),
    )
    c.commit()
    return 0, data


@app.route("/mystate", methods=["GET", "POST"])
def mystate():
    uid = session.get("uid", 0) if session.get("role") == "user" else 0
    with db() as c:
        if request.method == "POST":
            x = request.json
            data = x.get("data") or {}
            history = data.get("history") or []
            if len(history) > 1000 or any(
                len(r.get("items") or []) > 300 for r in history if isinstance(r, dict)
            ):
                abort(413)
            my_overlay(c, uid)
            if not c.execute(
                "update user_state set data=?,rev=rev+1 where uid=? and rev=?",
                (json.dumps(x["data"], ensure_ascii=False), uid, x["rev"]),
            ).rowcount:
                abort(409)
            c.commit()
            storage.salvar_db_no_r2(db_path)
            return jsonify(x["rev"] + 1)
        rev, data = my_overlay(c, uid)
        return jsonify(rev=rev, data=data)

@app.get("/ranking")
def ranking():
    """Acertos/erros por usuário; period=all|week|month."""
    period = request.args.get("period", "all")
    now = time.time() * 1000
    since = {"week": now - 7 * 864e5, "month": now - 30 * 864e5}.get(period, 0)
    with db() as c:
        users = c.execute(
            "select id,name from users where status='approved'"
        ).fetchall()
        overlays = {
            uid: json.loads(data)
            for uid, data in c.execute("select uid,data from user_state")
        }
        state_row = c.execute("select state from studio").fetchone()
    state = json.loads(state_row[0]) if state_row and state_row[0] != "null" else {}
    stats = {0: {"uid": 0, "name": "Administrador"}}
    for uid, name in users:
        stats[uid] = {"uid": uid, "name": name}
    week = 7 * 864e5
    for uid, entry in stats.items():
        if uid in overlays:
            history = overlays[uid].get("history", [])
        else:
            history = [r for r in state.get("history", []) if r.get("uid", 0) == uid]
        for run in history:
            date = run.get("date", 0)
            for item in run.get("items", []):
                if item.get("answer") is None:
                    continue
                ok = item["answer"] == item.get("q", {}).get("key")
                if date >= since:
                    entry["ok" if ok else "bad"] = entry.get("ok" if ok else "bad", 0) + 1
                if date >= now - week:
                    k = "week_ok" if ok else "week_bad"
                elif date >= now - 2 * week:
                    k = "prev_ok" if ok else "prev_bad"
                else:
                    continue
                entry[k] = entry.get(k, 0) + 1
    out = []
    for e in stats.values():
        ok, bad = e.get("ok", 0), e.get("bad", 0)
        total = ok + bad
        week_total = e.get("week_ok", 0) + e.get("week_bad", 0)
        prev_total = e.get("prev_ok", 0) + e.get("prev_bad", 0)
        evolution = None
        if week_total and prev_total:
            evolution = round(
                100 * e.get("week_ok", 0) / week_total
                - 100 * e.get("prev_ok", 0) / prev_total
            )
        out.append(
            {
                "uid": e["uid"],
                "name": e["name"],
                "ok": ok,
                "bad": bad,
                "total": total,
                "pct": round(100 * ok / total) if total else 0,
                "evolution": evolution,
            }
        )
    out.sort(key=lambda e: (-e["ok"], -e["pct"], -e["total"], e["name"]))
    return jsonify(out)


def user_dict(row):
    return dict(
        zip(
            ["id", "name", "email", "phone", "status", "created_at", "approved_at"],
            row,
        )
    )


@app.get("/admin/users")
def admin_users():
    require_admin()
    with db() as c:
        rows = c.execute(
            "select id,name,email,phone,status,created_at,approved_at from users"
            " order by status='pending' desc, created_at desc"
        ).fetchall()
    return jsonify([user_dict(r) for r in rows])


@app.post("/admin/users")
def admin_create_user():
    require_admin()
    user, erro = clean_user(request.json or {})
    if erro:
        return jsonify(erro=erro), 400
    status = (request.json or {}).get("status", "approved")
    if status not in ("pending", "approved", "rejected", "disabled"):
        return jsonify(erro="Situação inválida."), 400
    try:
        with db() as c:
            cur = c.execute(
                "insert into users(name,email,phone,password,status,created_at,approved_at)"
                " values(?,?,?,?,?,?,?)",
                (
                    user["name"],
                    user["email"],
                    user["phone"],
                    generate_password_hash(user["pw"]),
                    status,
                    int(time.time()),
                    int(time.time()) if status == "approved" else None,
                ),
            )
            c.commit()
            uid = cur.lastrowid
    except sqlite3.IntegrityError:
        return jsonify(erro="Este e-mail já tem um cadastro."), 409
    storage.salvar_db_no_r2(db_path)
    return jsonify(id=uid)


@app.post("/admin/users/<int:uid>")
def admin_update_user(uid):
    require_admin()
    data = request.json or {}
    user, erro = clean_user(data, require_password=False)
    if erro:
        return jsonify(erro=erro), 400
    status = data.get("status", "pending")
    if status not in ("pending", "approved", "rejected", "disabled"):
        return jsonify(erro="Situação inválida."), 400
    if user["pw"] and len(user["pw"]) < 8:
        return jsonify(erro="A nova senha precisa ter pelo menos 8 caracteres."), 400
    try:
        with db() as c:
            if not c.execute("select 1 from users where id=?", (uid,)).fetchone():
                abort(404)
            c.execute(
                "update users set name=?,email=?,phone=?,status=?,"
                "approved_at=case when ?='approved' and approved_at is null"
                " then ? else approved_at end where id=?",
                (
                    user["name"],
                    user["email"],
                    user["phone"],
                    status,
                    status,
                    int(time.time()),
                    uid,
                ),
            )
            if user["pw"]:
                c.execute(
                    "update users set password=? where id=?",
                    (generate_password_hash(user["pw"]), uid),
                )
            c.commit()
    except sqlite3.IntegrityError:
        return jsonify(erro="Este e-mail já tem um cadastro."), 409
    storage.salvar_db_no_r2(db_path)
    return jsonify(True)


@app.post("/admin/users/<int:uid>/delete")
def admin_delete_user(uid):
    require_admin()
    with db() as c:
        if not c.execute("delete from users where id=?", (uid,)).rowcount:
            abort(404)
        c.commit()
    storage.salvar_db_no_r2(db_path)
    return jsonify(True)


@app.post("/logout")
def logout():
    session.clear()
    return jsonify(True)


@app.route("/state", methods=["GET", "POST"])
def state():
    with db() as c:
        if request.method == "POST":
            x = request.json
            if session.get("role") != "admin":
                row = c.execute("select state from studio").fetchone()
                old = json.loads(row[0]) if row and row[0] != "null" else None
                if old is not None:
                    new = x["data"]
                    strip = lambda qs: [
                        {k: v for k, v in q.items() if k != "fav"} for q in qs
                    ]
                    if (
                        new.get("d") != old.get("d")
                        or strip(new.get("files", []))
                        != strip(old.get("files", []))
                        or new.get("folders") != old.get("folders")
                        or new.get("notes") != old.get("notes")
                        or new.get("goal") != old.get("goal")
                        or strip(new.get("q", [])) != strip(old.get("q", []))
                    ):
                        return (
                            jsonify(
                                erro="Somente o administrador pode editar o conteúdo."
                            ),
                            403,
                        )
            if not c.execute(
                "update studio set state=?,rev=rev+1 where rev=?",
                (json.dumps(x["data"], ensure_ascii=False), x["rev"]),
            ).rowcount:
                abort(409)
            c.commit()
            storage.salvar_db_no_r2(db_path)
            return jsonify(x["rev"] + 1)
        rev, data = c.execute("select rev,state from studio").fetchone()
        return jsonify(rev=rev, data=json.loads(data))


types = (
    "pdf doc docx ppt pptx xls xlsx jpg jpeg png txt zip csv odt ods rtf webp json".split()
)


def valid(b, e):
    magic = {
        "pdf": b"%PDF",
        "jpg": b"\xff\xd8",
        "jpeg": b"\xff\xd8",
        "png": b"\x89PNG",
        "rtf": b"{\\rtf",
        "webp": b"RIFF",
    }
    if e not in types:
        abort(400)
    if e in ("txt", "csv", "json"):
        if not b or b"\0" in b:
            abort(400)
    elif not b.startswith(
        magic.get(e, b"\xd0\xcf\x11\xe0" if e in ["doc", "ppt", "xls"] else b"PK")
    ):
        abort(400)


def check_key(k):
    if not re.fullmatch(r"[a-f0-9]{32}\.[a-z]+", k):
        abort(400)
    return k


@app.get("/f/<k>")
def view(k):
    k = check_key(k)
    ext = k.split(".")[-1]
    as_att = ext not in "pdf jpg jpeg png txt webp".split()
    mime = mimetypes.guess_type(k)[0] or "application/octet-stream"
    if storage.r2_ativo():
        try:
            b = storage.baixar_bytes(k)
        except Exception:
            abort(404)
        r = send_file(io.BytesIO(b), mimetype=mime, download_name=k, as_attachment=as_att)
    else:
        r = send_file(base / k, as_attachment=as_att)
    r.headers["Content-Security-Policy"] = "script-src 'none'; object-src 'self'"
    return r


@app.post("/upload")
def upload():
    require_admin()
    f = request.files["file"]
    e = f.filename.split(".")[-1].lower()
    valid(f.read(8192), e)
    f.seek(0)
    k = secrets.token_hex(16) + "." + e
    if storage.r2_ativo():
        mime = mimetypes.guess_type(k)[0] or "application/octet-stream"
        storage.enviar_arquivo(f.stream, k, content_type=mime)
    else:
        f.save(base / k)
    return jsonify(k)


def safezip(b):
    z = zipfile.ZipFile(io.BytesIO(b))
    if sum(i.file_size for i in z.infolist()) > 512 * 1024**2:
        abort(413)
    return z


@app.get("/backup")
def backup():
    require_admin()
    with db() as c:
        data = c.execute("select state from studio").fetchone()[0]
    out = tempfile.SpooledTemporaryFile(2**22)
    with zipfile.ZipFile(out, "w") as z:
        z.writestr("dados.json", data)
        if storage.r2_ativo():
            for name in storage.listar_chaves_r2():
                if re.fullmatch(r"[a-f0-9]{32}\.[a-z]+", name):
                    z.writestr(name, storage.baixar_bytes(name))
        else:
            for p in base.glob("*.*"):
                if re.fullmatch(r"[a-f0-9]{32}\.[a-z]+", p.name):
                    z.write(p, p.name)
    out.seek(0)
    return send_file(out, download_name="estudio.zip", as_attachment=True)


@app.post("/restore")
def restore():
    require_admin()
    z = safezip(request.files["file"].read())
    x = json.loads(z.read("dados.json"))
    if len(x["d"]) != 8 or not all(
        isinstance(x[k], list) for k in ["q", "files", "notes", "history", "folders"]
    ):
        abort(400)
    for k in z.namelist():
        if k == "dados.json":
            continue
        check_key(k)
        b = z.read(k)
        valid(b[:8192], k.split(".")[-1])
        if storage.r2_ativo():
            if not storage.existe_no_r2(k):
                mime = mimetypes.guess_type(k)[0] or "application/octet-stream"
                storage.enviar_arquivo(b, k, content_type=mime)
        else:
            p = base / k
            if not p.exists():
                p.write_bytes(b)
    return jsonify(x)


cols = [
    "Questão",
    "A",
    "B",
    "C",
    "D",
    "E",
    "Gabarito",
    "Comentário",
    "Assunto",
    "Dificuldade",
]


def _norm_key(k):
    k = unicodedata.normalize("NFKD", str(k).strip().lower())
    return "".join(c for c in k if not unicodedata.combining(c))


def _pick(q, *names):
    for n in names:
        if q.get(n) not in (None, ""):
            return q[n]
    return ""


def _text(v):
    if v is None:
        return ""
    if isinstance(v, (list, tuple)):
        return ", ".join(str(x).strip() for x in v if str(x).strip())
    return str(v).strip()


def json_rows(data):
    """Converte o JSON de questões nas 9 colunas da prévia de importação.

    Aceita {"disciplina": ..., "questoes": [...]}, uma lista pura de
    questões ou uma única questão. Em cada questão: enunciado,
    alternativas (lista ou objeto A-E, a 5ª é opcional), correta
    (índice 0-4 ou letra A-E), comentario, assunto e dificuldade. fonte e tags, quando
    presentes, são acrescentados ao comentário, pois a questão salva
    não tem campos próprios para eles. Questões incompletas viram
    linhas da prévia para correção, sem bloquear as demais. As colunas
    extras (disciplina da questão, favorita, desativada, professor)
    permitem exportar em JSON e reimportar sem perder esses dados,
    inclusive um arquivo com várias disciplinas.
    """
    disciplina = ""
    if isinstance(data, dict):
        q = {_norm_key(k): v for k, v in data.items()}
        disciplina = _text(_pick(q, "disciplina", "discipline", "materia"))
        items = _pick(q, "questoes", "questions", "itens", "items")
        if items == "":
            items = [data]  # uma única questão
    elif isinstance(data, list):
        items = data
    else:
        raise ValueError(
            'JSON inválido: esperado {"questoes": [...]} ou uma lista de questões.'
        )
    if not isinstance(items, list):
        raise ValueError('JSON inválido: "questoes" precisa ser uma lista.')
    if len(items) > 5000:
        raise ValueError("JSON com questões demais: o limite é 5000 por importação.")
    rows = []
    for item in items:
        if not isinstance(item, dict):
            rows.append(
                ["", "", "", "", "", "", "Item inválido no JSON: esperado um objeto.", "", "", "", "", "", ""]
            )
            continue
        q = {_norm_key(k): v for k, v in item.items()}
        alts = _pick(q, "alternativas", "opcoes", "options", "opts")
        if isinstance(alts, dict):
            by_letter = {_norm_key(k): v for k, v in alts.items()}
            opts = [_text(by_letter.get(l)) for l in "abcde"]
        elif isinstance(alts, list):
            opts = [_text(a) for a in alts[:5]]
            opts += [""] * (5 - len(opts))
        else:
            opts = [_text(q.get(l)) for l in "abcde"]
        key = _pick(q, "correta", "gabarito", "resposta", "key", "answer")
        letter = ""
        if isinstance(key, bool):
            letter = ""
        elif isinstance(key, (int, float)) and float(key).is_integer() and 0 <= key <= 4:
            letter = "ABCDE"[int(key)]
        elif isinstance(key, str):
            k = key.strip().upper()
            if re.fullmatch(r"[A-E]", k):
                letter = k
            elif re.fullmatch(r"[0-4]", k):
                letter = "ABCDE"[int(k)]
            elif k in [o.upper() for o in opts if o]:
                letter = "ABCDE"[[o.upper() for o in opts].index(k)]
        comment = _text(_pick(q, "comentario", "explicacao", "comment", "explanation"))
        fonte = _text(_pick(q, "fonte", "source"))
        tags = _text(_pick(q, "tags", "etiquetas"))
        if fonte:
            comment = (comment + "\n" if comment else "") + "Fonte: " + fonte
        if tags:
            comment = (comment + "\n" if comment else "") + "Tags: " + tags
        def flag(*names):
            v = _pick(q, *names)
            return "1" if v is True or v == 1 or str(v).strip().lower() in ("sim", "true", "1") else ""

        rows.append(
            [
                _text(_pick(q, "enunciado", "questao", "pergunta", "texto", "text", "question")),
                *opts,
                letter,
                comment,
                _text(_pick(q, "assunto", "topico", "topic", "subject")),
                _text(_pick(q, "dificuldade", "nivel", "level", "difficulty")),
                _text(_pick(q, "disciplina", "discipline", "materia")) or disciplina,
                flag("favorita", "favorito", "fav", "favorite"),
                flag("desativada", "desativado", "inativa", "off"),
                _text(_pick(q, "professor", "prof", "teacher")),
            ]
        )
    return disciplina, rows



@app.post("/admin/ai-questions")
def ai_questions():
    """Gera questões com a API do Gemini; caem na prévia pra revisão."""
    require_admin()
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key:
        return (
            jsonify(
                erro="Chave do Gemini não configurada. No Render, adicione a variável GEMINI_API_KEY com sua chave do AI Studio."
            ),
            400,
        )
    data = request.json or {}
    disciplina = str(data.get("disciplina") or "").strip()[:120]
    assunto = str(data.get("assunto") or "").strip()[:200]
    dificuldade = str(data.get("dificuldade") or "Média").strip()[:30]
    try:
        quantidade = max(1, min(30, int(data.get("quantidade") or 10)))
    except (TypeError, ValueError):
        quantidade = 10
    if not disciplina:
        return jsonify(erro="Escolha a disciplina."), 400
    prompt = (
        f"Crie {quantidade} questões de múltipla escolha em português brasileiro "
        f"para estudantes de Direito, disciplina {disciplina}"
        + (f", assunto {assunto}" if assunto else "")
        + f", dificuldade {dificuldade}. Cada questão com enunciado claro, "
        "5 alternativas (A-E) plausíveis, apenas uma correta, e comentário "
        "explicando por que a correta está certa e as demais estão erradas, "
        "citando o fundamento legal quando houver. Responda somente JSON no "
        'formato {"questoes":[{"enunciado":"...","alternativas":["...","...","...","...","..."],'
        '"correta":"A","comentario":"...","assunto":"...","dificuldade":"Média"}]}.'
    )
    models = [os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip(), "gemini-3.5-flash-lite", "gemini-2.5-flash"]
    body = json.dumps(
        {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"responseMimeType": "application/json"},
        }
    ).encode()
    payload = None
    last_error = None
    for model in models:
        req = urllib.request.Request(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            data=body,
            headers={"Content-Type": "application/json", "x-goog-api-key": key},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                payload = json.loads(r.read())
            break
        except urllib.error.HTTPError as e:
            last_error = e
            if e.code not in (429, 500, 502, 503):
                break
        except Exception:
            last_error = None
            continue
    if payload is None:
        e = last_error
        if e is None:
            return jsonify(erro="Não consegui falar com o Gemini agora. Tente de novo em alguns minutos."), 502
    try:
        if payload is None:
            raise last_error
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "ignore")[:300]
        if e.code == 429:
            return jsonify(erro="Limite gratuito do Gemini atingido por hoje. Tente amanhã ou gere menos questões."), 429
        if e.code in (400, 401, 403):
            return jsonify(erro="O Gemini recusou a chave ou o pedido. Confira a GEMINI_API_KEY no Render."), 400
        return jsonify(erro=f"Erro do Gemini ({e.code}): {detail}"), 502
    except Exception:
        return jsonify(erro="Não consegui falar com o Gemini agora. Tente de novo."), 502
    try:
        text = payload["candidates"][0]["content"]["parts"][0]["text"]
        disciplina_out, rows = json_rows(json.loads(text))
    except Exception:
        return jsonify(erro="A IA respondeu num formato inesperado. Tente gerar de novo."), 502
    return jsonify(disciplina=disciplina_out or disciplina, questoes=rows)

@app.get("/modelo")
def model():
    w = openpyxl.Workbook()
    w.active.append(cols)
    for a in "ABCDEFGHIJ":
        w.active.column_dimensions[a].width = 32
    buf = io.BytesIO()
    w.save(buf)
    buf.seek(0)
    return send_file(buf, download_name="modelo.xlsx", as_attachment=True)


@app.get("/modelo.json")
def model_json():
    exemplo = {
        "disciplina": "Teoria do Crime",
        "questoes": [
            {
                "assunto": "Fato típico",
                "dificuldade": "Média",
                "enunciado": "Qual elemento NÃO integra o fato típico?",
                "alternativas": ["Conduta", "Resultado", "Culpabilidade", "Nexo causal"],
                "correta": 2,
                "comentario": "A culpabilidade é elemento do crime, não do fato típico.",
                "fonte": "Aula 01",
                "tags": ["revisão"],
            },
            {
                "assunto": "Antijuridicidade",
                "dificuldade": "Fácil",
                "enunciado": "A legítima defesa exclui a:",
                "alternativas": ["Tipicidade", "Antijuridicidade", "Culpabilidade", "Punibilidade"],
                "correta": "B",
                "comentario": "É causa excludente de antijuridicidade (art. 25 do CP).",
            },
        ],
    }
    buf = io.BytesIO(json.dumps(exemplo, ensure_ascii=False, indent=2).encode())
    return send_file(buf, download_name="modelo-questoes.json", as_attachment=True)


@app.post("/extract")
def extract():
    require_admin()
    f = request.files["file"]
    b = f.read()
    e = f.filename.split(".")[-1].lower()
    valid(b[:8192], e)
    if e in ["xlsx", "docx"]:
        safezip(b)
    if e == "json":
        try:
            s = b.decode("utf-8-sig")
        except UnicodeError:
            s = b.decode("latin1")
        try:
            disciplina, rows = json_rows(json.loads(s))
        except (json.JSONDecodeError, ValueError) as err:
            msg = (
                "JSON inválido: confira vírgulas, aspas e chaves do arquivo."
                if isinstance(err, json.JSONDecodeError)
                else str(err)
            )
            return jsonify(erro=msg), 400
        return jsonify(disciplina=disciplina, questoes=rows)
    if e == "pdf":
        pages = []
        for page in pymupdf.open(stream=b, filetype="pdf"):
            s = page.get_text()
            if len(s.strip()) < 12 or request.form.get("ocr"):
                pix = page.get_pixmap(
                    matrix=pymupdf.Matrix(2200 / max(page.rect), 2200 / max(page.rect))
                )
                s = subprocess.run(
                    [
                        "tesseract",
                        "stdin",
                        "stdout",
                        "--tessdata-dir",
                        ".",
                        "-l",
                        "por",
                    ],
                    input=pix.tobytes(),
                    capture_output=True,
                    check=True,
                    timeout=60,
                ).stdout.decode()
            pages.append(s)
        return jsonify("\n".join(pages))
    if e == "docx":
        doc = docx.Document(io.BytesIO(b))
        return jsonify(
            "\n".join(
                [p.text for p in doc.paragraphs]
                + [c.text for t in doc.tables for r in t.rows for c in r.cells]
            )
        )
    if e == "xlsx":
        rows = openpyxl.load_workbook(
            io.BytesIO(b), read_only=True, data_only=True
        ).active.values
    else:
        try:
            s = b.decode("utf-8-sig")
        except UnicodeError:
            s = b.decode("latin1")
        if e == "txt":
            return jsonify(s)
        rows = csv.reader(
            io.StringIO(s), delimiter=";" if ";" in s.splitlines()[0] else ","
        )
    rows = [[str(v or "") for v in r] for r in rows]
    # Planilha antiga (sem a coluna E): Gabarito na 6ª coluna.
    # Insere a E vazia para alinhar com o formato atual.
    if (
        rows
        and len(rows[0]) > 5
        and _norm_key(rows[0][5]) != "e"
        and (_norm_key(rows[0][5]) in ("gabarito", "resposta", "correta") or len(rows[0]) <= 9)
    ):
        rows = [rows[0]] + [r[:5] + [""] + r[5:] for r in rows[1:]]
    return jsonify([r[:10] for r in rows][1:])


if __name__ == "__main__":
    # No Hugging Face Spaces (onde SPACE_ID está definido), roda na porta 7860
    port = int(os.getenv("PORT", "7860" if os.getenv("SPACE_ID") else "3000"))
    host = "0.0.0.0" if os.getenv("SPACE_ID") else os.getenv("HOST", "127.0.0.1")
    from waitress import serve
    serve(app, host=host, port=port)
