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
wb.active.append(["Teste", "a", "b", "c", "d", "A"])
out = io.BytesIO()
wb.save(out)
assert file("extract", "x.xlsx", out.getvalue())[0][5] == "A"
assert file("extract", "x.csv", b"Q;A;B;C;D;G\nTeste;a;b;c;d;A")[0][5] == "A"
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
assert r["questoes"][0][5] == "C" and r["questoes"][0][7] == "Fato típico"
assert "Fonte: Aula 01" in r["questoes"][0][6] and "Tags: revisão, prova" in r["questoes"][0][6]
assert r["questoes"][1][2] == "Antijuridicidade" and r["questoes"][1][5] == "B"
assert r["questoes"][2][5] == ""  # incompleta vai para a prévia, sem bloquear as demais
r = file("extract", "lista.json", json.dumps(banco["questoes"][:1]).encode())
assert r["questoes"][0][5] == "C"
assert post("extract", {"file": (io.BytesIO(b"{quebrado"), "x.json")}).status_code == 400
assert post("extract", {"file": (io.BytesIO(b"42"), "x.json")}).status_code == 400
modelo = json.loads(c.get("/modelo.json").data)
assert file("extract", "modelo.json", json.dumps(modelo).encode())["questoes"][0][5] == "C"
# Exportação reimportável: várias disciplinas, favorita, desativada e professor
exportado = {
    "questoes": [
        {"disciplina": "Teoria do Crime", "enunciado": "Q1", "alternativas": ["a", "b", "c", "d"], "correta": 0, "favorita": True, "professor": "Jefferson"},
        {"disciplina": "Constitucional", "enunciado": "Q2", "alternativas": ["a", "b", "c", "d"], "correta": 1, "desativada": True},
    ]
}
r = file("extract", "exportado.json", json.dumps(exportado).encode())["questoes"]
assert r[0][9] == "Teoria do Crime" and r[0][10] == "1" and r[0][12] == "Jefferson"
assert r[1][9] == "Constitucional" and r[1][11] == "1"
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
post("logout")
assert c.get("/f/" + k).status_code == 401
print("Testes do servidor concluídos.")
