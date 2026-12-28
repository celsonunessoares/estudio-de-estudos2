"""Testes isolados, sem acesso ao banco pessoal."""

import os, tempfile, io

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
