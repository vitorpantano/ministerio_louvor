// =====================================================================
//  Modo demonstração: substitui o firebase-firestore do CDN.
//  Implementa só o que o app usa, sobre o banco em memória (store.js).
// =====================================================================
import { store, persist, clone, Timestamp } from "./store.js";

export { Timestamp };

const SERVER_TS = { __op: "serverTimestamp" };
export const serverTimestamp = () => SERVER_TS;
export const increment = (n) => ({ __op: "increment", n });
const DELETE = { __op: "delete" };
export const deleteField = () => DELETE;

const DB = { type: "firestore", demo: true };
export const getFirestore = () => DB;

// --- Referências --------------------------------------------------------
const autoId = () => Array.from({ length: 20 }, () => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 62)]).join("");
const join = (parts) => parts.flatMap((p) => String(p).split("/")).filter(Boolean).join("/");

function docRef(path) { return { type: "document", path, id: path.split("/").pop() }; }
function colRef(path) { return { type: "collection", path, id: path.split("/").pop() }; }

export function collection(base, ...segs) {
  const path = join([base && base.path ? base.path : "", ...segs]);
  return colRef(path);
}
export function doc(base, ...segs) {
  if (base && base.type === "collection") return docRef(join([base.path, segs.length ? segs[0] : autoId()]));
  return docRef(join([base && base.path ? base.path : "", ...segs]));
}
export const orderBy = (field, dir = "asc") => ({ kind: "orderBy", field, dir });
export const limitToLast = (n) => ({ kind: "limitToLast", n });
export const limit = (n) => ({ kind: "limit", n });
export const where = (field, op, value) => ({ kind: "where", field, op, value });
export function query(ref, ...cons) { return { type: "query", path: ref.path, group: ref.group, cons }; }
export function collectionGroup(base, id) { return { type: "collection", path: "", group: id, id }; }

// --- Leitura -----------------------------------------------------------
function docSnap(path) {
  const data = store.get(path);
  return { id: path.split("/").pop(), ref: docRef(path), exists: () => data !== undefined, data: () => clone(data) };
}
const cmp = (a, b) => {
  const va = a instanceof Timestamp ? a.toMillis() : a, vb = b instanceof Timestamp ? b.toMillis() : b;
  return va < vb ? -1 : va > vb ? 1 : 0;
};
function runQuery(q) {
  const depth = q.path.split("/").length + 1;
  let paths = q.group
    ? [...store.keys()].filter((k) => { const p = k.split("/"); return p.length % 2 === 0 && p[p.length - 2] === q.group; })
    : [...store.keys()].filter((k) => k.startsWith(q.path + "/") && k.split("/").length === depth);
  let rows = paths.map((p) => ({ p, d: store.get(p) }));
  for (const c of q.cons || []) {
    if (c.kind === "where") rows = rows.filter((r) => {
      const v = r.d[c.field];
      return c.op === "==" ? v === c.value : c.op === "in" ? c.value.includes(v) : c.op === "array-contains" ? (v || []).includes(c.value)
        : c.op === "<" ? v < c.value : c.op === "<=" ? v <= c.value : c.op === ">" ? v > c.value : c.op === ">=" ? v >= c.value : true;
    });
  }
  for (const c of [...(q.cons || [])].reverse()) {
    if (c.kind === "orderBy") rows.sort((a, b) => cmp(a.d[c.field], b.d[c.field]) * (c.dir === "desc" ? -1 : 1));
  }
  for (const c of q.cons || []) {
    if (c.kind === "limitToLast") rows = rows.slice(-c.n);
    if (c.kind === "limit") rows = rows.slice(0, c.n);
  }
  const docs = rows.map((r) => docSnap(r.p));
  return { docs, size: docs.length, empty: !docs.length, forEach: (fn) => docs.forEach(fn) };
}
const snapOf = (ref) => (ref.type === "document" ? docSnap(ref.path) : runQuery(ref.type === "query" ? ref : { path: ref.path, group: ref.group, cons: [] }));

export async function getDoc(ref) { return docSnap(ref.path); }
export async function getDocs(ref) { return snapOf(ref); }

// --- Tempo real ---------------------------------------------------------
const listeners = new Set();
function notify() {
  persist();
  for (const l of [...listeners]) setTimeout(() => { if (listeners.has(l)) l.next(snapOf(l.ref)); }, 0);
}
export function onSnapshot(ref, next, error) {
  const l = { ref, next: typeof next === "function" ? next : next.next };
  listeners.add(l);
  setTimeout(() => { if (listeners.has(l)) l.next(snapOf(ref)); }, 0);
  return () => listeners.delete(l);
}

// --- Escrita ------------------------------------------------------------
function resolve(value, prev) {
  if (value === SERVER_TS) return Timestamp.now();
  if (value && value.__op === "increment") return (typeof prev === "number" ? prev : 0) + value.n;
  if (Array.isArray(value)) return value.map((v) => resolve(v));
  if (value && typeof value === "object" && !(value instanceof Timestamp)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) if (v !== undefined) out[k] = resolve(v, prev && prev[k]);
    return out;
  }
  return value;
}
function applySet(path, data, opts) {
  const prev = store.get(path);
  const next = opts && opts.merge && prev ? { ...prev, ...resolve(data, prev) } : resolve(data, {});
  store.set(path, clone(next));
}
function applyUpdate(path, data) {
  const prev = store.get(path);
  if (prev === undefined) { const e = new Error("Documento não encontrado."); e.code = "not-found"; throw e; }
  const next = { ...prev };
  for (const [k, v] of Object.entries(data)) {
    if (k.includes(".")) {
      const parts = k.split("."); let o = next;
      parts.slice(0, -1).forEach((p) => { o[p] = { ...(o[p] || {}) }; o = o[p]; });
      if (v === DELETE) delete o[parts.at(-1)];
      else o[parts.at(-1)] = resolve(v, o[parts.at(-1)]);
    } else if (v === DELETE) delete next[k];
    else next[k] = resolve(v, prev[k]);
  }
  store.set(path, clone(next));
}

export async function setDoc(ref, data, opts) { applySet(ref.path, data, opts); notify(); }
export async function addDoc(col, data) { const ref = doc(col); applySet(ref.path, data); notify(); return ref; }
export async function updateDoc(ref, data) { applyUpdate(ref.path, data); notify(); }
export async function deleteDoc(ref) { store.delete(ref.path); notify(); }

export function writeBatch() {
  const ops = [];
  const b = {
    set: (ref, data, opts) => (ops.push(() => applySet(ref.path, data, opts)), b),
    update: (ref, data) => (ops.push(() => applyUpdate(ref.path, data)), b),
    delete: (ref) => (ops.push(() => store.delete(ref.path)), b),
    commit: async () => {
      // Tudo ou nada, como no Firestore
      const backup = new Map(store);
      try { ops.forEach((op) => op()); }
      catch (e) { store.clear(); backup.forEach((v, k) => store.set(k, v)); throw e; }
      notify();
    }
  };
  return b;
}

export async function runTransaction(db, fn) {
  const ops = [];
  const tx = {
    get: async (ref) => docSnap(ref.path),
    set: (ref, data, opts) => (ops.push(() => applySet(ref.path, data, opts)), tx),
    update: (ref, data) => (ops.push(() => applyUpdate(ref.path, data)), tx),
    delete: (ref) => (ops.push(() => store.delete(ref.path)), tx)
  };
  const result = await fn(tx);
  ops.forEach((op) => op());
  notify();
  return result;
}
