// =====================================================================
//  Modo demonstração: banco de dados em memória
//  Os dados ficam só nesta aba do navegador (sessionStorage) e somem
//  ao sair da demonstração. Nada é enviado ao Firebase real.
// =====================================================================
import { buildSeed } from "./data.js";

// Mesmas chaves do index.html (separadas por pasta: oficial x dev/)
const KEY = window.__LOUVOR_DEMO_KEY || "louvorDemo:" + location.pathname.replace(/[^/]*$/, "");
const DB_KEY = KEY + ":db:v8"; // v2: dados dentro de igrejas/{id}; v3: painel do dono; v4: assinatura no cartão; v5: ministérios (2.0); v6: pendências; v7: horários dos cultos; v8: líder do Louvor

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

// --- Igrejas de demonstração --------------------------------------------
// Os dados de exemplo ficam em igrejas/demo-igreja/... (como no app real).
// Há também uma 2ª igreja (para testar a troca) e uma 3ª só com código
// (para testar "entrar por código": LUZ123).
export const DEMO_IGREJA = "demo-igreja";
function tenantSeed(rows) {
  const day = 864e5, ago = (d) => Timestamp.fromMillis(Date.now() - d * day);
  const out = [];
  for (const [path, data] of rows) {
    if (path.startsWith("meta/")) continue;
    const p = path.startsWith("users/") ? path.replace(/^users\//, "membros/") : path;
    out.push([`igrejas/${DEMO_IGREJA}/${p}`, data]);
  }
  const igrejas = [
    // Assinatura no cartão (como o Asaas deixaria): faixa 16 a 25, próxima cobrança em 18 dias
    { id: DEMO_IGREJA, nome: "Igreja Monte Sião", cidade: "Sorocaba", uf: "SP", codigo: "DEMO24",
      plano: { status: "ativa", limite: 25, ativaAte: Timestamp.fromMillis(Date.now() + 23 * day) },
      assinatura: { status: "ativa", limite: 25, valor: 19.9, proximoVencimento: new Date(Date.now() + 18 * day).toISOString().slice(0, 10), ultimoPagamento: new Date(Date.now() - 12 * day).toISOString().slice(0, 10) } },
    { id: "demo-igreja-2", nome: "Ministério Vida Nova", cidade: "Votorantim", uf: "SP", codigo: "VIDA77", plano: { status: "teste", testeAte: Timestamp.fromMillis(Date.now() - 3 * day) } },
    { id: "demo-igreja-3", nome: "Louvor Luz do Vale", cidade: "Itu", uf: "SP", codigo: "LUZ123", plano: { status: "teste", testeAte: Timestamp.fromMillis(Date.now() + 20 * day) } }
  ];
  for (const { id, ...ig } of igrejas) {
    out.push([`igrejas/${id}`, { ...ig, criadoPor: DEMO_PERSONAS.admin.uid, criadoEm: ago(200) }]);
    const lista = id === DEMO_IGREJA
      ? [["louvor", "Louvor", "🎤"], ["audio", "Áudio", "🎚️"], ["recepcao", "Recepção", "🤝"], ["infantil", "Infantil", "🧸"]]
      : [["louvor", "Louvor", "🎤"]];
    out.push([`codigos/${ig.codigo}`, { igrejaId: id, nome: ig.nome, ministerios: lista.map(([mid, nome, emoji]) => ({ id: mid, nome, emoji })) }]);
  }
  // "Minhas igrejas" de cada pessoa da igreja principal
  const main = igrejas[0];
  for (const [path, m] of out.slice()) {
    const mm = path.match(/^igrejas\/demo-igreja\/membros\/([^/]+)$/);
    if (!mm) continue;
    out.push([`contas/${mm[1]}`, { email: m.email, nome: m.name, perfil: { name: m.name, phone: m.phone || "", birthday: m.birthday || "" } }]);
    out.push([`contas/${mm[1]}/igrejas/${DEMO_IGREJA}`, { nome: main.nome, cidade: main.cidade, entrouEm: ago(120) }]);
  }
  // 2ª igreja: a Admin da demonstração também é Admin lá. O teste grátis
  // acabou e ela tem 5 usuários (limite do plano grátis) + 1 pedido.
  const a = DEMO_PERSONAS.admin;
  const ig2 = "igrejas/demo-igreja-2";
  out.push([`${ig2}/membros/${a.uid}`, { name: a.name, email: a.email, phone: "(15) 90000-0001", birthday: "1988-01-10", functions: ["Ministro", "Vocalista"], role: "admin", active: true, status: "approved", createdAt: ago(60) }]);
  out.push([`${ig2}/membros/demo-vn-1`, { name: "Otávio Mendes", email: "otavio@demo.louvor", phone: "(15) 90000-0101", birthday: "1980-08-08", functions: ["Ministro", "Violão"], role: "ministro", active: true, status: "approved", createdAt: ago(90) }]);
  out.push([`${ig2}/membros/demo-vn-2`, { name: "Sara Vieira", email: "sara@demo.louvor", phone: "(15) 90000-0102", birthday: "1996-02-21", functions: ["Teclado", "Backing vocal"], role: "user", active: true, status: "approved", createdAt: ago(80) }]);
  out.push([`${ig2}/membros/demo-vn-3`, { name: "Davi Moreira", email: "davi@demo.louvor", phone: "(15) 90000-0103", birthday: "1994-04-04", functions: ["Bateria"], role: "user", active: true, status: "approved", createdAt: ago(70) }]);
  out.push([`${ig2}/membros/demo-vn-4`, { name: "Ester Lima", email: "ester@demo.louvor", phone: "(15) 90000-0104", birthday: "1999-09-09", functions: ["Vocalista"], role: "user", active: true, status: "approved", createdAt: ago(65) }]);
  out.push([`${ig2}/membros/demo-vn-5`, { name: "Noemi Reis", email: "noemi@demo.louvor", phone: "(15) 90000-0105", birthday: "2001-01-15", functions: ["Baixo"], role: "user", active: true, status: "pending", createdAt: ago(1) }]);
  out.push([`${ig2}/songs/vn-song-1`, { title: "Grande é o Senhor", artist: "Exemplo", key: "G", bpm: 72, tags: [], createdAt: ago(50), createdBy: "demo-vn-1" }]);
  out.push([`contas/${a.uid}/igrejas/demo-igreja-2`, { nome: "Ministério Vida Nova", cidade: "Votorantim", entrouEm: ago(60) }]);

  // Painel do dono (só na versão de teste): a Admin da demonstração é a
  // "dona" do Escala Sim e vê mais alguns ministérios fictícios.
  if (window.__LOUVOR_DEV) {
    out.push(["plataforma/config", { admins: [a.uid] }]);
    const extras = [
      ["demo-igreja-4", "Ministério Graça Viva", "Campinas", "SP", "GRACA5", { status: "ativa", limite: 15 }, 40, ["Paulo Santos", "Rute Alves", "Caleb Dias", "Mirian Souza", "Josué Lopes", "Ana Clara", "Levi Rocha", "Dora Melo"]],
      ["demo-igreja-5", "Louvor Rocha Eterna", "Jundiaí", "SP", "ROCHA8", { status: "bloqueada" }, 90, ["Samuel Prado", "Lia Costa"]],
      ["demo-igreja-6", "Adoração Shalom", "Salto", "SP", "SHALOM", { status: "teste", testeAte: Timestamp.fromMillis(Date.now() + 12 * day) }, 3, ["Natan Reis", "Eva Moura", "Tiago Luz"]],
      ["demo-igreja-7", "Ministério Ágape", "Tatuí", "SP", "AGAPE2", { status: "teste", testeAte: Timestamp.fromMillis(Date.now() - 30 * day) }, 45, ["Gideão Pires", "Ana Beatriz", "Isaque Moraes", "Raquel Torres", "Joel Barros", "Marta Cruz", "Davi Neves"]]
    ];
    for (const [id, nome, cidade, uf, codigo, plano, dias, pessoas] of extras) {
      const uids = pessoas.map((n, i) => `${id}-p${i}`);
      out.push([`igrejas/${id}`, { nome, cidade, uf, codigo, plano, criadoPor: uids[0], criadoEm: ago(dias), contagem: { ativos: pessoas.length } }]);
      out.push([`codigos/${codigo}`, { igrejaId: id, nome }]);
      pessoas.forEach((n, i) => {
        const email = n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ".") + "@demo.louvor";
        out.push([`igrejas/${id}/membros/${uids[i]}`, { name: n, email, phone: `(15) 90000-${String(200 + i).padStart(4, "0")}`, functions: ["Vocalista"], role: i === 0 ? "admin" : i === 1 ? "ministro" : "user", active: true, status: i === pessoas.length - 1 && i > 2 ? "pending" : "approved", createdAt: ago(dias - 1) }]);
      });
    }
  }
  return out;
}

// --- Armazenamento ------------------------------------------------------
function load() {
  try {
    const raw = sessionStorage.getItem(DB_KEY);
    if (raw) return new Map(JSON.parse(raw, reviver));
  } catch {}
  const seed = new Map(tenantSeed(buildSeed(Timestamp, DEMO_PERSONAS)).map(([p, d]) => [p, clone(d)]));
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

const clearIgrejaChoice = () => Object.keys(sessionStorage).filter((k) => k.startsWith("escalasim:")).forEach((k) => sessionStorage.removeItem(k));

export function exitDemo() {
  clearIgrejaChoice();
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
  clearIgrejaChoice();
  sessionStorage.removeItem(DB_KEY);
  location.hash = "#/dashboard";
  location.reload();
}

// Disponível para o app (faixa "Modo demonstração")
window.__louvorDemoApi = { personas: DEMO_PERSONAS, switchPersona, exitDemo, restartDemo };
