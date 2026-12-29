from flask import Flask, request, session, abort, send_file, jsonify
from pathlib import Path
import os, sqlite3, json, secrets, io, zipfile, csv, time, subprocess, tempfile, re, mimetypes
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
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.getenv("HTTPS") == "1",
)


def db():
    return sqlite3.connect(db_path, timeout=20)


with db() as c:
    c.execute(
        "create table if not exists studio(id integer primary key,secret,password,rev,state)"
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
    if (
        request.path not in ("/", "/login")
        and not request.path.startswith("/static/")
        and not session.get("ok")
    ):
        abort(401)


@app.after_request
def headers(r):
    r.headers.update(
        {
            "Cache-Control": "private,no-store",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "SAMEORIGIN",
        }
    )
    return r


@app.get("/")
def home():
    return app.send_static_file("index.html")


@app.post("/login")
def login():
    time.sleep(0.4)
    if not check_password_hash(password, request.json["pw"]):
        abort(401)
    session["ok"] = True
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
    "pdf doc docx ppt pptx xls xlsx jpg jpeg png txt zip csv odt ods rtf webp".split()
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
    if e in ("txt", "csv"):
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
    "Gabarito",
    "Comentário",
    "Assunto",
    "Dificuldade",
]


@app.get("/modelo")
def model():
    w = openpyxl.Workbook()
    w.active.append(cols)
    for a in "ABCDEFGHI":
        w.active.column_dimensions[a].width = 32
    buf = io.BytesIO()
    w.save(buf)
    buf.seek(0)
    return send_file(buf, download_name="modelo.xlsx", as_attachment=True)


@app.post("/extract")
def extract():
    f = request.files["file"]
    b = f.read()
    e = f.filename.split(".")[-1].lower()
    valid(b[:8192], e)
    if e in ["xlsx", "docx"]:
        safezip(b)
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
    return jsonify([[str(v or "") for v in r][:9] for r in rows][1:])


if __name__ == "__main__":
    # No Hugging Face Spaces (onde SPACE_ID está definido), roda na porta 7860
    port = int(os.getenv("PORT", "7860" if os.getenv("SPACE_ID") else "3000"))
    host = "0.0.0.0" if os.getenv("SPACE_ID") else os.getenv("HOST", "127.0.0.1")
    from waitress import serve
    serve(app, host=host, port=port)
