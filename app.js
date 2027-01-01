import { store, cloud, put, sync, start, signIn, signUp, signOut } from "./store.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => crypto.randomUUID();
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Tareekh ---------- */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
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
const dayName = (s) => s === today() ? "Today" : s === addDays(today(), -1) ? "Yesterday" : `${DAYS[parse(s).getDay()]}, ${short(s)}`;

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

const shiftsOf = (m) => live("shifts").filter((x) => x.day.startsWith(m)).sort((a, b) => (b.day + b.start_time).localeCompare(a.day + a.start_time));
const minutes = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
// End time start se pehle ho to shift aadhi raat ke baad khatam hui.
const lengthOf = (x) => x.end_time ? (minutes(x.end_time) - minutes(x.start_time) + 1440) % 1440 : 0;
const hours = (n) => `${Math.floor(n / 60)}h${n % 60 ? ` ${n % 60}m` : ""}`;
const clock = (t) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "AM" : "PM"}`; };
const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const longDay = (d) => `${DAYS[parse(d).getDay()]}, ${short(d)}`;
const spanOf = (x) => `${clock(x.start_time)} to ${x.end_time ? clock(x.end_time) : "now"}`;
// Weekend ka ek din: (salary / 26 kaam ke din) x 1.5
const weekendPay = (salary, days = 1) => Math.round(salary / 26 * 1.5 * days);
function summary(m) {
  const boxes = boxesOf(m), list = expensesOf(m), salary = monthRow(m)?.salary || 0, shifts = shiftsOf(m), days = new Set(shifts.map((x) => x.day)).size;
  const planned = Math.max(days, monthRow(m)?.weekend_days || 0), expected = weekendPay(salary, planned);
  // Kamai mein sirf woh bonus ginte hain jo haath mein aa gaya.
  const bonus = monthRow(m)?.bonus_received || 0, income = round(salary + bonus);
  const by = new Map(boxes.map((b) => [b.id, 0]));
  let loose = 0;
  for (const e of list) by.has(e.box_id) ? by.set(e.box_id, round(by.get(e.box_id) + e.amount)) : (loose = round(loose + e.amount));
  const spent = sum(list), over = m < thisMonth();
  // Chalte mahine mein dabbon ka paisa alag rakha hai. Mahina khatam to jo bacha, sab bachat.
  const plan = monthRow(m)?.saving_plan || 0, put = monthRow(m)?.saved || 0;
  const held = round(boxes.reduce((a, b) => a + Math.max(b.amount, by.get(b.id)), 0) + loose);
  // Udhaar jeb se nikalta hai (ya jeb mein aata hai), is liye bacha hua paisa badalta hai, lekin yeh kharcha nahi.
  const dues = live("dues").filter((d) => d.day.startsWith(m) && store.data.people[d.person_id] && !store.data.people[d.person_id].deleted);
  const gave = sum(dues.filter((d) => d.kind === "gave")), got = sum(dues.filter((d) => d.kind === "got")), lent = round(gave - got);
  return { boxes, by, loose, salary, shifts, days, planned, expected, bonus, income, spent, plan, put, gave, got, lent, left: round(income - spent - put - lent), free: round(income - lent - (over ? spent + put : held + Math.max(plan, put))), over };
}

const totalSaved = () => round(Object.values(store.data.months).reduce((a, r) => a + (r.saved || 0), 0));

/* ---------- Icons, naam se khud chun liye jate hain ---------- */
const ICONS = [
  [/kiray|rent|ghar|house|room/i, "M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6"],
  [/bijli|electric|light|power/i, "M13 3L5 14h6l-1 7 8-11h-6z"],
  [/paani|pani|water/i, "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"],
  [/petrol|fuel|diesel/i, "M5 20V6a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v14M4 20h11M5 11h9M14 13h2a1 1 0 0 1 1 1v3a1.500 1.500 0 0 0 3 0V9l-3-3"],
  [/bike|motor/i, "M6 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15l4-6h5l3 6M10 9l3 6h-3M13 6h3l1 3"],
  [/maint|repair|marammat|service|mechanic/i, "M14.500 6a4 4 0 0 1 5-1l-2.500 2.500 1.500 1.500L21 6.500a4 4 0 0 1-5.500 5L8 19a2 2 0 0 1-3-3l7.500-7.500a4 4 0 0 1 2-2.500z"],
  [/khan|food|grocer|rashan|sabzi/i, "M4 11h16a8 8 0 0 1-16 0zM9 7c0-1.500 1.500-1.500 1.500-3M14 7c0-1.500 1.500-1.500 1.500-3"],
  [/phone|mobile|net|wifi|package|load/i, "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2"],
  [/fee|school|study|book|uni/i, "M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14"],
  [/dawa|medic|doctor|health/i, "M12 5v14M5 12h14M4 4h16v16H4z"],
  [/gas/i, "M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.500 1 2 2 2 0-3 0-5 1-8z"],
];
// Ek box ke andar ki aam cheezein: expense likhte waqt ek tap mein note ban jati hain.
const PARTS = [
  [/rent|bills|house|home/i, ["Rent", "Electricity", "Water", "Gas", "Internet"]],
  [/bike|car|petrol/i, ["Petrol", "Maintenance", "Oil change", "Tyre"]],
  [/food|grocer/i, ["Groceries", "Eating out", "Tea and snacks"]],
  [/other/i, ["Clothes", "Phone", "Medicine", "Gift"]],
];
const partsOf = (name) => (PARTS.find(([r]) => r.test(name || "")) || [0, []])[1];
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${(ICONS.find(([r]) => r.test(name)) || [0, "M5 9h14v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM4 5h16v4H4zM10 13h4"])[1]}"/></svg>`;
const CLOSE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
const ARROW = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}"/></svg>`;

const COLORS = ["#2f7df6", "#e08a12", "#12a386", "#e0507a", "#8a66f0", "#e8642c", "#8795ad", "#2aa9d6"];
const DARK = ["#123a86", "#7a4504", "#065446", "#7a2040", "#432a94"];
/* ---------- Screen ---------- */
const state = { tab: "home", side: "receive", month: thisMonth(), mode: "week", week: monday(today()) };
let deck = null, donut = null;

const tone = (spent, amount) => spent > amount ? "var(--red)" : spent === amount && amount ? "var(--paper)" : spent >= amount * .8 && amount ? "var(--amber)" : "var(--blue)";
const leftText = (spent, amount) => spent > amount ? `${money(round(spent - amount))} over` : spent === amount && amount ? "Fully paid" : `${money(round(amount - spent))} left`;

const openShift = () => live("shifts").filter((x) => !x.end_time && x.day >= addDays(today(), -1)).sort((a, b) => b.day.localeCompare(a.day))[0];
function shiftPanel(s) {
  const on = openShift(), total = s.shifts.reduce((a, x) => a + lengthOf(x), 0);
  return `<div class="bonus"><button class="shift-info" data-act="shifts"><b>Weekend shifts</b>
      <span>${s.planned ? `Expected ${money(s.expected)} for ${s.planned} ${s.planned === 1 ? "day" : "days"}` : `${money(weekendPay(s.salary))} for each day`}</span>
      <span>${s.days ? `${s.days} logged${total ? `, ${hours(total)}` : ""}` : "No times logged yet"}</span>
      <em>${s.bonus ? `${money(s.bonus)} received` : "Bonus not received yet"}</em></button>
    <div class="shift-act">${on ? `<button class="go live" data-act="shift-end"><i></i>End now</button><small>since ${clock(on.start_time)}</small>`
      : state.month === thisMonth() ? `<button class="go" data-act="shift-start">Start now</button>` : ""}
      <button class="text-btn" data-act="shift-add">Add times</button></div></div>`;
}

// Poora hisaab ek nazar mein: kya aaya, kahan gaya, kya bacha.
function ledger(s) {
  const row = (name, n, sign, act = "") => `<${act ? `button ${act}` : "div"} class="led"><span>${name}</span><b class="${sign === "+" ? "in" : ""}">${sign ? `${sign} ` : ""}${money(n)}</b></${act ? "button" : "div"}>`;
  return `<div class="ledger">${row("Salary", s.salary, "")}
    ${s.bonus ? row("Weekend shifts", s.bonus, "+", 'data-act="shifts"') : ""}
    ${s.got ? row("Got from people", s.got, "+", 'data-tab="dues"') : ""}
    ${row("Spent", s.spent, "-", 'data-tab="list"')}
    ${s.put ? row("Saved", s.put, "-", 'data-act="savings"') : ""}
    ${s.gave ? row("Gave to people", s.gave, "-", 'data-tab="dues"') : ""}
    <div class="led total"><span>Money left</span><b class="${s.left < 0 ? "bad" : ""}">${money(s.left)}</b></div></div>`;
}

function renderHome() {
  const s = summary(state.month), ready = !!monthRow(state.month);
  deck?.set({
    left: s.left, income: s.income, format: money, title: monthName(state.month),
    note: !ready ? "Add your salary to begin" : s.left < 0 ? s.lent > 0 ? "More went out than came in" : "You spent more than you earned" : `of ${money(s.income)} earned`,
    items: ready ? [...s.boxes.slice(0, 4).map((b, i) => ({ name: b.name, text: leftText(s.by.get(b.id), b.amount), color: COLORS[i], dark: DARK[i] })),
      { name: "Savings", text: money(totalSaved()), color: "#8a66f0", dark: "#432a94" }] : [],
  });
  if (!ready) {
    const from = lastSetup(state.month);
    $("#hero").innerHTML = "";
    $("#boxes").innerHTML = `<div class="empty"><h2>${monthName(state.month)} is empty</h2>
      <p>${from ? `Your salary and budgets carry over from ${monthName(from)}. Change anything you need to.` : "Enter your salary and split it into budgets: rent and bills, bike, food, others."}</p>
      <button class="main-btn" data-act="setup">${from ? "Start this month" : "Enter salary"}</button></div>`;
    return;
  }
  $("#hero").innerHTML = `<strong>${money(s.left)}</strong><p>left of ${money(s.income)}</p>`; // screen reader ke liye, aur jab 3D na chale
  const C = 2 * Math.PI * 42, old = new Map([...document.querySelectorAll(".box")].map((b) => [b.dataset.id, $(".dial circle:last-child", b).style.strokeDashoffset]));
  $("#boxes").innerHTML = `<div class="pairs"><div><span>Spent</span><b>${money(s.spent)}</b></div><div><span>${s.over ? "Left over" : "Free to spend"}</span><b class="${s.free < 0 ? "bad" : "blue"}">${money(s.free)}</b></div></div>
    ${ledger(s)}
    <div class="save"><button class="save-info" data-act="savings"><b>Savings</b><strong>${money(totalSaved())}</strong><span>${s.put ? `${money(s.put)} saved this month` : s.plan ? "Nothing saved yet this month" : "Save a fixed amount every month"}</span></button>
      ${s.plan && !s.put ? `<button class="save-btn" data-act="deposit">Add ${money(s.plan)}</button>` : `<button class="save-btn quiet" data-act="savings">${s.put ? "Change" : "Set up"}</button>`}</div>
    ${shiftPanel(s)}
    <div class="row-head"><h2>Budgets</h2><button class="text-btn" data-act="setup">Edit salary and budgets</button></div>
    ${s.boxes.length ? "" : `<div class="empty"><p>No budgets yet. Add them from "Edit salary and budgets".</p></div>`}
    <div class="grid">${s.boxes.map((b) => {
      const spent = s.by.get(b.id), f = b.amount ? Math.min(1, spent / b.amount) : spent ? 1 : 0;
      return `<button class="box" data-act="add" data-id="${esc(b.id)}" style="--c:${tone(spent, b.amount)}" aria-label="${esc(b.name)}: ${leftText(spent, b.amount)}. Add expense">
        <span class="ring"><svg class="dial" viewBox="0 0 100 100"><circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="42" stroke-dasharray="${C}" data-to="${C * (1 - f)}" style="stroke-dashoffset:${old.get(b.id) || C}${f ? "" : ";stroke-linecap:butt"}"/></svg>${icon(b.name)}</span>
        <b>${esc(b.name)}</b><span class="left">${leftText(spent, b.amount)}</span><small>${money(spent)} / ${b.amount.toLocaleString("en-US")}</small></button>`;
    }).join("")}</div>
    ${s.loose ? `<p class="muted" style="margin-top:14px">${money(s.loose)} spent outside any budget.</p>` : ""}`;
  $("#boxes").offsetWidth; // pehle purani jagah draw ho, phir ring wahan se chale
  document.querySelectorAll(".dial circle:last-child").forEach((c) => (c.style.strokeDashoffset = c.dataset.to));
}

function renderList() {
  const list = expensesOf(state.month).sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.created - a.created);
  if (!list.length) {
    $("#list").innerHTML = `<div class="empty"><h2>${monthName(state.month)}: no expenses yet</h2><p>Use the plus button below to add your first one.</p></div>`;
    return;
  }
  const days = Map.groupBy ? Map.groupBy(list, (e) => e.spent_on) : list.reduce((m, e) => m.set(e.spent_on, [...(m.get(e.spent_on) || []), e]), new Map());
  $("#list").innerHTML = [...days].map(([d, items]) => `<div class="day"><span>${dayName(d)}</span><span>${money(sum(items))}</span></div>
    ${items.map((e) => { const name = liveBox(e.box_id)?.name || "No budget"; return `<div class="item"><div class="under" aria-hidden="true">Delete</div>
      <button data-act="edit" data-id="${esc(e.id)}">${icon(name)}<span>${esc(e.note || name)}${e.note ? `<small>${esc(name)}</small>` : ""}</span><b>${money(e.amount)}</b></button></div>`; }).join("")}`).join("");
}

const pie = document.createElement("canvas"); // ek hi canvas, har dafa nayi 3D screen na bane
pie.id = "donut"; pie.setAttribute("role", "img"); pie.setAttribute("aria-label", "Spending by budget");
function split(list) {
  const by = new Map();
  for (const e of list) { const n = liveBox(e.box_id)?.name || "No budget"; by.set(n, round((by.get(n) || 0) + e.amount)); }
  // Rang dabbe ke saath juda rahe, kharche ke saath na badle.
  const names = [...new Set([...boxesOf(state.month).map((b) => b.name), ...[...by.keys()].sort()])];
  return [...by].sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value, color: COLORS[names.indexOf(name) % COLORS.length] }));
}
function breakdown(list) {
  const rows = split(list), total = sum(list);
  return rows.length ? `<h2>Where the money went</h2><div class="lines">${rows.map((r) => `<div><i style="background:${r.color}"></i><span>${esc(r.name)}</span><em>${Math.round(r.value / total * 100)}%</em><b>${money(r.value)}</b></div>`).join("")}</div>` : "";
}
const ring = (total, note) => `<div class="ring3d"><div id="slot"></div><div class="mid"><b>${money(total)}</b><span>${note}</span></div></div>`;
function showRing(list) {
  const rows = split(list);
  if (!rows.length) return;
  $("#slot").append(pie);
  donut?.set(rows.map(({ value, color }) => ({ value, color })));
}
const bars = (cols) => {
  const max = Math.max(...cols.map((c) => c.value), 1);
  return `<div class="bars">${cols.map((c) => `<div>${c.value ? compact(c.value) : ""}<i style="height:${c.value / max * 82}%"></i><em>${c.label}</em></div>`).join("")}</div>`;
};
const versus = (now, before, what) => !before ? "" : now === before ? `Same as ${what}` : `${money(round(Math.abs(now - before)))} ${now > before ? "more" : "less"} than ${what}`;

function renderReport() {
  const head = `<div class="switch"><button data-mode="week" aria-pressed="${state.mode === "week"}">Week</button><button data-mode="month" aria-pressed="${state.mode === "month"}">Month</button></div>`;
  if (state.mode === "week") {
    const a = state.week, b = addDays(a, 6), list = between(a, b), total = sum(list), before = sum(between(addDays(a, -7), addDays(a, -1)));
    $("#report").innerHTML = `${head}<div class="week-nav"><button class="icon-btn" data-week="-7" aria-label="Previous week">${ARROW(-1)}</button><b>${short(a)} to ${short(b)}</b>
      <button class="icon-btn" data-week="7" aria-label="Next week" ${addDays(a, 7) > today() ? "disabled" : ""}>${ARROW(1)}</button></div>
      ${list.length ? ring(total, "spent this week") : `<div class="empty"><h2>No expenses this week</h2></div>`}<p class="muted mid-text">${versus(total, before, "last week")}</p>
      ${breakdown(list)}<h2>By day</h2>${bars(Array.from({ length: 7 }, (_, i) => { const d = addDays(a, i); return { value: sum(list.filter((e) => e.spent_on === d)), label: DAY_SHORT[parse(d).getDay()] }; }))}`;
    showRing(list);
    return;
  }
  const m = state.month, s = summary(m), list = expensesOf(m), before = sum(expensesOf(addMonths(m, -1)));
  const end = iso(new Date(+m.slice(0, 4), +m.slice(5), 0)), weeks = [];
  for (let w = `${m}-01`; w <= end;) { const last = addDays(monday(w), 6), to = last < end ? last : end; weeks.push({ value: sum(list.filter((e) => e.spent_on >= w && e.spent_on <= to)), label: `${+w.slice(8)}-${+to.slice(8)}` }); w = addDays(to, 1); }
  $("#report").innerHTML = `${head}<div class="three"><div><b>${money(s.income)}</b>earned</div><div><b>${money(s.spent)}</b>spent</div><div><b>${money(s.put)}</b>saved</div><div><b>${money(s.left)}</b>left</div></div>
    ${ledger(s)}
    ${list.length ? ring(s.spent, "spent this month") : ""}<p class="muted mid-text">${versus(s.spent, before, "last month")}</p>${breakdown(list)}<h2>By week</h2>${bars(weeks)}`;
  showRing(list);
}

function render() {
  const dues = state.tab === "dues";
  $("#month").textContent = dues ? "Dues" : monthName(state.month);
  document.querySelectorAll('.top [data-act="prev"], .top [data-act="next"]').forEach((b) => (b.style.visibility = dues ? "hidden" : ""));
  $(".tabs .add span").textContent = dues ? "Add due" : "Add expense";
  $('[data-act="next"]').disabled = state.month >= addMonths(thisMonth(), 1);
  document.querySelectorAll("[data-tab]").forEach((b) => { b.classList.toggle("on", b.dataset.tab === state.tab); b.toggleAttribute("aria-current", b.dataset.tab === state.tab); });
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === state.tab));
  const [cls, text] = { local: ["", "This device only"], "signed-out": ["wait", "Log in"], syncing: ["wait", "Saving"], synced: ["ok", "Saved"], offline: ["wait", "Offline"], error: ["bad", "Not saved"] }[store.status];
  $("#dot").className = cls; $("#sync").textContent = text;
  ({ home: renderHome, list: renderList, report: renderReport, dues: renderDues })[state.tab]();
}

/* ---------- Sheets ---------- */
const sheet = $("#sheet"), body = $("#sheet-body");
const head = (t) => `<div class="sheet-head"><h2>${t}</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${CLOSE}</button></div>`;
function open(html) { body.innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });

function expenseSheet({ id, boxId } = {}) {
  const e = id ? store.data.expenses[id] : null;
  const first = e?.spent_on || (state.month === thisMonth() ? today() : `${state.month}-01`);
  open(`<form id="f">${head(e ? "Edit expense" : "Add expense")}
    <label>Amount (${esc(currency())})<input class="big" name="amount" inputmode="decimal" autocomplete="off" required value="${e ? e.amount : ""}" placeholder="0"></label>
    <fieldset class="chips" id="pick"></fieldset><div class="parts" id="parts"></div>
    <div class="pair"><label>Note<input name="note" maxlength="120" autocomplete="off" value="${esc(e?.note || "")}" placeholder="Optional"></label>
    <label>Date<input name="date" type="date" required value="${first}"></label></div>
    <p class="err" role="alert"></p><button class="main-btn wide">${e ? "Save changes" : "Save expense"}</button>
    ${e ? `<button type="button" class="danger" data-act="remove" data-id="${esc(id)}">Delete expense</button>` : ""}</form>`);
  const f = $("#f");
  let chosen = e ? e.box_id : boxId;
  const pick = () => {
    const boxes = boxesOf(f.date.value.slice(0, 7));
    // Tareekh kisi aur mahine ki ho to usi naam ka dabba chuno.
    if (chosen && !boxes.some((b) => b.id === chosen)) chosen = boxes.find((b) => b.name === store.data.boxes[chosen]?.name)?.id || null;
    $("#pick").innerHTML = `<legend>Budget</legend>${[...boxes, { id: "", name: "No budget" }].map((b) =>
      `<label><input type="radio" name="box" value="${esc(b.id)}" ${(chosen || (chosen === undefined && boxes.length ? "?" : "")) === b.id ? "checked" : ""}><span>${icon(b.name)}${esc(b.name)}</span></label>`).join("")}`;
  };
  const parts = () => { $("#parts").innerHTML = partsOf(store.data.boxes[chosen]?.name).map((t) => `<button type="button" data-part="${esc(t)}" aria-pressed="${f.note.value === t}">${esc(t)}</button>`).join(""); };
  pick(); parts();
  $("#parts").addEventListener("click", (ev) => { const t = ev.target.dataset.part; if (t) { f.note.value = f.note.value === t ? "" : t; parts(); } });
  f.note.addEventListener("input", parts);
  f.date.addEventListener("change", pick);
  f.addEventListener("change", (ev) => { if (ev.target.name === "box") { chosen = ev.target.value || null; parts(); } });
  f.amount.focus();
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const amount = amountOf(f.amount.value);
    if (!(amount > 0)) { $(".err", f).textContent = "Enter the amount as a number, like 500."; f.amount.focus(); return; }
    if (chosen === undefined && boxesOf(f.date.value.slice(0, 7)).length) { $(".err", f).textContent = "Choose a budget for this expense."; return; }
    const row = { id: id || uid(), box_id: chosen || null, amount, note: f.note.value.trim(), spent_on: f.date.value, created: e?.created || Date.now(), deleted: false };
    sheet.close();
    const m = row.spent_on.slice(0, 7);
    if (m <= addMonths(thisMonth(), 1)) state.month = m;
    put("expenses", row);
    toast(e ? "Changes saved" : `${money(amount)} added`);
  });
}

const STARTER = ["Rent and bills", "Bike", "Food", "Others"];
function setupSheet() {
  const m = state.month, now = monthRow(m), from = lastSetup(m), prev = monthRow(from);
  let rows = now ? boxesOf(m).map((b) => ({ ...b })) : prev ? boxesOf(from).map((b) => ({ name: b.name, amount: b.amount })) : STARTER.map((name) => ({ name, amount: "" }));
  const cur = now?.currency || prev?.currency || "Rs";
  const rowHtml = (r) => `<div class="edit" data-id="${esc(r.id || "")}"><input name="bname" aria-label="Budget name" maxlength="40" value="${esc(r.name)}" placeholder="Name"><input name="bamount" aria-label="Budget amount" inputmode="decimal" autocomplete="off" value="${r.amount}" placeholder="0"><button type="button" class="icon-btn" data-act="drop" aria-label="Remove budget">${CLOSE}</button></div>`;
  open(`<form id="f">${head(monthName(m))}
    <div class="pair" style="grid-template-columns:1fr 6em"><label>Fixed monthly salary<input name="salary" inputmode="decimal" autocomplete="off" required value="${now?.salary ?? prev?.salary ?? ""}" placeholder="100000"></label>
    <label>Currency<select name="currency">${["Rs", "£", "$", "€"].map((c) => `<option ${c === cur ? "selected" : ""}>${c}</option>`).join("")}</select></label></div>
    <label>Fixed savings each month<input name="plan" inputmode="decimal" autocomplete="off" value="${now?.saving_plan || prev?.saving_plan || ""}" placeholder="0"></label>
    <p class="muted" style="margin-bottom:8px">How much goes into each budget?</p>
    <div id="rows">${rows.map(rowHtml).join("")}</div><button type="button" class="text-btn" data-act="more">Add another budget</button>
    <div class="sticky"><p><span>Free to spend</span><b id="rest"></b></p><p class="err" role="alert"></p><button class="main-btn">Save</button></div></form>`);
  const f = $("#f");
  const lines = () => [...f.querySelectorAll(".edit")].map((el) => ({ id: el.dataset.id, name: $("[name=bname]", el).value.trim(), raw: $("[name=bamount]", el).value.trim() }));
  const calc = () => {
    const rest = round((amountOf(f.salary.value) || 0) - (amountOf(f.plan.value) || 0) - sum(lines(), (l) => amountOf(l.raw) || 0));
    const c = f.currency.value;
    $("#rest").textContent = `${rest < 0 ? "-" : ""}${c}${c.length > 1 ? " " : ""}${Math.abs(rest).toLocaleString("en-US")}`;
    $("#rest").style.color = rest < 0 ? "var(--red)" : "var(--blue)";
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
    if (!(salary > 0)) { err.textContent = "Enter your salary as a number, like 75000."; return; }
    const plan = amountOf(f.plan.value);
    if (Number.isNaN(plan)) { err.textContent = "Enter the savings amount as a number."; return; }
    const list = lines().filter((l) => l.name || l.raw);
    if (list.some((l) => !l.name)) { err.textContent = "One budget has no name."; return; }
    const bad = list.find((l) => Number.isNaN(amountOf(l.raw)));
    if (bad) { err.textContent = `Enter the ${bad.name} amount as a number.`; return; }
    sheet.close();
    const keep = new Set(list.map((l) => l.id));
    put("months", { id: m, salary, currency: f.currency.value, saving_plan: plan, saved: now?.saved || 0 });
    list.forEach((l, i) => put("boxes", { id: l.id || uid(), month: m, name: l.name, amount: amountOf(l.raw), sort: i, deleted: false }));
    boxesOf(m).filter((b) => rows.some((r) => r.id === b.id) && !keep.has(b.id)).forEach((b) => put("boxes", { id: b.id, deleted: true }));
    toast("Budgets saved");
  });
}

function shiftSheet(id) {
  const x = id ? store.data.shifts[id] : null;
  let day = x?.day;
  if (!day) { // sab se qareebi guzra hua Saturday ya Sunday
    day = state.month === thisMonth() ? today() : `${addMonths(state.month, 1)}-01`;
    if (state.month !== thisMonth()) day = addDays(day, -1);
    while (![0, 6].includes(parse(day).getDay())) day = addDays(day, -1);
  }
  open(`<form id="f">${head(x ? "Edit shift" : "Add weekend shift")}
    <label>Day<input name="day" type="date" required value="${day}"></label><p class="muted" id="dayname"></p>
    <div class="pair"><label>Start time<input name="start" type="time" required value="${x?.start_time || ""}"></label>
    <label>End time<input name="end" type="time" value="${x?.end_time || ""}"></label></div>
    <p class="muted" id="len">You can leave the end time empty and add it later.</p>
    <p class="err" role="alert"></p><button class="main-btn wide">Save shift</button>
    ${x ? `<button type="button" class="danger" data-act="shift-remove" data-id="${esc(id)}">Delete shift</button>` : ""}</form>`);
  const f = $("#f");
  const tell = () => {
    $("#dayname").textContent = f.day.value ? longDay(f.day.value) : "";
    if (!f.start.value || !f.end.value) { $("#len").textContent = "You can leave the end time empty and add it later."; return; }
    const row = { start_time: f.start.value, end_time: f.end.value };
    $("#len").textContent = `${hours(lengthOf(row))}${row.end_time < row.start_time ? ", ends the next morning" : ""}`;
  };
  tell(); f.addEventListener("input", tell);
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    if (f.start.value === f.end.value) { $(".err", f).textContent = "Start and end time are the same."; return; }
    const row = { id: id || uid(), day: f.day.value, start_time: f.start.value, end_time: f.end.value || null, deleted: false };
    sheet.close();
    if (monthRow(row.day.slice(0, 7))) state.month = row.day.slice(0, 7);
    put("shifts", row); toast("Shift saved");
  });
}

function shiftsSheet() {
  const s = summary(state.month), total = s.shifts.reduce((a, x) => a + lengthOf(x), 0);
  open(`${head("Weekend shifts")}<p class="muted">${monthName(state.month)}</p><p class="big-total">${hours(total)}</p>
    ${s.shifts.length ? `<div class="lines shifts">${s.shifts.map((x) => `<button data-act="shift-edit" data-id="${esc(x.id)}"><span>${longDay(x.day)}<small>${spanOf(x)}</small></span><b>${x.end_time ? hours(lengthOf(x)) : "Working"}</b></button>`).join("")}</div>`
      : `<p class="muted" style="margin-bottom:18px">No shifts this month yet.</p>`}
    <form id="f"><h2 style="margin:4px 0 10px">Bonus</h2><div class="pair"><label>Weekend days this month<input name="days" inputmode="numeric" autocomplete="off" value="${s.planned || ""}" placeholder="0"></label>
    <label>Bonus received<input name="got" inputmode="decimal" autocomplete="off" value="${s.bonus || ""}" placeholder="0"></label></div>
    <p class="muted" id="expect"></p><p class="err" role="alert"></p><button class="main-btn wide" style="margin-bottom:10px">Save bonus</button></form>
    <div class="stack"><button class="second" data-act="shift-add">Add shift times</button>${s.shifts.length ? `<button class="second" data-act="shift-copy">Copy times to send</button>` : ""}</div>`);
  const f = $("#f"), count = () => { const n = Number(f.days.value || 0); return Number.isInteger(n) && n >= 0 && n <= 10 ? n : NaN; };
  const tell = () => { const n = count(); $("#expect").textContent = n ? `Expected ${money(weekendPay(s.salary, n))}, at ${money(weekendPay(s.salary))} a day. Only received money counts as earned.` : "Only received money counts as earned."; };
  tell(); f.addEventListener("input", tell);
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const got = amountOf(f.got.value), n = count();
    if (Number.isNaN(got) || Number.isNaN(n)) { $(".err", f).textContent = "Enter days from 0 to 10, and the bonus as a number."; return; }
    const m = state.month; sheet.close(); put("months", { id: m, weekend_days: n, bonus_received: got }); toast("Bonus saved");
  });
}
async function copyShifts(button) {
  const s = summary(state.month), list = [...s.shifts].reverse();
  const text = [`Weekend work, ${monthName(state.month)}`, ...list.map((x) => `${longDay(x.day)}: ${x.end_time ? `${spanOf(x)} (${hours(lengthOf(x))})` : `started ${clock(x.start_time)}`}`), `Total: ${hours(list.reduce((a, x) => a + lengthOf(x), 0))}`].join("\n");
  try { await navigator.clipboard.writeText(text); button.textContent = "Copied"; } catch { button.textContent = "Copy did not work"; }
}

/* ---------- Dues: har bande ka khaata, mahine ke budget se alag ---------- */
// gave: maine diya (woh mera qarzdar), got: mujhe mila.
const entriesOf = (id) => live("dues").filter((d) => d.person_id === id).sort((a, b) => b.day.localeCompare(a.day) || b.created - a.created);
const balanceOf = (id) => sum(entriesOf(id), (d) => d.kind === "gave" ? d.amount : -d.amount);
const oweText = (name, n) => n > 0 ? `${name} owes you ${money(n)}` : n < 0 ? `You owe ${name} ${money(-n)}` : `You and ${name} are settled`;
function dueState(person) {
  if (!person.due_on) return { text: "No return date", late: false };
  const left = Math.round((parse(person.due_on) - parse(today())) / 864e5);
  const text = left < 0 ? `${-left} ${left === -1 ? "day" : "days"} late` : left === 0 ? "Due today" : left === 1 ? "Due tomorrow" : `Due ${short(person.due_on)}`;
  return { text, late: left <= 3 };
}
function renderDues() {
  const all = live("people").map((p) => ({ p, n: balanceOf(p.id) }));
  const receive = all.filter((x) => x.n > 0), pay = all.filter((x) => x.n < 0), done = all.filter((x) => !x.n);
  const order = (a, b) => (a.p.due_on || "9999").localeCompare(b.p.due_on || "9999") || Math.abs(b.n) - Math.abs(a.n);
  const list = (state.side === "receive" ? receive : pay).sort(order);
  const card = ({ p, n }) => { const d = dueState(p); return `<button class="person ${n && d.late ? "late" : ""}" data-act="person" data-id="${esc(p.id)}"><i>${esc([...p.name][0].toUpperCase())}</i>
    <span><b>${esc(p.name)}</b><small>${n ? d.text : "Settled"}</small></span><strong>${n ? money(Math.abs(n)) : ""}</strong></button>`; };
  $("#dues").innerHTML = `<div class="sides"><button data-side="receive" aria-pressed="${state.side === "receive"}"><span>To receive</span><b>${money(sum(receive, (x) => x.n))}</b></button>
      <button data-side="pay" aria-pressed="${state.side === "pay"}"><span>To pay</span><b>${money(-sum(pay, (x) => x.n))}</b></button></div>
    ${list.length ? `<div class="people">${list.map(card).join("")}</div>` : `<div class="empty"><h2>${state.side === "receive" ? "Nobody owes you money" : "You owe nobody"}</h2><p>${state.side === "receive" ? "When you give someone money, add it here with their name." : "When you take money from someone, add it here with their name."}</p></div>`}
    ${done.length ? `<h2 style="margin:26px 0 10px">Settled</h2><div class="people done">${done.map(card).join("")}</div>` : ""}`;
}

function personSheet(id) {
  const p = store.data.people[id], n = balanceOf(id), list = entriesOf(id), d = dueState(p);
  open(`${head(esc(p.name))}<p class="muted">${n > 0 ? "Owes you" : n < 0 ? "You owe" : "All settled"}</p><p class="big-total ${n < 0 ? "bad" : ""}" style="margin-bottom:4px">${money(Math.abs(n))}</p>
    <p class="${n && d.late ? "bad" : "muted"}" style="margin-bottom:16px">${n ? d.text : "Nothing left to pay on either side."}</p>
    <div class="give"><button class="main-btn" data-act="due-gave" data-id="${esc(id)}">I gave</button><button class="second" data-act="due-got" data-id="${esc(id)}">I got</button></div>
    ${n ? `<button class="second wide" data-act="settle" data-id="${esc(id)}">${n > 0 ? `Got all ${money(n)} back` : `Paid all ${money(-n)} back`}</button>` : ""}
    ${list.length ? `<div class="lines shifts" style="margin-top:18px">${list.map((x) => `<button data-act="due-edit" data-id="${esc(x.id)}"><span>${esc(x.note || (x.kind === "gave" ? "I gave" : "I got"))}<small>${dayName(x.day)}${x.note ? `, ${x.kind === "gave" ? "I gave" : "I got"}` : ""}</small></span><b class="${x.kind === "gave" ? "" : "got"}">${x.kind === "gave" ? "+" : "-"}${money(x.amount)}</b></button>`).join("")}</div>` : ""}
    <div class="stack"><button class="second" data-act="person-edit" data-id="${esc(id)}">Change name or return date</button>${list.length ? `<button class="second" data-act="due-copy" data-id="${esc(id)}">Copy account to send</button>` : ""}</div>`);
}

// Aaj ki tareekh, n mahine baad. 31 tareekh chhote mahine ke aakhri din par aati hai.
const dayNextMonth = (n) => { const m = addMonths(thisMonth(), n), last = addDays(`${addMonths(m, 1)}-01`, -1), d = `${m}-${today().slice(8)}`; return d > last ? last : d; };

function dueSheet({ personId, entryId, kind } = {}) {
  const e = entryId ? store.data.dues[entryId] : null, person = store.data.people[e?.person_id || personId];
  const picked = e?.kind || kind || (state.side === "pay" ? "got" : "gave");
  open(`<form id="f">${head(e ? "Edit entry" : person ? esc(person.name) : "Add due")}
    <fieldset class="chips"><legend>What happened?</legend>${[["gave", "I gave money"], ["got", "I got money"]].map(([v, t]) => `<label><input type="radio" name="kind" value="${v}" ${picked === v ? "checked" : ""}><span class="plain">${t}</span></label>`).join("")}</fieldset>
    ${person ? "" : `<label>Person's name<input name="who" maxlength="40" autocomplete="off" list="names" required placeholder="Ali"></label><datalist id="names">${live("people").map((p) => `<option value="${esc(p.name)}">`).join("")}</datalist>`}
    <label>Amount (${esc(currency())})<input class="big" name="amount" inputmode="decimal" autocomplete="off" required value="${e ? e.amount : ""}" placeholder="0"></label>
    <label>Note<input name="note" maxlength="120" autocomplete="off" value="${esc(e?.note || "")}" placeholder="Reason or anything to remember"></label>
    <div class="pair"><label>Date<input name="day" type="date" required value="${e?.day || today()}"></label><label>Return by<input name="due" type="date" value="${person?.due_on || ""}"></label></div><div class="quick" role="group" aria-label="Return by">${[["1 week", addDays(today(), 7)], ["End of month", addDays(`${addMonths(thisMonth(), 1)}-01`, -1)], ["1 month", dayNextMonth(1)], ["2 months", dayNextMonth(2)], ["No date", ""]].map(([t, v]) => `<button type="button" data-due="${v}">${t}</button>`).join("")}</div><p class="muted" style="margin:-4px 0 12px">This changes your money left in the month of this date. For an old due, use its old date.</p>
    <p class="muted" id="after"></p><p class="err" role="alert"></p><button class="main-btn wide">${e ? "Save changes" : "Save entry"}</button>
    ${e ? `<button type="button" class="danger" data-act="due-remove" data-id="${esc(entryId)}">Delete entry</button>` : ""}</form>`);
  const f = $("#f"), match = () => person || live("people").find((p) => p.name.toLowerCase() === f.who.value.trim().toLowerCase());
  const markDue = () => f.querySelectorAll("[data-due]").forEach((b) => b.classList.toggle("on", b.dataset.due === f.due.value));
  f.querySelectorAll("[data-due]").forEach((b) => b.addEventListener("click", () => { f.due.value = b.dataset.due; markDue(); }));
  f.due.addEventListener("input", markDue); markDue();
  let old = null;
  const tell = () => {
    const p = match(), amount = amountOf(f.amount.value), name = p?.name || f.who?.value.trim();
    if (!person && p?.id !== old) { old = p?.id; if (p?.due_on) f.due.value = p.due_on; }
    const before = p ? balanceOf(p.id) - (e ? (e.kind === "gave" ? e.amount : -e.amount) : 0) : 0;
    $("#after").textContent = name && amount > 0 ? `After this: ${oweText(name, round(before + (f.kind.value === "gave" ? amount : -amount)))}.` : "";
  };
  tell(); f.addEventListener("input", tell);
  (person ? f.amount : f.who).focus();
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const amount = amountOf(f.amount.value), name = person?.name || f.who.value.trim();
    if (!name) { $(".err", f).textContent = "Enter the person's name."; return; }
    if (!(amount > 0)) { $(".err", f).textContent = "Enter the amount as a number, like 500."; f.amount.focus(); return; }
    const p = match(), pid = p?.id || uid(), due = f.due.value || null;
    if (!p || (p.due_on || null) !== due) put("people", { id: pid, name: p?.name || name, due_on: due, deleted: false });
    put("dues", { id: entryId || uid(), person_id: pid, kind: f.kind.value, amount, note: f.note.value.trim(), day: f.day.value, created: e?.created || Date.now(), deleted: false });
    const n = balanceOf(pid);
    if (n) state.side = n > 0 ? "receive" : "pay";
    render();
    if (person) personSheet(pid); else sheet.close();
    toast(oweText(p?.name || name, n));
  });
}

function personEdit(id) {
  const p = store.data.people[id];
  open(`<form id="f">${head("Edit person")}<label>Name<input name="who" maxlength="40" autocomplete="off" required value="${esc(p.name)}"></label>
    <label>Return by<input name="due" type="date" value="${p.due_on || ""}"></label><p class="err" role="alert"></p><button class="main-btn wide">Save changes</button>
    <button type="button" class="danger" data-act="person-remove" data-id="${esc(id)}">Delete person and account</button></form>`);
  const f = $("#f");
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const name = f.who.value.trim();
    if (!name) { $(".err", f).textContent = "Enter the person's name."; return; }
    if (live("people").some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) { $(".err", f).textContent = "Another person already has this name."; return; }
    put("people", { id, name, due_on: f.due.value || null }); personSheet(id);
  });
}

function settle(id) {
  const p = store.data.people[id], n = balanceOf(id), row = { id: uid(), person_id: id, kind: n > 0 ? "got" : "gave", amount: Math.abs(n), note: "Settled", day: today(), created: Date.now(), deleted: false }, due = p.due_on || null;
  sheet.close(); put("dues", row); put("people", { id, due_on: null });
  toast(`Settled with ${p.name}`, () => { put("dues", { id: row.id, deleted: true }); put("people", { id, due_on: due }); });
}

async function copyDues(id, button) {
  const p = store.data.people[id];
  const text = [`Account with ${p.name}`, ...entriesOf(id).reverse().map((x) => `${short(x.day)}: ${x.kind === "gave" ? "I gave" : "I got"} ${money(x.amount)}${x.note ? ` (${x.note})` : ""}`), oweText(p.name, balanceOf(id)), ...(p.due_on && balanceOf(id) ? [`Return by ${short(p.due_on)}`] : [])].join("\n");
  try { await navigator.clipboard.writeText(text); button.textContent = "Copied"; } catch { button.textContent = "Copy did not work"; }
}

function savingsSheet() {
  const m = state.month, now = monthRow(m), past = Object.values(store.data.months).filter((r) => r.saved > 0).sort((a, b) => b.id.localeCompare(a.id));
  open(`<form id="f">${head("Savings")}<p class="muted">Total saved</p><p class="big-total">${money(totalSaved())}</p>
    <label>Fixed amount every month<input name="plan" inputmode="decimal" autocomplete="off" value="${now.saving_plan || ""}" placeholder="10000"></label>
    <label>Saved in ${monthName(m)}<input name="saved" inputmode="decimal" autocomplete="off" value="${now.saved || ""}" placeholder="0"></label>
    <p class="err" role="alert"></p><button class="main-btn wide">Save</button>
    ${past.length ? `<h2 style="margin-top:24px">By month</h2><div class="lines months">${past.map((r) => `<div><span>${monthName(r.id)}</span><b>${money(r.saved)}</b></div>`).join("")}</div>` : ""}</form>`);
  const f = $("#f");
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const plan = amountOf(f.plan.value), saved = amountOf(f.saved.value);
    if (Number.isNaN(plan) || Number.isNaN(saved)) { $(".err", f).textContent = "Enter amounts as numbers, like 10000."; return; }
    sheet.close(); put("months", { id: m, saving_plan: plan, saved }); toast("Savings updated");
  });
}

function accountSheet() {
  const backup = `<button type="button" class="second" data-act="export">Download backup file</button>`;
  if (!cloud) return open(`${head("Your data")}<p class="muted" style="margin-bottom:16px">Your data is saved on this device only. Once an online account is connected, your phone and laptop show the same data.</p><div class="stack">${backup}</div>`);
  if (store.user) return open(`${head("Account")}<p>${esc(store.user.email)}</p>
    <p class="muted" style="margin:6px 0 16px">${store.status === "synced" ? "Everything is saved online." : store.status === "error" ? `Not saved online: ${esc(store.error)}` : store.status === "offline" ? "Your changes will save when you are back online." : "Saving."}</p>
    <div class="stack"><button type="button" class="second" data-act="sync">Sync now</button>${backup}<button type="button" class="danger" data-act="signout">Log out</button></div>`);
  open(`<form id="f">${head("Log in")}<p class="muted" style="margin-bottom:14px">Use the same email on your phone and laptop to see your data on both.</p>
    <label>Email<input name="email" type="email" autocomplete="username" required></label>
    <label>Password<input name="password" type="password" autocomplete="current-password" minlength="8" required></label>
    <p class="err" role="alert"></p><div class="stack"><button class="main-btn" value="in">Log in</button><button class="second" value="up">Create account</button></div></form>`);
  const f = $("#f");
  f.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const err = $(".err", f), up = ev.submitter?.value === "up", buttons = f.querySelectorAll(".stack button");
    err.textContent = ""; buttons.forEach((b) => (b.disabled = true));
    try {
      const { data, error } = await (up ? signUp : signIn)(f.email.value.trim(), f.password.value);
      if (error) err.textContent = /invalid login/i.test(error.message) ? "Wrong email or password." : /not confirmed/i.test(error.message) ? "Open the link in your email first." : /already registered/i.test(error.message) ? "This email already has an account. Log in instead." : /fetch|network/i.test(error.message) ? "The online server is not answering. You can keep using the app without logging in, and log in later." : error.message;
      else if (up && !data.session) err.textContent = "We emailed you a link. Open it, then log in here.";
      else { sheet.close(); toast("Logged in"); }
    } catch { err.textContent = "No internet connection. Try again."; }
    buttons.forEach((b) => (b.disabled = false));
  });
}

/* ---------- Toast aur hatana ---------- */
let toastTimer;
function toast(text, undo) {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(text)}</span>${undo ? `<button>Undo</button>` : `<span style="width:2px"></span>`}`;
  if (undo) $("button", t).onclick = () => { undo(); t.classList.remove("on"); };
  t.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("on"), undo ? 6000 : 2200);
}
function removeExpense(id) {
  put("expenses", { id, deleted: true });
  toast("Expense deleted", () => put("expenses", { id, deleted: false }));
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
  const { months, boxes, expenses, shifts, people, dues } = store.data;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ months, boxes, expenses, shifts, people, dues }, null, 2)], { type: "application/json" }));
  a.download = `hisaab-kitaab-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || b.disabled || justSwiped) return;
  const { act, tab, mode, week, side, id } = b.dataset;
  if (tab) { state.tab = tab; render(); scrollTo(0, 0); }
  else if (side) { state.side = side; render(); }
  else if (mode) { state.mode = mode; render(); }
  else if (week) { state.week = addDays(state.week, +week); render(); }
  else if (act === "prev" || act === "next") { state.month = addMonths(state.month, act === "prev" ? -1 : 1); render(); }
  else if (act === "shifts") shiftsSheet();
  else if (act === "shift-add") shiftSheet();
  else if (act === "shift-edit") shiftSheet(id);
  else if (act === "shift-start") {
    const row = { id: uid(), day: today(), start_time: nowTime(), end_time: null, deleted: false };
    put("shifts", row); toast(`Started at ${clock(row.start_time)}`, () => put("shifts", { id: row.id, deleted: true }));
  }
  else if (act === "shift-end") {
    const row = openShift(); if (!row) return;
    put("shifts", { id: row.id, end_time: nowTime() });
    toast(`Ended at ${clock(nowTime())}`, () => put("shifts", { id: row.id, end_time: null }));
  }
  else if (act === "shift-remove") { sheet.close(); put("shifts", { id, deleted: true }); toast("Shift deleted", () => put("shifts", { id, deleted: false })); }
  else if (act === "shift-copy") copyShifts(b);
  else if (act === "add") state.tab === "dues" ? dueSheet() : expenseSheet({ boxId: id });
  else if (act === "person") personSheet(id);
  else if (act === "person-edit") personEdit(id);
  else if (act === "due-gave" || act === "due-got") dueSheet({ personId: id, kind: act.slice(4) });
  else if (act === "due-edit") dueSheet({ entryId: id });
  else if (act === "due-copy") copyDues(id, b);
  else if (act === "settle") settle(id);
  else if (act === "due-remove") { sheet.close(); put("dues", { id, deleted: true }); toast("Entry deleted", () => put("dues", { id, deleted: false })); }
  else if (act === "person-remove") {
    const rows = entriesOf(id).map((x) => x.id), set = (deleted) => { rows.forEach((r) => put("dues", { id: r, deleted })); put("people", { id, deleted }); };
    sheet.close(); set(true); toast("Account deleted", () => set(false));
  }
  else if (act === "edit") expenseSheet({ id });
  else if (act === "savings") savingsSheet();
  else if (act === "deposit") {
    const m = state.month, amount = monthRow(m).saving_plan;
    put("months", { id: m, saved: amount });
    toast(`${money(amount)} added to savings`, () => put("months", { id: m, saved: 0 }));
  }
  else if (act === "setup") setupSheet();
  else if (act === "account") accountSheet();
  else if (act === "close") sheet.close();
  else if (act === "remove") { sheet.close(); removeExpense(id); }
  else if (act === "sync") { sheet.close(); sync(); }
  else if (act === "export") exportBackup();
  else if (act === "signout") {
    if (Object.keys(store.data.outbox).length) { sheet.close(); toast("Some changes are not online yet. Sync first."); }
    else { sheet.close(); signOut(); }
  }
});

store.onChange = render;
start();
import("./scene.js").then(({ createDeck, createDonut }) => { deck = createDeck($("#deck")); donut = createDonut(pie); render(); })
  .catch((e) => { console.error(e); document.body.classList.add("flat"); }); // 3D na chale to baaki app chalti rahe
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
navigator.storage?.persist?.();
