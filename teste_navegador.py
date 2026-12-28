import os, tempfile, threading

temp = tempfile.TemporaryDirectory()
os.environ.update(DATA=temp.name, SENHA="teste", HTTPS="0")
from app import app
from werkzeug.serving import make_server

server = make_server("127.0.0.1", 0, app, threaded=True)
threading.Thread(target=server.serve_forever, daemon=True).start()
from playwright.sync_api import sync_playwright

with sync_playwright() as w:
    b = w.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=["--no-sandbox"])
    p = b.new_page(viewport={"width": 1360, "height": 930})
    p.set_default_timeout(15000)
    errors = []
    p.on("pageerror", lambda e: errors.append(e))
    p.on("dialog", lambda x: (print(x.message), x.accept()))
    p.goto(f"http://127.0.0.1:{server.server_port}")
    p.fill("#pw", "teste")
    p.click("form button")
    p.wait_for_selector(".card")
    e = p.evaluate
    for i in range(13):
        e("go(%s,0)" % i)
    e("go(5,0)")
    p.fill(
        "#raw",
        "1. Qual?\nA) aa\nB) bb\nC) cc\nD) dd\n2. Teste\nA) a\nB) b\nC) c\nD) d\nGABARITO\n1-B\n2-C",
    )
    p.click("article button.primary")
    print(e("rows"))
    p.click("section button.primary")
    e("go(3,0)")
    p.click("article button.primary")
    p.keyboard.press("b")
    p.click("article button.primary")
    e("move(1);pick(0);answer();finish();go(8);go(2,0);upload()")
    p.set_input_files(
        "#up", {"name": "teste.txt", "mimeType": "text/plain", "buffer": b"ola"}
    )
    p.click("dialog button.primary")
    p.wait_for_selector("section a")
    e("go(4,0);editQ(0);D.close();go(0);editD(1);D.close()")
    p.set_viewport_size({"width": 390, "height": 844})
    p.reload()
    p.wait_for_selector(".card")
    print(e("[X.q.length,X.history.length,X.files.length,document.body.scrollWidth]"))
    assert e(
        "[X.q.length,X.history.length,X.files.length,document.body.scrollWidth]"
    ) == [2, 1, 1, 390]
    e("go(5,0)")
    p.evaluate(
        """text=>document.querySelector("#raw").value=text""",
        "\n".join(
            f"{i}. Questão {i}\nA) alfa\nB) beta\nC) gama\nD) delta\nRESPOSTA: A"
            for i in range(1, 1001)
        )
        + "\n1001. Qual?\nA) aa\nB) bb\nC) cc\nD) dd\nRESPOSTA: B\n1002. Sem resposta\nA) aa\nB) bb\nC) cc\nD) dd",
    )
    p.click("article button.primary")
    p.click("section button.primary")
    assert e("[X.q.length,rows.length]") == [1002, 2]
    e("go(4,0);editQ();")
    p.fill("#text", "Individual")
    for i in range(4):
        p.fill("#alt" + str(i), str(i))
    p.select_option("#key", "1")
    p.click("dialog button.primary")
    assert e("X.q.length") == 1003
    e("go(3,0)")
    p.click("article button.primary")
    p.click("article .option")
    p.click("article button.primary")
    p.click("button[title=Pausar]")
    e("()=>queue")
    p.reload()
    p.wait_for_selector(".card")
    assert e("X.run.items[0].answer") == 0
    e("go(0)")
    p.click(".card button.plain")
    p.fill("#dn", "Nova")
    p.click("dialog button.primary")
    assert e("X.d[0].name") == "Nova"
    e("go(9,0);note()")
    p.fill("#nt", "Nota")
    p.click("dialog button.primary")
    assert e("X.notes.length") == 1
    e("()=>queue")
    assert not errors, errors
    print("Testes de interface concluídos.")
