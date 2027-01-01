// Data pehle device par save hota hai, phir Supabase par jata hai.
// Internet na ho to tabdeeliyan "outbox" mein rukti hain aur baad mein chali jati hain.
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

const TABLES = ["months", "boxes", "expenses", "shifts", "people", "dues"];
const COLUMNS = {
  months: ["id", "salary", "currency", "saving_plan", "saved", "weekend_days", "bonus_received"],
  boxes: ["id", "month", "name", "amount", "sort", "deleted"],
  expenses: ["id", "box_id", "amount", "note", "spent_on", "created", "deleted"],
  shifts: ["id", "day", "start_time", "end_time", "deleted"],
  people: ["id", "name", "due_on", "deleted"],
  dues: ["id", "person_id", "kind", "amount", "note", "day", "created", "deleted"],
};
const empty = () => ({ months: {}, boxes: {}, expenses: {}, shifts: {}, people: {}, dues: {}, outbox: {} });
const filled = (d) => TABLES.some((t) => Object.keys(d[t]).length);

export const cloud = SUPABASE_URL && SUPABASE_KEY && window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

export const store = {
  user: null,
  data: empty(),
  status: cloud ? "signed-out" : "local", // local | signed-out | syncing | synced | offline | error
  error: "",
  onChange: () => {},
};

const keyFor = (uid) => `hisaab:${uid || "local"}`;
function read(uid) {
  try { return { ...empty(), ...JSON.parse(localStorage.getItem(keyFor(uid)) || "{}") }; }
  catch { return empty(); }
}
function persist() {
  try { localStorage.setItem(keyFor(store.user?.id), JSON.stringify(store.data)); return true; }
  catch { store.error = "This device is out of space, so the change was not saved."; store.status = "error"; return false; }
}

let stamp = 0;
export function put(table, row) {
  store.data[table][row.id] = { ...store.data[table][row.id], ...row };
  store.data.outbox[`${table}:${row.id}`] = `${Date.now()}-${stamp++}`;
  persist();
  store.onChange();
  queueSync();
}

let timer;
function queueSync() { clearTimeout(timer); timer = setTimeout(sync, 400); }

let running = null, again = false;
export function sync() {
  if (!cloud || !store.user) return Promise.resolve();
  if (running) { again = true; return running; }
  running = doSync().finally(() => {
    running = null;
    if (again) { again = false; queueSync(); }
  });
  return running;
}

async function doSync() {
  const uid = store.user.id, data = store.data;
  const same = () => store.user?.id === uid && store.data === data;
  store.status = "syncing"; store.onChange();
  try {
    // Server band ho to getSession der tak atakta hai; 8 second baad "offline" maan lo.
    const auth = await Promise.race([cloud.auth.getSession().then((r) => r.data), new Promise((r) => setTimeout(r, 8000, {}))]);
    if (!auth.session) throw new Error("Network: the server did not answer.");
    for (const t of TABLES) {
      const sent = Object.entries(data.outbox).filter(([k]) => k.startsWith(t + ":"));
      for (let i = 0; i < sent.length; i += 400) {
        const part = sent.slice(i, i + 400);
        const rows = part.map(([k]) => {
          const row = data[t][k.slice(t.length + 1)];
          return { ...Object.fromEntries(COLUMNS[t].map((c) => [c, row[c] ?? (t === "months" ? 0 : row[c])])), user_id: uid };
        });
        const { error } = await cloud.from(t).upsert(rows, { onConflict: t === "months" ? "user_id,id" : "id" });
        if (error) throw error;
        // Agar bhejte waqt row dobara badli ho to usay outbox mein rehne do.
        for (const [k, v] of part) if (data.outbox[k] === v) delete data.outbox[k];
      }
    }
    const fresh = {};
    for (const t of TABLES) {
      fresh[t] = {};
      for (let from = 0; ; from += 1000) {
        const { data: rows, error } = await cloud.from(t).select(COLUMNS[t].join(",")).order("id").range(from, from + 999);
        if (error) throw error;
        for (const r of rows) {
          for (const k of ["salary", "saving_plan", "saved", "bonus_received"]) if (k in r) r[k] = Number(r[k]);
          if ("amount" in r) r.amount = Number(r.amount);
          fresh[t][r.id] = r;
        }
        if (rows.length < 1000) break;
      }
    }
    if (!same()) return;
    for (const k of Object.keys(data.outbox)) {
      const [t, id] = [k.slice(0, k.indexOf(":")), k.slice(k.indexOf(":") + 1)];
      fresh[t][id] = data[t][id];
    }
    Object.assign(data, fresh);
    store.status = "synced"; store.error = "";
    persist();
  } catch (e) {
    if (!same()) return;
    store.status = navigator.onLine === false || /fetch|network/i.test(e.message || "") ? "offline" : "error";
    store.error = e.message || String(e);
    persist();
  }
  store.onChange();
}

async function setUser(user) {
  if ((user?.id || null) === (store.user?.id || null) && store.ready) return;
  store.user = user || null;
  store.data = read(user?.id);
  store.ready = true;
  store.status = user ? "syncing" : cloud ? "signed-out" : "local";
  store.onChange();
  if (!user) return;
  await sync();
  // Login se pehle isi device par likha hua hisaab account mein mila do.
  const local = read(null);
  if (store.status !== "synced" || store.user?.id !== user.id || !filled(local)) return;
  const d = store.data, boxFor = {};
  const add = (t, row) => { if (d[t][row.id]) return; d[t][row.id] = row; d.outbox[`${t}:${row.id}`] = "adopt"; };
  const fresh = new Set(Object.keys(local.months).filter((m) => !d.months[m]));
  for (const m of fresh) add("months", local.months[m]);
  for (const b of Object.values(local.boxes)) {
    const twin = Object.values(d.boxes).find((x) => !x.deleted && x.month === b.month && x.name.toLowerCase() === b.name.toLowerCase());
    if (twin) boxFor[b.id] = twin.id; else add("boxes", b);
  }
  for (const e of Object.values(local.expenses)) add("expenses", { ...e, box_id: boxFor[e.box_id] || e.box_id });
  for (const t of ["shifts", "people", "dues"]) for (const row of Object.values(local[t])) add(t, row);
  if (persist()) { try { localStorage.removeItem(keyFor(null)); } catch {} }
  await sync();
}

function remembered() {
  try { return JSON.parse(localStorage.getItem(`sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token`))?.user || null; }
  catch { return null; }
}

export async function start() {
  if (!cloud) return setUser(null);
  // Is device par login pehle se ho to hisaab foran dikhao, server ka intezar na karo.
  const known = remembered();
  if (known) setUser(known); else setUser(null);
  // Supabase ke callback ke andar seedha query nahi karni chahiye, is liye setTimeout.
  cloud.auth.onAuthStateChange((e, session) => setTimeout(() => {
    if (session?.user) return setUser(session.user);
    // Server band ho to session khali aata hai, lekin login is device par mehfooz rehta hai.
    if (e === "SIGNED_OUT" || !remembered()) setUser(null);
  }, 0));
  addEventListener("online", sync);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
}

export const signIn = (email, password) => cloud.auth.signInWithPassword({ email, password });
export const signUp = (email, password) =>
  cloud.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
export const signOut = () => cloud.auth.signOut({ scope: "local" });
