// =====================================================================
//  Modo demonstração: banco de dados em memória
//  Os dados ficam só nesta aba do navegador (sessionStorage) e somem
//  ao sair da demonstração. Nada é enviado ao Firebase real.
// =====================================================================
import { buildSeed } from "./data.js";

// Mesmas chaves do index.html (separadas por pasta: oficial x dev/)
const KEY = window.__LOUVOR_DEMO_KEY || "louvorDemo:" + location.pathname.replace(/[^/]*$/, "");
const DB_KEY = KEY + ":db";

export const DEMO_PERSONAS = {
  admin: { uid: "demo-admin", name: "Marina Costa", email: "marina@demo.louvor", role: "admin" },
  ministro: { uid: "demo-ministro", name: "Lucas Almeida", email: "lucas@demo.louvor", role: "ministro" },
  user: { uid: "demo-user", name: "Rafa Souza", email: "rafa@demo.louvor", role: "user" }
};

// --- Timestamp compatível com o do Firestore -------------------------
export class Timestamp {
  constructor(ms) { this.seconds = Math.floor(ms / 1000); this.nanoseconds = (ms % 1000) * 1e6; }
  toMillis() { return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6); }
  toDate() { return new Date(this.toMillis()); }
  valueOf() { return this.toMillis(); }
  static fromMillis(ms) { return new Timestamp(ms); }
  static now() { return new Timestamp(Date.now()); }
}

const replacer = (k, v) => (v instanceof Timestamp ? { __ts: v.toMillis() } : v);
const reviver = (k, v) => (v && typeof v === "object" && typeof v.__ts === "number" && Object.keys(v).length === 1 ? new Timestamp(v.__ts) : v);
export const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x, replacer), reviver));

// --- Armazenamento ------------------------------------------------------
function load() {
  try {
    const raw = sessionStorage.getItem(DB_KEY);
    if (raw) return new Map(JSON.parse(raw, reviver));
  } catch {}
  const seed = new Map(buildSeed(Timestamp, DEMO_PERSONAS).map(([p, d]) => [p, clone(d)]));
  return seed;
}

export const store = load();
let saveTimer = null;
export function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { sessionStorage.setItem(DB_KEY, JSON.stringify([...store.entries()], replacer)); } catch {}
  }, 50);
}
persist();

export function exitDemo() {
  sessionStorage.removeItem(KEY);
  sessionStorage.removeItem(DB_KEY);
  location.href = new URL("./", location.href).pathname;
}

export function switchPersona(key) {
  if (!DEMO_PERSONAS[key]) return;
  sessionStorage.setItem(KEY, key);
  try { sessionStorage.setItem(DB_KEY, JSON.stringify([...store.entries()], replacer)); } catch {}
  location.hash = "#/dashboard";
  location.reload();
}

export function restartDemo() {
  sessionStorage.removeItem(DB_KEY);
  location.hash = "#/dashboard";
  location.reload();
}

// Disponível para o app (faixa "Modo demonstração")
window.__louvorDemoApi = { personas: DEMO_PERSONAS, switchPersona, exitDemo, restartDemo };
