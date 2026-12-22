import { store, cloud, put, sync, start, signIn, signUp, signOut } from "./store.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => crypto.randomUUID();
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Tareekh ---------- */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Itwaar", "Peer", "Mangal", "Budh", "Jumeraat", "Juma", "Hafta"];
const DAY_SHORT = ["Itw", "Peer", "Mgl", "Budh", "Jmrt", "Juma", "Hafta"];
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d || 1); };
const today = () => iso(new Date());
const thisMonth = () => today().slice(0, 7);
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const addMonths = (m, n) => { const d = parse(m); d.setMonth(d.getMonth() + n); return iso(d).slice(0, 7); };
const monday = (s) => addDays(s, -((parse(s).getDay() + 6) % 7));
const monthName = (m) => `${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
const short = (s) => `${parse(s).getDate()} ${MONTHS[parse(s).getMonth()].slice(0, 3)}`;
const dayName = (s) => s === today() ? "Aaj" : s === addDays(today(), -1) ? "Kal" : `${DAYS[parse(s).getDay()]}, ${short(s)}`;

/* ---------- Hisaab ---------- */
const round = (n) => Math.round(n * 100) / 100;
const sum = (list, f = (x) => x.amount) => round(list.reduce((a, x) => a + f(x), 0));
const live = (t) => Object.values(store.data[t]).filter((x) => !x.deleted);
const monthRow = (m) => store.data.months[m];
const boxesOf = (m) => live("boxes").filter((b) => b.month === m).sort((a, b) => a.sort - b.sort);
const between = (a, b) => live("expenses").filter((e) => e.spent_on >= a && e.spent_on <= b);
const expensesOf = (m) => between(`${m}-01`, `${m}-31`);
const liveBox = (id) => { const b = id && store.data.boxes[id]; return b && !b.deleted ? b : null; };
const lastSetup = (before) => Object.keys(store.data.months).filter((m) => m < before).sort().pop();
const currency = () => (monthRow(state.month) || monthRow(lastSetup("9999-99")))?.currency || "Rs";
const money = (n) => {
  const c = currency(), s = Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
  return `${n < 0 ? "-" : ""}${c}${c.length > 1 ? " " : ""}${s}`;
};
const compact = (n) => n >= 1e5 ? `${round(n / 1e5).toFixed(1).replace(".0", "")} lakh` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(".0", "")}k` : String(Math.round(n));
const amountOf = (v) => { const n = Number(String(v).replace(/[,\s]/g, "")); return Number.isFinite(n) && n >= 0 && n < 1e11 ? round(n) : NaN; };

function summary(m) {
  const boxes = boxesOf(m), list = expensesOf(m), salary = monthRow(m)?.salary || 0;
  const by = new Map(boxes.map((b) => [b.id, 0]));
  let loose = 0;
  for (const e of list) by.has(e.box_id) ? by.set(e.box_id, round(by.get(e.box_id) + e.amount)) : (loose = round(loose + e.amount));
  const spent = sum(list), over = m < thisMonth();
  // Chalte mahine mein dabbon ka paisa alag rakha hai. Mahina khatam to jo bacha, sab bachat.
  const held = round(boxes.reduce((a, b) => a + Math.max(b.amount, by.get(b.id)), 0) + loose);
  return { boxes, by, loose, salary, spent, left: round(salary - spent), saved: round(salary - (over ? spent : held)), over };
}

/* ---------- Icons, naam se khud chun liye jate hain ---------- */
const ICONS = [
  [/kiray|rent|ghar|house|room/i, "M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6"],
  [/bijli|electric|light|power/i, "M13 3L5 14h6l-1 7 8-11h-6z"],
  [/paani|pani|water/i, "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"],
  [/petrol|fuel|diesel/i, "M5 20V6a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v14M4 20h11M5 11h9M14 13h2a1 1 0 0 1 1 1v3a1.500 1.500 0 0 0 3 0V9l-3-3"],
  [/maint|repair|marammat|service|mechanic/i, "M14.500 6a4 4 0 0 1 5-1l-2.500 2.500 1.500 1.500L21 6.500a4 4 0 0 1-5.500 5L8 19a2 2 0 0 1-3-3l7.500-7.500a4 4 0 0 1 2-2.500z"],
  [/khan|food|grocer|rashan|sabzi/i, "M4 11h16a8 8 0 0 1-16 0zM9 7c0-1.500 1.500-1.500 1.500-3M14 7c0-1.500 1.500-1.500 1.500-3"],
  [/phone|mobile|net|wifi|package|load/i, "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2"],
  [/fee|school|study|book|uni/i, "M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14"],
  [/dawa|medic|doctor|health/i, "M12 5v14M5 12h14M4 4h16v16H4z"],
  [/gas/i, "M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.500 1 2 2 2 0-3 0-5 1-8z"],
];
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${(ICONS.find(([r]) => r.test(name)) || [0, "M5 9h14v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM4 5h16v4H4zM10 13h4"])[1]}"/></svg>`;
const CLOSE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
const ARROW = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}"/></svg>`;

/* ---------- Screen ---------- */
const state = { tab: "home", month: thisMonth(), mode: "week", week: monday(today()) };
let jar = null, shownNumber = 0, counter = 0;

function countTo(el, to) {
  cancelAnimationFrame(counter);
  const from = shownNumber, t0 = performance.now();
  shownNumber = to;
  if (calm || from === to) { el.textContent = money(to); return; }
  const step = (now) => {
    const t = Math.min(1, (now - t0) / 900), k = 1 - (1 - t) ** 3;
    el.textContent = money(t === 1 ? to : Math.round(from + (to - from) * k));
    if (t < 1) counter = requestAnimationFrame(step);
  };
  el.textContent = money(from);
  counter = requestAnimationFrame(step);
}

const tone = (spent, amount) => spent > amount ? "var(--anar)" : spent === amount && amount ? "var(--paper)" : spent >= amount * .8 && amount ? "var(--brass)" : "var(--mint)";
const leftText = (spent, amount) => spent > amount ? `${money(round(spent - amount))} zyada` : spent === amount && amount ? "Poora ho gaya" : `${money(round(amount - spent))} baaki`;

function renderHome() {
  const s = summary(state.month), ready = !!monthRow(state.month);
  jar?.fill(s.salary ? s.saved / s.salary * 1.7 : 0);
  if (!ready) {
    const from = lastSetup(state.month);
    $("#hero").innerHTML = "";
    shownNumber = 0;
    $("#boxes").innerHTML = `<div class="empty"><h2>${monthName(state.month)} abhi khaali hai</h2>
      <p>${from ? `Salary aur dabbe ${monthName(from)} se aa jayenge. Jo badalna ho badal lein.` : "Salary likhein aur usay dabbon mein baantein: kiraya, bijli, petrol, khana."}</p>
      <button class="main-btn" data-act="setup">${from ? "Mahina shuru karein" : "Salary likhein"}</button></div>`;
    return;
  }
  $("#hero").innerHTML = `<strong class="${s.saved < 0 ? "bad" : ""}" aria-label="${money(s.saved)}"></strong>
    <p>${s.saved < 0 ? "Salary se zyada nikal gaya" : s.over ? "is mahine ki bachat" : "bachat, dabbon ka paisa alag rakh kar"}</p>
    <div class="sums"><div><b>${money(s.salary)}</b>salary</div><div><b>${money(s.spent)}</b>kharch</div><div><b>${money(s.left)}</b>haath mein</div></div>`;
  countTo($("#hero strong"), s.saved);

  const C = 2 * Math.PI * 42, old = new Map([...document.querySelectorAll(".box")].map((b) => [b.dataset.id, $(".dial circle:last-child", b).style.strokeDashoffset]));
  $("#boxes").innerHTML = `<div class="row-head"><h2>Dabbe</h2><button class="text-btn" data-act="setup">Salary aur dabbe badlein</button></div>
    ${s.boxes.length ? "" : `<div class="empty"><p>Abhi koi dabba nahi. "Salary aur dabbe badlein" se banayein.</p></div>`}
    <div class="grid">${s.boxes.map((b) => {
      const spent = s.by.get(b.id), f = b.amount ? Math.min(1, spent / b.amount) : spent ? 1 : 0;
      return `<button class="box" data-act="add" data-id="${esc(b.id)}" style="--c:${tone(spent, b.amount)}" aria-label="${esc(b.name)}: ${leftText(spent, b.amount)}. Kharcha likhein">
        <div class="ring"><svg class="dial" viewBox="0 0 100 100"><circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="42" stroke-dasharray="${C}" data-to="${C * (1 - f)}" style="stroke-dashoffset:${old.get(b.id) || C}${f ? "" : ";stroke-linecap:butt"}"/></svg>${icon(b.name)}</div>
        <b>${esc(b.name)}</b><span class="left">${leftText(spent, b.amount)}</span><small>${money(spent)} / ${b.amount.toLocaleString("en-US")}</small></button>`;
    }).join("")}</div>
    ${s.loose ? `<p class="muted" style="margin-top:14px">${money(s.loose)} bina dabbe ke kharch hua.</p>` : ""}`;
  $("#boxes").offsetWidth; // pehle purani jagah draw ho, phir ring wahan se chale
  document.querySelectorAll(".dial circle:last-child").forEach((c) => (c.style.strokeDashoffset = c.dataset.to));
}

function renderList() {
  const list = expensesOf(state.month).sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.created - a.created);
  if (!list.length) {
    $("#list").innerHTML = `<div class="empty"><h2>${monthName(state.month)} mein koi kharcha nahi</h2><p>Neeche wale plus se pehla kharcha likhein.</p></div>`;
    return;
  }
  const days = Map.groupBy ? Map.groupBy(list, (e) => e.spent_on) : list.reduce((m, e) => m.set(e.spent_on, [...(m.get(e.spent_on) || []), e]), new Map());
  $("#list").innerHTML = [...days].map(([d, items]) => `<div class="day"><span>${dayName(d)}</span><span>${money(sum(items))}</span></div>
    ${items.map((e) => { const name = liveBox(e.box_id)?.name || "Bina dabbe ke"; return `<div class="item"><div class="under" aria-hidden="true">Hatayein</div>
      <button data-act="edit" data-id="${esc(e.id)}">${icon(name)}<span>${esc(e.note || name)}${e.note ? `<small>${esc(name)}</small>` : ""}</span><b>${money(e.amount)}</b></button></div>`; }).join("")}`).join("");
}

function breakdown(list) {
  const by = new Map();
  for (const e of list) { const n = liveBox(e.box_id)?.name || "Bina dabbe ke"; by.set(n, round((by.get(n) || 0) + e.amount)); }
  const rows = [...by].sort((a, b) => b[1] - a[1]), total = sum(list);
  return rows.length ? `<h2>Paisa kahan gaya</h2><div class="lines">${rows.map(([n, v]) => `<div><p><span>${esc(n)}</span><b>${money(v)} <span class="muted">${Math.round(v / total * 100)}%</span></b></p>
    <div class="meter"><i style="width:${v / total * 100}%"></i></div></div>`).join("")}</div>` : "";
}
const bars = (cols) => {
  const max = Math.max(...cols.map((c) => c.value), 1);
  return `<div class="bars">${cols.map((c) => `<div>${c.value ? compact(c.value) : ""}<i style="height:${c.value / max * 82}%"></i><em>${c.label}</em></div>`).join("")}</div>`;
};
const versus = (now, before, what) => !before ? "" : now === before ? `${what} jitna hi` : `${what} se ${money(round(Math.abs(now - before)))} ${now > before ? "zyada" : "kam"}`;

function renderReport() {
  const head = `<div class="switch"><button data-mode="week" aria-pressed="${state.mode === "week"}">Hafta</button><button data-mode="month" aria-pressed="${state.mode === "month"}">Mahina</button></div>`;
  if (state.mode === "week") {
    const a = state.week, b = addDays(a, 6), list = between(a, b), total = sum(list), before = sum(between(addDays(a, -7), addDays(a, -1)));
    $("#report").innerHTML = `${head}<div class="week-nav"><button class="icon-btn" data-week="-7" aria-label="Pichla hafta">${ARROW(-1)}</button><b>${short(a)} se ${short(b)}</b>
      <button class="icon-btn" data-week="7" aria-label="Agla hafta" ${addDays(a, 7) > today() ? "disabled" : ""}>${ARROW(1)}</button></div>
      <p class="total">${money(total)}</p><p class="muted">${versus(total, before, "Pichle hafte") || "is hafte kharch"}</p>
      ${bars(Array.from({ length: 7 }, (_, i) => { const d = addDays(a, i); return { value: sum(list.filter((e) => e.spent_on === d)), label: DAY_SHORT[parse(d).getDay()] }; }))}
      ${breakdown(list)}`;
    return;
  }
  const m = state.month, s = summary(m), list = expensesOf(m), before = sum(expensesOf(addMonths(m, -1)));
  const end = iso(new Date(+m.slice(0, 4), +m.slice(5), 0)), weeks = [];
  for (let w = `${m}-01`; w <= end;) { const last = addDays(monday(w), 6), to = last < end ? last : end; weeks.push({ value: sum(list.filter((e) => e.spent_on >= w && e.spent_on <= to)), label: `${+w.slice(8)}-${+to.slice(8)}` }); w = addDays(to, 1); }
  $("#report").innerHTML = `${head}<div class="three"><div><b>${money(s.salary)}</b>aaya</div><div><b>${money(s.spent)}</b>gaya</div><div><b>${money(s.left)}</b>bacha</div></div>
    <p class="muted">${versus(s.spent, before, "Kharch pichle mahine")}</p>${bars(weeks)}${breakdown(list)}`;
}

function render() {
  $("#month").textContent = monthName(state.month);
  $('[data-act="next"]').disabled = state.month >= addMonths(thisMonth(), 1);
  document.querySelectorAll("[data-tab]").forEach((b) => { b.classList.toggle("on", b.dataset.tab === state.tab); b.toggleAttribute("aria-current", b.dataset.tab === state.tab); });
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === state.tab));
  const [cls, text] = { local: ["", "Sirf is device par"], "signed-out": ["wait", "Login karein"], syncing: ["wait", "Save ho raha hai"], synced: ["ok", "Save hai"], offline: ["wait", "Internet nahi"], error: ["bad", "Masla hai"] }[store.status];
  $("#dot").className = cls; $("#sync").textContent = text;
  ({ home: renderHome, list: renderList, report: renderReport })[state.tab]();
}

/* ---------- Sheets ---------- */
const sheet = $("#sheet"), body = $("#sheet-body");
const head = (t) => `<div class="sheet-head"><h2>${t}</h2><button type="button" class="icon-btn" data-act="close" aria-label="Band karein">${CLOSE}</button></div>`;
function open(html) { body.innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });

function expenseSheet({ id, boxId } = {}) {
  const e = id ? store.data.expenses[id] : null;
  const first = e?.spent_on || (state.month === thisMonth() ? today() : `${state.month}-01`);
  open(`<form id="f">${head(e ? "Kharcha badlein" : "Kharcha likhein")}
    <label>Kitna (${esc(currency())})<input class="big" name="amount" inputmode="decimal" autocomplete="off" required value="${e ? e.amount : ""}" placeholder="0"></label>
    <fieldset class="chips" id="pick"></fieldset>
    <div class="pair"><label>Kis cheez par<input name="note" maxlength="120" autocomplete="off" value="${esc(e?.note || "")}" placeholder="Zaroori nahi"></label>
    <label>Tareekh<input name="date" type="date" required value="${first}"></label></div>
    <p class="err" role="alert"></p><button class="main-btn wide">${e ? "Tabdeeli save karein" : "Kharcha save karein"}</button>
    ${e ? `<button type="button" class="danger" data-act="remove" data-id="${esc(id)}">Kharcha hatayein</button>` : ""}</form>`);
  const f = $("#f");
  let chosen = e ? e.box_id : boxId;
  const pick = () => {
    const boxes = boxesOf(f.date.value.slice(0, 7));
    // Tareekh kisi aur mahine ki ho to usi naam ka dabba chuno.
    if (chosen && !boxes.some((b) => b.id === chosen)) chosen = boxes.find((b) => b.name === store.data.boxes[chosen]?.name)?.id || null;
    $("#pick").innerHTML = `<legend>Kis dabbe se</legend>${[...boxes, { id: "", name: "Bina dabbe ke" }].map((b) =>
      `<label><input type="radio" name="box" value="${esc(b.id)}" ${(chosen || (chosen === undefined && boxes.length ? "?" : "")) === b.id ? "checked" : ""}><span>${icon(b.name)}${esc(b.name)}</span></label>`).join("")}`;
  };
  pick();
  f.date.addEventListener("change", pick);
  f.addEventListener("change", (ev) => { if (ev.target.name === "box") chosen = ev.target.value || null; });
  f.amount.focus();
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const amount = amountOf(f.amount.value);
    if (!(amount > 0)) { $(".err", f).textContent = "Raqam sirf number mein likhein, jaise 500."; f.amount.focus(); return; }
    if (chosen === undefined && boxesOf(f.date.value.slice(0, 7)).length) { $(".err", f).textContent = "Batayein kis dabbe se gaya."; return; }
    const row = { id: id || uid(), box_id: chosen || null, amount, note: f.note.value.trim(), spent_on: f.date.value, created: e?.created || Date.now(), deleted: false };
    sheet.close();
    const m = row.spent_on.slice(0, 7);
    if (m <= addMonths(thisMonth(), 1)) state.month = m;
    put("expenses", row);
    toast(e ? "Tabdeeli save ho gayi" : `${money(amount)} likh liya`);
  });
}

const STARTER = ["Kiraya", "Bijli ka bill", "Paani", "Petrol", "Bike maintenance", "Khana"];
function setupSheet() {
  const m = state.month, now = monthRow(m), from = lastSetup(m), prev = monthRow(from);
  let rows = now ? boxesOf(m).map((b) => ({ ...b })) : prev ? boxesOf(from).map((b) => ({ name: b.name, amount: b.amount })) : STARTER.map((name) => ({ name, amount: "" }));
  const cur = now?.currency || prev?.currency || "Rs";
  const rowHtml = (r) => `<div class="edit" data-id="${esc(r.id || "")}"><input name="bname" aria-label="Dabbe ka naam" maxlength="40" value="${esc(r.name)}" placeholder="Naam"><input name="bamount" aria-label="Kitna rakhna hai" inputmode="decimal" autocomplete="off" value="${r.amount}" placeholder="0"><button type="button" class="icon-btn" data-act="drop" aria-label="Dabba hatayein">${CLOSE}</button></div>`;
  open(`<form id="f">${head(monthName(m))}
    <div class="pair" style="grid-template-columns:1fr 6em"><label>Salary<input name="salary" inputmode="decimal" autocomplete="off" required value="${now?.salary ?? prev?.salary ?? ""}" placeholder="100000"></label>
    <label>Currency<select name="currency">${["Rs", "£", "$", "€"].map((c) => `<option ${c === cur ? "selected" : ""}>${c}</option>`).join("")}</select></label></div>
    <p class="muted" style="margin-bottom:8px">Har dabbe mein kitna rakhna hai?</p>
    <div id="rows">${rows.map(rowHtml).join("")}</div><button type="button" class="text-btn" data-act="more">Aur dabba banayein</button>
    <div class="sticky"><p><span>Bachat ke liye bacha</span><b id="rest"></b></p><p class="err" role="alert"></p><button class="main-btn">Save karein</button></div></form>`);
  const f = $("#f");
  const lines = () => [...f.querySelectorAll(".edit")].map((el) => ({ id: el.dataset.id, name: $("[name=bname]", el).value.trim(), raw: $("[name=bamount]", el).value.trim() }));
  const calc = () => {
    const rest = round((amountOf(f.salary.value) || 0) - sum(lines(), (l) => amountOf(l.raw) || 0));
    const c = f.currency.value;
    $("#rest").textContent = `${rest < 0 ? "-" : ""}${c}${c.length > 1 ? " " : ""}${Math.abs(rest).toLocaleString("en-US")}`;
    $("#rest").style.color = rest < 0 ? "var(--anar)" : "var(--mint)";
  };
  calc();
  f.addEventListener("input", calc);
  f.addEventListener("click", (ev) => {
    const act = ev.target.closest("[data-act]")?.dataset.act;
    if (act === "more") { $("#rows").insertAdjacentHTML("beforeend", rowHtml({ name: "", amount: "" })); $("#rows").lastElementChild.querySelector("input").focus(); }
    if (act === "drop") { ev.target.closest(".edit").remove(); calc(); }
  });
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const err = $(".err", f), salary = amountOf(f.salary.value);
    if (!(salary > 0)) { err.textContent = "Salary number mein likhein, jaise 100000."; return; }
    const list = lines().filter((l) => l.name || l.raw);
    if (list.some((l) => !l.name)) { err.textContent = "Ek dabbe ka naam khaali hai."; return; }
    const bad = list.find((l) => Number.isNaN(amountOf(l.raw)));
    if (bad) { err.textContent = `${bad.name} ki raqam sirf number mein likhein.`; return; }
    sheet.close();
    const keep = new Set(list.map((l) => l.id));
    put("months", { id: m, salary, currency: f.currency.value });
    list.forEach((l, i) => put("boxes", { id: l.id || uid(), month: m, name: l.name, amount: amountOf(l.raw), sort: i, deleted: false }));
    boxesOf(m).filter((b) => rows.some((r) => r.id === b.id) && !keep.has(b.id)).forEach((b) => put("boxes", { id: b.id, deleted: true }));
    toast("Dabbe save ho gaye");
  });
}

function accountSheet() {
  const backup = `<button type="button" class="second" data-act="export">Backup file download karein</button>`;
  if (!cloud) return open(`${head("Aap ka hisaab")}<p class="muted" style="margin-bottom:16px">Hisaab abhi sirf isi device par save hai. Online account jurne ke baad phone aur laptop par ek hi hisaab nazar aayega.</p><div class="stack">${backup}</div>`);
  if (store.user) return open(`${head("Account")}<p>${esc(store.user.email)}</p>
    <p class="muted" style="margin:6px 0 16px">${store.status === "synced" ? "Sab kuch online save hai." : store.status === "error" ? `Online save nahi hua: ${esc(store.error)}` : store.status === "offline" ? "Internet aate hi baaki tabdeeliyan save ho jayengi." : "Save ho raha hai."}</p>
    <div class="stack"><button type="button" class="second" data-act="sync">Abhi sync karein</button>${backup}<button type="button" class="danger" data-act="signout">Logout karein</button></div>`);
  open(`<form id="f">${head("Login")}<p class="muted" style="margin-bottom:14px">Phone aur laptop par ek hi email se login karein, hisaab dono jagah aa jayega.</p>
    <label>Email<input name="email" type="email" autocomplete="username" required></label>
    <label>Password<input name="password" type="password" autocomplete="current-password" minlength="8" required></label>
    <p class="err" role="alert"></p><div class="stack"><button class="main-btn" value="in">Login karein</button><button class="second" value="up">Naya account banayein</button></div></form>`);
  const f = $("#f");
  f.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const err = $(".err", f), up = ev.submitter?.value === "up", buttons = f.querySelectorAll(".stack button");
    err.textContent = ""; buttons.forEach((b) => (b.disabled = true));
    try {
      const { data, error } = await (up ? signUp : signIn)(f.email.value.trim(), f.password.value);
      if (error) err.textContent = /invalid login/i.test(error.message) ? "Email ya password ghalat hai." : /not confirmed/i.test(error.message) ? "Pehle email mein aaya link dabayein." : /already registered/i.test(error.message) ? "Is email ka account pehle se hai. Login karein." : error.message;
      else if (up && !data.session) err.textContent = "Email par link bheja gaya hai. Usay dabayein, phir yahan login karein.";
      else { sheet.close(); toast("Login ho gaya"); }
    } catch { err.textContent = "Internet nahi chal raha. Dobara koshish karein."; }
    buttons.forEach((b) => (b.disabled = false));
  });
}

/* ---------- Toast aur hatana ---------- */
let toastTimer;
function toast(text, undo) {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(text)}</span>${undo ? `<button>Wapas layein</button>` : `<span style="width:2px"></span>`}`;
  if (undo) $("button", t).onclick = () => { undo(); t.classList.remove("on"); };
  t.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("on"), undo ? 6000 : 2200);
}
function removeExpense(id) {
  put("expenses", { id, deleted: true });
  toast("Kharcha hata diya", () => put("expenses", { id, deleted: false }));
}

let swipe = null, justSwiped = false;
$("#list").addEventListener("pointerdown", (e) => { const b = e.target.closest(".item button"); if (b) swipe = { b, x: e.clientX, dx: 0 }; });
addEventListener("pointermove", (e) => {
  if (!swipe) return;
  swipe.dx = Math.min(0, e.clientX - swipe.x);
  if (swipe.dx < -8) { swipe.b.style.transform = `translateX(${swipe.dx}px)`; justSwiped = true; }
});
const endSwipe = (e) => {
  if (!swipe) return;
  const { b, dx } = swipe; swipe = null;
  b.parentElement.classList.add("slide");
  if (e.type === "pointerup" && dx < -110) { b.style.transform = "translateX(-100%)"; setTimeout(() => removeExpense(b.dataset.id), 180); }
  else b.style.transform = "";
  setTimeout(() => { justSwiped = false; b.parentElement?.classList.remove("slide"); }, 220);
};
addEventListener("pointerup", endSwipe);
addEventListener("pointercancel", endSwipe);

function exportBackup() {
  const { months, boxes, expenses } = store.data;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ months, boxes, expenses }, null, 2)], { type: "application/json" }));
  a.download = `hisaab-kitaab-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || b.disabled || justSwiped) return;
  const { act, tab, mode, week, id } = b.dataset;
  if (tab) { state.tab = tab; render(); scrollTo(0, 0); }
  else if (mode) { state.mode = mode; render(); }
  else if (week) { state.week = addDays(state.week, +week); render(); }
  else if (act === "prev" || act === "next") { state.month = addMonths(state.month, act === "prev" ? -1 : 1); render(); }
  else if (act === "add") expenseSheet({ boxId: id });
  else if (act === "edit") expenseSheet({ id });
  else if (act === "setup") setupSheet();
  else if (act === "account") accountSheet();
  else if (act === "close") sheet.close();
  else if (act === "remove") { sheet.close(); removeExpense(id); }
  else if (act === "sync") { sheet.close(); sync(); }
  else if (act === "export") exportBackup();
  else if (act === "signout") {
    if (Object.keys(store.data.outbox).length) { sheet.close(); toast("Kuch tabdeeliyan abhi online nahi gayin. Pehle sync karein."); }
    else { sheet.close(); signOut(); }
  }
});

store.onChange = render;
start();
import("./jar.js").then(({ createJar }) => { jar = createJar($("#jar")); render(); })
  .catch(() => { $("#jar").style.display = "none"; }); // 3D na chale to baaki app chalti rahe
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
navigator.storage?.persist?.();
