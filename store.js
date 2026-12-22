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
const filled = (d) => Object.keys(d.months).length || Object.keys(d.expenses).length;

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
  // Login se pehle isi device par likha hua hisaab khaali account mein le jao.
  const local = read(null);
  if (store.status === "synced" && filled(local) && !filled(store.data)) {
    for (const t of TABLES) for (const row of Object.values(local[t])) {
      store.data[t][row.id] = row;
      store.data.outbox[`${t}:${row.id}`] = "adopt";
    }
    if (persist()) { try { localStorage.removeItem(keyFor(null)); } catch {} }
    await sync();
  }
}

export async function start() {
  if (!cloud) return setUser(null);
  const { data } = await cloud.auth.getSession();
  setUser(data.session?.user);
  // Supabase ke callback ke andar seedha query nahi karni chahiye, is liye setTimeout.
  cloud.auth.onAuthStateChange((_e, session) => setTimeout(() => setUser(session?.user), 0));
  addEventListener("online", sync);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
}

export const signIn = (email, password) => cloud.auth.signInWithPassword({ email, password });
export const signUp = (email, password) =>
  cloud.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
export const signOut = () => cloud.auth.signOut({ scope: "local" });
