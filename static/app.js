const $ = (s) => document.querySelector(s),
  A = $("article"),
  D = $("dialog"),
  H = $("header"),
  S = $("aside"),
  esc = (x) =>
    String(x ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;"),
  id = () => Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
  I = (x) => `<i data-lucide="${esc(x)}"></i>`,
  B = (t, a, i = "", c = "") =>
    `<button type=button class="${c}" onclick="${esc(a)}" title="${esc(t || i)}">${i ? I(i) : ""}${esc(t)}</button>`,
  P = (t, a, i) => B(t, a, i, "primary"),
  F = (n, t, v = "", type = "text", attr = "") =>
    `<label>${t}<input id="${n}" type="${type}" value="${esc(v)}" ${attr}></label>`,
  T = (n, t, v = "") =>
    `<label>${t}<textarea id="${n}">${esc(v)}</textarea></label>`,
  sel = (n, arr, v, change = "") =>
    `<select id="${n}" onchange="${esc(change)}">${arr.map((x, i) => `<option value="${i}" ${i == v ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`,
  val = (n) => $("#" + n).value.trim(),
  icons = () => { try { lucide.createIcons(); } catch (e) {} },
  bar = (v) => `<div class=bar><i style="width:${v}%"></i></div>`,
  pct = (a, b) => (b ? Math.round((100 * a) / b) : 0),
  box = (x) => `<div class=box>${x}</div>`,
  row = (x) => `<div class=row>${x}</div>`,
  day = (t) => new Date(t).toLocaleDateString("sv-SE"),
  clock = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
let X,
  ME = { role: "user", name: "" },
  USERS = [],
  MYREV = 0,
  PENDING = 0,
  NAV = [],
  rev,
  d = -1,
  page = 0,
  timer,
  queue = Promise.resolve(),
  failed = false;
const ADMIN = () => ME.role == "admin";
const colors = [
    "#485ee6",
    "#0b937f",
    "#9451ce",
    "#d56a20",
    "#247eba",
    "#d64b78",
    "#559331",
    "#b57a09",
  ],
  symbols =
    "scale landmark gavel book-open scroll-text shield briefcase graduation-cap library-big file-text building-2 pen-line users book-marked columns-3 heart-handshake".split(
      " ",
    ),
  juridical = "scale landmark gavel book-open scroll-text shield briefcase graduation-cap".split(" "),
  genericIcons = new Set(
    "atom flask-conical calculator globe-2 dna lightbulb brain code microscope music palette pencil".split(" "),
  ),
  menu = [
    "Início",
    "Disciplinas",
    "Materiais",
    "Iniciar Quiz",
    "Banco de Questões",
    "Importar Questões",
    "Revisar Erros",
    "Favoritos",
    "Desempenho",
    "Anotações",
    "Configurações",
    "Lixeira",
  ],
  mi =
    "house layout-grid folder-open circle-play library-big file-input rotate-ccw star chart-no-axes-combined notebook-pen settings trash-2".split(
      " ",
    ),
  brand = `<b class=brand>${I("layers")}<div>Estúdio <span>Estudos</span></div></b>`;
function msg(t) {
  let o = $("output");
  o.hidden = false;
  o.textContent = t;
  clearTimeout(o.t);
  o.t = setTimeout(() => (o.hidden = true), 4000);
}
async function api(path, x) {
  let r = await fetch(
    "/" + path,
    x === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "X-Estudio": 1,
            ...(x instanceof FormData
              ? {}
              : { "Content-Type": "application/json" }),
          },
          body: x instanceof FormData ? x : JSON.stringify(x),
        },
  );
  if (!r.ok) {
    let erro = (await r.json().catch(() => ({}))).erro;
    throw Error(
      erro ||
        (r.status == 409
          ? "Dados alterados em outro dispositivo. Recarregue a página."
          : r.status == 401
            ? "Acesso negado. Entre novamente."
            : r.status == 413
              ? "Arquivo acima do limite."
              : "Operação falhou. Confira o arquivo e a conexão."),
    );
  }
  return r.json();
}
function overlay() {
  return {
    history: X.history,
    run: X.run || null,
    favQ: X.q.filter((q) => q.fav).map((q) => q.id),
    favF: X.files.filter((f) => f.fav).map((f) => f.key),
    goal: X.goal,
  };
}
function save() {
  let data = X,
    mine = overlay();
  queue = queue
    .then(async () => {
      if (failed) return;
      if (ADMIN()) rev = await api("state", { rev, data });
      MYREV = await api("mystate", { rev: MYREV, data: mine });
    })
    .catch((e) => {
      failed = true;
      alert(
        "Alterações não salvas. " +
          e.message +
          " Recarregue antes de continuar.",
      );
    });
  return queue;
}
function modal(t, h) {
  D.innerHTML = `<div class=line><h2>${esc(t)}</h2>${B("", "D.open&&D.close()", "x", "plain")}</div>${h}`;
  D.showModal();
  icons();
}
function theme() {
  document.body.classList.toggle("dark", localStorage.dark == "1");
}
function toggle() {
  localStorage.dark = localStorage.dark == "1" ? 0 : 1;
  theme();
  shell();
}
theme();
const narrow = () => innerWidth <= 930;
document.body.classList.toggle("hide", narrow());
document.addEventListener("click", (e) => {
  if (narrow() && !e.target.closest("aside,#hamb"))
    document.body.classList.add("hide");
});
const fieldIcon = (icon, inner) => `<div class=field>${I(icon)}${inner}</div>`;
function legal(kind) {
  const textos = {
    privacidade: ["Política de Privacidade", `<p>O Estúdio Estudos coleta apenas os dados necessários ao acesso: nome, e-mail e telefone informados na solicitação, além do seu progresso de estudos (respostas, favoritos e metas).</p><p>Esses dados são usados somente para liberar e manter seu acesso e acompanhar sua evolução. Não vendemos nem compartilhamos seus dados com terceiros para fins comerciais.</p><p>Você pode pedir a exclusão da sua conta e dos seus dados a qualquer momento pelo suporte.</p>`],
    termos: ["Termos de Uso", `<p>O acesso ao Estúdio Estudos é pessoal e intransferível, liberado após aprovação do administrador. Compartilhar sua conta pode levar à suspensão do acesso.</p><p>Questões, materiais e comentários são para estudo pessoal. Não reproduza nem distribua o conteúdo fora da plataforma sem autorização.</p><p>O serviço pode passar por manutenções e melhorias; faremos o possível para manter tudo no ar e seus dados preservados.</p>`],
    suporte: ["Suporte", `<p>Precisa de ajuda com acesso, senha ou uso da plataforma?</p><p>Fale com Celso Nunes pelo Instagram <a href="https://www.instagram.com/celso.the/" target="_blank" rel="noopener noreferrer">@celso.the</a>, informando o e-mail do seu cadastro.</p>`],
  };
  const [titulo, corpo] = textos[kind] || textos.suporte;
  modal(titulo, corpo);
}
function forgotPw() {
  modal("Esqueci minha senha", `<p>Por segurança, a redefinição de senha é feita pelo administrador.</p><p>Fale com Celso Nunes pelo Instagram <a href="https://www.instagram.com/celso.the/" target="_blank" rel="noopener noreferrer">@celso.the</a>, informando o e-mail do seu cadastro, e ele redefine sua senha.</p>`);
}
function togglePw() {
  const pw = $("#pw");
  pw.type = pw.type == "password" ? "text" : "password";
  pw.focus();
}
function authScreen(mode = "login") {
  S.hidden = H.hidden = true;
  document.body.classList.add("hide");
  let login = mode == "login";
  const features = [
    ["circle-check-big", "Questões e simulados"],
    ["library-big", "Biblioteca de materiais"],
    ["chart-no-axes-combined", "Desempenho e evolução"],
    ["rotate-ccw", "Revisão inteligente"],
  ].map(([i, t]) => `<li>${I(i)}${t}</li>`).join("");
  A.innerHTML =
    `<div class=topbar>${brand}<span class=topbar-note>Plataforma de Estudos Jurídicos</span></div>` +
    `<section class=landing><div class=pitch>` +
    `<p class=kicker>CONHECIMENTO. PRÁTICA. EVOLUÇÃO.</p>` +
    `<h1>O Direito se aprende.<br><span>O domínio se constrói.</span></h1>` +
    `<p>Uma plataforma completa para organizar seus estudos, aprofundar conhecimentos e acompanhar sua evolução acadêmica.</p>` +
    `<ul class=features>${features}</ul></div>` +
    `<form class="box login"><h2>${login ? "Bem-vindo ao Estúdio Estudos." : "Solicitar acesso"}</h2>` +
    `<p class=muted>${login ? "Acesse sua conta e continue seus estudos." : "Preencha seus dados. Seu cadastro fica pendente até o administrador liberar."}</p>` +
    (login
      ? `<label>E-mail${fieldIcon("mail", `<input id=email type=text placeholder="Seu e-mail" autocomplete=username inputmode=email required>`)}</label>` +
        `<label>Senha<div class=field>${I("lock")}<input id=pw type=password autocomplete=current-password required><button type=button class=eye onclick=togglePw() aria-label="Mostrar ou ocultar senha">${I("eye")}</button></div></label>` +
        `<div class=auth-row><label class=remember><input id=remember type=checkbox checked> Lembrar-me</label>` +
        `<button type=button class=linklike onclick=forgotPw()>Esqueci minha senha</button></div>` +
        `<button class="primary wide" id=authBtn>Acessar plataforma</button>` +
        `<div class=divider></div><p class=muted center>Ainda não possui uma conta?</p>` +
        B("Solicitar acesso", "authScreen('register')", "", "wide ghost")
      : `<label>Nome completo${fieldIcon("user", `<input id=name type=text autocomplete=name required>`)}</label>` +
        `<label>E-mail${fieldIcon("mail", `<input id=email type=email autocomplete=email required>`)}</label>` +
        `<label>Telefone (com DDD)${fieldIcon("phone", `<input id=phone type=tel autocomplete=tel placeholder="(86) 99999-9999" required>`)}</label>` +
        `<label>Crie uma senha<div class=field>${I("lock")}<input id=pw type=password minlength=8 autocomplete=new-password required><button type=button class=eye onclick=togglePw() aria-label="Mostrar ou ocultar senha">${I("eye")}</button></div></label>` +
        `<button class="primary wide" id=authBtn>Solicitar acesso</button>` +
        `<div class=divider></div><p class=muted center>Já possui uma conta?</p>` +
        B("Entrar", "authScreen('login')", "", "wide ghost")) +
    `<p id=authError class=auth-error hidden></p>` +
    `<p class=restricted>${I("shield")} Ambiente de acesso restrito.</p></form></section>`;
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("#authBtn");
    btn.disabled = true;
    btn.textContent = login ? "Acessando…" : "Enviando…";
    try {
      if (login) {
        await api("login", { email: val("email"), pw: val("pw"), remember: $("#remember").checked });
        location.reload();
      } else {
        await api("register", {
          name: val("name"),
          email: val("email"),
          phone: val("phone"),
          pw: val("pw"),
        });
        authScreen("login");
        msg("Cadastro enviado! Aguarde a liberação do administrador.");
      }
    } catch (e) {
      btn.disabled = false;
      btn.textContent = login ? "Acessar plataforma" : "Solicitar acesso";
      let box = $("#authError");
      if (box) {
        box.textContent = e.message;
        box.hidden = false;
      } else msg(e.message);
    }
  };
  icons();
}
async function boot() {
  try {
    ME = await api("me");
    let s = await api("state");
    rev = s.rev;
    X = s.data || {
      d: colors.map((c, i) => ({
        name: "Disciplina 0" + (i + 1),
        c,
        icon: symbols[i],
      })),
      q: [],
      history: [],
      files: [],
      folders: [],
      notes: [],
      goal: 10,
    };
    // Disciplinas antigas com ícone genérico ganham ícone jurídico.
    let iconFix = false;
    (X.d || []).forEach((disc, i) => {
      if (genericIcons.has(disc.icon)) {
        disc.icon = juridical[i % juridical.length];
        iconFix = true;
      }
    });
    // Etapa 1: estrutura de 10 períodos x 10 disciplinas (idempotente).
    let periodFix = false;
    if (!X.periodInit) {
      X.curPeriod = X.curPeriod || 3;
      X.d.forEach((disc) => { if (!disc.period) disc.period = X.curPeriod; });
      for (let per = 1; per <= 10; per++) {
        let count = X.d.filter((x) => x.period == per).length;
        for (let n = count + 1; n <= 10; n++)
          X.d.push({ name: "Disciplina " + String(n).padStart(2, "0"), c: colors[(per + n) % colors.length], icon: juridical[(per + n) % juridical.length], period: per, status: "nao-iniciada" });
      }
      X.periodInit = true;
      periodFix = true;
    }
    if ((!s.data || iconFix || periodFix) && ADMIN()) await save();
    let my = await api("mystate");
    MYREV = my.rev;
    X.history = my.data.history || [];
    X.run = my.data.run || null;
    X.goal = my.data.goal ?? 10;
    let favQ = new Set(my.data.favQ || []),
      favF = new Set(my.data.favF || []);
    X.q.forEach((q) => (q.fav = favQ.has(q.id)));
    X.files.forEach((f) => (f.fav = favF.has(f.key)));
    if (ADMIN()) {
      try {
        PENDING = (await api("admin/users")).filter(
          (u) => u.status == "pending",
        ).length;
      } catch (e) {}
    }
    go(0);
  } catch (e) {
    authScreen();
  }
}
const names = () => X.d.map((s) => s.name),
  scope = (o) => d < 0 || o.d === d,
  subject = (n = "sub", v = d) => sel(n, names(), Math.max(v, 0)),
  filterD = () =>
    sel(
      "filterD",
      ["Todas as disciplinas", ...names()],
      d + 1,
      "go(page,+this.value-1)",
    ),
  back = () => B("Voltar à disciplina", "go(12,d)", "arrow-left");
function shell() {
  let admin = ME.role == "admin";
  S.innerHTML =
    brand +
    (admin
      ? `<small>ADMINISTRAÇÃO</small>` +
        B(
          "Usuários" + (PENDING ? ` (${PENDING})` : ""),
          "go(14)",
          "users",
          page == 14 ? "on" : "",
        )
      : "") +
    menu
      .map((t, i) =>
        !admin && [5, 11].includes(i)
          ? ""
          : ([0, 3, 10].includes(i)
              ? `<small>${i == 0 ? "PRINCIPAL" : i == 3 ? "ESTUDOS" : "SISTEMA"}</small>`
              : "") + B(t, `go(${i})`, mi[i], page == i ? "on" : ""),
      )
      .join("") +
    B("Ranking", "go(15)", "trophy", page == 15 ? "on" : "") +
    B("Meu perfil", "go(17)", "circle-user-round", page == 17 ? "on" : "");
  H.innerHTML =
    `<div class="row head-left"><span id=hamb>${B("", "document.body.classList.toggle('hide')", "panel-left", "plain")}</span>${page ? B("", "goBack()", "arrow-left", "plain") : ""}<b class=head-title>${page == 14 ? "Usuários" : page == 15 ? "Ranking" : page == 17 ? "Meu perfil" : menu[page] || "Disciplina"}</b></div>` +
    `<div class="row head-right"><span class=date>${new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</span>` +
    B("", "document.querySelector('header').classList.toggle('searching');$('#globalSearch').focus()", "search", "plain search-toggle") +
    `<input id=globalSearch class=search placeholder="Buscar questão, material…" onkeydown="if(event.key=='Enter')searchPage(this.value)">` +
    (admin
      ? B(
          "Admin" + (PENDING ? ` (${PENDING})` : ""),
          "go(14)",
          "shield-check",
          "admin-chip",
        )
      : B(ME.name, "go(17)", "circle-user-round", "admin-chip")) +
    B("", "toggle()", localStorage.dark == "1" ? "sun" : "moon", "plain") +
    B("", "logout()", "log-out", "plain") +
    `</div>`;
  icons();
}
function goBack() {
  let prev = NAV.pop() || [0, -1];
  go(prev[0], prev[1], true);
}
async function logout() {
  pause();
  await queue;
  await api("logout", {});
  location.reload();
}
function go(i, s = -1, isBack = false) {
  if (!ADMIN() && [5, 11, 14].includes(i)) i = 0;
  if (!isBack && (i != page || s != d)) NAV.push([page, d]);
  if (NAV.length > 30) NAV.shift();
  pause();
  D.open&&D.close();
  page = i;
  d = s;
  if (narrow()) document.body.classList.add("hide");
  try {
  shell();
  A.innerHTML =
    (d >= 0
      ? `<nav class=breadcrumb><button type=button class=linklike onclick="go(1)">Disciplinas</button> / <span>${(X.d[d].period || X.curPeriod || 3)}º Período</span> / <button type=button class=linklike onclick="go(12,${d})">${esc(names()[d])}</button>${i != 12 ? " / <span>" + esc(menu[i] || "") + "</span>" : ""}</nav>` +
        tabs()
      : "") +
    `<h1>${esc(i === 12 ? names()[d] : i === 0 ? "" : menu[i])}</h1>`;
  [
    home,
    home,
    materials,
    setup,
    bank,
    imports,
    bank,
    favs,
    stats,
    notes,
    settings,
    trash,
    inside,
    materials,
    usersPage,
    rankingPage,
    searchPage,
    profilePage,
  ][i]();
  } catch (e) {
    A.innerHTML += box("<b>Algo falhou ao abrir esta tela.</b><p>" + esc(e.message || e) + "</p>");
    console.error(e);
  }
  icons();
  scrollTo(0, 0);
}
function answers() {
  return X.history.flatMap((h) =>
    h.items
      .filter((a) => a.answer != null)
      .map((a) => ({ ...a.q, ok: a.answer === a.q.key, date: h.date })),
  );
}
function latest() {
  return new Map(answers().map((a) => [a.id, a.ok]));
}
function hoje(all, seen, today) {
  let erros = X.q.filter((q) => !q.off && seen.get(q.id) === false).length,
    ineditas = X.q.filter((q) => !q.off && !seen.has(q.id)).length,
    week = all.filter((a) => a.date >= Date.now() - 7 * 864e5),
    byTopic = {};
  for (let a of week) {
    let k = a.d + "|" + (a.topic || "Geral");
    byTopic[k] = byTopic[k] || { d: a.d, topic: a.topic || "Geral", n: 0, ok: 0 };
    byTopic[k].n++;
    byTopic[k].ok += a.ok;
  }
  let weak = Object.values(byTopic)
    .filter((t) => t.n >= 3)
    .sort((a, b) => a.ok / a.n - b.ok / b.n || b.n - a.n)[0];
  let days = new Set(all.map((a) => day(a.date))),
    streak = 0;
  for (
    let t = Date.now();
    days.has(day(t)) || (!streak && days.has(day(t - 864e5)));
    t -= 864e5
  )
    if (days.has(day(t))) streak++;
  let h = new Date().getHours(),
    hello = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite",
    meta = X.goal > 0 ? Math.min(100, pct(today, X.goal)) : 100;
  return (
    `<section class=hero><h1>${hello} · Revisão do dia</h1><p>Meta de hoje · ${X.goal > 0 ? `${today} de ${X.goal} questões respondidas` : `${today} questões respondidas · sem meta definida`}${streak > 1 ? ` · ${streak} dias em sequência` : ""}${X.goal > 0 && today >= X.goal ? " · meta batida!" : ""}</p>${bar(meta)}<br>${row(P(X.run ? "Continuar quiz" : "Iniciar quiz", X.run ? "resume()" : "go(3)", "play") + (ADMIN() ? B("Importar questões", "go(5)", "file-input") : ""))}</section>` +
    `<div class="grid hoje">` +
    box(
      `<h3>${I("rotate-ccw")} Revisar erros</h3><p class=muted>${erros ? erros + (erros == 1 ? " questão errada aguardando revisão" : " questões erradas aguardando revisão") : "Nenhum erro pendente. Bom trabalho!"}</p>` +
        (erros ? P("Revisar agora", "go(3);$('#mode').value=3", "play") : ""),
    ) +
    box(
      `<h3>${I("calendar-clock")} Revisão espaçada</h3><p class=muted>${dueQuestions().size ? dueQuestions().size + " questão(ões) vencida(s) pra rever hoje, no intervalo certo pra fixar." : "Nada vencido hoje. Erros voltam em 1, 3, 7, 15 e 30 dias."}</p>` +
        (dueQuestions().size
          ? P("Rever vencidas", "go(3);$('#mode').value=8;countQuiz()", "play")
          : ""),
    ) +
    box(
      `<h3>${I("sparkles")} Questões inéditas</h3><p class=muted>${ineditas ? ineditas + (ineditas == 1 ? " questão que você ainda não respondeu" : " questões que você ainda não respondeu") : X.q.length ? "Você já respondeu todas as questões do banco" : "Banco vazio: importe questões para começar"}</p>` +
        (ineditas
          ? P("Responder inéditas", "go(3);$('#mode').value=5", "play")
          : X.q.length
            ? ""
            : ADMIN() ? P("Importar questões", "go(5)", "file-input") : ""),
    ) +
    box(
      `<h3>${I("target")} Assunto pra reforçar</h3><p class=muted>${weak ? `<b>${esc(weak.topic)}</b> · ${esc(names()[weak.d] || "")}<br>${pct(weak.ok, weak.n)}% de acerto nos últimos 7 dias (${weak.ok} de ${weak.n})` : "Responda algumas questões e eu aponto aqui o assunto com menor acerto da semana."}</p>` +
        (weak ? B("Ver desempenho", "go(8)", "chart-no-axes-combined") : ""),
    ) +
    `</div>`
  );
}
let selPeriod = null, showArchived = false;
const discSit = { "nao-iniciada": "Não iniciada", andamento: "Em andamento", concluida: "Concluída", arquivada: "Arquivada" };
function discCard(s, i, all, seen) {
  let q = X.q.filter((a) => a.d == i),
    a = all.filter((x) => x.d == i),
    v = pct(q.filter((x) => seen.has(x.id)).length, q.length),
    ap = a.length ? pct(a.filter((x) => x.ok).length, a.length) + "%" : "—",
    st = s.status && s.status != "nao-iniciada" ? `<span class="status st-${esc(s.status)}">${esc(discSit[s.status] || "")}</span>` : "";
  return `<div class="box card disc" style="--c:${esc(s.c)}" onclick="go(12,${i})" title="Acessar disciplina"><div class=line><span class=badge>${I(s.icon)}</span>${st}${ADMIN() ? B("", `event.stopPropagation();editD(${i})`, "pencil", "plain edit") : ""}</div><h3>${esc(s.name)}</h3>${s.teacher ? `<div class="teacher">${esc(s.teacher)}</div>` : ""}<div class="chips"><span class=chip>${I("folder")} ${X.files.filter((f) => !f.trash && f.d == i).length} materiais</span><span class=chip>${I("circle-help")} ${q.length} questões</span></div><div class="stats"><div><small>Aproveitamento</small><b>${ap}</b></div><div><small>Progresso</small><b>${q.length ? v + "%" : "—"}</b></div></div>${bar(v)}</div>`;
}
function home() {
  let all = answers(),
    seen = latest(),
    today = all.filter((a) => day(a.date) == day(Date.now())).length;
  if (selPeriod == null) selPeriod = X.curPeriod || 3;
  const per = page ? selPeriod : (X.curPeriod || 3);
  const list = X.d.map((s, i) => [s, i]).filter(([s]) => (s.period || X.curPeriod || 3) == per && (showArchived ? s.status == "arquivada" || s.hidden : s.status != "arquivada" && !s.hidden));
  A.innerHTML =
    (ADMIN() && PENDING
      ? box(`<b>🔔 ${PENDING} solicitação(ões) de acesso aguardando.</b> ${B("Ver usuários", "go(14)", "users")}`)
      : "") +
    (page ? "" : hoje(all, seen, today)) +
    `<div class=line><div><h2>Minhas disciplinas</h2><p class=muted>Organize sua jornada acadêmica, período por período.</p></div>${ADMIN() ? B("Nova disciplina", "addD()", "plus") : ""}</div>` +
    `<div class="row periods">${Array.from({ length: 10 }, (_, k) => k + 1).map((n) => B(n + "º Período" + (n == (X.curPeriod || 3) ? " •" : ""), `selPeriod=${n};go(1)`, "", n == per ? "on" : "")).join("")}</div>` +
    `<div class="row muted"><span>${per}º período${per == (X.curPeriod || 3) ? " (atual)" : ""} · ${list.length} disciplina(s)</span>` +
    (ADMIN() && per != (X.curPeriod || 3) ? B("Definir como período atual", `X.curPeriod=${per};save();go(1)`, "pin") : "") +
    B(showArchived ? "Ver ativas" : "Ver arquivadas/ocultas", `showArchived=!showArchived;go(${page})`, "archive") +
    `</div><div class="grid discs">` +
    (list.length ? list.map(([s, i]) => discCard(s, i, all, seen)).join("") : box("<p class=muted>Nenhuma disciplina aqui ainda.</p>")) +
    "</div>";
}
function addD() {
  X.d.push({ name: "Nova disciplina", c: colors[X.d.length % colors.length], icon: "scale", period: selPeriod || X.curPeriod || 3, status: "nao-iniciada" });
  save();
  editD(X.d.length - 1);
}
function swapD(i, j) {
  if (j < 0 || j >= X.d.length) return;
  [X.d[i], X.d[j]] = [X.d[j], X.d[i]];
  const remap = (o) => { if (o.d == i) o.d = j; else if (o.d == j) o.d = i; };
  X.q.forEach(remap); X.files.forEach(remap); X.folders.forEach(remap); (X.notes || []).forEach(remap);
  save(); go(page, d);
}
function editD(i) {
  let s = X.d[i];
  modal(
    "Personalizar disciplina",
    F("dn", "Nome", s.name) +
      F("dteacher", "Professor(a)", s.teacher || "") +
      F("dteachers", "Professores adicionais", s.teachers || "") +
      `<label>Período${sel("dperiod", Array.from({length:10},(_,k)=>(k+1)+"º Período"), (s.period || X.curPeriod || 3) - 1)}</label>` +
      F("dsemester", "Semestre letivo", s.semester || "", "text", 'placeholder="Ex.: 2027.1"') +
      F("dhours", "Carga horária", s.hours || "", "text", 'placeholder="Ex.: 60h"') +
      `<label>Situação${sel("dstatus", Object.values(discSit), Math.max(0, Object.keys(discSit).indexOf(s.status || "nao-iniciada")))}</label>` +
      T("ddesc", "Descrição", s.desc || "") +
      T("dnotes", "Observações", s.notes || "") +
      F("dc", "Cor", s.c, "color") +
      row(
        symbols
          .map((x) =>
            B(
              "",
              `document.querySelectorAll('dialog .row button').forEach(b=>b.className='');this.className='on';this.parentNode.dataset.icon='${x}'`,
              x,
              x == s.icon ? "on" : "",
            ),
          )
          .join(""),
      ) +
      "<br>" +
      row(
        P("Salvar", `saveD(${i})`) +
        B("Mover ↑", `swapD(${i},${i - 1})`, "arrow-up") +
        B("Mover ↓", `swapD(${i},${i + 1})`, "arrow-down") +
        B(s.hidden ? "Mostrar" : "Ocultar", `X.d[${i}].hidden=!X.d[${i}].hidden;save();go(page,d)`, s.hidden ? "eye" : "eye-off"),
      ),
  );
}
function saveD(i) {
  if (!val("dn")) return msg("Informe o nome da disciplina.");
  Object.assign(X.d[i], {
    name: val("dn"), teacher: val("dteacher"), teachers: val("dteachers"),
    period: +val("dperiod") + 1, semester: val("dsemester"), hours: val("dhours"),
    status: Object.keys(discSit)[+val("dstatus")],
    desc: val("ddesc"), notes: val("dnotes"), c: val("dc"),
    icon: $("dialog .row").dataset.icon || X.d[i].icon,
  });
  selPeriod = X.d[i].period;
  save(); go(1);
}
function tabs() {
  const items = [
    [12, "Visão geral", "layout-dashboard"],
    [2, "Materiais do professor", "folder-open"],
    [3, "Iniciar Quiz", "circle-play"],
    [4, "Banco de questões", "library-big"],
    [6, "Revisar erros", "rotate-ccw"],
    [7, "Favoritos", "star"],
    [8, "Meu desempenho", "chart-no-axes-combined"],
    [9, "Minhas anotações", "notebook-pen"],
  ];
  if (ADMIN()) items.push([13, "Upload", "upload"], [-1, "Configurações", "settings"]);
  return `<div class="row tabs">${items.map(([j, label, icon]) =>
    j == -1
      ? B(label, `editD(${d})`, icon, "")
      : B(label, j == 13 ? `go(2,${d});upload()` : `go(${j},${d})`, icon, page == j || (j == 2 && page == 13) ? "on" : ""),
  ).join("")}</div>`;
}
function inside() {
  const s = X.d[d], all = answers().filter((a) => a.d == d),
    seen = latest(), q = X.q.filter((x) => x.d == d),
    mats = X.files.filter((f) => !f.trash && f.d == d),
    prog = q.length ? pct(q.filter((x) => seen.has(x.id)).length, q.length) : null,
    aprov = all.length ? pct(all.filter((x) => x.ok).length, all.length) : null,
    recent = X.history.filter((h) => h.items.some((a) => a.q.d == d)).slice(-5).reverse();
  A.innerHTML +=
    `<p class=muted>${esc(s.teacher ? "Prof. " + s.teacher + " · " : "")}${esc(discSit[s.status] || "Não iniciada")}${s.hours ? " · " + esc(s.hours) : ""}${s.semester ? " · " + esc(s.semester) : ""}</p>` +
    (s.desc ? `<p>${esc(s.desc)}</p>` : "") +
    `<div class="grid discs">` +
    box(`<h3>${I("folder")} Materiais</h3><p class=big>${mats.length}</p>${B("Abrir materiais", `go(2,${d})`, "arrow-right")}`) +
    box(`<h3>${I("circle-help")} Questões</h3><p class=big>${q.length}</p>${B("Banco de questões", `go(4,${d})`, "arrow-right")}`) +
    box(`<h3>${I("target")} Progresso</h3><p class=big>${prog == null ? "Sem dados" : prog + "%"}</p>${bar(prog || 0)}<p class=muted>Questões distintas respondidas</p>`) +
    box(`<h3>${I("chart-no-axes-combined")} Aproveitamento</h3><p class=big>${aprov == null ? "Sem dados" : aprov + "%"}</p><p class=muted>${all.length} resposta(s) registrada(s)</p>${B("Meu desempenho", `go(8,${d})`, "arrow-right")}`) +
    `</div>` +
    box(`<h3>Atividades recentes</h3>` + (recent.length
      ? recent.map((h) => { const items = h.items.filter((a) => a.q.d == d && a.answer != null); return `<div class=line><span>${new Date(h.date).toLocaleDateString("pt-BR")}</span><span>${items.filter((a) => a.answer === a.q.key).length} de ${items.length} acertos</span></div>`; }).join("")
      : `<p class=muted>Nenhuma atividade ainda nesta disciplina. Que tal iniciar um quiz?</p>`) +
      `<br>${P("Iniciar Quiz", `go(3,${d})`, "play")}`);
}

function form(f) {
  let b = new FormData();
  b.append("file", f);
  return b;
}
function folders(s) {
  return ["", ...X.folders.filter((f) => f.d == s).map((f) => f.path)];
}
function folderSelect(s, path = "") {
  let a = folders(s);
  return sel(
    "folder",
    a.map((x) => x || "Raiz"),
    a.indexOf(path),
  );
}
const matCats = ["Slides das aulas","Apostilas","Legislação","Doutrina","Jurisprudência","Artigos científicos","Trabalhos acadêmicos","Atividades","Exercícios","Materiais complementares","Revisões para provas"];
const matAvs = ["Conteúdo geral","AV1","AV2","AV3","Avaliação final"];
function materials() {
  A.innerHTML +=
    row(
      filterD() +
        (ADMIN() ? P("Upload de arquivos", "upload()", "upload") + B("Adicionar link", "addLink()", "link") + B("Nova pasta", "newFolder()", "folder-plus") : ""),
    ) +
    `<br><div class=row><input id=search placeholder="Buscar arquivo ou assunto" oninput="files()">${sel("sort", ["Mais recentes", "Nome", "Tamanho"], 0, "files()")}${sel("fcat", ["Todas as categorias", ...matCats], 0, "files()")}${sel("fav2", ["Todas as avaliações", ...matAvs], 0, "files()")}${d >= 0 ? sel("path", ["Todas as pastas", ...folders(d).map((x) => x || "Raiz")], 0, "files()") : ""}</div><section></section>`;
  files();
}
function newFolder() {
  modal(
    "Nova pasta",
    sel(
      "sub",
      names(),
      Math.max(d, 0),
      "$('#folders').innerHTML=folderSelect(+this.value)",
    ) +
      `<div id=folders>${folderSelect(Math.max(d, 0))}</div>` +
      F("fn", "Nome") +
      P(
        "Criar",
        `let s=+val('sub'),path=[folders(s)[+val('folder')],val('fn')].filter(Boolean).join('/');if(val('fn')&&!folders(s).includes(path)){X.folders.push({d:s,path});save();go(2,s)}`,
      ),
  );
}
function upload(i = -1) {
  let f = X.files[i] || { d: Math.max(d, 0) };
  modal(
    i < 0 ? "Upload de arquivos" : "Editar material",
    sel(
      "sub",
      names(),
      f.d,
      "$('#folders').innerHTML=folderSelect(+this.value)",
    ) +
      `<div id=folders>${folderSelect(f.d, f.path)}</div>` +
      (i < 0
        ? `<div class=drop ondragover="event.preventDefault()" ondrop="event.preventDefault();$('#up').files=event.dataTransfer.files">Arraste seus arquivos aqui<input type=file multiple id=up accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.jpg,.jpeg,.png,.webp"></div><progress value=0 max=100></progress>`
        : F("fn", "Nome", f.name)) +
      ["Professor", "Aula", "Unidade", "Assunto"]
        .map((x, k) => F("m" + k, x, f.meta?.[k]))
        .join("") +
      `<label>Categoria${sel("mcat", matCats, Math.max(0, matCats.indexOf(f.cat)))}</label>` +
      `<label>Avaliação${sel("mav", matAvs, Math.max(0, matAvs.indexOf(f.av)))}</label>` +
      P(i < 0 ? "Enviar" : "Salvar", `sendFiles(${i},this)`),
  );
}
function addLink() {
  modal("Adicionar link de material",
    sel("sub", names(), Math.max(d, 0)) +
    F("lname", "Título") +
    F("lurl", "Endereço (https://…)", "", "url", 'placeholder="https://…"') +
    `<label>Categoria${sel("mcat", matCats, 9)}</label>` +
    `<label>Avaliação${sel("mav", matAvs, 0)}</label>` +
    P("Adicionar", `let u=val('lurl');if(!val('lname')||!/^https?:\/\//.test(u))return alert('Informe título e um endereço válido começando com https://');X.files.push({d:+val('sub'),path:'',meta:[],cat:matCats[+val('mcat')],av:matAvs[+val('mav')],key:'',url:u,name:val('lname'),size:0,date:Date.now()});save();go(2,+val('sub'))`),
  );
}
async function sendFiles(i, b) {
  let s = +val("sub"),
    obj = {
      d: s,
      path: folders(s)[+val("folder")],
      meta: [0, 1, 2, 3].map((k) => val("m" + k)),
      cat: matCats[+val("mcat")], av: matAvs[+val("mav")],
    };
  if (i >= 0) {
    if (!val("fn")) return;
    Object.assign(X.files[i], obj, { name: val("fn") });
  } else {
    let list = [...$("#up").files];
    if (!list.length) return alert("Escolha arquivos.");
    b.disabled = true;
    let prog = $("progress");
    for (let [j, f] of list.entries()) {
      try {
        let key = await new Promise((ok, no) => {
          let r = new XMLHttpRequest();
          r.open("POST", "/upload");
          r.setRequestHeader("X-Estudio", 1);
          r.upload.onprogress = (e) =>
            (prog.value = (100 * (j + e.loaded / e.total)) / list.length);
          r.onerror = no;
          r.onload = () =>
            r.status == 200 ? ok(JSON.parse(r.response)) : no();
          r.send(form(f));
        });
        X.files.push({
          ...obj,
          key,
          name: f.name,
          size: f.size,
          date: Date.now(),
        });
        await save();
      } catch {
        alert("Falha no envio de " + f.name + ". Verifique formato e tamanho.");
      }
    }
  }
  await save();
  go(2, s);
}
function files() {
  let q = $("#search")?.value.toLowerCase() || "",
    p = $("#path")?.selectedIndex || 0,
    fc = $("#fcat")?.selectedIndex || 0,
    fa = $("#fav2")?.selectedIndex || 0;
  $("section").innerHTML =
    X.files
      .map((f, i) => ({ ...f, i }))
      .filter(
        (f) =>
          scope(f) &&
          !!f.trash == (page == 11) &&
          (page != 7 || f.fav) &&
          (!p || f.path == folders(d)[p - 1]) &&
          (!fc || f.cat == matCats[fc - 1]) &&
          (!fa || f.av == matAvs[fa - 1]) &&
          [f.name, f.cat || "", f.av || "", ...(f.meta || [])].join(" ").toLowerCase().includes(q),
      )
      .sort(
        (a, b) =>
          [b.date - a.date, a.name.localeCompare(b.name), b.size - a.size][
            $("#sort")?.selectedIndex || 0
          ],
      )
      .map((f) =>
        box(
          `<h3>${esc(f.name)}</h3><p>${esc([names()[f.d], f.cat, f.av, f.path, ...(f.meta || []), f.url ? "Link externo" : Math.ceil(f.size / 1024) + " KB", day(f.date)].filter(Boolean).join(" · "))}</p>` +
            row(
              (f.trash
                ? ""
                : (ADMIN() ? B("Editar / mover", `upload(${f.i})`) : "") +
                  B(
                    f.fav ? "Desfavoritar" : "Favoritar",
                    `X.files[${f.i}].fav=!X.files[${f.i}].fav;save();files()`,
                    "star",
                  ) +
                  (/\.(pdf|png|webp|jpe?g|txt)$/.test(f.key)
                    ? B("Visualizar", `preview(${f.i})`)
                    : "")) +
                (f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">Abrir link</a>` : `<a href="/f/${esc(f.key)}" download="${esc(f.name)}">Baixar</a>`) +
                (ADMIN() ? B(
                  f.trash ? "Restaurar" : "Excluir",
                  `if(X.files[${f.i}].trash||confirm('Mover para a lixeira?')){X.files[${f.i}].trash=!X.files[${f.i}].trash;save();files()}`,
                ) : ""),
            ),
        ),
      )
      .join("") || box("Nenhum material encontrado.");
  icons();
}
function preview(i) {
  let f = X.files[i],
    pdf = /\.pdf$/i.test(f.key);
  modal(
    f.name,
    row(
      `<a class=primary href="/f/${esc(f.key)}" target="_blank" rel="noopener">Abrir arquivo</a>` +
        `<a href="/f/${esc(f.key)}" download="${esc(f.name)}">Baixar</a>`,
    ) +
      (pdf
        ? `<p class=muted>No celular, toque em “Abrir arquivo” para ler o PDF em tela cheia.</p>`
        : `<iframe src="/f/${esc(f.key)}"></iframe>`),
  );
}
function trash() {
  A.innerHTML += "<section></section>";
  files();
}
function favs() {
  trash();
  bank();
}
function notes() {
  A.innerHTML +=
    row(filterD() + (ADMIN() ? P("Nova anotação", "note()", "plus") : "")) +
    X.notes
      .map((n, i) =>
        scope(n)
          ? box(
              `<b>${esc(names()[n.d])}</b><pre>${esc(n.text)}</pre>` +
                (ADMIN()
                  ? B("Editar", `note(${i})`) +
                    B(
                      "Excluir",
                      `if(confirm('Excluir anotação?')){X.notes.splice(${i},1);save();go(9,d)}`,
                    )
                  : ""),
            )
          : "",
      )
      .join("");
}
function note(i = X.notes.length) {
  modal(
    "Anotação",
    subject("sub", X.notes[i]?.d ?? d) +
      T("nt", "Texto", X.notes[i]?.text) +
      P(
        "Salvar",
        `if(val('nt')){X.notes[${i}]={d:+val('sub'),text:val('nt')};save();go(9,d)}`,
      ),
  );
}
const levels = ["Fácil", "Média", "Difícil"],
  letters = "ABCDE",
  norm = (s) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
function parse(s) {
  s = s.replace(/\r/g, "");
  let [body, g = ""] = s.split(/^\s*GABARITO\s*:?\s*/im),
    keys = {};
  for (let m of g.matchAll(/(\d+)\s*[-.):]\s*([A-E])\b/gi)) keys[m[1]] = m[2];
  return body
    .trim()
    .split(/(?=^\s*\d+[.)]\s+)/m)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      let conflict = false,
        num = t.match(/^(\d+)[.)]\s+/),
        r = [t.replace(/^\d+[.)]\s+/, "")],
        last = 0;
      r[0] = "";
      for (let line of t.replace(/^\d+[.)]\s+/, "").split("\n")) {
        let m = line
          .trim()
          .match(/^(?:([A-E])\s*[.)-]|(RESPOSTA|COMENT[ÁA]RIO)\s*:)\s*(.*)/i);
        if (m) {
          last = m[1]
            ? letters.indexOf(m[1].toUpperCase()) + 1
            : /resp/i.test(m[2])
              ? 6
              : 7;
          if (r[last]) conflict = true;
          r[last] = m[3];
        } else r[last] = (r[last] + " " + line).trim();
      }
      let separate = keys[num?.[1]];
      r[6] =
        conflict ||
        (separate && r[6] && separate.toUpperCase() != r[6].toUpperCase())
          ? ""
          : r[6] || separate || "";
      return r;
    });
}
let rows = [];
function imports() {
  rows = [];
  A.innerHTML +=
    box(
      row(
        sel("sub", names(), Math.max(0, d), "if(rows.length)review(rows)") +
          F("topic", "", "", "text", 'placeholder="Assunto padrão"'),
      ) +
        `<br><a href="/modelo">Baixar modelo de importação</a> · <a href="/modelo.json">Baixar modelo JSON</a><p>XLSX, CSV, DOCX, TXT, PDF ou JSON — ou cole o JSON na caixa abaixo</p><label><input id=ocr type=checkbox> Forçar OCR em PDF</label><input id=source type=file accept=".xlsx,.csv,.docx,.txt,.pdf,.json" onchange="extractFile(this)"><p id=status></p>` +
        T("raw", "Importar questões em massa") +
        P("Conferir questões", "conferir()"),
    ) +
    box(
      `<h3>${I("sparkles")} Gerar questões com IA</h3><p class=muted>Usa a disciplina e o assunto padrão acima. As questões caem na prévia pra você revisar gabarito e comentário antes de importar.</p>` +
        row(
          sel("aiQty", ["5 questões", "10 questões", "20 questões", "30 questões"], 1) +
            sel("aiLevel", levels, 1) +
            P("Gerar com IA", "aiQuestions()", "sparkles"),
        ),
    ) +
    "<section></section>";
  $("#raw").placeholder =
    "1. Enunciado\nA) ...\nB) ...\nC) ...\nD) ...\nE) ... (opcional)\nRESPOSTA: B\nCOMENTÁRIO: ...";
  $("#raw").style.height = "230px";
}
function showExtracted(v) {
  let note = "Confira o conteúdo extraído antes de salvar.";
  if (v && !Array.isArray(v) && Array.isArray(v.questoes)) {
    // JSON: se a disciplina do arquivo existir aqui, já deixa selecionada
    if (v.disciplina) {
      let i = names().findIndex((n) => norm(n) == norm(v.disciplina));
      if (i >= 0) $("#sub").value = i;
      else
        note =
          'Disciplina "' +
          v.disciplina +
          '" do JSON não encontrada; confira a disciplina selecionada.';
    }
    review(v.questoes);
  } else {
    $("#raw").value = typeof v == "string" ? v : "";
    review(Array.isArray(v) ? v : parse(v));
  }
  $("#status").textContent = note;
}
async function extractFile(el) {
  if (!el.files.length) return;
  let b = form(el.files[0]);
  if ($("#ocr").checked) b.append("ocr", "1");
  $("#status").textContent = "Extraindo conteúdo…";
  try {
    showExtracted(await api("extract", b));
  } catch (e) {
    $("#status").textContent = e.message;
  }
}
async function conferir() {
  let s = val("raw");
  if (!/^\s*[[{]/.test(s)) return review(parse(s));
  // JSON colado na caixa: valida no servidor, igual ao arquivo .json
  $("#status").textContent = "Conferindo JSON…";
  try {
    showExtracted(
      await api(
        "extract",
        form(new File([s], "questoes.json", { type: "application/json" })),
      ),
    );
  } catch (e) {
    $("#status").textContent = e.message;
  }
}
function make(r, s) {
  // Colunas: enunciado, A-E (E opcional), gabarito, comentário, assunto,
  // dificuldade, disciplina, favorita, desativada, professor.
  let a = Array.from({ length: 14 }, (_, i) => String(r[i] || "").trim()),
    key = a[6].toUpperCase(),
    opts = a.slice(1, 6),
    // JSON exportado traz a disciplina de cada questão; se ela existir
    // aqui, vale ela, senão vale a disciplina selecionada na tela.
    own = a[10] ? names().findIndex((n) => norm(n) == norm(a[10])) : -1;
  if (!opts[4]) opts = opts.slice(0, 4);
  return {
    d: own >= 0 ? own : s,
    id: id(),
    text: a[0],
    opts,
    key: /^[A-E]$/.test(key) ? letters.indexOf(key) : -1,
    comment: a[7],
    topic: a[8] || $("#topic")?.value.trim() || "Geral",
    level:
      levels.find(
        (l) => l.localeCompare(a[9], "pt", { sensitivity: "base" }) === 0,
      ) ||
      a[9] ||
      "Média",
    fav: a[11] == "1",
    off: a[12] == "1",
    prof: a[13],
  };
}
function seenByDiscipline() {
  let seen = new Map();
  for (let q of X.q) {
    if (!seen.has(q.d)) seen.set(q.d, new Set());
    seen.get(q.d).add(norm(q.text));
  }
  return seen;
}
function check(q) {
  return !q.text || q.opts.slice(0, 4).some((x) => !x)
    ? "Incompleta"
    : q.key < 0 || q.key >= q.opts.length
      ? "Revisar gabarito"
      : "";
}
function review(data, offset = 0) {
  rows = data.filter((r) => r.some(Boolean));
  let s = +val("sub"),
    seen = seenByDiscipline(),
    count = 0;
  let html = rows
    .map((r, i) => {
      let q = make(r, s),
        k = norm(q.text),
        dup = seen.get(q.d)?.has(k),
        err = check(q) || (dup ? "Duplicada" : "");
      if (!err) {
        count++;
        if (!seen.has(q.d)) seen.set(q.d, new Set());
        seen.get(q.d).add(k);
      }
      if (i < offset || i >= offset + 25) return "";
      return `<details class=box><summary>${i + 1}. ${esc(q.text)} · ${esc(names()[q.d] || "")} · <b>${err || "Pronta"}</b></summary>${["Questão", "A", "B", "C", "D", "E (opcional)", "Gabarito (A–E)", "Comentário", "Assunto", "Dificuldade"].map((x, j) => F("r" + i + "_" + j, x, r[j], "text", `onchange="rows[${i}][${j}]=this.value"`)).join("")}</details>`;
    })
    .join("");
  $("section").innerHTML =
    `<h2>Prévia · ${count} de ${rows.length} prontas</h2><p>Abra cada questão para corrigir. Duplicadas e pendentes ficam de fora.</p>` +
    row(
      (offset ? B("Anteriores", "review(rows," + (offset - 25) + ")") : "") +
        (offset + 25 < rows.length
          ? B("Próximas", "review(rows," + (offset + 25) + ")")
          : "") +
        B("Revalidar", "review(rows)") +
        P("Importar prontas", "commit()") +
        B("Importar e fazer quiz", "commit(true)", "play"),
    ) +
    html;
  icons();
}
function commit(quiz = false) {
  let s = +val("sub"),
    seen = seenByDiscipline(),
    list = [],
    rest = [];
  for (let r of rows) {
    let q = make(r, s),
      k = norm(q.text);
    if (check(q) || seen.get(q.d)?.has(k)) rest.push(r);
    else {
      if (!seen.has(q.d)) seen.set(q.d, new Set());
      seen.get(q.d).add(k);
      list.push(q);
    }
  }
  if (!list.length) return review(rows);
  let disciplinas = [...new Set(list.map((q) => q.d))],
    destino =
      disciplinas.length == 1
        ? names()[disciplinas[0]]
        : disciplinas.length + " disciplinas";
  let aviso =
    "Importar " +
    list.length +
    " questões em " +
    destino +
    (quiz ? " e começar o quiz com elas" : "") +
    "?" +
    (quiz && rest.length
      ? " As " + rest.length + " pendentes/duplicadas não serão importadas."
      : "") +
    (quiz && X.run ? " O quiz pausado será substituído." : "");
  if (confirm(aviso)) {
    X.q.push(...list);
    save();
    msg(list.length + " questões importadas.");
    if (quiz) {
      page = 3;
      d = s;
      shell();
      begin(list, 0, 0, false);
    } else if (rest.length) review(rest);
    else go(4, s);
  }
}

let pg, selected;
function bank() {
  pg = 0;
  selected = new Set();
  A.innerHTML +=
    `<h2>Questões</h2>` +
    row(
      filterD() +
        (ADMIN() ? P("Nova questão", "editQ()", "plus") + B("Importar questões em massa", "go(5,d)") : "") +
        B("Exportar CSV", "exportQ()") +
        B("Exportar JSON", "exportJSON()") +
        (page == 6 ? P("Revisar erros", 'go(3,d);$("#mode").value=3') : ""),
    ) +
    box(
      row(
        `<input id=find placeholder="Pesquisar" oninput="pg=0;listing()"><label><input type=checkbox id=dup onchange="pg=0;listing()"> Repetidas</label>` +
          (ADMIN() ? B("Selecionar página", "mark()") : "") +
          (ADMIN() ? B("Transferir", "transfer()") : "") +
          (ADMIN() ? B("Excluir", "removeQ()") : ""),
      ),
    ) +
    "<div id=list></div>";
  listing();
}
function duplicates() {
  let counts = new Map();
  for (let q of X.q) {
    let k = norm(q.text);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return counts;
}
function filtered() {
  let term = norm(val("find")),
    only = $("#dup").checked,
    last = latest(),
    dups = duplicates();
  return X.q.filter(
    (q) =>
      scope(q) &&
      (page != 6 || last.get(q.id) === false) &&
      (page != 7 || q.fav) &&
      (!only || dups.get(norm(q.text)) > 1) &&
      norm([q.text, ...q.opts, q.topic, q.prof, q.comment].join(" ")).includes(
        term,
      ),
  );
}
function mark() {
  filtered()
    .slice(pg * 20, pg * 20 + 20)
    .forEach((q) => selected.add(q.id));
  listing();
}
function listing() {
  let arr = filtered();
  pg = Math.max(0, Math.min(pg, Math.ceil(arr.length / 20) - 1));
  $("#list").innerHTML =
    row(
      B("", "pg--;listing()", "chevron-left") +
        `${arr.length} questões · página ${pg + 1} · ${selected.size} selecionadas` +
        B("", "pg++;listing()", "chevron-right"),
    ) +
    arr
      .slice(pg * 20, pg * 20 + 20)
      .map((q) => {
        let i = X.q.indexOf(q);
        return box(
          `<label><input type=checkbox ${selected.has(q.id) ? "checked" : ""} onchange="choose(${i},this.checked)"> ${esc([names()[q.d], q.topic, q.level, q.prof, q.report ? "⚑ " + q.report : ""].filter(Boolean).join(" · "))}</label><pre>${esc(q.text)}</pre>` +
            row(
              (ADMIN() ? B("Editar", `editQ(${i})`) + B("Duplicar", `editQ(${i},true)`) + B(q.off ? "Ativar" : "Desativar", `flip(${i},'off')`) : "") +
                B(
                  q.fav ? "Desfavoritar" : "Favoritar",
                  `flip(${i},'fav')`,
                  "star",
                ) +
                (ADMIN() ? B("Excluir", `removeQ(${i})`) : ""),
            ),
        );
      })
      .join("");
  icons();
}
function choose(i, v) {
  selected[v ? "add" : "delete"](X.q[i].id);
  listing();
}
function flip(i, k) {
  X.q[i][k] = !X.q[i][k];
  save();
  listing();
}
function removeQ(i) {
  let ids = i == null ? selected : new Set([X.q[i].id]);
  if (!ids.size) return msg("Selecione questões.");
  if (confirm("Excluir " + ids.size + " questão(ões)?")) {
    X.q = X.q.filter((q) => !ids.has(q.id));
    selected.clear();
    save();
    listing();
  }
}
function transfer() {
  if (!selected.size) return msg("Selecione questões.");
  modal(
    "Transferir para",
    subject() +
      P(
        "Mover",
        `X.q.filter(q=>selected.has(q.id)).forEach(q=>q.d=+val('sub'));selected.clear();save();D.open&&D.close();listing()`,
      ),
  );
}
function exportQ() {
  let a = [
      [
        "Questão",
        ...letters,
        "Gabarito",
        "Comentário",
        "Assunto",
        "Dificuldade",
        "Disciplina",
        "Professor",
      ],
      ...filtered().map((q) => [
        q.text,
        ...q.opts,
        ...Array(5 - q.opts.length).fill(""),
        letters[q.key],
        q.comment,
        q.topic,
        q.level,
        names()[q.d],
        q.prof,
      ]),
    ],
    link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([
      "\ufeff" +
        a
          .map((r) =>
            r
              .map(
                (x) =>
                  '"' +
                  String(x || "")
                    .replace(/^[=+@-]/, "'$&")
                    .replaceAll('"', '""') +
                  '"',
              )
              .join(";"),
          )
          .join("\r\n"),
    ]),
  );
  link.download = "questoes.csv";
  link.click();
}
function exportJSON() {
  // Mesmo formato da importação: dá para reimportar o arquivo como está,
  // inclusive com várias disciplinas (cada questão leva a sua).
  let list = filtered(),
    data = {
      ...(d >= 0 ? { disciplina: names()[d] } : {}),
      questoes: list.map((q) => ({
        disciplina: names()[q.d],
        assunto: q.topic || "Geral",
        dificuldade: q.level || "Média",
        enunciado: q.text,
        alternativas: q.opts,
        correta: q.key,
        comentario: q.comment || "",
        ...(q.prof ? { professor: q.prof } : {}),
        ...(q.fav ? { favorita: true } : {}),
        ...(q.off ? { desativada: true } : {}),
      })),
    },
    slug = (d >= 0 ? names()[d] : "todas-as-disciplinas")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
    link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  link.download = "questoes-" + slug + ".json";
  link.click();
  msg(list.length + " questões exportadas em JSON.");
}
function editQ(i = -1, copy = false) {
  let q = X.q[i] || {};
  modal(
    "Questão",
    subject("sub", q.d ?? d) +
      F("topic", "Assunto", q.topic) +
      F("prof", "Professor", q.prof) +
      sel("level", levels, Math.max(0, levels.indexOf(q.level || "Média"))) +
      T("text", "Enunciado", q.text) +
      `<input id=pic type=file accept="image/jpeg,image/png">${q.pic ? "<label><input type=checkbox id=clear> Remover imagem atual</label>" : ""}` +
      [...letters].map((l, j) => F("alt" + j, j == 4 ? "E (opcional)" : l, q.opts?.[j])).join("") +
      sel("key", ["Selecione o gabarito", ...letters], (q.key ?? -1) + 1) +
      T("comment", "Comentário", q.comment) +
      (q.report ? F("report", "Erro reportado", q.report) : "") +
      row(
        [false, true]
          .map((v) =>
            P(
              v ? "Salvar e adicionar outra" : "Salvar",
              `saveQ(${i},${copy},${v})`,
            ),
          )
          .join(""),
      ),
  );
}
async function saveQ(i, copy, more) {
  let old = X.q[i] || {},
    q = make(
      [
        val("text"),
        ...[0, 1, 2, 3, 4].map((j) => val("alt" + j)),
        letters[+val("key") - 1],
        val("comment"),
        val("topic"),
        levels[val("level")],
      ],
      +val("sub"),
    );
  if (check(q)) return alert(check(q));
  q.prof = val("prof");
  q.fav = old.fav || false;
  q.off = old.off || false;
  q.report = $("#report")?.value;
  q.pic = $("#clear")?.checked ? null : old.pic;
  let f = $("#pic").files[0];
  if (f) {
    if (!/\.(png|jpe?g)$/i.test(f.name)) return alert("Use PNG ou JPEG.");
    try {
      q.pic = await api("upload", form(f));
    } catch (e) {
      return alert(e.message);
    }
  }
  if (i < 0 || copy) X.q.push(q);
  else Object.assign(old, q, { id: old.id });
  save();
  D.open&&D.close();
  listing();
  if (more) {
    editQ();
    $("#sub").value = q.d;
    $("#topic").value = q.topic;
    $("#prof").value = q.prof;
  }
}
const modes = [
    "Estudo",
    "Simulado",
    "Aleatório",
    "Revisão",
    "Favoritos",
    "Inéditas",
    "Cronometrado",
    "Geral",
    "Revisão espaçada",
  ],
  amount = [5, 10, 15, 20, 30, 50, 100, "Todas", "Personalizada"];
function dueQuestions() {
  // Intervalos de 1, 3, 7, 15 e 30 dias após o último erro,
  // avançando a cada acerto posterior.
  let intervals = [1, 3, 7, 15, 30],
    byQ = new Map();
  for (let a of answers()) {
    if (!byQ.has(a.id)) byQ.set(a.id, []);
    byQ.get(a.id).push(a);
  }
  let due = new Set();
  for (let [qid, list] of byQ) {
    let lastWrong = [...list].reverse().find((a) => !a.ok);
    if (!lastWrong) continue;
    let corrects = list.filter((a) => a.ok && a.date > lastWrong.date).length,
      wait = intervals[Math.min(corrects, intervals.length - 1)] * 864e5;
    if (Date.now() - lastWrong.date >= wait) due.add(qid);
  }
  return due;
}
function available() {
  let mode = +val("mode"),
    last = latest(),
    seen = new Set(),
    topicFilter = +val("topicF")
      ? $("#topicF").selectedOptions[0].text
      : null,
    levelFilter = levels[val("lev") - 1];
  return X.q.filter(
    (q) =>
      !q.off &&
      (mode == 7 || scope(q)) &&
      (!topicFilter || q.topic == topicFilter) &&
      (!levelFilter || q.level == levelFilter) &&
      (mode != 3 || last.get(q.id) === false) &&
      (mode != 4 || q.fav) &&
      (mode != 5 || !last.has(q.id)) &&
      (mode != 8 || dueQuestions().has(q.id)) &&
      !seen.has(norm(q.text)) &&
      seen.add(norm(q.text)),
  );
}
function countQuiz() {
  let n = available().length,
    a = +val("amount"),
    want = a == 7 ? n : a == 8 ? +val("num") || 0 : amount[a];
  $("#avail").textContent = n
    ? n +
      (n == 1 ? " questão disponível" : " questões disponíveis") +
      (want > n ? " · o quiz terá " + n : "")
    : "Nenhuma questão disponível com esses filtros.";
  $("#startBtn button").disabled = !n;
}
function setup() {
  let topics = [...new Set(X.q.filter(scope).map((q) => q.topic))];
  A.innerHTML +=
    (X.run ? box(P("Continuar quiz", "resume()")) : "") +
    box(
      "Disciplina" +
        filterD() +
        "Modo" +
        sel(
          "mode",
          modes,
          0,
          "$('#timefield').hidden=this.value!=6;countQuiz()",
        ) +
        "Quantidade" +
        sel(
          "amount",
          amount,
          1,
          "$('#custom').hidden=this.value!=8;countQuiz()",
        ) +
        `<div hidden id=custom>${F("num", "Quantidade", 10, "number", 'oninput="countQuiz()"')}</div><div hidden id=timefield>${F("minutes", "Minutos", 30, "number")}</div>` +
        "Assunto" +
        sel("topicF", ["Todos", ...topics], 0, "countQuiz()") +
        "Dificuldade" +
        sel("lev", ["Todas", ...levels], 0, "countQuiz()") +
        `<label><input type=checkbox id=shuffle> Embaralhar questões</label> <label><input type=checkbox id=alts> Embaralhar alternativas</label><p id=avail class=muted></p>` +
        `<span id=startBtn>${P("Começar quiz", "start()", "play")}</span>`,
    );
  countQuiz();
}
function mix(a) {
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function start() {
  let mode = +val("mode"),
    n = +val("amount"),
    limit = mode == 6 ? 60 * +val("minutes") : 0,
    list = available();
  if (mode == 2 || $("#shuffle").checked) mix(list);
  if ((n == 8 && !(+val("num") >= 1)) || (mode == 6 && !(limit > 0)))
    return msg("Informe um valor positivo.");
  list = list.slice(0, Math.min(120, n == 7 ? list.length : n == 8 ? +val("num") : amount[n]));
  if (!list.length) return msg("Nenhuma questão disponível com esses filtros.");
  if (X.run && !confirm("Substituir o quiz pausado?")) return;
  begin(list, mode, limit, $("#alts").checked);
}
function begin(list, mode, limit, shuffle) {
  X.run = {
    mode,
    limit,
    shuffle,
    pos: 0,
    time: 0,
    items: list.map((q) => ({
      q: structuredClone(q),
      order: shuffle
        ? mix(q.opts.map((_, i) => i))
        : q.opts.map((_, i) => i),
    })),
  };
  resume();
}
let since;
function elapsed() {
  return X.run.time + Math.floor((Date.now() - since) / 1000);
}
function pause() {
  if (timer) {
    clearInterval(timer);
    timer = null;
    if (X.run) {
      X.run.time = elapsed();
      save();
    }
  }
}
function resume() {
  if (timer) return;
  since = Date.now();
  save();
  quiz();
  timer = setInterval(() => {
    let r = X.run;
    if (!r) return;
    let t = elapsed();
    if (r.limit && t >= r.limit) return finish(true);
    $("#clock").textContent = clock(r.limit ? r.limit - t : t);
    if (t - r.time >= 15) {
      r.time = t;
      since = Date.now();
      save();
    }
  }, 500);
}
function quiz() {
  let r = X.run,
    a = r.items[r.pos],
    q = a.q,
    live = X.q.find((v) => v.id == q.id),
    show = r.mode === 0 && a.answer != null,
    v = pct(r.pos + 1, r.items.length);
  A.innerHTML = `<div class=quiz>${box(`<div class=line><b>${esc(names()[q.d])} · ${modes[r.mode]}</b><strong id=clock>${clock(r.limit ? r.limit - elapsed() : elapsed())}</strong>${B("Pausar", "go(3,d)", "pause")}</div><br>Questão ${r.pos + 1} de ${r.items.length} · ${v}%${bar(v)}<h2>${esc(q.text)}</h2>${q.pic ? `<img src="/f/${esc(q.pic)}">` : ""}${a.order.map((k, j) => B(letters[j] + "    " + q.opts[k], `pick(${j})`, "", "option " + (show && k == q.key ? "good" : k == (a.answer ?? a.pick) ? (show ? "bad" : "on") : ""))).join("")}${show ? box((q.key == a.answer ? "✓ Acertou!" : "✗ Resposta incorreta.") + " " + esc(q.comment)) : a.answer != null ? (r.mode == 1 ? "Resposta registrada — você pode trocar até finalizar." : "Resposta confirmada") : P("Confirmar resposta", "answer()")}${B(a.mark ? "★ Marcada pra revisão" : "Marcar pra revisão", "markQ()", "flag")}<br><br>${row(B("Anterior", "move(-1)") + B("Pular", "skip()") + B("Próxima", "move(1)") + B("Finalizar", "finish()"))}`)}${row(
    (live
      ? B(live.fav ? "Desfavoritar" : "Favoritar", "flag(false)", "star") +
        B("Reportar erro", "flag(true)", "flag")
      : "") +
      sel(
        "jump",
        r.items.map((x, i) => i + 1 + (x.answer != null ? " ✓" : " ○") + (x.mark ? " ★" : "")),
        r.pos,
        "X.run.pos=+this.value;save();quiz()",
      ),
  )}</div>`;
  icons();
}
function flag(report) {
  let q = X.run.items[X.run.pos].q,
    x = X.q.find((a) => a.id == q.id);
  if (report)
    x.report =
      prompt("Descreva o erro para revisão no banco de questões.") || x.report;
  else x.fav = !x.fav;
  save();
  quiz();
}
function move(n) {
  let r = X.run;
  r.pos = Math.max(0, Math.min(r.items.length - 1, r.pos + n));
  save();
  quiz();
}
function skip() {
  let r = X.run;
  r.pos = (r.pos + 1) % r.items.length;
  save();
  quiz();
}
function pick(j) {
  let a = X.run.items[X.run.pos];
  if ((a.answer == null || X.run.mode == 1) && j < a.order.length) {
    a.pick = a.order[j];
    if (X.run.mode == 1 && a.answer != null) a.answer = a.pick;
    save();
    quiz();
  }
}
function markQ() {
  let a = X.run.items[X.run.pos];
  a.mark = !a.mark;
  save(); quiz();
}
function answer() {
  let a = X.run.items[X.run.pos];
  if (a.pick == null) return msg("Escolha uma resposta.");
  a.answer = a.pick;
  save();
  quiz();
}
document.onkeydown = (e) => {
  if (timer && !e.ctrlKey && !e.metaKey && /^[abcde]$/i.test(e.key))
    pick(letters.indexOf(e.key.toUpperCase()));
};
function finish(auto = false) {
  if (
    !auto &&
    !confirm("Encerrar agora? Questões sem confirmação ficarão em branco.")
  )
    return;
  pause();
  let r = X.run;
  r.date = Date.now();
  r.uid = ME.uid || 0;
  r.uname = ME.name;
  X.history.push(r);
  X.run = null;
  save();
  result(X.history.length - 1);
}
function summary(items) {
  let total = items.filter((a) => a.answer != null).length,
    ok = items.filter((a) => a.answer === a.q.key).length;
  return { total, ok, bad: total - ok, v: pct(ok, total) };
}
function result(i) {
  let r = X.history[i],
    { total, ok, bad, v } = summary(r.items);
  A.innerHTML =
    `<h1>Resultado do quiz</h1>${box(`<h2>${v}% de aproveitamento · Nota ${((10 * ok) / r.items.length).toFixed(1).replace(".", ",")}</h2>${total ? `<div class=bar style="background:#e86173;--c:#0caa80"><i style="width:${v}%"></i></div>` : ""}${total} respondidas · ${ok} acertos · ${bad} erros · ${r.items.length - total} em branco · tempo ${clock(r.time)}`)}${topicResult(r)}${row(B("Refazer quiz", `redo(${i},false)`) + (bad ? B("Refazer somente os erros", `redo(${i},true)`) : "") + P("Novo quiz", "go(3,d)") + B("Voltar à disciplina", `go(12,${r.items[0].q.d})`) + B("Salvar PDF", "window.print()"))}<br><h2>Gabarito e revisão</h2>` +
    r.items
      .map(({ q, order, answer }, j) =>
        box(
          `<b>${j + 1}. ${esc(q.text)}</b>` +
            order
              .map(
                (k, l) =>
                  `<div class="${k == q.key ? "good" : k == answer ? "bad" : ""}">${letters[l]}) ${esc(q.opts[k])} ${k == answer ? "· Sua resposta" : ""} ${k == q.key ? "· Gabarito" : ""}</div>`,
              )
              .join("") +
            esc(q.comment),
        ),
      )
      .join("");
  icons();
  scrollTo(0, 0);
}
function topicResult(r) {
  const by = {};
  r.items.forEach((a) => {
    const k = a.q.topic || "Geral";
    by[k] = by[k] || { n: 0, ok: 0 };
    if (a.answer != null) { by[k].n++; by[k].ok += a.answer === a.q.key; }
  });
  const rows = Object.entries(by).filter(([, v]) => v.n).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n);
  if (!rows.length) return "";
  const weak = rows.filter(([, v]) => v.ok < v.n).map(([k]) => k);
  return box(`<h3>Desempenho por assunto</h3>` +
    rows.map(([k, v]) => `<div class=line><span>${esc(k)}</span><b>${pct(v.ok, v.n)}% (${v.ok} de ${v.n})</b></div>${bar(pct(v.ok, v.n))}`).join("") +
    (weak.length ? `<p class=muted>Pontos que precisam de revisão: <b>${esc(weak.join(", "))}</b></p>` : `<p class=muted>Nenhum ponto fraco neste simulado. Bom trabalho!</p>`));
}
function redo(i, wrong) {
  let r = X.history[i];
  if (!X.run || confirm("Substituir quiz pausado?"))
    begin(
      r.items
        .filter((a) => !wrong || (a.answer != null && a.answer != a.q.key))
        .map((a) => a.q),
      r.mode,
      r.limit,
      r.shuffle,
    );
}

function evolutionChart(a) {
  let days = [];
  for (let i = 13; i >= 0; i--) {
    let t = new Date(Date.now() - i * 864e5),
      list = a.filter((x) => day(x.date) == day(t)),
      ok = list.filter((x) => x.ok).length;
    days.push({ label: t.getDate(), total: list.length, pct: pct(ok, list.length) });
  }
  return box(
    "<h3>Evolução · últimos 14 dias</h3>" +
      `<div class=chart>${days
        .map(
          (d) =>
            `<div class=chart-col title="${d.total} respondidas · ${d.pct}% de acertos"><span>${d.total ? d.pct + "%" : ""}</span><i style="height:${Math.max(d.pct, d.total ? 6 : 2)}%"></i><small>${d.label}</small></div>`,
        )
        .join("")}</div><p class=muted>Altura = % de acertos no dia. Passe o dedo/mouse pra ver o total.</p>`,
  );
}
function stats() {
  let a = answers().filter(scope),
    ok = a.filter((x) => x.ok).length,
    h = X.history
      .map((r, i) => ({ ...r, i, subset: r.items.filter((x) => scope(x.q)) }))
      .filter((r) => r.subset.length),
    days = new Set(a.map((x) => day(x.date))),
    streak = 0,
    t = new Date();
  if (!days.has(day(t))) t.setDate(t.getDate() - 1);
  while (days.has(day(t))) {
    streak++;
    t.setDate(t.getDate() - 1);
  }
  function chart(title, fn, list = a, errors = false) {
    let m = new Map();
    for (let x of list) {
      let k = fn(x);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(x);
    }
    return box(
      "<h3>" +
        title +
        "</h3>" +
        ([...m]
          .sort((a, b) => (errors ? b[1].length - a[1].length : 0))
          .slice(0, errors ? 10 : undefined)
          .map(([k, v]) => {
            let n = v.filter((x) => x.ok).length,
              p = pct(n, v.length);
            return `<details><summary>${esc(k)} · ${errors ? v.length + " erros" : p + "% (" + n + "/" + v.length + ")"}</summary>${v
              .slice(-10)
              .map(
                (x) =>
                  `<p>${day(x.date)} · ${x.ok ? "Acerto" : "Erro"} · ${esc(x.text)}</p>`,
              )
              .join(
                "",
              )}</details>${bar(errors ? pct(v.length, list.length) : p)}`;
          })
          .join("") || "Sem registros."),
    );
  }
  let errors = a.filter((x) => !x.ok);
  A.innerHTML +=
    filterD() +
    box(
      `<h2>${pct(ok, a.length)}% de aproveitamento</h2>${X.q.filter(scope).length} cadastradas · ${a.length} respondidas · ${ok} acertos · ${a.length - ok} erros<p>${streak} dias em sequência · Tempo em quizzes com esta seleção (min:seg) ${clock(h.reduce((n, r) => n + r.time, 0))}</p>Meta de hoje · ${a.filter((x) => day(x.date) == day(Date.now())).length} / ${X.goal}`,
    ) +
    evolutionChart(a) +
    chart("Por disciplina", (x) => names()[x.d]) +
    chart("Por assunto", (x) => x.topic) +
    chart("Evolução semanal", (x) => {
      let t = new Date(x.date);
      t.setDate(t.getDate() - ((t.getDay() + 6) % 7));
      return "Semana de " + day(t);
    }) +
    chart("Evolução mensal", (x) => day(x.date).slice(0, 7)) +
    chart("Questões mais erradas", (x) => x.text, errors, true) +
    chart("Assuntos para revisar", (x) => x.topic, errors, true) +
    box(
      "<h3>Histórico de quizzes</h3>" +
        h
          .reverse()
          .map((r) =>
            B(
              new Date(r.date).toLocaleString("pt-BR") +
                " · " +
                modes[r.mode] +
                " · " +
                summary(r.subset).v +
                "%",
              `result(${r.i})`,
            ),
          )
          .join(""),
    );
}
function settings() {
  A.innerHTML +=
    box(
      `<label>Minha meta de hoje · <b id=goalLabel>${Math.min(30, X.goal || 0)}</b> questões (0 a 30)<input id=goal type=range min=0 max=30 step=1 value="${Math.min(30, X.goal || 0)}" oninput="$('#goalLabel').textContent=this.value"></label>` +
        row(
          P(
            "Salvar meta",
            `X.goal=Math.max(0,Math.min(30,Math.round(+val('goal'))));save();msg('Meta salva: '+X.goal+' questões por dia.')`,
          ) + B("Alternar tema", "toggle()", "moon"),
        ),
    ) +
    (ADMIN()
      ? box(
          `<h2>Backup completo</h2><a href="/backup">Baixar backup ZIP</a><p>Guarde uma cópia antes de restaurar. A restauração substitui os dados atuais.</p><input type=file id=zip accept=".zip">` +
            B("Restaurar backup", "restore()"),
        )
      : "");
}
async function restore() {
  let f = $("#zip").files[0];
  if (f && confirm("Substituir os dados atuais?"))
    try {
      X = await api("restore", form(f));
      await save();
      go(0);
    } catch (e) {
      msg(e.message);
    }
}
const statusLabel = {
  pending: "Pendente",
  approved: "Liberado",
  rejected: "Recusado",
  disabled: "Desativado",
};
async function usersPage() {
  A.innerHTML += `<div class=line><h2>Usuários</h2>${P("Novo usuário", "userForm()", "plus")}</div><p class=muted>Quem se cadastra fica pendente até você liberar. Usuário liberado estuda pelo seu conteúdo, mas só você edita.</p><div id=users><p class=muted>Carregando…</p></div>`;
  try {
    USERS = await api("admin/users");
    renderUsers();
  } catch (e) {
    msg(e.message);
  }
}
function renderUsers() {
  let pend = USERS.filter((u) => u.status == "pending").length;
  $("#users").innerHTML =
    (pend ? box(`<b>${pend} cadastro(s) aguardando liberação.</b>`) : "") +
    (USERS.map(
      (u) =>
        box(
          `<div class=line><b>${esc(u.name)}</b><span class="status ${u.status}">${statusLabel[u.status]}</span></div>` +
            `<p>${esc(u.email)} · ${esc(u.phone)}<br><small>Cadastro em ${new Date(u.created_at * 1000).toLocaleDateString("pt-BR")}</small></p>` +
            row(
              (u.status != "approved"
                ? P("Liberar", `setUserStatus(${u.id},'approved')`, "check")
                : B("Desativar", `setUserStatus(${u.id},'disabled')`)) +
                (u.status == "pending"
                  ? B("Recusar", `setUserStatus(${u.id},'rejected')`)
                  : "") +
                B("Editar", `userForm(${u.id})`, "pencil") +
                B("Excluir", `deleteUser(${u.id})`, "trash-2"),
            ),
        ),
    ).join("") || box("Nenhum usuário cadastrado ainda."));
  icons();
}
async function setUserStatus(id, status) {
  let u = USERS.find((x) => x.id == id);
  try {
    await api("admin/users/" + id, { ...u, status, pw: "" });
    msg(status == "approved" ? "Usuário liberado." : "Situação atualizada.");
    go(14);
  } catch (e) {
    msg(e.message);
  }
}
async function deleteUser(id) {
  let u = USERS.find((x) => x.id == id);
  if (!confirm(`Excluir o cadastro de ${u.name}?`)) return;
  try {
    await api(`admin/users/${id}/delete`, {});
    msg("Usuário excluído.");
    go(14);
  } catch (e) {
    msg(e.message);
  }
}
function userForm(id) {
  let u = USERS.find((x) => x.id == id) || {
    name: "",
    email: "",
    phone: "",
    status: "approved",
  };
  modal(
    id ? "Editar usuário" : "Novo usuário",
    F("un", "Nome completo", u.name) +
      F("ue", "E-mail", u.email, "email") +
      F("up", "Telefone (com DDD)", u.phone, "tel") +
      `<label>Situação<select id=us>${Object.entries(statusLabel)
        .map(
          ([k, v]) =>
            `<option value="${k}" ${u.status == k ? "selected" : ""}>${v}</option>`,
        )
        .join("")}</select></label>` +
      F(
        "uw",
        id ? "Nova senha (deixe em branco pra manter)" : "Senha do usuário",
        "",
        "password",
      ) +
      P("Salvar", `saveUser(${id || 0})`),
  );
}
async function saveUser(id) {
  let data = {
    name: val("un"),
    email: val("ue"),
    phone: val("up"),
    status: val("us"),
    pw: val("uw"),
  };
  try {
    await api(id ? "admin/users/" + id : "admin/users", data);
    D.open&&D.close();
    msg("Usuário salvo.");
    go(14);
  } catch (e) {
    msg(e.message);
  }
}

async function rankingPage(period = "all") {
  A.innerHTML += `<div class=line><h2>Ranking de acertos</h2></div><div class=row>${[["all", "Geral"], ["month", "Últimos 30 dias"], ["week", "Últimos 7 dias"]].map(([k, t]) => B(t, `go(15);rankingPage('${k}')`, "", period == k ? "on" : "")).join("")}</div><p class=muted>Quem mais acertou questões nos quizzes. A evolução compara o aproveitamento dos últimos 7 dias com os 7 dias anteriores.</p><div id=ranking><p class=muted>Carregando…</p></div>`;
  try {
    let list = await api("ranking?period=" + period);
    let medals = ["🥇", "🥈", "🥉"];
    $("#ranking").innerHTML =
      list
        .map((u, i) => {
          let mine = (ME.uid || 0) == u.uid;
          let evo =
            u.evolution == null
              ? `<span class=muted>evolução —</span>`
              : u.evolution >= 0
                ? `<span class=evo-up>▲ +${u.evolution} p.p.</span>`
                : `<span class=evo-down>▼ ${u.evolution} p.p.</span>`;
          return box(
            `<div class=line><b>${medals[i] || i + 1 + "º"} ${esc(u.name)}${mine ? " (você)" : ""}</b><b>${u.pct}% de acertos</b></div>` +
              bar(u.pct) +
              `<div class=row><span>✅ ${u.ok} acertos</span><span>❌ ${u.bad} erros</span><span class=muted>${u.total} respondidas</span>${evo}</div>`,
          );
        })
        .join("") || box("Ninguém respondeu questões ainda.");
    icons();
  } catch (e) {
    msg(e.message);
  }
}

function searchPage(term = "") {
  if (page != 16) NAV.push([page, d]);
  page = 16;
  shell();
  let q = norm(term || "");
  if (!q) {
    A.innerHTML = box("<h2>Busca</h2><p>Digite uma palavra-chave no campo de busca, no topo da página.</p>");
    return;
  }
  let qs = X.q.filter((x) => norm([x.text, x.topic, x.comment, ...x.opts].join(" ")).includes(q)),
    fs = X.files.filter((f) => !f.trash && norm(f.name + " " + (f.meta || []).join(" ")).includes(q)),
    ns = X.notes.filter((n) => norm(n.text).includes(q));
  A.innerHTML =
    `<h1>Resultados para “${esc(term)}”</h1>` +
    box(`<h3>Questões (${qs.length})</h3>` + (qs.slice(0, 30).map((x) =>
      `<p><b>${esc(names()[x.d])}</b> · ${esc(x.topic || "")}<br>${esc(x.text)}</p>`).join("") || "<p class=muted>Nenhuma questão encontrada.</p>")) +
    box(`<h3>Materiais (${fs.length})</h3>` + (fs.map((f) =>
      `<p><b>${esc(names()[f.d])}</b> · <a href="/f/${esc(f.key)}" download="${esc(f.name)}">${esc(f.name)}</a></p>`).join("") || "<p class=muted>Nenhum material encontrado.</p>")) +
    box(`<h3>Anotações (${ns.length})</h3>` + (ns.map((n) =>
      `<p><b>${esc(names()[n.d])}</b></p><pre>${esc(n.text)}</pre>`).join("") || "<p class=muted>Nenhuma anotação encontrada.</p>"));
  icons();
}

function profilePage() {
  let a = answers(),
    ok = a.filter((x) => x.ok).length,
    total = a.length,
    today = a.filter((x) => day(x.date) == day(Date.now())).length,
    days = new Set(a.map((x) => day(x.date))),
    streak = 0;
  for (let t = Date.now(); days.has(day(t)) || (!streak && days.has(day(t - 864e5))); t -= 864e5)
    if (days.has(day(t))) streak++;
  let level = ok >= 500 ? "Mestre" : ok >= 250 ? "Avançado" : ok >= 100 ? "Intermediário" : ok >= 30 ? "Em evolução" : "Iniciante";
  let medals = [
    ["🎯", "Meta batida hoje", X.goal > 0 && today >= X.goal],
    ["🔥", "3 dias seguidos", streak >= 3],
    ["🏆", "7 dias seguidos", streak >= 7],
    ["💯", "100 acertos", ok >= 100],
    ["⭐", "80% de aproveitamento", total >= 20 && pct(ok, total) >= 80],
    ["📚", "200 respondidas", total >= 200],
  ];
  A.innerHTML +=
    box(
      `<h2>${esc(ME.name)}${ADMIN() ? " · administrador" : ""}</h2>` +
        `<p class=muted>${esc(ME.email || "")}</p>` +
        `<div class=row><span><b>Nível:</b> ${level}</span><span>✅ ${ok} acertos</span><span>❌ ${total - ok} erros</span><span>${pct(ok, total)}% de aproveitamento</span><span>🔥 ${streak} dia(s) seguidos</span></div>` +
        `<p>Meta de hoje · ${today} de ${X.goal} questões</p>${bar(X.goal > 0 ? Math.min(100, pct(today, X.goal)) : 100)}`,
    ) +
    box(
      "<h3>Medalhas</h3><div class=grid>" +
        medals
          .map(
            ([icon, name, got]) =>
              `<div class="box medal ${got ? "" : "locked"}"><span>${icon}</span><b>${name}</b><small>${got ? "Conquistada" : "Ainda não"}</small></div>`,
          )
          .join("") +
        "</div>",
    );
  icons();
}

async function aiQuestions() {
  $("#status").textContent = "Gerando questões com IA… pode levar alguns segundos.";
  try {
    let v = await api("admin/ai-questions", {
      disciplina: names()[+val("sub")],
      assunto: val("topic"),
      quantidade: [5, 10, 20, 30][+val("aiQty")],
      dificuldade: levels[+val("aiLevel")],
    });
    showExtracted(v);
    $("#status").textContent =
      "Questões geradas pela IA: revise gabarito e comentário antes de importar.";
  } catch (e) {
    $("#status").textContent = e.message;
    msg(e.message);
  }
}

boot();
