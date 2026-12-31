"""Testes isolados, sem acesso ao banco pessoal."""

import os, tempfile, io, json

temp = tempfile.TemporaryDirectory()
os.environ.update(DATA=temp.name, SENHA="teste", HTTPS="0")
from app import app, docx, pymupdf, openpyxl

c = app.test_client()


def post(route, data=None, **kwargs):
    return c.post("/" + route, headers={"X-Estudio": "1"}, data=data, **kwargs)


assert c.get("/state").status_code == 401
assert post("login", json={"pw": "teste"}).json


def file(route, name, b):
    r = post(route, {"file": (io.BytesIO(b), name)})
    assert r.status_code == 200, r.status_code
    return r.json


doc = docx.Document()
doc.add_paragraph("Questão 123")
out = io.BytesIO()
doc.save(out)
assert "123" in file("extract", "x.docx", out.getvalue())
wb = openpyxl.load_workbook(io.BytesIO(c.get("/modelo").data))
wb.active.append(["Teste", "a", "b", "c", "d", "e", "E"])
out = io.BytesIO()
wb.save(out)
assert file("extract", "x.xlsx", out.getvalue())[0][6] == "E"
linha = file("extract", "x.csv", b"Q;A;B;C;D;G\nTeste;a;b;c;d;A")[0]
assert linha[5] == "" and linha[6] == "A"  # CSV antigo, sem coluna E, continua valendo
banco = {
    "disciplina": "Teoria do Crime",
    "questoes": [
        {
            "assunto": "Fato típico",
            "dificuldade": "Média",
            "enunciado": "Qual elemento não integra o fato típico?",
            "alternativas": ["Conduta", "Resultado", "Culpabilidade", "Nexo"],
            "correta": 2,
            "comentario": "Culpabilidade é elemento do crime.",
            "fonte": "Aula 01",
            "tags": ["revisão", "prova"],
        },
        {
            "enunciado": "Legítima defesa exclui a:",
            "alternativas": {"A": "Tipicidade", "B": "Antijuridicidade", "C": "Culpabilidade", "D": "Punibilidade"},
            "correta": "B",
        },
        {"enunciado": "Incompleta, sem gabarito", "alternativas": ["a", "b"]},
    ],
}
r = file("extract", "questoes.json", json.dumps(banco).encode())
assert r["disciplina"] == "Teoria do Crime" and len(r["questoes"]) == 3
assert r["questoes"][0][6] == "C" and r["questoes"][0][8] == "Fato típico"
assert "Fonte: Aula 01" in r["questoes"][0][7] and "Tags: revisão, prova" in r["questoes"][0][7]
assert r["questoes"][1][2] == "Antijuridicidade" and r["questoes"][1][6] == "B"
assert r["questoes"][2][6] == ""  # incompleta vai para a prévia, sem bloquear as demais
r = file("extract", "lista.json", json.dumps(banco["questoes"][:1]).encode())
assert r["questoes"][0][6] == "C"
assert post("extract", {"file": (io.BytesIO(b"{quebrado"), "x.json")}).status_code == 400
assert post("extract", {"file": (io.BytesIO(b"42"), "x.json")}).status_code == 400
modelo = json.loads(c.get("/modelo.json").data)
assert file("extract", "modelo.json", json.dumps(modelo).encode())["questoes"][0][6] == "C"
# Exportação reimportável: várias disciplinas, favorita, desativada e professor
exportado = {
    "questoes": [
        {"disciplina": "Teoria do Crime", "enunciado": "Q1", "alternativas": ["a", "b", "c", "d"], "correta": 0, "favorita": True, "professor": "Jefferson"},
        {"disciplina": "Constitucional", "enunciado": "Q2", "alternativas": ["a", "b", "c", "d"], "correta": 1, "desativada": True},
    ]
}
r = file("extract", "exportado.json", json.dumps(exportado).encode())["questoes"]
assert r[0][10] == "Teoria do Crime" and r[0][11] == "1" and r[0][13] == "Jefferson"
assert r[1][10] == "Constitucional" and r[1][12] == "1"
a = pymupdf.open()
p = a.new_page()
p.insert_text((50, 100), "Teste de leitura 123", fontsize=24)
assert "123" in file("extract", "x.pdf", a.tobytes())
b = pymupdf.open()
p2 = b.new_page()
p2.insert_image(p2.rect, stream=p.get_pixmap().tobytes())
assert "123" in file("extract", "scan.pdf", b.tobytes())
k = file("upload", "x.txt", b"abc")
assert c.get("/f/" + k).data == b"abc"
assert post("upload", {"file": (io.BytesIO(b"abc"), "x.pdf")}).status_code == 400
x = dict(
    d=[{}] * 8,
    q=[dict(text=str(i)) for i in range(5000)],
    folders=[],
    files=[],
    notes=[],
    history=[],
)
assert post("state", json=dict(rev=0, data=x)).json == 1
assert post("state", json=dict(rev=0, data=x)).status_code == 409
assert file("restore", "backup.zip", c.get("/backup").data) == x
# Cinco alternativas (A-E) no JSON, com gabarito na E
cinco = [{"enunciado": "Q5", "alternativas": ["a", "b", "c", "d", "e"], "correta": 4}]
r = file("extract", "cinco.json", json.dumps(cinco).encode())["questoes"][0]
assert r[5] == "e" and r[6] == "E"

# Usuários: cadastro pendente, liberação pelo admin, conteúdo só o admin edita
u = app.test_client()
def upost(route, data=None):
    return u.post("/" + route, headers={"X-Estudio": "1"}, json=data)
cadastro = {"name": "Maria Silva", "email": "maria@exemplo.com",
            "phone": "(86) 99999-0000", "pw": "segredo1"}
assert upost("register", cadastro).status_code == 200
assert upost("register", cadastro).status_code == 409  # e-mail repetido
r = upost("login", {"email": cadastro["email"], "pw": cadastro["pw"]})
assert r.status_code == 403 and "aguarda liberação" in r.json["erro"]
lista = c.get("/admin/users").json
assert lista[0]["status"] == "pending" and lista[0]["name"] == "Maria Silva"
uid = lista[0]["id"]
assert u.get("/admin/users").status_code in (401, 403)
assert post("admin/users/%d" % uid, json={**cadastro, "status": "approved", "pw": ""}).status_code == 200
assert upost("login", {"email": cadastro["email"], "pw": cadastro["pw"]}).json["role"] == "user"
assert u.get("/admin/users").status_code == 403
assert u.get("/backup").status_code == 403
atual = u.get("/state").json
# estudar pode: histórico e favorito
estudo = json.loads(json.dumps(atual["data"]))
estudo["history"] = [{"id": "h1", "ok": True}]
if estudo["q"]:
    estudo["q"][0]["fav"] = True
r = upost("state", {"rev": atual["rev"], "data": estudo})
assert r.status_code == 200, r.json
# editar conteúdo não pode
atual = u.get("/state").json
editado = json.loads(json.dumps(atual["data"]))
editado["q"] = []
r = upost("state", {"rev": atual["rev"], "data": editado})
assert r.status_code == 403 and "administrador" in r.json["erro"]
# desativar derruba a sessão aberta
post("admin/users/%d" % uid, json={**cadastro, "status": "disabled", "pw": ""})
assert u.get("/state").status_code == 401
assert post("admin/users/%d/delete" % uid).status_code == 200
assert c.get("/admin/users").json == []
# Ranking: acertos/erros/%/evolução por usuário
import time as _time
_agora = int(_time.time() * 1000)
def _run(uid, nome, data, oks, bads):
    return {"uid": uid, "uname": nome, "date": data, "time": 60,
            "items": [{"answer": 0, "q": {"key": 0}}] * oks
                     + [{"answer": 1, "q": {"key": 0}}] * bads}
_atual = c.get("/state").json
_dados = json.loads(json.dumps(_atual["data"]))
_dados["history"] = [_run(0, "Administrador", _agora, 8, 2),
                     _run(0, "Administrador", _agora - 10 * 864e5, 5, 5)]
post("state", json=dict(rev=_atual["rev"], data=_dados))
_rank = c.get("/ranking").json
assert _rank[0]["name"] == "Administrador" and _rank[0]["ok"] == 13
assert _rank[0]["bad"] == 7 and _rank[0]["pct"] == 65
assert _rank[0]["evolution"] == 30  # 80% na semana atual x 50% na anterior
assert c.get("/ranking?period=week").json[0]["ok"] == 8
# Progresso individual: meta/histórico do admin não mistura com o de ninguém
_meu = c.get("/mystate").json
assert _meu["data"]["history"], "admin herda o histórico antigo"
assert post("mystate", json=dict(rev=_meu["rev"], data={**_meu["data"], "goal": 25})).status_code == 200
assert c.get("/mystate").json["data"]["goal"] == 25
post("logout")
assert c.get("/f/" + k).status_code == 401
print("Testes do servidor concluídos.")

