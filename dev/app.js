// =====================================================================
//  app.js - Escala Sim
//  SPA em JavaScript puro (ES Modules) + Firebase Auth + Cloud Firestore
// =====================================================================
import { app, auth, db, isConfigured, firebaseConfig } from "./firebase-config.js";
import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail, updateProfile,
  GoogleAuthProvider, OAuthProvider, signInWithPopup, linkWithPopup, sendEmailVerification, reload,
  linkWithCredential, reauthenticateWithPopup, revokeAccessToken, getAdditionalUserInfo
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { ehEmailOculto, nomeDaApple, nomeParaSalvar, mensagemErroSocial, proximoPassoContaExistente, podeLigarPendente, MSG_APPLE_PENDENTE } from "./auth-logic.js";
import {
  collection, doc, getDoc, getDocs, onSnapshot, addDoc as fsAddDoc, setDoc as fsSetDoc, updateDoc as fsUpdateDoc, deleteDoc as fsDeleteDoc,
  runTransaction, serverTimestamp, writeBatch as fsWriteBatch, query, orderBy, limitToLast, increment, deleteField, where, Timestamp, collectionGroup
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { Metronome, MetronomePanel } from "./metronome.js";
import { pushStatus, enablePush, disablePush, refreshPush, forgetDevice } from "./push.js";

// ---------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------
const APP_NAME = "Escala Sim";
// Ícone do sistema (também usado como favicon/ícone do app em index.html)
const LOGO_SRC = "assets/logo.png"; // logo padrão do Escala Sim
// Modo demonstração (dados fictícios, ver pasta demo/): "admin" | "ministro" | "user" | ""
const DEMO = window.__LOUVOR_DEMO || "";
// Versão de teste (pasta dev/): sempre em modo demonstração
const IS_DEV = !!window.__LOUVOR_DEV;
const DEMO_PERSONAS = [
  { key: "admin", name: "Marina Costa", role: "Admin", emoji: "👑", text: "Vê e gerencia tudo: membros, aprovação de cadastros, escalas, agenda e relatórios." },
  { key: "ministro", name: "Lucas Almeida", role: "Ministro", emoji: "🎤", text: "Monta escalas, escolhe as músicas, cuida do repertório e da agenda." },
  { key: "user", name: "Rafa Souza", role: "Membro", emoji: "🥁", text: "Vê as próprias escalas, conversa no chat e marca as datas em que não pode." }
];

const ROLES = {
  admin: { label: "Admin", cls: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
  ministro: { label: "Ministro", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  user: { label: "User", cls: "bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300" }
};

// Funções do Louvor (instrumentos). "Áudio" virou um ministério na versão 2.0.
const FUNCTIONS_BASE = ["Ministro", "Vocalista", "Backing vocal", "Violão", "Guitarra", "Baixo", "Teclado", "Bateria", "Cajon", "Saxofone"];
// Base + "Outros instrumentos" que o líder do Louvor cadastra em Escalas → Configurar (ministerios/louvor.funcoes)
function louvorFns() {
  const extra = (state.ministerios?.find((m) => m.id === "louvor")?.funcoes || []).map((f) => String(f).trim()).filter(Boolean);
  return [...new Set([...FUNCTIONS_BASE, ...extra])];
}

const FUNCTION_STYLE = {
  "Ministro": { icon: "🎤", cls: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" },
  "Vocalista": { icon: "🎙️", cls: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-500/15 dark:text-fuchsia-300" },
  "Backing vocal": { icon: "🎶", cls: "bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300" },
  "Violão": { icon: "🪕", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  "Guitarra": { icon: "🎸", cls: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300" },
  "Baixo": { icon: "🎸", cls: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" },
  "Teclado": { icon: "🎹", cls: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" },
  "Bateria": { icon: "🥁", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  "Cajon": { icon: "🪘", cls: "bg-lime-100 text-lime-700 dark:bg-lime-500/15 dark:text-lime-300" },
  "Saxofone": { icon: "🎷", cls: "bg-yellow-100 text-yellow-800 dark:bg-yellow-500/15 dark:text-yellow-300" },
  "Áudio": { icon: "🎚️", cls: "bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300" }
};

const SONG_TAGS = ["Celebração", "Adoração", "Abertura", "Ceia", "Oferta", "Apelo", "Encerramento"];
const TAG_STYLE = {
  "Celebração": "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  "Adoração": "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  "Abertura": "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  "Ceia": "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  "Oferta": "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  "Apelo": "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  "Encerramento": "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300"
};

const MUSIC_KEYS = [
  "C", "C#", "Db", "D", "D#", "Eb", "E", "F", "F#", "Gb", "G", "G#", "Ab", "A", "A#", "Bb", "B",
  "Cm", "C#m", "Dm", "D#m", "Ebm", "Em", "Fm", "F#m", "Gm", "G#m", "Am", "A#m", "Bbm", "Bm"
];

const SCHEDULE_TITLES = ["Culto de Domingo - Manhã", "Culto de Domingo - Noite", "Quinta-feira", "Culto de Jovens", "Ensaio", "Evento Especial", "Conferência"];

const EVENT_TYPES = {
  "Culto": { dot: "bg-brand-500", cls: "bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300" },
  "Evento": { dot: "bg-amber-500", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  "Ensaio": { dot: "bg-sky-500", cls: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" },
  "Conferência": { dot: "bg-fuchsia-500", cls: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-500/15 dark:text-fuchsia-300" },
  "Reunião": { dot: "bg-emerald-500", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  "Outro": { dot: "bg-slate-400", cls: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" }
};

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const ROTEIRO_TEMPLATE =
`18:00 - Passagem de som
18:40 - Oração com a equipe
19:00 - Abertura / Celebração
19:20 - Adoração
19:40 - Avisos e Oferta
20:00 - Palavra
21:00 - Apelo / Ministração final`;

function todayISOInit() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }

// ---------------------------------------------------------------------
// Estado global
// ---------------------------------------------------------------------
const state = {
  authUser: null,
  // Multi-igreja: igreja aberta, conta e "minhas igrejas"
  igrejaId: null, igreja: null, conta: null, minhasIgrejas: [],
  accountUnsubs: [], igrejaUnsub: null, invitesChecked: false,
  profile: null,
  users: [],
  songs: [],
  schedules: [],
  unavail: [],
  events: [],
  loaded: { users: false, songs: false, schedules: false, unavail: false, events: false },
  unsubs: [],
  profileUnsub: null,
  pendingProfile: null,
  invites: [], // convites de recadastro (apenas Admin)
  ensuring: null,
  shellRendered: false,
  currentView: null,
  pendingBlocks: new Set(),
  // Ministérios da igreja (versão 2.0)
  ministerios: [], minLoaded: false, minListUnsub: null, minEscalas: {}, minEscalasLoaded: {}, minUnsubs: {}, pendencias: {}, pendUnsubs: {}, ocupMin: {}, ocupLouvor: [], ocupUnsubs: {},
  filters: {
    escalas: { scope: "all", when: "week", q: "", ym: todayISOInit().slice(0, 7) },
    repertorio: { q: "", key: "", tag: "" },
    membros: { q: "", fn: "", min: "", wa: "" },
    relatorios: { preset: "90", start: "", end: "", minister: "", rankSort: "desc" },
    agenda: { ym: todayISOInit().slice(0, 7), selected: todayISOInit() },
    indisp: { ym: todayISOInit().slice(0, 7), period: "month", q: "", target: null },
    min: {}
  }
};

const metronome = new Metronome();
const metroPanel = new MetronomePanel(metronome);

// ---------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => toISO(new Date());
const parseISO = (s) => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
// Semana de domingo a sábado que contém a data
const weekRange = (iso) => { const start = addDays(iso, -parseISO(iso).getDay()); return [start, addDays(start, 6)]; };
const fmtDate = (iso, opts = { day: "2-digit", month: "2-digit", year: "numeric" }) => iso ? parseISO(iso).toLocaleDateString("pt-BR", opts) : "—";
const fmtLong = (iso) => fmtDate(iso, { weekday: "long", day: "numeric", month: "long" });
const fmtWeekdayShort = (iso) => fmtDate(iso, { weekday: "short" }).replace(".", "");
const fmtMonthShort = (iso) => fmtDate(iso, { month: "short" }).replace(".", "");
const fmtMonthYear = (iso) => fmtDate(iso, { month: "long", year: "numeric" });
const capitalize = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "";
const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
const byName = (a, b) => String(a.name || "").localeCompare(String(b.name || ""), "pt-BR");
const scheduleKey = (s) => `${s.date || ""} ${s.time || "00:00"}`;
const bySchedAsc = (a, b) => scheduleKey(a).localeCompare(scheduleKey(b));
const bySchedDesc = (a, b) => scheduleKey(b).localeCompare(scheduleKey(a));
const lastDayOfMonth = (ym) => { const [y, m] = ym.split("-").map(Number); return `${ym}-${pad(new Date(y, m, 0).getDate())}`; };
const shiftMonth = (ym, n) => { const [y, m] = ym.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);
const daysUntil = (iso) => Math.round((parseISO(iso) - parseISO(todayISO())) / 86400000);

const AVATAR_COLORS = ["bg-violet-500", "bg-sky-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500", "bg-indigo-500", "bg-teal-500", "bg-fuchsia-500", "bg-orange-500"];
const avatarColor = (seed) => { let h = 0; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AVATAR_COLORS[h % AVATAR_COLORS.length]; };
// Foto de perfil: 1º a da conta Google (membros/{uid}.fotoGoogle, atualizada
// a cada login), 2º a enviada pela pessoa (membros/{uid}.foto, JPEG pequeno
// guardado no próprio cadastro). Sem foto: iniciais coloridas.
const FOTO_GOOGLE_RE = /^https:\/\/lh\d+\.googleusercontent\.com\/[^"'<>\s]+$/;
const FOTO_MANUAL_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const fotoGoogleOk = (url) => typeof url === "string" && (FOTO_GOOGLE_RE.test(url) || (DEMO && /^demo\/fotos\/[a-z0-9-]+\.svg$/.test(url)));
function fotoDe(user) {
  const id = user?.id || user?.uid;
  // Cadastro completo (tem "role") usa os próprios campos; {id, name} busca o cadastro
  const u = user && ("role" in user || "fotoGoogle" in user || "foto" in user) ? user : (id && typeof userById === "function" ? userById(id) : null) || user;
  if (!u) return "";
  if (!u.fotoGoogleOff && fotoGoogleOk(u.fotoGoogle)) return u.fotoGoogle;
  if (typeof u.foto === "string" && FOTO_MANUAL_RE.test(u.foto)) return u.foto;
  return "";
}
const avatar = (user, size = "h-9 w-9 text-xs") => {
  const f = fotoDe(user);
  if (f) return `<img src="${esc(f)}" alt="" loading="lazy" referrerpolicy="no-referrer" class="${size} inline-block shrink-0 rounded-full bg-slate-200 object-cover ring-2 ring-white dark:bg-slate-700 dark:ring-slate-900">`;
  return avatarIniciais(user, size);
};
const avatarIniciais = (user, size = "h-9 w-9 text-xs") =>
  `<span class="${size} ${avatarColor(user?.id || user?.uid || user?.name)} inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-white dark:ring-slate-900">${esc(initials(user?.name))}</span>`;

// Logo: o padrão do Escala Sim, ou a logo que a igreja enviou
const logoMark = (box = "h-10 w-10", src = LOGO_SRC) =>
  `<img src="${esc(src)}" alt="Logo" class="${box} shrink-0 ${src === LOGO_SRC ? "object-contain" : "rounded-xl object-cover"}" width="192" height="192">`;
const igrejaLogo = (ig = state.igreja) => ig?.logo || LOGO_SRC;

const phoneDigits = (p) => String(p || "").replace(/\D/g, "");
const waLink = (phone, text = "") => {
  let d = phoneDigits(phone);
  if (!d) return "";
  if (d.length <= 11) d = "55" + d; // padrão Brasil
  return `https://wa.me/${d}${text ? "?text=" + encodeURIComponent(text) : ""}`;
};
const formatPhone = (p) => {
  const d = phoneDigits(p);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return p || "";
};
const cifraUrlFor = (song) => song?.cifraUrl
  ? song.cifraUrl
  : `https://www.cifraclub.com.br/?q=${encodeURIComponent(`${song?.title || ""} ${song?.artist || ""}`.trim())}`;

const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

// ---------------------------------------------------------------------
// Permissões (RBAC) - espelham o firestore.rules
// ---------------------------------------------------------------------
const myId = () => state.authUser?.uid;
// Caminhos dentro da igreja aberta: igrejas/{igrejaId}/...
const igCol = (...segs) => collection(db, "igrejas", state.igrejaId, ...segs);
const igDoc = (...segs) => doc(db, "igrejas", state.igrejaId, ...segs);

// Ministério em "somente leitura": nenhuma gravação dentro dele, exceto o
// Admin ajustando a equipe (desativar membros para voltar ao limite).
// (As regras do Firestore repetem essa trava no servidor.)
function assertWritable(ref) {
  if (!ref?.path || !state.igrejaId || !igrejaReadOnly()) return;
  const pre = `igrejas/${state.igrejaId}/`;
  if (!ref.path.startsWith(pre)) return;
  if (isAdmin() && ref.path.startsWith(pre + "membros/")) return;
  throw Object.assign(new Error(readOnlyMsg()), { code: "escalasim/read-only" });
}
const guarded = (ref, fn) => { try { assertWritable(ref); } catch (e) { return Promise.reject(e); } return fn(); };
const setDoc = (ref, ...a) => guarded(ref, () => fsSetDoc(ref, ...a));
const addDoc = (ref, ...a) => guarded(ref, () => fsAddDoc(ref, ...a));
const updateDoc = (ref, ...a) => guarded(ref, () => fsUpdateDoc(ref, ...a));
const deleteDoc = (ref, ...a) => guarded(ref, () => fsDeleteDoc(ref, ...a));
function writeBatch(dbi) {
  const b = fsWriteBatch(dbi);
  let blocked = null;
  const chk = (ref) => { try { assertWritable(ref); } catch (e) { blocked ||= e; } };
  const w = {
    set: (ref, ...a) => (chk(ref), b.set(ref, ...a), w),
    update: (ref, ...a) => (chk(ref), b.update(ref, ...a), w),
    delete: (ref) => (chk(ref), b.delete(ref), w),
    commit: () => (blocked ? Promise.reject(blocked) : b.commit())
  };
  return w;
}
const myRole = () => state.profile?.role || "user";
const isAdmin = () => myRole() === "admin";
const isMinistro = () => myRole() === "ministro";

const can = {
  manageMembers: () => isAdmin(),
  createSchedule: () => isAdmin() || isMinistro() || lideraMin(LOUVOR_ID),
  editScheduleFull: (s) => isAdmin() || lideraMin(LOUVOR_ID) || (isMinistro() && s?.createdBy === myId()),
  deleteSchedule: (s) => isAdmin() || lideraMin(LOUVOR_ID) || (isMinistro() && s?.createdBy === myId()),
  // Músicas e comentários: quem está na escala, além de Admin e do Ministro que a criou
  editSetlist: (s) => !!s && (isMine(s) || can.editScheduleFull(s)),
  createSong: () => isAdmin() || isMinistro(),
  editSong: (song) => isAdmin() || (isMinistro() && song?.createdBy === myId()),
  deleteSong: () => isAdmin(),
  viewReports: () => isAdmin() || isMinistro(),
  manageUnavail: (u) => isAdmin() || u?.userId === myId(),
  createEvent: () => isAdmin() || isMinistro(),
  editEvent: (e) => isAdmin() || (isMinistro() && e?.createdBy === myId()),
  seeConflicts: () => isAdmin() || isMinistro() || lideraMin(LOUVOR_ID)
};

// ---------------------------------------------------------------------
// Ícones (SVG inline - estilo Heroicons outline)
// ---------------------------------------------------------------------
const ICONS = {
  shield: "M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z",
  home: "m2.25 12 8.954-8.955a1.126 1.126 0 0 1 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25",
  agenda: "M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5m-9-6h.008v.008H12v-.008ZM12 15h.008v.008H12V15Zm0 2.25h.008v.008H12v-.008ZM9.75 15h.008v.008H9.75V15Zm0 2.25h.008v.008H9.75v-.008ZM7.5 15h.008v.008H7.5V15Zm0 2.25h.008v.008H7.5v-.008Zm6.75-4.5h.008v.008h-.008v-.008Zm0 2.25h.008v.008h-.008V15Zm0 2.25h.008v.008h-.008v-.008Zm2.25-4.5h.008v.008H16.5v-.008Zm0 2.25h.008v.008H16.5V15Z",
  calendar: "M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5",
  music: "m9 9 10.5-3m0 6.553v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 1 1-.99-3.467l2.31-.66a2.25 2.25 0 0 0 1.632-2.163Zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 0 1-.99-3.467l2.31-.66A2.25 2.25 0 0 0 9 15.553Z",
  metronome: "M12 6v6l3.5 3.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  audio: "M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z",
  eye: "M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  eyeOff: "M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88",
  bell: "M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0",
  more: "M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5",
  users: "M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z",
  block: "M18.364 18.364A9 9 0 0 0 5.636 5.636m12.728 12.728A9 9 0 0 1 5.636 5.636m12.728 12.728L5.636 5.636",
  chart: "M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z",
  user: "M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z",
  sun: "M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z",
  moon: "M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z",
  logout: "M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9",
  plus: "M12 4.5v15m7.5-7.5h-15",
  edit: "m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10",
  trash: "m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0",
  up: "m4.5 15.75 7.5-7.5 7.5 7.5",
  down: "m19.5 8.25-7.5 7.5-7.5-7.5",
  x: "M6 18 18 6M6 6l12 12",
  youtube: "M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9ZM10 9.5v5l4.5-2.5-4.5-2.5Z",
  link: "M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244",
  external: "M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25",
  search: "m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z",
  alert: "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z",
  check: "m4.5 12.75 6 6 9-13.5",
  clock: "M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  chat: "M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z",
  send: "M6 12 3.269 3.125A59.769 59.769 0 0 1 21.485 12 59.768 59.768 0 0 1 3.27 20.875L5.999 12Zm0 0h7.5",
  share: "M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z",
  list: "M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z",
  phone: "M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z",
  cake: "M12 8.25v-1.5m0 1.5c-1.355 0-2.697.056-4.024.166C6.845 8.51 6 9.473 6 10.608v2.513m6-4.871c1.355 0 2.697.056 4.024.166C17.155 8.51 18 9.473 18 10.608v2.513M15 8.25v-1.5m-6 1.5v-1.5m12 9.75-1.5.75a3.354 3.354 0 0 1-3 0 3.354 3.354 0 0 0-3 0 3.354 3.354 0 0 1-3 0 3.354 3.354 0 0 0-3 0 3.354 3.354 0 0 1-3 0L3 16.5m15-3.379a48.474 48.474 0 0 0-6-.371c-2.032 0-4.034.126-6 .371m12 0c.39.049.777.102 1.163.16 1.07.16 1.837 1.094 1.837 2.175v5.169c0 .621-.504 1.125-1.125 1.125H4.125A1.125 1.125 0 0 1 3 20.625v-5.17c0-1.08.768-2.014 1.837-2.174A47.78 47.78 0 0 1 6 13.12M12.265 3.11a.375.375 0 1 1-.53 0L12 2.845l.265.265Z",
  back: "M15.75 19.5 8.25 12l7.5-7.5",
  chevron: "m8.25 4.5 7.5 7.5-7.5 7.5",
  play: "M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z"
};
const icon = (name, cls = "h-5 w-5") =>
  `<svg class="${cls}" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="${ICONS[name] || ""}"/></svg>`;

// ---------------------------------------------------------------------
// Classes de UI reutilizáveis
// ---------------------------------------------------------------------
const UI = {
  btn: "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50",
  get primary() { return this.btn + " bg-brand-600 text-white shadow-sm shadow-brand-600/25 hover:bg-brand-700"; },
  get secondary() { return this.btn + " bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"; },
  get danger() { return this.btn + " bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"; },
  get ghost() { return this.btn + " text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"; },
  iconBtn: "inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 active:scale-95 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200",
  input: "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100",
  label: "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400",
  card: "rounded-2xl border border-slate-200/70 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900",
  chip: "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
  pill: (active) => "shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition " +
    (active ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-800")
};

const roleBadge = (role) => { const r = ROLES[role] || ROLES.user; return `<span class="${UI.chip} ${r.cls}">${r.label}</span>`; };
const fnBadge = (fn) => { const f = FUNCTION_STYLE[fn] || { icon: "🎵", cls: "bg-slate-100 text-slate-600" }; return `<span class="${UI.chip} ${f.cls}">${f.icon} ${esc(fn)}</span>`; };
const tagBadge = (t) => `<span class="${UI.chip} ${TAG_STYLE[t] || "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}">${esc(t)}</span>`;
const keyBadge = (k) => k ? `<span class="${UI.chip} bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200 dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-500/30">Tom ${esc(k)}</span>` : "";
const bpmBadge = (b) => b ? `<span class="${UI.chip} bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">${esc(b)} BPM</span>` : "";

const emptyState = (emoji, title, text = "", action = "") => `
  <div class="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 px-6 py-12 text-center dark:border-slate-800">
    <div class="text-4xl">${emoji}</div>
    <p class="mt-3 font-semibold text-slate-700 dark:text-slate-200">${title}</p>
    ${text ? `<p class="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">${text}</p>` : ""}
    ${action ? `<div class="mt-4">${action}</div>` : ""}
  </div>`;

const loadingBlock = () => `<div class="flex justify-center py-16"><div class="spinner"></div></div>`;

// ---------------------------------------------------------------------
// Toasts e Modais
// ---------------------------------------------------------------------
function toast(message, type = "success", ms = 3200) {
  const styles = {
    success: { cls: "bg-emerald-600", ic: "check" },
    error: { cls: "bg-rose-600", ic: "alert" },
    warning: { cls: "bg-amber-500", ic: "alert" },
    info: { cls: "bg-slate-800", ic: "clock" }
  }[type] || { cls: "bg-slate-800", ic: "check" };
  const el = document.createElement("div");
  el.className = `pointer-events-auto animate-toast flex w-full max-w-sm items-start gap-3 rounded-2xl ${styles.cls} px-4 py-3 text-sm font-medium text-white shadow-xl`;
  el.innerHTML = `${icon(styles.ic, "h-5 w-5 shrink-0")}<span class="flex-1">${esc(message)}</span>`;
  el.addEventListener("click", () => el.remove());
  $("#toasts").appendChild(el);
  setTimeout(() => { el.style.transition = "opacity .3s"; el.style.opacity = "0"; setTimeout(() => el.remove(), 300); }, ms);
}

const MODAL_SIZES = { sm: "sm:max-w-md", md: "sm:max-w-lg", lg: "sm:max-w-2xl", xl: "sm:max-w-4xl" };

function openModal({ title, body, footer = "", size = "md", onClose } = {}) {
  const root = document.createElement("div");
  root.dataset.modal = "1";
  root.className = "fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4";
  root.innerHTML = `
    <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-sm animate-fade" data-close></div>
    <div role="dialog" aria-modal="true" style="max-height: 94vh; max-height: calc(100dvh - 1.5rem)" class="relative flex w-full ${MODAL_SIZES[size] || MODAL_SIZES.md} flex-col rounded-t-3xl bg-white shadow-2xl animate-sheet dark:bg-slate-900 sm:max-h-[90vh] sm:rounded-3xl">
      <div class="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <h3 class="truncate text-lg font-bold text-slate-900 dark:text-white">${title}</h3>
        <button type="button" class="${UI.iconBtn}" data-close aria-label="Fechar">${icon("x")}</button>
      </div>
      <div class="thin-scroll flex-1 overflow-y-auto px-5 py-5" data-body>${body}</div>
      ${footer ? `<div class="safe-bottom flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-3 dark:border-slate-800" data-footer>${footer}</div>` : ""}
    </div>`;
  document.body.appendChild(root);
  document.body.classList.add("overflow-hidden");
  const onKey = (e) => { if (e.key === "Escape" && root === $$("[data-modal]").pop()) close(); };
  function close() {
    root.remove();
    document.removeEventListener("keydown", onKey);
    if (!$("[data-modal]")) document.body.classList.remove("overflow-hidden");
    onClose?.();
  }
  $$("[data-close]", root).forEach((b) => b.addEventListener("click", close));
  document.addEventListener("keydown", onKey);
  const firstInput = $("input:not([type=hidden]):not([readonly]), textarea, select", root);
  if (firstInput && window.matchMedia("(min-width: 640px)").matches) setTimeout(() => firstInput.focus(), 50);
  return { el: root, body: $("[data-body]", root), footer: $("[data-footer]", root), close };
}

function confirmDialog(message, { title = "Confirmar", confirmText = "Confirmar", danger = false, hideCancel = false } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const m = openModal({
      title: esc(title),
      size: "sm",
      body: `<p class="text-sm leading-relaxed text-slate-600 dark:text-slate-300">${message}</p>`,
      footer: `${hideCancel ? "" : `<button class="${UI.secondary}" data-no>Cancelar</button>`}<button class="${danger ? UI.btn + " bg-rose-600 text-white hover:bg-rose-700" : UI.primary}" data-yes>${esc(confirmText)}</button>`,
      onClose: () => { if (!answered) resolve(false); }
    });
    $("[data-no]", m.el)?.addEventListener("click", () => m.close());
    $("[data-yes]", m.el).addEventListener("click", () => { answered = true; m.close(); resolve(true); });
  });
}

async function withBusy(button, fn) {
  const original = button?.innerHTML;
  if (button) { button.disabled = true; button.innerHTML = `<span class="spinner !h-4 !w-4 !border-2"></span> Salvando…`; }
  try { return await fn(); }
  finally { if (button && document.body.contains(button)) { button.disabled = false; button.innerHTML = original; } }
}

function firebaseErrorMessage(err) {
  const code = err?.code || "";
  if (code === "escalasim/read-only") return err.message;
  const map = {
    "auth/invalid-email": "E-mail inválido.",
    "auth/user-disabled": "Este usuário foi desativado.",
    "auth/user-not-found": "Usuário não encontrado.",
    "auth/wrong-password": "Senha incorreta.",
    "auth/invalid-credential": "E-mail ou senha incorretos.",
    "auth/email-already-in-use": "Este e-mail já está cadastrado.",
    "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.",
    "auth/too-many-requests": "Muitas tentativas. Aguarde alguns minutos.",
    "auth/network-request-failed": "Falha de conexão. Verifique sua internet.",
    "permission-denied": "Você não tem permissão para esta ação.",
    "unavailable": "Sem conexão com o servidor. Tente novamente."
  };
  return map[code] || err?.message || "Ocorreu um erro inesperado.";
}

// ---------------------------------------------------------------------
// Login com Google, Microsoft e Apple (sempre por popup). O authDomain do
// Firebase (auth.escalasim.com.br) é outra origem que não a do app
// (app.escalasim.com.br), então NÃO usamos signInWithRedirect: navegadores
// que bloqueiam armazenamento de terceiros (Safari, por exemplo) quebram esse fluxo.
// As regras de decisão (erros, nome, e-mail oculto, conta existente) ficam
// em auth-logic.js, que tem testes.
// ---------------------------------------------------------------------
const GOOGLE_ICON = `<svg class="h-5 w-5 shrink-0" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
const MICROSOFT_ICON = `<svg class="h-5 w-5 shrink-0" viewBox="0 0 21 21" aria-hidden="true"><path fill="#F25022" d="M1 1h9v9H1z"/><path fill="#7FBA00" d="M11 1h9v9h-9z"/><path fill="#00A4EF" d="M1 11h9v9H1z"/><path fill="#FFB900" d="M11 11h9v9h-9z"/></svg>`;
// Logo da Apple em currentColor: preto no botão claro, branco no escuro (diretrizes da Apple)
const APPLE_ICON = `<svg class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>`;

// Provedores sociais aceitos (precisam estar ativados no Firebase Authentication)
const PROVEDORES = {
  google: { id: "google.com", nome: "Google", icon: GOOGLE_ICON },
  microsoft: { id: "microsoft.com", nome: "Microsoft", icon: MICROSOFT_ICON },
  apple: { id: "apple.com", nome: "Apple", icon: APPLE_ICON }
};
const provedorPorId = (id) => Object.entries(PROVEDORES).find(([, p]) => p.id === id)?.[0];
// "o Google", "a Microsoft", "a Apple"
const comArtigo = (chave) => `${chave === "google" ? "o" : "a"} ${PROVEDORES[chave].nome}`;

// Botões sociais no mesmo estilo dos botões secundários do app (UI.secondary), com o logo de cada provedor
const SOCIAL_BASE = "items-center justify-center rounded-xl py-3 text-sm font-semibold transition active:scale-[.98] disabled:opacity-70 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700";
const socialBtnHTML = (chave, label = `Continuar com ${comArtigo(chave)}`, attr = `data-social="${chave}"`) => `
  <button type="button" ${attr} class="flex w-full gap-3 px-4 ${SOCIAL_BASE} disabled:cursor-wait">${PROVEDORES[chave].icon}<span>${label}</span></button>`;

// Tela de login: todos os provedores na mesma linha (só o ícone no celular; ícone e nome a partir de 640px)
const SOCIAL_COMPACTO = `flex min-w-0 gap-2 px-2 ${SOCIAL_BASE}`;
const socialIconBtnHTML = (chave) => `<button type="button" data-social="${chave}" data-compacto aria-label="Continuar com ${comArtigo(chave)}" title="Continuar com ${comArtigo(chave)}" class="${SOCIAL_COMPACTO} disabled:cursor-wait">${PROVEDORES[chave].icon}<span class="hidden truncate sm:inline">${PROVEDORES[chave].nome}</span></button>`;

const providerIds = (user) => (user?.providerData || []).map((p) => p.providerId);
const temProvedor = (user, chave) => providerIds(user).includes(PROVEDORES[chave].id);
const temGoogle = (user) => temProvedor(user, "google");
const temSocial = (user) => Object.keys(PROVEDORES).some((k) => temProvedor(user, k));
const temSenha = (user) => providerIds(user).includes("password");
const ehGmail = (email) => /@(gmail|googlemail)\.com$/i.test(String(email || "").trim());
function formasDeEntrar(user) {
  const f = Object.entries(PROVEDORES).filter(([k]) => temProvedor(user, k)).map(([, p]) => p.nome);
  if (temSenha(user)) f.push("e-mail e senha");
  return f.join(" ou ");
}

function provedorAuth(chave, email) {
  if (chave === "apple") {
    const p = new OAuthProvider("apple.com");
    p.addScope("email");
    p.addScope("name");
    p.setCustomParameters({ locale: "pt_BR" });
    return p;
  }
  const p = chave === "microsoft" ? new OAuthProvider("microsoft.com") : new GoogleAuthProvider();
  p.setCustomParameters(email ? { prompt: "select_account", login_hint: email } : { prompt: "select_account" });
  return p;
}

/**
 * Mensagem amigável; "" quando a pessoa só fechou ou cancelou o popup.
 * O log leva o código e a descrição do erro do provedor (ex.: AADSTS da
 * Microsoft), para diagnóstico; nunca tokens nem credenciais.
 */
function socialErrorMessage(err, nome = "o provedor") {
  const code = err?.code || "";
  const msg = mensagemErroSocial(code, nome);
  if (msg) {
    const detalhe = String(err?.message || "").replace(/(access_token|id_token|refresh_token|code)=[^&\s"]+/gi, "$1=…").slice(0, 600);
    console.error(`Login social (${nome}):`, code || "erro", detalhe);
  }
  return msg;
}

/**
 * Clique num botão de login social. O popup precisa abrir no mesmo clique,
 * sem nenhum await antes; senão o navegador o bloqueia. Evita clique duplo.
 * `tratarErro(err)` pode devolver true para dispensar a mensagem padrão.
 */
let socialOcupado = false;
function socialClick(btn, chave, abrir, depois, tratarErro) {
  if (socialOcupado) return;
  socialOcupado = true;
  let p;
  try { p = abrir(); } catch (err) { p = Promise.reject(err); }
  const nome = PROVEDORES[chave].nome;
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.setAttribute("aria-busy", "true");
  btn.innerHTML = btn.hasAttribute("data-compacto") ? `<span class="spinner !h-4 !w-4 !border-2"></span>` : `<span class="spinner !h-4 !w-4 !border-2"></span><span>Aguardando ${comArtigo(chave)}…</span>`;
  return Promise.resolve(p)
    .then((r) => depois?.(r), (err) => {
      if (tratarErro?.(err)) return;
      const msg = socialErrorMessage(err, nome);
      if (msg) toast(msg, err?.code === "auth/popup-blocked" ? "warning" : "error", 9000);
    })
    .finally(() => {
      socialOcupado = false;
      if (document.body.contains(btn)) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.innerHTML = original; }
    });
}

/** Entrar com Google, Microsoft ou Apple; o restante segue no onAuthStateChanged, como no login por senha. */
function entrarSocial(btn, chave) {
  if (chave !== "apple") return socialClick(btn, chave, () => signInWithPopup(auth, provedorAuth(chave)));
  return socialClick(btn, chave, () => signInWithPopup(auth, provedorAuth("apple")), salvarNomeApple, guardarApplePendente);
}

/** A Apple só manda o nome na primeira autorização: salva nessa hora, sem sobrescrever um nome existente. */
async function salvarNomeApple(result) {
  const u = result?.user;
  if (!u) return;
  const nome = nomeParaSalvar(u.displayName, nomeDaApple(result, getAdditionalUserInfo));
  if (nome) await updateProfile(u, { displayName: nome }).catch((err) => console.warn("Apple: nome não salvo", err?.code || ""));
}

/**
 * Apple com e-mail que já tem conta: guarda a credencial só na memória desta
 * aba e pede para entrar pelo método original. Depois de entrar, liga a Apple
 * (a pessoa provou que controla a conta existente). Google e Microsoft só orientam.
 */
let applePendente = null;
function guardarApplePendente(err) {
  if (err?.code !== "auth/account-exists-with-different-credential") return false;
  let cred = null;
  try { cred = OAuthProvider.credentialFromError(err); } catch { cred = null; }
  if (proximoPassoContaExistente({ chave: "apple", temCredencial: !!cred }) !== "guardar") return false;
  applePendente = { cred, email: err?.customData?.email || "" };
  toast(MSG_APPLE_PENDENTE, "info", 12000);
  return true;
}
function ligarApplePendente(user) {
  const p = applePendente;
  if (!p) return;
  applePendente = null;
  if (!podeLigarPendente(p, user)) {
    if (!temProvedor(user, "apple")) toast("Você entrou com outra conta, então a Apple não foi ligada. Para ligar, use Meu perfil.", "info", 8000);
    return;
  }
  linkWithCredential(user, p.cred)
    .then(async () => {
      await reload(user).catch(() => {});
      toast("Pronto! Sua Apple foi ligada a esta conta: da próxima vez, entre com a Apple. 🙌", "success", 7000);
      if (location.hash.startsWith("#/perfil")) router();
    })
    .catch((err) => { const msg = socialErrorMessage(err, "Apple"); if (msg) toast(msg, "error", 9000); });
}

/** Quem já tem login liga outra forma de entrar (mesmo uid, mesmos dados). */
function ligarProvedor(chave, btn, onDone) {
  const u = auth.currentUser;
  if (!u) return;
  return socialClick(btn, chave, () => linkWithPopup(u, provedorAuth(chave, u.email)), async () => {
    await reload(u).catch(() => {});
    await u.getIdToken(true).catch(() => {});
    toast(`Pronto! Agora você também entra com ${comArtigo(chave)}, com os mesmos dados. 🙌`, "success", 6000);
    onDone?.();
  });
}

/** Depois de entrar com senha: quem usa Gmail recebe o convite para passar a entrar com o Google. */
function sugerirGoogle() {
  const u = auth?.currentUser;
  if (!u || temSocial(u) || !temSenha(u)) return;
  if (DEMO ? !IS_DEV : !ehGmail(u.email)) return;
  const kSessao = "escalasim:google-sugerido", kNunca = `escalasim:google-dispensado:${u.uid}`;
  if (sessionStorage.getItem(kSessao) || igStore.getItem(kNunca)) return;
  sessionStorage.setItem(kSessao, "1");
  const m = openModal({
    title: "Entre com o Google",
    size: "sm",
    body: `
      <p class="text-sm text-slate-600 dark:text-slate-300">Seu e-mail <b>${esc(u.email)}</b> é uma conta Google. Ligue a conta e passe a entrar com um toque, sem precisar lembrar a senha.</p>
      <p class="mt-2 text-sm text-slate-600 dark:text-slate-300">Suas igrejas, escalas e dados continuam os mesmos.</p>
      <div class="mt-4">${socialBtnHTML("google", "Ligar minha conta Google", "data-ligar")}</div>`,
    footer: `<button class="${UI.secondary}" data-nunca>Não perguntar de novo</button><button class="${UI.secondary}" data-close-btn>Agora não</button>`
  });
  $("[data-close-btn]", m.el).addEventListener("click", m.close);
  $("[data-nunca]", m.el).addEventListener("click", () => { igStore.setItem(kNunca, "1"); m.close(); });
  $("[data-ligar]", m.el).addEventListener("click", (e) => ligarProvedor("google", e.currentTarget, () => {
    m.close();
    if (location.hash.startsWith("#/perfil")) router();
  }));
}

// ---------------------------------------------------------------------
// Tema claro/escuro
// ---------------------------------------------------------------------
const isDark = () => document.documentElement.classList.contains("dark");
function toggleTheme() {
  const dark = !isDark();
  document.documentElement.classList.toggle("dark", dark);
  localStorage.setItem("theme", dark ? "dark" : "light");
  $$("[data-theme-icon]").forEach((el) => (el.innerHTML = icon(dark ? "sun" : "moon")));
  $$("[data-theme-label]").forEach((el) => (el.textContent = dark ? "Modo claro" : "Modo escuro"));
  syncThemeColor();
}
// Cor da barra do navegador no celular acompanha o tema escolhido no app
function syncThemeColor() {
  $$("meta[name='theme-color']").forEach((m) => { m.setAttribute("content", isDark() ? "#282828" : "#efe6de"); m.setAttribute("media", "all"); });
}

// ---------------------------------------------------------------------
// Consultas derivadas do estado
// ---------------------------------------------------------------------
const userById = (id) => state.users.find((u) => u.id === id);
// Aprovação de cadastro: "pending" (aguardando Admin), "rejected" (recusado)
// ou "approved". Cadastros antigos, sem o campo, contam como aprovados.
const userStatus = (u) => u?.status || "approved";
const isApproved = (u) => userStatus(u) === "approved";
const pendingUsers = () => state.users.filter((u) => userStatus(u) !== "approved");
const activeUsers = () => state.users.filter((u) => u.active !== false && isApproved(u));
const songById = (id) => state.songs.find((s) => s.id === id);
// Links extras (YouTube e link adicional) vêm sempre da música do repertório
// para que uma atualização no cadastro apareça em todas as escalas.
const hasExtraLinks = (it) => { const s = (it.songId && songById(it.songId)) || it; return !!(s.youtubeUrl || s.extraUrl); };
function extraLinksHTML(it, { compact = false, size = "sm" } = {}) {
  const s = (it.songId && songById(it.songId)) || it;
  const pad = size === "xs" ? "px-2 py-1.5 text-[11px]" : "px-2.5 py-1.5 text-xs";
  const out = [];
  if (s.youtubeUrl) out.push(`<a href="${esc(s.youtubeUrl)}" target="_blank" rel="noopener" title="Abrir no YouTube" class="inline-flex items-center gap-1 rounded-xl ${pad} font-bold ${compact ? "bg-white/20 text-white hover:bg-white/30" : "bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-500/15 dark:text-red-300"}">${icon("youtube", "h-3.5 w-3.5")}<span class="${size === "xs" ? "" : "hidden sm:inline"}">YouTube</span></a>`);
  if (s.extraUrl) out.push(`<a href="${esc(s.extraUrl)}" target="_blank" rel="noopener" title="${esc(s.extraLabel || "Link adicional")}" class="inline-flex max-w-[9rem] items-center gap-1 rounded-xl ${pad} font-bold ${compact ? "bg-white/20 text-white hover:bg-white/30" : "bg-slate-200/70 text-slate-700 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200"}">${icon("link", "h-3.5 w-3.5 shrink-0")}<span class="${size === "xs" ? "" : "hidden sm:inline"} truncate">${esc(s.extraLabel || "Link")}</span></a>`);
  return out.join("");
}
const scheduleById = (id) => state.schedules.find((s) => s.id === id);
const isMine = (s) => (s.participantIds || []).includes(myId());

// ---------------------------------------------------------------------
// CONFIRMAÇÃO DE PRESENÇA
// schedules/{id}.confirmations = { uid: Timestamp }. Quem está escalado
// confirma a própria presença; quem criou a escala e está nela entra
// confirmado automaticamente. Só vale para escalas de hoje em diante.
// ---------------------------------------------------------------------
const scheduleUids = (s) => [...new Set((s.participants || []).map((p) => p.uid))];
// Quem criou a escala está sempre confirmado (vale também para escalas antigas).
const isConfirmed = (s, uid) => !exigeConfirmacao(LOUVOR_ID) || uid === s.createdBy || !!(s.confirmations && s.confirmations[uid]);
const needsConfirmation = (s) => s.date >= todayISO();
const pendingUids = (s) => needsConfirmation(s) ? scheduleUids(s).filter((u) => !isConfirmed(s, u)) : [];
const iNeedToConfirm = (s) => isMine(s) && needsConfirmation(s) && !isConfirmed(s, myId());
const myPendingConfirmations = () => state.schedules.filter(iNeedToConfirm).sort(bySchedAsc);

// Ao salvar a escala: mantém as confirmações de quem continua nela,
// zera se a data ou o horário mudaram e confirma o criador escalado.
function confirmationsForSave(existing, participants, date, time) {
  const uids = new Set(participants.map((p) => p.uid));
  const creator = existing ? existing.createdBy : myId();
  const moved = existing && (existing.date !== date || (existing.time || "") !== (time || ""));
  const out = {};
  if (existing && !moved) {
    for (const [uid, at] of Object.entries(existing.confirmations || {})) if (uids.has(uid)) out[uid] = at;
  }
  if (creator && uids.has(creator) && !out[creator]) out[creator] = serverTimestamp();
  return out;
}

function confirmChip(s, uid) {
  if (!needsConfirmation(s)) return "";
  return isConfirmed(s, uid)
    ? `<span class="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" title="Presença confirmada">${icon("check", "h-3 w-3")}<span class="hidden sm:inline">Confirmado</span></span>`
    : `<span class="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" title="Ainda não confirmou">⏳<span class="hidden sm:inline">Aguardando</span></span>`;
}

// Faixa "confirme sua presença" (detalhe da escala)
function myConfirmBannerHTML(s) {
  if (!isMine(s) || !needsConfirmation(s)) return "";
  if (isConfirmed(s, myId())) {
    return `
      <div class="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200" data-no-print>
        <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">${icon("check", "h-4 w-4")}</span>
        <p class="min-w-0 flex-1"><b>Presença confirmada.</b> ${!exigeConfirmacao(LOUVOR_ID) ? "Neste ministério a confirmação é automática." : s.createdBy === myId() ? "Você criou a escala, então a confirmação foi automática." : "Obrigado! Quem criou a escala já foi avisado."}</p>
        ${s.createdBy === myId() || !exigeConfirmacao(LOUVOR_ID) ? "" : `<button data-action="confirm-schedule" data-id="${s.id}" data-undo="1" class="text-xs font-semibold text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-300">Desfazer</button>`}
      </div>`;
  }
  return `
    <div class="mt-4 flex flex-col gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100 sm:flex-row sm:items-center" role="status" data-no-print>
      <span class="text-2xl">⏳</span>
      <div class="min-w-0 flex-1">
        <p class="font-bold">Confirme sua presença</p>
        <p class="text-xs opacity-80">Você está escalado(a) como ${esc(myFunctionsIn(s).join(", "))}. Não pode ir? Marque a data em Indisponibilidade e avise quem criou a escala.</p>
      </div>
      <button data-action="confirm-schedule" data-id="${s.id}" class="${UI.btn} shrink-0 bg-emerald-600 text-white hover:bg-emerald-700">${icon("check", "h-4 w-4")} Confirmar presença</button>
    </div>`;
}
const myFunctionsIn = (s) => (s.participants || []).filter((p) => p.uid === myId()).map((p) => p.function);

function unavailabilityFor(uid, date) {
  if (!uid || !date) return null;
  return state.unavail.find((u) => u.userId === uid && u.start <= date && date <= (u.end || u.start)) || null;
}

function groupParticipants(s) {
  const groups = {};
  for (const p of s.participants || []) (groups[p.function] ||= []).push(p);
  return louvorFns().filter((f) => groups[f]).map((f) => [f, groups[f]])
    .concat(Object.keys(groups).filter((f) => !louvorFns().includes(f)).map((f) => [f, groups[f]]));
}

// Histórico: escalas passadas (inclui hoje) -> estatísticas por música
function songKey(item) { return item.songId || `free:${norm(item.title)}`; }
function computeSongStats(schedules) {
  const stats = new Map();
  for (const s of schedules) {
    for (const item of s.songs || []) {
      const k = songKey(item);
      const cur = stats.get(k) || { key: k, songId: item.songId || null, title: item.title, artist: item.artist, count: 0, last: "", lastKey: "" };
      cur.count++;
      if (s.date > cur.last) { cur.last = s.date; cur.lastKey = item.key || ""; }
      stats.set(k, cur);
    }
  }
  return stats;
}
function pastSchedules() { const t = todayISO(); return state.schedules.filter((s) => s.date <= t); }

/**
 * Conflitos de data: escalas futuras (a partir de hoje) em que um participante
 * marcou indisponibilidade. Some sozinho quando a escala é ajustada ou a data liberada.
 */
function scheduleConflicts() {
  const today = todayISO();
  const out = [];
  for (const s of state.schedules) {
    if (s.date < today) continue;
    const seen = new Set();
    for (const p of s.participants || []) {
      if (seen.has(p.uid)) continue;
      seen.add(p.uid);
      if (unavailabilityFor(p.uid, s.date)) {
        out.push({ s, uid: p.uid, name: p.name, fns: (s.participants || []).filter((x) => x.uid === p.uid).map((x) => x.function) });
      }
    }
  }
  return out.sort((a, b) => bySchedAsc(a.s, b.s));
}

function updateConflictBadge() {
  const n = allLoaded() ? (can.seeConflicts() ? scheduleConflicts().length : 0) + choquesEscalas().length : 0;
  $$("[data-conflict-badge]").forEach((el) => { el.textContent = n; el.classList.toggle("hidden", !n); });
  // Admin: cadastros aguardando aprovação (menu Membros e "Mais" no celular)
  const p = isAdmin() ? state.users.filter((u) => userStatus(u) === "pending").length : 0;
  $$("[data-pending-badge]").forEach((el) => { el.textContent = p; el.classList.toggle("hidden", !p); });
}

// Eventos da agenda / escalas / indisponibilidades em um dia
const eventsOn = (iso) => state.events.filter((e) => e.date === iso);
const schedulesOn = (iso) => state.schedules.filter((s) => s.date === iso).sort(bySchedAsc);

/**
 * Calendário mensal reutilizável.
 * cellFn(iso) deve retornar o HTML interno do dia (um <button> ou <div>).
 */
function calendarHTML(ym, cellFn) {
  const [y, m] = ym.split("-").map(Number);
  const startDow = new Date(y, m - 1, 1).getDay();
  const days = new Date(y, m, 0).getDate();
  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(`${ym}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  return `
    <div class="mb-3 flex items-center justify-between gap-2">
      <button type="button" data-cal-nav="-1" class="${UI.iconBtn}" aria-label="Mês anterior">${icon("back", "h-5 w-5")}</button>
      <div class="flex items-center gap-2">
        <h3 class="text-base font-bold text-slate-900 dark:text-white">${esc(capitalize(fmtMonthYear(ym + "-01")))}</h3>
        ${ym !== todayISO().slice(0, 7) ? `<button type="button" data-cal-nav="0" class="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">Hoje</button>` : ""}
      </div>
      <button type="button" data-cal-nav="1" class="${UI.iconBtn}" aria-label="Próximo mês">${icon("chevron", "h-5 w-5")}</button>
    </div>
    <div class="grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase tracking-wide text-slate-400">${WEEKDAYS.map((w) => `<div class="py-1">${w}</div>`).join("")}</div>
    <div class="grid grid-cols-7 gap-1">${cells.map((iso) => iso ? cellFn(iso) : `<div></div>`).join("")}</div>`;
}

function bindCalendarNav(root, getYm, setYm, rerender) {
  $$("[data-cal-nav]", root).forEach((b) => b.addEventListener("click", () => {
    const n = Number(b.dataset.calNav);
    setYm(n === 0 ? todayISO().slice(0, 7) : shiftMonth(getYm(), n));
    rerender();
  }));
}

// ---------------------------------------------------------------------
// Autenticação e bootstrap do perfil
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// CONTA E IGREJA (multi-igreja)
//
//  contas/{uid}                  { email, nome, perfil: {name, phone, birthday} }
//  contas/{uid}/igrejas/{igId}   { nome, cidade }  "minhas igrejas" (índice)
//  igrejas/{igId}                dados da igreja (nome, código, plano…)
//  igrejas/{igId}/membros/{uid}  cadastro da pessoa NAQUELA igreja (papel,
//                                funções, aprovação). É ele que dá acesso.
//  codigos/{CODIGO}              { igrejaId, nome } para entrar por código
//  convites/{igId}_{email}       Admin cadastrou um e-mail que já tinha login
// ---------------------------------------------------------------------
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const TRIAL_DAYS = 15;
const newCode = () => Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
const cleanCode = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
const lastIgKey = () => `escalasim:igreja:${myId()}`;
const igStore = DEMO ? sessionStorage : localStorage; // demonstração não deixa rastro
const joinLink = (code) => `${location.origin}${location.pathname}?igreja=${encodeURIComponent(code)}`;

// Parâmetros do endereço: ?igreja=CODIGO (link de convite) e ?ig=ID (notificação)
const START_PARAMS = (() => {
  const p = new URLSearchParams(location.search);
  const out = { join: cleanCode(p.get("igreja")), ig: p.get("ig") || "" };
  if (out.join) sessionStorage.setItem("escalasim:join", out.join);
  if (p.has("igreja") || p.has("ig")) {
    p.delete("igreja"); p.delete("ig");
    const q = p.toString();
    history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash);
  }
  return out;
})();

function stopAccount() {
  state.accountUnsubs.forEach((u) => u());
  state.accountUnsubs = [];
}

/** Depois do login: acompanha "minhas igrejas" e decide qual abrir. */
function startAccount(user) {
  let first = true;
  state.accountUnsubs.push(onSnapshot(doc(db, "contas", user.uid), (snap) => {
    state.conta = snap.exists() ? snap.data() : null;
  }, () => {}));
  state.accountUnsubs.push(onSnapshot(collection(db, "contas", user.uid, "igrejas"), async (snap) => {
    state.minhasIgrejas = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR"));
    if (first) { first = false; await chooseIgreja(user); }
    else if (state.shellRendered) renderShell(), router();
  }, (err) => {
    console.error("contas", err);
    toast(firebaseErrorMessage(err), "error");
    renderWelcome(user);
  }));
}

/** Escolhe a igreja a abrir: link de convite > notificação > última usada > primeira. */
async function chooseIgreja(user) {
  const join = sessionStorage.getItem("escalasim:join");
  if (join) return renderJoin(user, join);
  const accepted = await acceptInvites(user);
  if (state.convitesSemVerificar?.length && !state.verificacaoAdiada) return renderVerificarEmail(user);
  for (const a of accepted) if (!state.minhasIgrejas.some((x) => x.id === a.id)) state.minhasIgrejas.push(a);
  const ids = state.minhasIgrejas.map((x) => x.id);
  if (!ids.length) return renderWelcome(user);
  const wanted = [START_PARAMS.ig, igStore.getItem(lastIgKey())].find((id) => id && ids.includes(id));
  START_PARAMS.ig = "";
  openIgreja(user, wanted || ids[0]);
}

/** Abre uma igreja: zera os dados da anterior e começa a ouvir os desta. */
function openIgreja(user, igId) {
  stopSubscriptions();
  resetState();
  state.igrejaId = igId;
  igStore.setItem(lastIgKey(), igId);
  $("#app").innerHTML = `<div class="flex min-h-screen items-center justify-center">${loadingBlock()}</div>`;
  state.igrejaUnsub = onSnapshot(doc(db, "igrejas", igId), (snap) => {
    const prev = state.igreja;
    state.igreja = snap.exists() ? { id: snap.id, ...snap.data() } : null;
    if (state.shellRendered && (prev?.nome !== state.igreja?.nome || prev?.cidade !== state.igreja?.cidade || prev?.logo !== state.igreja?.logo || igrejaReadOnly(prev) !== igrejaReadOnly())) { renderShell(); router(); }
    else if (state.shellRendered && JSON.stringify([prev?.plano, prev?.assinatura]) !== JSON.stringify([state.igreja?.plano, state.igreja?.assinatura])) {
      updatePlanBanner();
      if (location.hash.startsWith("#/plano")) router();
    }
  }, (err) => console.warn("igreja", err));
  listenProfile(user);
}

/** Sai da igreja aberta (ex.: foi removido) e volta para a escolha. */
async function leaveIgreja(user, igId, msg) {
  if (msg) toast(msg, "warning", 7000);
  stopSubscriptions();
  resetState();
  state.igrejaId = null;
  igStore.removeItem(lastIgKey());
  await deleteDoc(doc(db, "contas", user.uid, "igrejas", igId)).catch(() => {});
  // o snapshot de "minhas igrejas" é atualizado; escolhe de novo
  state.minhasIgrejas = state.minhasIgrejas.filter((x) => x.id !== igId);
  chooseIgreja(user);
}

function switchIgreja(igId) {
  if (!igId || igId === state.igrejaId) return;
  location.hash = "#/dashboard";
  openIgreja(state.authUser, igId);
}

// Situação do plano do ministério:
//  teste (15 dias, sem limite) -> carência (2 dias para assinar) -> grátis (até 5)
//  ativa (assinada) | bloqueada (suspensa)
const CARENCIA_DIAS = 2;
function igrejaPlano(ig = state.igreja) {
  const p = ig?.plano || {};
  if (p.status === "ativa") {
    // Assinatura paga: vale até ativaAte (vencimento + folga). Ativada à mão: sempre.
    const fimPago = p.ativaAte?.toMillis ? p.ativaAte.toMillis() : (p.ativaAte ? Date.parse(p.ativaAte) : 0);
    if (!fimPago || Date.now() < fimPago) return { status: "ativa", dias: null, ate: fimPago || null };
    return { status: "gratis", dias: null };
  }
  if (p.status === "bloqueada") return { status: "bloqueada", dias: null };
  const ate = p.testeAte?.toMillis ? p.testeAte.toMillis() : (p.testeAte ? Date.parse(p.testeAte) : 0);
  if (!ate) return { status: "teste", dias: null };
  const now = Date.now();
  if (now < ate) return { status: "teste", dias: Math.ceil((ate - now) / 864e5), ate };
  const fim = ate + CARENCIA_DIAS * 864e5;
  if (now < fim) return { status: "carencia", dias: Math.ceil((fim - now) / 864e5), ate: fim };
  return { status: "gratis", dias: null };
}
/** Somente leitura: suspenso, ou plano grátis com mais usuários que o limite (após a carência). */
function igrejaReadOnly(ig = state.igreja) {
  if (!ig) return false;
  const st = igrejaPlano(ig).status;
  if (st === "bloqueada") return true;
  return st === "gratis" && ig === state.igreja && state.loaded.users && usuariosAtivos() > FAIXAS[0].ate;
}
function readOnlyMsg() {
  if (igrejaPlano().status === "bloqueada") return "O acesso a esta igreja está suspenso: dá para consultar, mas não alterar.";
  return isAdmin()
    ? `Somente leitura: a igreja tem ${usuariosAtivos()} usuários e o plano grátis cobre até ${FAIXAS[0].ate}. Assine em Plano (ou desative membros) para voltar a editar.`
    : "Somente leitura por enquanto: o plano da igreja precisa ser regularizado. Fale com a liderança.";
}

// ---------------------------------------------------------------------
// Planos por número de usuários ativos (aprovados e não desativados).
// Teste grátis: sem limite. Depois: até 5 grátis; acima disso, a igreja
// assina a faixa. Quem passa do limite continua usando, mas novas
// aprovações ficam pausadas até assinar a faixa certa.
// Ativação manual (por enquanto): igrejas/{id}.plano = { status: "ativa", limite: 15 | 25 | 50 | 100 | null }
// ---------------------------------------------------------------------
const FAIXAS = [
  { ate: 5, preco: 0 },
  { ate: 15, preco: 9.9 },
  { ate: 25, preco: 19.9 },
  { ate: 50, preco: 29.9 },
  { ate: 100, preco: 39.9 },
  { ate: Infinity, preco: 49.9 }
];
const brl = (v) => (v ? v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "Grátis");
const faixaPara = (n) => FAIXAS.find((f) => n <= f.ate);
const faixaLabel = (f, i = FAIXAS.indexOf(f)) => (i === 0 ? `Até ${f.ate} usuários` : f.ate === Infinity ? `${FAIXAS[i - 1].ate + 1} ou mais usuários` : `${FAIXAS[i - 1].ate + 1} a ${f.ate} usuários`);
const usuariosAtivos = () => state.users.filter((u) => isApproved(u) && u.active !== false).length;
const convitesReservados = () => (isAdmin() ? state.invites.length : 0);
function limiteUsuarios(ig = state.igreja) {
  const pl = igrejaPlano(ig);
  if (pl.status === "teste") return Infinity;
  if (pl.status === "ativa") return ig?.plano?.limite || Infinity;
  return FAIXAS[0].ate; // carência e grátis
}
const limiteTexto = (l = limiteUsuarios()) => (l === Infinity ? "sem limite" : `até ${l} usuários`);

/** Antes de aprovar/cadastrar/reativar: cabe no plano? Se não, explica e leva ao Plano. */
async function checkLimite(qtd = 1) {
  const lim = limiteUsuarios();
  const usados = usuariosAtivos() + convitesReservados();
  if (usados + qtd <= lim) return true;
  const prox = faixaPara(usados + qtd);
  const ok = await confirmDialog(`Sua igreja já tem <b>${usados} usuário${usados === 1 ? "" : "s"}</b> e o plano atual cobre <b>${limiteTexto(lim)}</b>.<br><br>
    Para incluir mais pessoas, assine a faixa <b>${faixaLabel(prox)}</b> por <b>${brl(prox.preco)}/mês</b>. Enquanto isso, quem já está na equipe continua usando normalmente.`,
    { title: "Limite do plano", confirmText: "Ver planos" });
  if (ok) location.hash = "#/plano";
  return false;
}

/** Dados pessoais guardados na conta, para não pedir de novo em outra igreja. */
async function saveContaPerfil(user, perfil) {
  await setDoc(doc(db, "contas", user.uid), {
    email: user.email, nome: perfil.name || user.displayName || "",
    perfil: { name: perfil.name || "", phone: perfil.phone || "", birthday: perfil.birthday || "" },
    // Aceite dos Termos de Uso e da Política de Privacidade (no cadastro)
    ...(perfil.termos ? { termos: { versao: perfil.termos, aceitoEm: serverTimestamp() } } : {}),
    updatedAt: serverTimestamp()
  }, { merge: true });
}

function memberData(user, perfil, extra = {}) {
  return {
    name: perfil.name || user.displayName || user.email.split("@")[0],
    email: user.email,
    phone: perfil.phone || "",
    birthday: perfil.birthday || "",
    functions: perfil.functions || [],
    ...(Array.isArray(perfil.ministerios) ? { ministerios: perfil.ministerios } : {}),
    active: true,
    createdAt: serverTimestamp(),
    ...extra
  };
}

/** Cadastrar minha igreja: igreja + eu como Admin + código + índice, de uma vez. */
async function createIgreja(user, { nome, cidade, uf }, perfil, extras = []) {
  const igRef = doc(collection(db, "igrejas"));
  let code = newCode();
  for (let i = 0; i < 5 && (await getDoc(doc(db, "codigos", code))).exists(); i++) code = newCode();
  const batch = writeBatch(db);
  batch.set(igRef, {
    nome, cidade, uf, codigo: code,
    criadoPor: user.uid, criadoPorNome: perfil.name, criadoEm: serverTimestamp(),
    plano: { status: "teste", testeAte: Timestamp.fromMillis(Date.now() + TRIAL_DAYS * 864e5) }
  });
  // Ministérios: o Louvor sempre existe; os outros vêm da escolha no cadastro
  const mins = [{ ...MIN_LOUVOR }, ...extras.map((x, i) => ({ id: slugMin(x.nome), nome: x.nome, emoji: x.emoji, tipo: "simples", funcoes: x.funcoes || [], ordem: i + 1 }))];
  perfil = { ...perfil, ministerios: mins.map((x) => x.id) };
  batch.set(doc(db, "igrejas", igRef.id, "membros", user.uid), memberData(user, perfil, { role: "admin", status: "approved" }));
  batch.set(doc(db, "codigos", code), { igrejaId: igRef.id, nome, ministerios: mins.map((x) => ({ id: x.id, nome: x.nome, emoji: x.emoji })) });
  batch.set(doc(db, "contas", user.uid, "igrejas", igRef.id), { nome, cidade, entrouEm: serverTimestamp() });
  await batch.commit();
  // Depois do lote: as regras só reconhecem o Admin quando o cadastro já existe
  const b2 = writeBatch(db);
  for (const x of mins) {
    const { id, ...dados } = x;
    b2.set(doc(db, "igrejas", igRef.id, "ministerios", id), { ...dados, ...(x.tipo === "simples" ? { cultos: CULTOS_PADRAO, avisos: MIN_AVISOS_PADRAO, ativo: true } : {}), criadoEm: serverTimestamp(), criadoPor: user.uid });
  }
  await b2.commit().catch((err) => console.warn("ministerios", err));
  await saveContaPerfil(user, perfil).catch(() => {});
  igStore.setItem(lastIgKey(), igRef.id);
  return igRef.id;
}

/** Entrar numa igreja pelo código: fica pendente até o Admin aprovar. */
async function joinIgreja(user, code, perfil) {
  const snap = await getDoc(doc(db, "codigos", code));
  if (!snap.exists()) throw Object.assign(new Error("Código não encontrado. Confira com quem te convidou."), { code: "not-found" });
  const { igrejaId, nome } = snap.data();
  const mine = await getDoc(doc(db, "igrejas", igrejaId, "membros", user.uid)).catch(() => null);
  const batch = writeBatch(db);
  if (!mine?.exists()) batch.set(doc(db, "igrejas", igrejaId, "membros", user.uid), memberData(user, perfil, { role: "user", status: "pending" }));
  batch.set(doc(db, "contas", user.uid, "igrejas", igrejaId), { nome, entrouEm: serverTimestamp() });
  await batch.commit();
  await saveContaPerfil(user, perfil).catch(() => {});
  igStore.setItem(lastIgKey(), igrejaId);
  return igrejaId;
}

/**
 * Convites: um Admin cadastrou o e-mail desta pessoa numa igreja, mas o
 * e-mail já tinha login. No primeiro acesso, entra direto (aprovado).
 */
async function acceptInvites(user) {
  if (!user.email || state.invitesChecked) return [];
  state.invitesChecked = true;
  const accepted = [];
  try {
    const snap = await getDocs(query(collection(db, "convites"), where("email", "==", user.email.toLowerCase())));
    // O convite é ligado pelo e-mail: só vale com e-mail confirmado (as regras também exigem)
    if (!snap.empty && !user.emailVerified) {
      state.convitesSemVerificar = snap.docs.map((d) => d.data());
      return [];
    }
    for (const d of snap.docs) {
      const inv = d.data();
      const batch = writeBatch(db);
      batch.set(doc(db, "igrejas", inv.igrejaId, "membros", user.uid), memberData(user, inv, { role: inv.role || "user", status: "approved", createdBy: inv.createdBy || null }));
      batch.set(doc(db, "contas", user.uid, "igrejas", inv.igrejaId), { nome: inv.igrejaNome || "", entrouEm: serverTimestamp() });
      batch.delete(d.ref);
      await batch.commit();
      igStore.setItem(lastIgKey(), inv.igrejaId);
      accepted.push({ id: inv.igrejaId, nome: inv.igrejaNome || "" });
      toast(`Bem-vindo(a)! Você agora faz parte de ${inv.igrejaNome || "uma nova igreja"}. 🙌`, "success", 5000);
    }
  } catch (err) {
    console.error("acceptInvites", err);
  }
  return accepted;
}

/** Há convite para este e-mail, mas ele ainda não foi confirmado: pede a confirmação. */
function renderVerificarEmail(user) {
  state.shellRendered = false;
  const nomes = [...new Set(state.convitesSemVerificar.map((c) => c.igrejaNome).filter(Boolean))];
  const alvo = nomes.length ? nomes.map((n) => `<b>${esc(n)}</b>`).join(", ") : "uma igreja";
  $("#app").innerHTML = authLayout(`
    <p class="text-xs font-bold uppercase tracking-wider text-brand-600">Convite</p>
    <h2 class="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">Confirme seu e-mail</h2>
    <p class="mt-2 text-sm text-slate-600 dark:text-slate-300">Você foi convidado(a) para ${alvo}. Para entrar, confirme que o e-mail <b>${esc(user.email)}</b> é seu: enviamos um link e você toca nele.</p>
    <div class="mt-5 space-y-3">
      <button type="button" data-enviar class="${UI.primary} w-full py-3">Enviar link de confirmação</button>
      <button type="button" data-confirmei class="${UI.secondary} w-full py-3">Já confirmei</button>
      ${ehGmail(user.email) ? `<div class="flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-slate-400"><span class="h-px flex-1 bg-slate-200 dark:bg-slate-700"></span>ou<span class="h-px flex-1 bg-slate-200 dark:bg-slate-700"></span></div>
        ${socialBtnHTML("google", "Confirmar com a conta Google", "data-ligar")}` : ""}
      <button type="button" data-depois class="w-full text-center text-sm font-medium text-slate-500 hover:underline">Agora não</button>
    </div>`);
  const continuar = () => { state.invitesChecked = false; state.convitesSemVerificar = null; chooseIgreja(user); };
  $("[data-enviar]").addEventListener("click", async (e) => {
    try { await withBusy(e.currentTarget, () => sendEmailVerification(user)); toast(`Link enviado para ${user.email}. Toque nele e volte aqui.`, "success", 8000); }
    catch (err) { console.error(err); toast(err?.code === "auth/too-many-requests" ? "Já enviamos um link há pouco. Confira a caixa de entrada e o spam." : firebaseErrorMessage(err), "error", 8000); }
  });
  $("[data-confirmei]").addEventListener("click", async (e) => {
    const ok = await withBusy(e.currentTarget, async () => {
      await reload(user);
      if (user.emailVerified) await user.getIdToken(true); // as regras leem email_verified do token
      return user.emailVerified;
    }).catch((err) => { console.error(err); return false; });
    if (ok) continuar();
    else toast("Ainda não aparece como confirmado. Toque no link do e-mail (veja também o spam) e tente de novo.", "warning", 8000);
  });
  $("[data-ligar]")?.addEventListener("click", (e) => ligarProvedor("google", e.currentTarget, continuar));
  $("[data-depois]").addEventListener("click", () => { state.verificacaoAdiada = true; chooseIgreja(user); });
}

/** Primeiro login com Google ou Microsoft: aceite dos Termos (o cadastro por e-mail pede no formulário). */
async function exigirTermosSocial(user) {
  let conta = null;
  try {
    const s = await getDoc(doc(db, "contas", user.uid));
    conta = s.exists() ? s.data() : null;
  } catch (err) {
    // Sem conseguir ler, não trava a pessoa: segue como antes
    console.warn("contas", err);
    return entrarNaConta(user);
  }
  if (state.authUser !== user) return; // trocou de usuário no meio
  if (conta?.termos) return entrarNaConta(user);
  state.shellRendered = false;
  $("#app").innerHTML = authLayout(`
    <h2 class="text-xl font-extrabold text-slate-900 dark:text-white">Olá${user.displayName ? `, ${esc(firstName(user.displayName))}` : ""}! 👋</h2>
    <p class="mt-1 text-sm text-slate-500">Conta ${esc(PROVEDORES[provedorPorId(providerIds(user).find(provedorPorId))]?.nome || "")}: <b>${esc(user.email || "")}</b>.<br>Complete seus dados e aceite os termos.</p>
    <form data-dados class="mt-5 space-y-4" novalidate>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="${UI.label}">Telefone (WhatsApp)</label><input name="phone" type="tel" inputmode="numeric" autocomplete="tel" class="${UI.input}" value="${esc(formatPhone(conta?.perfil?.phone))}" placeholder="(15) 99999-9999"></div>
        <div><label class="${UI.label}">Aniversário *</label><input name="birthday" type="date" required max="${todayISO()}" autocomplete="bday" class="${UI.input}" value="${esc(conta?.perfil?.birthday || "")}"></div>
      </div>
      <label class="flex cursor-pointer items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
        <input type="checkbox" data-termos class="mt-0.5 h-5 w-5 shrink-0 accent-brand-600">
        <span>Aceito os ${linkTermos()} e a ${linkPrivacidade(undefined, "Privacidade")}.</span>
      </label>
      <button type="submit" data-aceitar class="${UI.primary} w-full py-3" disabled>Aceitar e continuar</button>
    </form>
    <button type="button" data-action="logout-now" class="mt-3 w-full text-center text-sm font-medium text-slate-500 hover:underline">Não aceito, sair</button>`);
  const form = $("[data-dados]"), chk = $("[data-termos]"), btn = $("[data-aceitar]");
  chk.addEventListener("change", () => { btn.disabled = !chk.checked; });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!chk.checked) return;
    const phone = form.phone.value.trim(), birthday = form.birthday.value || "";
    const invalid = validateMemberData({ birthday, functions: ["-"] }, true);
    if (invalid) return toast(invalid, "warning");
    const nome = conta?.perfil?.name || conta?.nome || user.displayName || "";
    try {
      await withBusy(btn, () => setDoc(doc(db, "contas", user.uid), {
        email: user.email,
        ...(conta?.nome ? {} : { nome: user.displayName || "" }),
        // Mesmos dados do formulário de cadastro: não são pedidos de novo ao entrar na igreja
        perfil: { name: nome, phone, birthday },
        termos: { versao: TERMOS_VERSAO, aceitoEm: serverTimestamp() },
        updatedAt: serverTimestamp()
      }, { merge: true }));
      entrarNaConta(user);
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}

/** Depois do login (e do aceite dos termos, se for o caso): carrega conta e igrejas. */
function entrarNaConta(user) {
  if (state.authUser !== user) return;
  $("#app").innerHTML = `<div class="flex min-h-screen items-center justify-center">${loadingBlock()}</div>`;
  startAccount(user);
  checkDono(user);
}

function stopSubscriptions() {
  state.unsubs.forEach((u) => u());
  state.unsubs = [];
  state.profileUnsub?.();
  state.profileUnsub = null;
  state.igrejaUnsub?.();
  state.igrejaUnsub = null;
  stopMinisterios();
}

function resetState() {
  state.profile = null;
  state.igreja = null;
  state.users = []; state.songs = []; state.schedules = []; state.unavail = []; state.events = []; state.invites = [];
  state.loaded = { users: false, songs: false, schedules: false, unavail: false, events: false };
  state.minCodigoSync = "";
  state.shellRendered = false;
}

const igrejaNome = () => state.igreja?.nome || state.minhasIgrejas.find((x) => x.id === state.igrejaId)?.nome || "igreja";
const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

// Guarda (ou atualiza) o link da foto da conta Google no cadastro da igreja
async function sincronizarFotoGoogle(user) {
  try {
    const g = (user?.providerData || []).find((p) => p.providerId === "google.com");
    if (!g) return;
    const url = fotoGoogleOk(g.photoURL) ? g.photoURL : null;
    const atual = state.profile?.fotoGoogle || null;
    if (url === atual || igrejaReadOnly()) return;
    await updateDoc(igDoc("membros", user.uid), { fotoGoogle: url || deleteField() });
  } catch (err) { console.warn("Foto do Google", err); }
}

function listenProfile(user) {
  const igId = state.igrejaId;
  let last = null; // último snapshot (state.profile pode ser adiantado ao salvar o perfil)
  state.profileUnsub = onSnapshot(igDoc("membros", user.uid), async (snap) => {
    if (state.igrejaId !== igId) return;
    if (!snap.exists()) {
      // Removido pelo Admin (ou índice antigo): sai desta igreja
      if (excluindo.conta) return;
      return leaveIgreja(user, igId, excluindo.igreja === igId ? "" : state.profile ? `Seu cadastro em ${igrejaNome()} foi removido.` : "");
    }
    const prev = last;
    state.profile = last = { id: snap.id, ...snap.data() };
    if (!prev) sincronizarFotoGoogle(user);
    if (state.profile.active === false || !isApproved(state.profile)) {
      state.unsubs.forEach((u) => u()); state.unsubs = [];
      stopMinisterios();
      state.shellRendered = false;
      if (state.profile.active === false) renderBlocked();
      else renderAwaitingApproval(state.profile);
      return;
    }
    if (prev && !isApproved(prev)) toast(`Seu cadastro foi aprovado! Bem-vindo(a) a ${igrejaNome()}. 🙌`, "success", 6000);
    if (!state.shellRendered) {
      renderShell();
      subscribeData();
      subscribeMinisterios();
      router();
      refreshPush(user.uid);
      setTimeout(sugerirGoogle, 1500);
    } else if (prev?.role !== state.profile.role || prev?.name !== state.profile.name || fotoDe(prev) !== fotoDe(state.profile)
      || meusMin(prev).join() !== meusMin().join() || (prev?.lidera || []).join() !== (state.profile.lidera || []).join()) {
      // Entrou ou saiu do Louvor (ou mudou o papel): reassina escalas e repertório
      const louvorAntes = prev?.role === "admin" || meusMin(prev).includes(LOUVOR_ID);
      if (louvorAntes !== isLouvor()) { state.unsubs.forEach((u) => u()); state.unsubs = []; subscribeData(); }
      syncMinEscalas();
      renderShell();
      router();
      if (prev && prev.role !== state.profile.role) toast(`Seu perfil foi alterado para ${ROLES[state.profile.role]?.label}.`, "info");
    }
  }, (err) => {
    console.error(err);
    if (err?.code === "permission-denied") return leaveIgreja(user, igId, "Você não tem mais acesso a esta igreja.");
    toast(firebaseErrorMessage(err), "error");
  });
}

// Campos pessoais + funções (usados ao entrar ou cadastrar uma igreja)
function personFieldsHTML(user, perfil = {}, minLista = null, { fnsOpcional = false } = {}) {
  const sel = perfil.ministerios || (minLista ? [] : [LOUVOR_ID]);
  return `
    <div><label class="${UI.label}">Seu nome completo *</label><input name="name" required autocomplete="name" class="${UI.input}" value="${esc(perfil.name || user.displayName || "")}" placeholder="Seu nome"></div>
    <div class="grid grid-cols-2 gap-3">
      <div><label class="${UI.label}">Telefone (WhatsApp)</label><input name="phone" type="tel" inputmode="numeric" autocomplete="tel" class="${UI.input}" value="${esc(formatPhone(perfil.phone))}" placeholder="(15) 99999-9999"></div>
      <div><label class="${UI.label}">Aniversário *</label><input name="birthday" type="date" required max="${todayISO()}" class="${UI.input}" value="${esc(perfil.birthday || "")}"></div>
    </div>
    ${minLista ? `<div><label class="${UI.label}">De quais ministérios você participa? *</label>${minChipsHTML(minLista, sel)}</div>` : ""}
    <div data-louvor-fns class="${minLista && minLista.some((m) => m.id === LOUVOR_ID) && !sel.includes(LOUVOR_ID) ? "hidden" : ""}"><label class="${UI.label}">Suas funções no louvor ${fnsOpcional ? `<span class="normal-case font-normal">(se você canta ou toca)</span>` : `* <span class="normal-case font-normal">(selecione ao menos uma)</span>`}</label>${functionChipsHTML(perfil.functions || [])}</div>`;
}
function readPerson(f, { fnsOpcional = false } = {}) {
  const perfil = { name: f.name.value.trim(), phone: f.phone.value.trim(), birthday: f.birthday.value || "", functions: $$("input[name=functions]:checked", f).map((i) => i.value) };
  if (f.querySelector("input[name=ministerios]")) perfil.ministerios = $$("input[name=ministerios]:checked", f).map((i) => i.value);
  if (!perfil.name) return { error: "Informe seu nome." };
  const invalid = validateMemberData(fnsOpcional ? { ...perfil, ministerios: [LOUVOR_ID] } : perfil, !fnsOpcional);
  if (fnsOpcional && !perfil.birthday) return { error: "Informe a data de aniversário." };
  return invalid ? { error: invalid } : { perfil };
}
const knownPerfil = () => ({ ...(state.conta?.perfil || {}), ...(state.pendingProfile || {}) });

const backToIgrejaHTML = () => state.minhasIgrejas.length
  ? `<button type="button" data-back-igreja class="w-full text-center text-sm font-medium text-slate-500 hover:underline">← Voltar para ${esc(state.minhasIgrejas.find((x) => x.id === igStore.getItem(lastIgKey()))?.nome || state.minhasIgrejas[0].nome)}</button>`
  : `<button type="button" data-action="logout-now" class="w-full text-center text-sm font-medium text-slate-500 hover:underline">Sair</button>`;
function bindBack(user) {
  $("[data-back-igreja]")?.addEventListener("click", () => {
    sessionStorage.removeItem("escalasim:join");
    const ids = state.minhasIgrejas.map((x) => x.id);
    const last = igStore.getItem(lastIgKey());
    openIgreja(user, ids.includes(last) ? last : ids[0]);
  });
}

/** Sem igreja ainda (ou "entrar/cadastrar outra igreja"). */
function renderWelcome(user) {
  state.shellRendered = false;
  $("#app").innerHTML = authLayout(`
    <h2 class="text-xl font-extrabold text-slate-900 dark:text-white">Olá${user.displayName ? `, ${esc(firstName(user.displayName))}` : ""}! 👋</h2>
    <p class="mt-1 text-sm text-slate-500">${state.minhasIgrejas.length ? "Entre em outra igreja ou cadastre uma nova." : "Para começar, entre na sua igreja ou cadastre a sua."}</p>
    ${ehEmailOculto(user.email) && !state.minhasIgrejas.length ? `
    <div class="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100" role="note">
      <p>Você entrou com o e-mail oculto da Apple, por isso não encontramos convites enviados ao seu e-mail. Peça o código da igreja para solicitar acesso. Já tem uma conta no Escala Sim? Saia e entre da forma que você usava antes.</p>
      <button type="button" data-action="logout-now" class="mt-2 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 dark:bg-amber-200 dark:text-amber-950">Sair</button>
    </div>` : ""}

    <form id="codeForm" class="mt-5 rounded-2xl border border-slate-200 p-4 dark:border-slate-700" novalidate>
      <p class="flex items-center gap-2 font-bold text-slate-900 dark:text-white">🔑 Tenho um código de convite</p>
      <p class="mt-0.5 text-xs text-slate-500">Peça o código (ou o link) para a liderança da igreja.</p>
      <div class="mt-3 flex gap-2">
        <input name="code" autocomplete="off" autocapitalize="characters" maxlength="12" class="${UI.input} text-center font-mono text-lg font-bold uppercase tracking-[0.25em]" placeholder="EX: K7M2QX">
        <button type="submit" class="${UI.primary} shrink-0">Entrar</button>
      </div>
    </form>

    <div class="mt-3 rounded-2xl border-2 border-brand-200 bg-brand-50/60 p-4 dark:border-brand-500/30 dark:bg-brand-500/10">
      <p class="flex items-center gap-2 font-bold text-slate-900 dark:text-white">⛪ Sou líder e quero usar na minha igreja</p>
      <p class="mt-0.5 text-xs text-slate-500">Cadastre sua igreja e teste grátis por ${TRIAL_DAYS} dias. Você vira o Admin e convida a equipe.</p>
      <button type="button" data-create-igreja class="${UI.primary} mt-3 w-full">Cadastrar minha igreja</button>
    </div>
    <div class="mt-5">${backToIgrejaHTML()}</div>`);
  $("#codeForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const code = cleanCode(e.target.code.value);
    if (code.length < 4) return toast("Digite o código de convite.", "warning");
    sessionStorage.setItem("escalasim:join", code);
    renderJoin(user, code);
  });
  $("[data-create-igreja]").addEventListener("click", () => renderCreateIgreja(user));
  bindBack(user);
}

/** Entrar numa igreja pelo código (ou link de convite). */
async function renderJoin(user, code) {
  state.shellRendered = false;
  $("#app").innerHTML = authLayout(loadingBlock());
  let info = null;
  try { const s = await getDoc(doc(db, "codigos", code)); info = s.exists() ? s.data() : null; } catch (err) { console.error(err); }
  if (!info) {
    sessionStorage.removeItem("escalasim:join");
    toast(`Código "${code}" não encontrado. Confira com quem te convidou.`, "warning", 6000);
    return renderWelcome(user);
  }
  if (state.minhasIgrejas.some((x) => x.id === info.igrejaId)) {
    sessionStorage.removeItem("escalasim:join");
    return openIgreja(user, info.igrejaId);
  }
  $("#app").innerHTML = authLayout(`
    <p class="text-xs font-bold uppercase tracking-wider text-brand-600">Convite</p>
    <h2 class="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">${esc(info.nome)}</h2>
    <p class="mt-1 text-sm text-slate-500">Confira seus dados. Depois de enviar, a liderança aprova sua entrada.</p>
    <form id="joinForm" class="mt-5 space-y-4" novalidate>
      ${personFieldsHTML(user, knownPerfil(), info.ministerios?.length ? info.ministerios : [MIN_LOUVOR])}
      <button type="submit" class="${UI.primary} w-full py-3">Pedir para entrar</button>
      ${backToIgrejaHTML()}
    </form>`);
  bindBack(user);
  $("#joinForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const r = readPerson(e.target);
    if (r.error) return toast(r.error, "warning");
    try {
      const igId = await withBusy(e.target.querySelector("button[type=submit]"), () => joinIgreja(user, code, r.perfil));
      sessionStorage.removeItem("escalasim:join");
      if (!state.minhasIgrejas.some((x) => x.id === igId)) state.minhasIgrejas.push({ id: igId, nome: info.nome });
      openIgreja(user, igId);
    } catch (err) { console.error(err); toast(err.code === "not-found" ? err.message : firebaseErrorMessage(err), "error"); }
  });
}

/** Cadastrar minha igreja: começa o teste grátis. */
function renderCreateIgreja(user) {
  state.shellRendered = false;
  const chip = (val, label, checked, disabled = false) => `
    <label class="cursor-pointer"><input type="checkbox" name="minSug" value="${val}" class="peer sr-only" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}>
      <span class="flex w-full items-center justify-center gap-1 whitespace-nowrap rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:text-white peer-disabled:opacity-80 dark:border-slate-700 dark:text-slate-300">${label}</span></label>`;
  $("#app").innerHTML = authLayout(`
    <p class="text-xs font-bold uppercase tracking-wider text-brand-600">Teste grátis · ${TRIAL_DAYS} dias</p>
    <h2 class="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">Cadastrar minha igreja</h2>
    <p class="mt-1 text-sm text-slate-500">Você será o <b>Admin</b>: aprova a equipe, monta as escalas e convida quem quiser.</p>
    <form id="igForm" class="mt-5 space-y-4" novalidate>
      <div><label class="${UI.label}">Nome da igreja *</label><input name="igNome" required maxlength="80" class="${UI.input}" placeholder="Ex: Igreja Vida Nova - Centro"></div>
      <div class="grid grid-cols-[1fr_6rem] gap-3">
        <div><label class="${UI.label}">Cidade *</label><input name="cidade" required maxlength="60" class="${UI.input}" placeholder="Ex: Sorocaba"></div>
        <div><label class="${UI.label}">UF *</label><select name="uf" required class="${UI.input}"><option value="">—</option>${UFS.map((u) => `<option>${u}</option>`).join("")}</select></div>
      </div>
      <div><label class="${UI.label}">Quais ministérios a igreja tem?</label>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">${chip("louvor", "🎤 Louvor", true, true)}${MIN_SUGESTOES.map((x, i) => chip(i, `${esc(x.emoji)} ${esc(x.nome)}`, false)).join("")}</div>
        <p class="mt-1 text-xs text-slate-400">Você pode criar outros (e mudar estes) depois, em Ministérios.</p>
      </div>
      <div class="border-t border-slate-100 pt-4 dark:border-slate-800"></div>
      ${personFieldsHTML(user, knownPerfil(), null, { fnsOpcional: true })}
      <button type="submit" class="${UI.primary} w-full py-3">Criar igreja e começar</button>
      <button type="button" data-welcome class="w-full text-center text-sm font-medium text-slate-500 hover:underline">← Voltar</button>
    </form>`);
  $("[data-welcome]").addEventListener("click", () => renderWelcome(user));
  $("#igForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const ig = { nome: f.igNome.value.trim(), cidade: f.cidade.value.trim(), uf: f.uf.value };
    if (!ig.nome || !ig.cidade || !ig.uf) return toast("Informe o nome da igreja, a cidade e a UF.", "warning");
    const r = readPerson(f, { fnsOpcional: true });
    if (r.error) return toast(r.error, "warning");
    const extras = $$("input[name=minSug]:checked:not(:disabled)", f).map((i) => MIN_SUGESTOES[Number(i.value)]);
    try {
      const igId = await withBusy(f.querySelector("button[type=submit]"), () => createIgreja(user, ig, r.perfil, extras));
      if (!state.minhasIgrejas.some((x) => x.id === igId)) state.minhasIgrejas.push({ id: igId, nome: ig.nome });
      toast(`Igreja cadastrada! Você tem ${TRIAL_DAYS} dias grátis. Agora convide a equipe em Membros. 🎉`, "success", 7000);
      openIgreja(user, igId);
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}

function subscribeData() {
  const sub = (name, key, mapFn = (x) => x) => {
    state.unsubs.push(onSnapshot(igCol(name), (snap) => {
      state[key] = mapFn(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      state.loaded[key] = true;
      scheduleRefresh();
    }, (err) => {
      console.error(name, err);
      // Nunca deixa a tela presa no "carregando": segue com a lista vazia
      state[key] = [];
      state.loaded[key] = true;
      scheduleRefresh();
      const msg = err?.code === "permission-denied"
        ? `Sem permissão para ler "${name}". Publique o arquivo firestore.rules atualizado no Console do Firebase (Firestore → Regras).`
        : `Erro ao carregar ${name}: ${firebaseErrorMessage(err)}`;
      toast(msg, "error", 10000);
    }));
  };
  sub("membros", "users", (a) => a.sort(byName));
  // Louvor (escalas completas e repertório): só para quem participa do Louvor e o Admin
  if (isLouvor()) {
    sub("songs", "songs", (a) => a.sort((x, y) => String(x.title).localeCompare(String(y.title), "pt-BR")));
    sub("schedules", "schedules", (a) => a.sort(bySchedAsc));
  } else {
    state.songs = []; state.schedules = []; state.loaded.songs = true; state.loaded.schedules = true;
  }
  sub("unavailability", "unavail", (a) => a.sort((x, y) => String(x.start).localeCompare(String(y.start))));
  sub("events", "events", (a) => a.sort((x, y) => `${x.date} ${x.time || ""}`.localeCompare(`${y.date} ${y.time || ""}`)));
  // Convites pendentes (e-mails que já tinham login e aguardam o 1º acesso)
  if (state.profile?.role === "admin") {
    state.unsubs.push(onSnapshot(query(collection(db, "convites"), where("igrejaId", "==", state.igrejaId)), (snap) => {
      state.invites = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byName);
      scheduleRefresh();
    }, (err) => { console.warn("invites", err); state.invites = []; }));
  }
}

let refreshQueued = false;
function scheduleRefresh() {
  if (refreshQueued) return;
  refreshQueued = true;
  requestAnimationFrame(() => {
    refreshQueued = false;
    const v = state.currentView;
    const el = $("#view");
    if (!v || !el) return;
    if (v.refresh) v.refresh(el); else v.render(el);
    updateConflictBadge();
    updateChatBadge();
    updateMinBadge();
    updatePlanBanner();
  });
}

// ---------------------------------------------------------------------
// Telas de Auth (login / cadastro / recuperar senha / setup)
// ---------------------------------------------------------------------
function authLayout(inner) {
  return `
  <div class="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#1e1e1e] via-[#282828] to-[#3b3530] px-4 py-10">
    <div class="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl"></div>
    <div class="pointer-events-none absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl"></div>
    <div class="relative w-full max-w-md">
      <div class="mb-6 text-center text-white">
        <div class="mb-3 flex justify-center">${logoMark("h-24 w-24 rounded-full bg-white/10 p-1.5 ring-1 ring-white/25")}</div>
        <h1 class="text-2xl font-extrabold tracking-tight">Escala Sim</h1>
        <p class="text-sm text-white/80">Escalas de todos os ministérios da igreja</p>
      </div>
      <div class="rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 sm:p-8">${inner}</div>
      <p class="mt-6 text-center text-xs text-white/70">"Tudo o que tem fôlego louve ao Senhor." · Sl 150:6</p>
    </div>
  </div>`;
}

function renderSetupNeeded() {
  $("#app").innerHTML = authLayout(`
    <h2 class="text-lg font-bold text-slate-900 dark:text-white">⚙️ Configure o Firebase</h2>
    <p class="mt-2 text-sm text-slate-600 dark:text-slate-300">Abra o arquivo <code class="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">firebase-config.js</code> e substitua o objeto <b>firebaseConfig</b> pelas credenciais do seu projeto Firebase (Console → Configurações do projeto → Seus apps → Web).</p>
    <ol class="mt-4 list-decimal space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
      <li>Ative <b>Authentication → E-mail/senha</b>.</li>
      <li>Crie o <b>Cloud Firestore</b>.</li>
      <li>Publique o conteúdo de <b>firestore.rules</b>.</li>
      <li>Recarregue esta página.</li>
    </ol>`);
}

// Termos de Uso e Política de Privacidade (no site). Ao mudar o texto, atualize a versão.
const TERMOS_URL = "https://escalasim.com.br/termos.html";
const PRIVACIDADE_URL = "https://escalasim.com.br/privacidade.html";
const TERMOS_VERSAO = "2026-12-21";
const linkTermos = (cls = "font-semibold text-brand-600 hover:underline dark:text-brand-400") =>
  `<a href="${TERMOS_URL}" target="_blank" rel="noopener" class="${cls}">Termos de Uso</a>`;
const linkPrivacidade = (cls = "font-semibold text-brand-600 hover:underline dark:text-brand-400", texto = "Política de Privacidade") =>
  `<a href="${PRIVACIDADE_URL}" target="_blank" rel="noopener" class="${cls}">${texto}</a>`;

// ---------------------------------------------------------------------
// Versão do app (Versionamento Semântico: MAJOR.MINOR.PATCH)
//   MAJOR: mudança grande, que muda o jeito de usar
//   MINOR: novidade (recurso novo)
//   PATCH: correção ou ajuste pequeno
// Ao publicar uma novidade: suba a versão aqui, acrescente no topo de
// NOVIDADES e em CHANGELOG.md.
// ---------------------------------------------------------------------
const APP_VERSAO = "2.7.0";
const versaoTexto = () => `v${APP_VERSAO}${/\/dev\//.test(location.pathname) ? "-dev" : ""}`;
const NOVIDADES = [
  { v: "2.7.0", data: "2027-01-02", itens: [
    "📷 Foto de perfil: quem entra com o Google já aparece com a foto da conta. Quem não tem foto no Google (ou entra de outro jeito) pode adicionar uma foto em Meu perfil.",
    "A foto aparece nas escalas, em Membros, nos aniversariantes e no topo do app. Sem foto, continuam as iniciais coloridas."] },
  { v: "2.6.0", data: "2027-01-01", itens: [
    "🎂 Início: no quadro Aniversariantes do mês, cada pessoa mostra de qual ministério faz parte.",
    "💬 Lembretes no WhatsApp agora fazem parte dos planos pagos (e do teste grátis). No plano grátis, continuam os lembretes por e-mail e no celular."] },
  { v: "2.5.0", data: "2027-01-01", itens: [
    "💬 Membros: quem ativou o lembrete no WhatsApp aparece com o selo 💬 WhatsApp. Administradores veem quantos ativaram e podem filtrar por Com WhatsApp / Sem WhatsApp."] },
  { v: "2.4.0", data: "2026-12-29", itens: [
    "🎷 Louvor: novo instrumento Saxofone.",
    "🎻 Louvor: em Escalas → Configurar, o líder pode incluir outros instrumentos (ex.: Flauta, Violino); eles aparecem no cadastro dos membros e na escala."] },
  { v: "2.3.1", data: "2026-12-28", itens: [
    "Configurar: texto da opção de confirmação mais claro (sem o ícone que parecia uma segunda caixa marcada)."] },
  { v: "2.3.0", data: "2026-12-28", itens: [
    "✅ Confirmação opcional por ministério: em Configurar, o líder escolhe se cada pessoa precisa confirmar a escala ou se a confirmação é automática.",
    "🎤 Louvor: em Escalas → Configurar, cadastre os cultos e horários; em Nova escala, escolha o culto na lista e o título e o horário são preenchidos.",
    "📊 Ao escalar (no Louvor e nos outros ministérios), cada pessoa mostra quantas vezes já está escalada no mês naquele ministério (somando todas as funções)."] },
  { v: "2.2.0", data: "2026-12-23", itens: [
    "💬 Lembretes no WhatsApp: ative em Meu perfil e receba o lembrete da escala 2 dias antes, do número oficial do Escala Sim."] },
  { v: "2.1.2", data: "2026-12-22", itens: [
    "Em Ministérios, os seus ministérios aparecem primeiro, em “Meus ministérios”."] },
  { v: "2.1.1", data: "2026-12-22", itens: [
    "Ministérios em ordem alfabética em todo o app.",
    "Em Membros, cada pessoa vê a equipe dos ministérios de que faz parte (o Admin continua vendo todos)."] },
  { v: "2.1.0", data: "2026-12-21", itens: [
    "Entrar com o Google, a Microsoft ou a Apple: um toque, sem precisar de senha.",
    "Quem já entra com e-mail e senha pode ligar a conta Google, Microsoft ou Apple em Meu perfil, com os mesmos dados e igrejas.",
    "Convites por e-mail agora pedem a confirmação do e-mail antes de entrar na igreja."] },
  { v: "2.0.2", data: "2026-12-21", itens: [
    "Cadastro de ministério mais simples: um botão para cadastrar e uma lista de ícones prontos para escolher."] },
  { v: "2.0.1", data: "2026-12-21", itens: [
    "O Louvor agora tem líderes escolhidos pelo Admin, igual aos outros ministérios (em Ministérios → Louvor). O perfil Ministro continua montando as escalas do Louvor."] },
  { v: "2.0.0", data: "2026-12-21", itens: [
    "Vários ministérios na mesma igreja: Louvor, Áudio, Recepção, Infantil e quantos mais a igreja tiver.",
    "Menu Ministérios: cada um com calendário, escalas com várias pessoas, confirmação de presença e equipe.",
    "Em Meu perfil você marca de quais ministérios participa e vê só as escalas deles.",
    "O Admin escolhe os líderes de cada ministério, que montam as escalas.",
    "Lista de pendências em cada ministério: a liderança cadastra e marca o que foi feito; a equipe acompanha.",
    "Conflito de horário: o app avisa quando alguém é escalado em dois ministérios no mesmo culto (cadastre o horário de cada culto em Configurar).",
    "Novas faixas de plano para igrejas maiores: 26 a 50, 51 a 100 e 101 ou mais usuários."] },
  { v: "1.3.0", data: "2026-12-21", itens: [
    "Lembretes no WhatsApp preparados: em breve, quem ativar recebe o lembrete da escala 2 dias antes.",
    "E-mail e notificação no celular continuam 7, 3 e 1 dia antes."] },
  { v: "1.2.0", data: "2026-12-21", itens: [
    "Termos de Uso e Política de Privacidade, com aceite na criação da conta.",
    "Botão “Como instalar o app” em Meu perfil."] },
  { v: "1.1.0", data: "2026-12-20", itens: [
    "Assinatura no cartão de crédito, com troca de faixa a qualquer momento.",
    "Aviso de pagamento recusado com link para pagar a fatura.",
    "Excluir ministério (Admin) e excluir a própria conta."] },
  { v: "1.0.0", data: "2026-12-19", itens: [
    "Lançamento do Escala Sim: vários ministérios, convite por código ou link e troca de ministério.",
    "Lembretes da escala também por e-mail.",
    "Planos por tamanho da equipe, com 15 dias de teste grátis."] },
  { v: "0.4.0", data: "2026-12-19", itens: ["Cadastrar música nova sem sair da escala e seletor de músicas com busca."] },
  { v: "0.3.0", data: "2026-12-18", itens: ["Confirmação de presença, visão do mês nas escalas e novo seletor de participantes."] },
  { v: "0.2.0", data: "2026-12-15", itens: ["Aba Áudio: escala do ministério de áudio no mesmo app."] },
  { v: "0.1.0", data: "2026-12-14", itens: ["Primeira versão: escalas, repertório, chat da escala e notificações no celular."] }
];
function openNovidades() {
  const fmt = (iso) => iso.split("-").reverse().join("/");
  const m = openModal({
    title: "Novidades",
    body: `
      <p class="text-sm text-slate-500">Você está usando o Escala Sim <b>${versaoTexto()}</b>.</p>
      <ol class="mt-4 space-y-4">${NOVIDADES.map((n, i) => `
        <li class="rounded-xl ${i === 0 ? "bg-brand-50 dark:bg-brand-500/10" : "bg-slate-50 dark:bg-slate-800/60"} p-3">
          <p class="flex items-center justify-between gap-2"><b class="text-sm text-slate-900 dark:text-white">v${n.v}${i === 0 ? ` <span class="ml-1 rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-white">atual</span>` : ""}</b><span class="text-xs text-slate-500">${fmt(n.data)}</span></p>
          <ul class="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-slate-600 dark:text-slate-300">${n.itens.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
        </li>`).join("")}</ol>`,
    footer: `<button data-cancel class="${UI.primary}">Fechar</button>`
  });
  $("[data-cancel]", m.el).addEventListener("click", m.close);
}

function renderLogin(mode = "login") {
  const isLogin = mode === "login";
  $("#app").innerHTML = authLayout(`
    ${mudancaLoginHTML()}
    <div class="mb-6 grid grid-cols-2 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
      <button data-mode="login" class="rounded-xl py-2 text-sm font-semibold transition ${isLogin ? "bg-white text-slate-900 shadow dark:bg-slate-700 dark:text-white" : "text-slate-500"}">Entrar</button>
      <button data-mode="register" class="rounded-xl py-2 text-sm font-semibold transition ${!isLogin ? "bg-white text-slate-900 shadow dark:bg-slate-700 dark:text-white" : "text-slate-500"}">Criar conta</button>
    </div>
    <form id="authForm" class="space-y-4" novalidate>
      ${!isLogin ? `
        <div><label class="${UI.label}">Nome completo</label><input name="name" required autocomplete="name" class="${UI.input}" placeholder="Seu nome"></div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${UI.label}">Telefone (WhatsApp)</label><input name="phone" type="tel" inputmode="numeric" autocomplete="tel" class="${UI.input}" placeholder="(15) 99999-9999"></div>
          <div><label class="${UI.label}">Aniversário *</label><input name="birthday" type="date" required max="${todayISO()}" autocomplete="bday" class="${UI.input}"></div>
        </div>` : ""}
      <div><label class="${UI.label}">E-mail</label><input name="email" type="email" required autocomplete="email" class="${UI.input}" placeholder="voce@email.com"></div>
      <div>
        <label class="${UI.label}">Senha</label>
        <div class="relative">
          <input name="password" type="password" required minlength="6" autocomplete="${isLogin ? "current-password" : "new-password"}" class="${UI.input} pr-12" placeholder="••••••••">
          <button type="button" data-action="toggle-password" class="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-slate-400 transition hover:text-slate-700 dark:hover:text-slate-200" aria-label="Mostrar senha" title="Mostrar senha">${icon("eye")}</button>
        </div>
      </div>
      ${!isLogin ? `
        <label class="flex cursor-pointer items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          <input type="checkbox" name="termos" class="mt-0.5 h-5 w-5 shrink-0 accent-brand-600">
          <span>Aceito os ${linkTermos()} e a ${linkPrivacidade(undefined, "Privacidade")}.</span>
        </label>` : ""}
      <button type="submit" class="${UI.primary} w-full py-3" ${isLogin ? "" : "disabled"}>${isLogin ? "Entrar" : "Criar minha conta"}</button>
      ${isLogin ? `<button type="button" data-forgot class="w-full text-center text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">Esqueci minha senha</button>`
                : `<p class="text-center text-xs text-slate-500">Depois de criar a conta, você entra na sua igreja com o <b>código de convite</b> ou cadastra a sua.</p>`}
      <div class="grid grid-cols-3 gap-2">${socialIconBtnHTML("google")}${socialIconBtnHTML("microsoft")}${socialIconBtnHTML("apple")}</div>
    </form>
    <div class="mt-6 border-t border-slate-200 pt-5 text-center dark:border-slate-700">
      <button type="button" data-demo class="${UI.secondary} w-full py-3">👀 Conhecer o app (demonstração)</button>
      <p class="mt-2 text-xs text-slate-500">Explore com dados fictícios, sem criar conta.</p>
    </div>
    <p class="mt-5 text-center text-xs text-slate-400">${linkTermos("hover:underline")} · ${linkPrivacidade("hover:underline")} · ${versaoTexto()}</p>`);
  $("[data-demo]")?.addEventListener("click", openDemoPicker);
  // O popup abre direto no clique; o restante segue no onAuthStateChanged, como no login por senha
  $$("[data-social]").forEach((b) => b.addEventListener("click", (e) => entrarSocial(e.currentTarget, b.dataset.social)));

  $$("[data-mode]").forEach((b) => b.addEventListener("click", () => renderLogin(b.dataset.mode)));
  const aceite = $("#authForm").termos;
  aceite?.addEventListener("change", () => { $("#authForm button[type=submit]").disabled = !aceite.checked; });
  $("[data-forgot]")?.addEventListener("click", () => openForgotPassword($("#authForm").email.value));
  $("#authForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const email = f.email.value.trim();
    const password = f.password.value;
    let extra = null;
    if (!isLogin) {
      extra = {
        name: f.name.value.trim(),
        phone: f.phone.value.trim(),
        birthday: f.birthday.value || "",
        termos: TERMOS_VERSAO
      };
      if (!f.termos.checked) return toast("Para criar a conta, confirme que leu e concorda com os Termos de Uso e a Política de Privacidade.", "warning", 6000);
      if (!extra.name) return toast("Informe seu nome.", "warning");
      const invalid = validateMemberData({ ...extra, functions: ["-"] }, true);
      if (invalid) return toast(invalid, "warning");
    }
    if (!email || password.length < 6) return toast("Informe e-mail e senha (mínimo 6 caracteres).", "warning");
    const btn = f.querySelector("button[type=submit]");
    try {
      await withBusy(btn, async () => {
        if (isLogin) {
          await signInWithEmailAndPassword(auth, email, password);
        } else {
          state.pendingProfile = extra;
          const cred = await createUserWithEmailAndPassword(auth, email, password);
          await updateProfile(cred.user, { displayName: extra.name }).catch(() => {});
        }
      });
    } catch (err) {
      if (!isLogin && err?.code === "auth/email-already-in-use") {
        // E-mail já tem login no Firebase Auth (ex.: membro excluído que voltou ao
        // ministério). Se a senha confere, o cadastro é refeito com os novos dados.
        try {
          await withBusy(btn, () => signInWithEmailAndPassword(auth, email, password));
          toast("Você já tinha uma conta: entramos com ela. 🙌", "success", 5000);
          return;
        } catch {
          state.pendingProfile = null;
          toast("Este e-mail já tem uma conta no Escala Sim. Use a aba Entrar (ou \"Esqueci minha senha\").", "warning", 9000);
          return;
        }
      }
      state.pendingProfile = null;
      toast(firebaseErrorMessage(err), "error");
    }
  });
}

/** Modo demonstração: escolha com qual perfil explorar o app */
function openDemoPicker() {
  const m = openModal({
    title: "Modo demonstração",
    body: `
      <p class="text-sm text-slate-600 dark:text-slate-300">Explore o app com uma equipe e escalas <b>fictícias</b>. Pode criar, editar e apagar à vontade: nada é salvo de verdade e tudo some ao sair.</p>
      <p class="mt-4 text-xs font-bold uppercase tracking-wider text-slate-400">Entrar como</p>
      <div class="mt-2 space-y-2">
        ${DEMO_PERSONAS.map((p) => `
          <button type="button" data-persona="${p.key}" class="flex w-full items-center gap-3 rounded-2xl border border-slate-200 p-3 text-left transition hover:border-brand-400 hover:bg-brand-50 dark:border-slate-700 dark:hover:bg-brand-500/10">
            <span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-xl dark:bg-slate-800">${p.emoji}</span>
            <span class="min-w-0 flex-1"><span class="block text-sm font-bold text-slate-900 dark:text-white">${p.role} <span class="font-normal text-slate-500">· ${p.name}</span></span><span class="block text-xs text-slate-500 dark:text-slate-400">${p.text}</span></span>
            ${icon("chevron", "h-5 w-5 shrink-0 text-slate-400")}
          </button>`).join("")}
      </div>`
  });
  $$("[data-persona]", m.el).forEach((b) => b.addEventListener("click", () => {
    location.href = `${location.pathname}?demo=${b.dataset.persona}#/dashboard`;
  }));
}

// ---------------------------------------------------------------------
// MUDANÇA DE ENDEREÇO: vitorpantano.github.io/ministerio_louvor -> app.escalasim.com.br
//  - No endereço antigo: aviso de que o app vai mudar, com o passo a passo.
//  - No endereço novo, fora do app instalado: lembrete para instalar de novo.
//  Na versão de teste dá para simular com ?endereco=antigo ou ?endereco=novo.
// ---------------------------------------------------------------------
const NOVO_HOST = "app.escalasim.com.br";
const NOVO_URL = "https://app.escalasim.com.br/";
const enderecoAtual = (() => {
  if (IS_DEV) {
    const q = new URLSearchParams(location.search).get("endereco");
    if (q) sessionStorage.setItem("escalasim:endereco", q);
    const s = sessionStorage.getItem("escalasim:endereco");
    if (s === "antigo" || s === "novo") return s;
  }
  if (location.hostname === NOVO_HOST) return "novo";
  if (location.hostname.endsWith("github.io")) return "antigo";
  return "";
})();
const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOSDevice = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = () => /Android/i.test(navigator.userAgent);
let installPromptEvt = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPromptEvt = e; });
window.addEventListener("appinstalled", () => { installPromptEvt = null; localStorage.setItem("escalasim:instalado", "1"); updateMudancaBanner(); });

// Mudança para app.escalasim.com.br concluída: avisos desligados (o endereço antigo redireciona).
const MUDANCA_AVISO = false;
function mudancaPrecisaAviso() {
  if (!MUDANCA_AVISO) return false;
  if (enderecoAtual === "antigo") return !sessionStorage.getItem("escalasim:mudancaFechado");
  if (enderecoAtual === "novo") return !isStandalone() && !localStorage.getItem("escalasim:instalado") && !localStorage.getItem("escalasim:mudancaFechado");
  return false;
}
const mudancaBannerHTML = () => `<div data-mudanca-banner>${mudancaBannerInner()}</div>`;
function mudancaBannerInner() {
  if (!mudancaPrecisaAviso()) return "";
  const antigo = enderecoAtual === "antigo";
  return `
    <div class="border-b border-sky-200 bg-sky-50 px-4 py-2 text-sky-950 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
      <div class="mx-auto flex max-w-5xl items-center gap-3 text-xs sm:px-2">
        <span class="text-lg leading-none">${antigo ? "📢" : "📲"}</span>
        <span class="min-w-0 flex-1">${antigo
          ? `<b>O app vai mudar de endereço:</b> <span class="whitespace-nowrap font-semibold">${NOVO_HOST}</span>. Você vai instalar de novo, entrar e ativar as notificações. Nada se perde.`
          : `<b>Novo endereço do app!</b> Instale o app de novo por aqui e ative as notificações.`}</span>
        <button data-action="mudanca-ver" class="shrink-0 rounded-full bg-sky-700 px-3 py-1 font-semibold text-white hover:bg-sky-800">${antigo ? "Ver o que fazer" : "Como instalar"}</button>
        <button data-action="mudanca-fechar" class="shrink-0 rounded-lg p-1 opacity-60 hover:bg-sky-100 hover:opacity-100 dark:hover:bg-sky-500/20" aria-label="Fechar aviso">${icon("x", "h-4 w-4")}</button>
      </div>
    </div>`;
}
function updateMudancaBanner() { const el = $("[data-mudanca-banner]"); if (el) el.innerHTML = mudancaBannerInner(); }

/** Aviso na tela de login (quem chega pelo app antigo cai aqui, ainda sem login). */
function mudancaLoginHTML() {
  if (!MUDANCA_AVISO) return "";
  if (enderecoAtual === "antigo") return `
    <div class="mb-5 rounded-2xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-950 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
      📢 <b>O app vai mudar para ${NOVO_HOST}.</b> Seu login, escalas e músicas continuam os mesmos. <button type="button" data-action="mudanca-ver" class="font-semibold underline">Ver o que fazer</button>
    </div>`;
  if (enderecoAtual === "novo" && !isStandalone()) return `
    <div class="mb-5 rounded-2xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-950 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
      👋 <b>Este é o novo endereço do app.</b> Entre com o <b>mesmo e-mail e senha</b> de sempre: está tudo aqui. <button type="button" data-action="mudanca-ver" class="font-semibold underline">Como instalar</button>
    </div>`;
  return "";
}

/** Passo a passo da mudança (instalar de novo, entrar, notificações, apagar o antigo). */
function openMudanca() {
  const antigo = enderecoAtual === "antigo";
  const ios = isIOSDevice(), android = isAndroid();
  const passo = (n, titulo, texto) => `
    <li class="flex gap-3">
      <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-extrabold text-white">${n}</span>
      <span class="min-w-0 flex-1 text-sm"><b class="text-slate-900 dark:text-white">${titulo}</b><span class="mt-0.5 block text-slate-600 dark:text-slate-300">${texto}</span></span>
    </li>`;
  const instalar = ios
    ? `No <b>Safari</b>, toque em <b>Compartilhar</b> (o quadrado com a seta ↑) e depois em <b>Adicionar à Tela de Início</b>.`
    : android
      ? `No <b>Chrome</b>, toque no menu <b>⋮</b> e depois em <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).`
      : `No Chrome ou Edge, clique no ícone de instalar na barra de endereço (ou menu ⋮ › <b>Instalar</b>).`;
  const outros = ios
    ? `No Android: Chrome › menu ⋮ › Instalar app.`
    : `No iPhone: Safari › Compartilhar ↑ › Adicionar à Tela de Início.`;
  const m = openModal({
    title: antigo ? "O app vai mudar de endereço" : "Novo endereço do app",
    size: "md",
    body: `
      <div class="space-y-4">
        <p class="text-sm text-slate-600 dark:text-slate-300">${antigo
          ? `O app vai passar a funcionar em <b>${NOVO_HOST}</b>. Quando a mudança acontecer, o link antigo leva você direto para lá. <b>Suas escalas, músicas e seu login continuam os mesmos.</b> Em cada celular, faça uma vez:`
          : `O app agora funciona em <b>${NOVO_HOST}</b>. <b>Suas escalas, músicas e seu login continuam os mesmos.</b> Em cada celular, faça uma vez:`}</p>
        <ol class="space-y-3">
          ${passo(1, `Abra ${NOVO_HOST}`, antigo ? "Quando a mudança acontecer, abrir o app antigo já leva você para lá." : "Você já está nele. 🙂")}
          ${passo(2, "Entre com o mesmo e-mail e senha", "Esqueceu a senha? Use “Esqueci minha senha” na tela de entrada.")}
          ${passo(3, "Instale o app de novo", `${instalar}<span class="mt-1 block text-xs text-slate-400">${outros}</span>`)}
          ${passo(4, "Ative as notificações", "Abra o app instalado e toque em <b>Ativar</b> no aviso de notificações (ou em Mais › Meu perfil › Notificações).")}
          ${passo(5, "Apague o app antigo", "Mantenha só o novo, para não ficar com dois ícones iguais.")}
        </ol>
        ${!antigo && installPromptEvt ? `<button data-install class="${UI.primary} w-full">📲 Instalar agora</button>` : ""}
        <p class="text-xs text-slate-400">Dúvidas? Fale com a liderança da sua igreja ou escreva para suporte@escalasim.com.br.</p>
      </div>`
  });
  $("[data-install]", m.el)?.addEventListener("click", async () => {
    try {
      installPromptEvt.prompt();
      const r = await installPromptEvt.userChoice;
      if (r?.outcome === "accepted") { localStorage.setItem("escalasim:instalado", "1"); m.close(); toast("App instalado! Abra pelo ícone novo e ative as notificações. 🔔", "success", 6000); updateMudancaBanner(); }
    } catch {}
    installPromptEvt = null;
  });
}

/** Como instalar o app (botão em Meu perfil). */
function openInstalar() {
  const ios = isIOSDevice(), android = isAndroid();
  const passo = (n, titulo, texto) => `
    <li class="flex gap-3">
      <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-extrabold text-white">${n}</span>
      <span class="min-w-0 flex-1 text-sm"><b class="text-slate-900 dark:text-white">${titulo}</b><span class="mt-0.5 block text-slate-600 dark:text-slate-300">${texto}</span></span>
    </li>`;
  const instalar = ios
    ? `No <b>Safari</b>, toque em <b>Compartilhar</b> (o quadrado com a seta ↑) e depois em <b>Adicionar à Tela de Início</b>.`
    : android
      ? `No <b>Chrome</b>, toque no menu <b>⋮</b> e depois em <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).`
      : `No Chrome ou Edge, clique no ícone de instalar na barra de endereço (ou menu ⋮ › <b>Instalar</b>).`;
  const outros = ios ? `No Android: Chrome › menu ⋮ › Instalar app.` : `No iPhone: Safari › Compartilhar ↑ › Adicionar à Tela de Início.`;
  const m = openModal({
    title: "Instalar o app",
    size: "md",
    body: `
      <div class="space-y-4">
        <p class="text-sm text-slate-600 dark:text-slate-300">Com o app instalado, o Escala Sim abre pelo ícone na tela do celular, como qualquer aplicativo, e as notificações funcionam melhor.</p>
        <ol class="space-y-3">
          ${passo(1, "Abra app.escalasim.com.br", "No navegador do celular (Safari no iPhone, Chrome no Android).")}
          ${passo(2, "Instale", `${instalar}<span class="mt-1 block text-xs text-slate-400">${outros}</span>`)}
          ${passo(3, "Ative as notificações", "Abra o app pelo ícone e toque em <b>Ativar</b> no aviso de notificações (ou em Meu perfil › Notificações).")}
        </ol>
        ${installPromptEvt ? `<button data-install class="${UI.primary} w-full">📲 Instalar agora</button>` : ""}
      </div>`
  });
  $("[data-install]", m.el)?.addEventListener("click", async () => {
    try {
      installPromptEvt.prompt();
      const r = await installPromptEvt.userChoice;
      if (r?.outcome === "accepted") { localStorage.setItem("escalasim:instalado", "1"); m.close(); toast("App instalado! Abra pelo ícone e ative as notificações. 🔔", "success", 6000); }
    } catch {}
    installPromptEvt = null;
  });
}

function demoBannerHTML() {
  if (!DEMO) return "";
  return `
    <div class="border-b border-amber-200 bg-amber-50 px-4 py-2 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
      <div class="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 text-xs sm:px-2">
        <span class="font-bold">${IS_DEV ? "🧪 Versão de teste" : "👀 Modo demonstração"}</span>
        <span class="hidden opacity-80 sm:inline">${IS_DEV ? "Novidades em teste, com dados fictícios." : "Dados fictícios: nada é salvo de verdade."}</span>
        <span class="flex items-center gap-1">Ver como:
          ${DEMO_PERSONAS.map((p) => `<button data-action="demo-switch" data-persona="${p.key}" class="rounded-full px-2 py-0.5 font-semibold ${p.key === DEMO ? "bg-amber-500 text-white" : "bg-white/70 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20"}">${p.role}</button>`).join("")}
        </span>
        <span class="ml-auto flex items-center gap-1">
          <button data-action="demo-restart" class="rounded-full px-2 py-0.5 font-semibold hover:bg-white/70 dark:hover:bg-white/10" title="Voltar aos dados iniciais">↺ Recomeçar</button>
          <button data-action="demo-exit" class="rounded-full bg-amber-900 px-2.5 py-0.5 font-semibold text-white hover:bg-amber-800 dark:bg-amber-200 dark:text-amber-950">Sair</button>
        </span>
      </div>
    </div>`;
}

function openForgotPassword(prefill = "") {
  const m = openModal({
    title: "Recuperar senha",
    size: "sm",
    body: `<p class="mb-4 text-sm text-slate-600 dark:text-slate-300">Enviaremos um link de redefinição para seu e-mail.</p>
           <input id="fpEmail" type="email" class="${UI.input}" placeholder="voce@email.com" value="${esc(prefill)}">`,
    footer: `<button class="${UI.secondary}" data-close-btn>Cancelar</button><button class="${UI.primary}" data-send>Enviar link</button>`
  });
  $("[data-close-btn]", m.el).addEventListener("click", m.close);
  $("[data-send]", m.el).addEventListener("click", async (e) => {
    const email = $("#fpEmail", m.el).value.trim();
    if (!email) return toast("Informe seu e-mail.", "warning");
    try { await withBusy(e.currentTarget, () => sendPasswordResetEmail(auth, email)); toast("Link enviado! Confira sua caixa de entrada."); m.close(); }
    catch (err) { toast(firebaseErrorMessage(err), "error"); }
  });
}

/** Tela do cadastro que ainda não foi aprovado (ou foi recusado) pelo Admin. */
function renderAwaitingApproval(p) {
  const rejected = userStatus(p) === "rejected";
  $("#app").innerHTML = authLayout(`
    <div class="text-center">
      <div class="text-4xl">${rejected ? "🚫" : "⏳"}</div>
      <h2 class="mt-3 text-lg font-bold text-slate-900 dark:text-white">${rejected ? "Cadastro não aprovado" : "Cadastro em análise"}</h2>
      <p class="mt-2 text-sm text-slate-600 dark:text-slate-300">${rejected
        ? "Seu cadastro não foi aprovado pela liderança da igreja. Se achar que é um engano, fale com um administrador."
        : `Olá, <b>${esc(firstName(p.name))}</b>! Seu pedido para entrar em <b>${esc(igrejaNome())}</b> foi recebido e está aguardando a aprovação de um administrador.`}</p>
      ${rejected ? "" : `<p class="mt-3 text-xs text-slate-400">Esta tela atualiza sozinha assim que o acesso for liberado.</p>`}
      <button class="${UI.secondary} mt-6 w-full" data-action="igrejas">⛪ Minhas igrejas</button>
      <button class="mt-3 w-full text-center text-sm font-medium text-slate-500 hover:underline" data-action="logout-now">Sair</button>
    </div>`);
}

function renderBlocked() {
  $("#app").innerHTML = authLayout(`
    <div class="text-center">
      <div class="text-4xl">🔒</div>
      <h2 class="mt-3 text-lg font-bold text-slate-900 dark:text-white">Acesso desativado</h2>
      <p class="mt-2 text-sm text-slate-600 dark:text-slate-300">Seu acesso a <b>${esc(igrejaNome())}</b> está desativado. Fale com um administrador da igreja.</p>
      <button class="${UI.secondary} mt-6 w-full" data-action="igrejas">⛪ Minhas igrejas</button>
      <button class="mt-3 w-full text-center text-sm font-medium text-slate-500 hover:underline" data-action="logout">Sair</button>
    </div>`);
}

// ---------------------------------------------------------------------
// Layout principal (sidebar desktop + bottom nav mobile)
// ---------------------------------------------------------------------
function navItems() {
  return [
    { route: "dashboard", label: "Início", icon: "home" },
    { route: "ministerios", label: "Ministérios", icon: "users" },
    { route: "agenda", label: "Agenda da igreja", icon: "agenda" },
    isLouvor() && { route: "repertorio", label: "Repertório", icon: "music" },
    isLouvor() && { action: "metronome", label: "Metrônomo", icon: "metronome" },
    { route: "indisponibilidade", label: "Indisponibilidade", icon: "block" },
    { route: "membros", label: "Membros", icon: "users" },
    can.viewReports() && { route: "relatorios", label: "Relatórios", icon: "chart" },
    isAdmin() && { route: "plano", label: "Plano", icon: "check" },
    { route: "perfil", label: "Meu perfil", icon: "user" },
    state.dono && { route: "plataforma", label: "Painel do dono", icon: "shield" }
  ].filter(Boolean);
}

function renderShell() {
  const p = state.profile;
  const side = navItems().map((n) => n.route
    ? `<a href="#/${n.route}" data-nav="${n.route}" class="nav-link flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">${icon(n.icon)}<span class="flex-1">${n.label}</span>${n.route === "dashboard" ? `<span data-conflict-badge class="hidden rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white"></span>` : ""}${n.route === "escalas" ? `<span data-chat-badge title="Escalas com mensagens novas" class="hidden rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-white"></span>` : ""}${n.route === "membros" ? `<span data-pending-badge title="Cadastros aguardando aprovação" class="hidden rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white"></span>` : ""}${n.route === "ministerios" ? `<span data-chat-badge title="Escalas do louvor com mensagens novas" class="hidden rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-white"></span><span data-min-badge title="Escalas para confirmar" class="hidden rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white"></span>` : ""}</a>`
    : `<button data-action="${n.action}" class="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">${icon(n.icon)}<span>${n.label}</span></button>`
  ).join("");

  const bottom = (isLouvor() ? [
    { route: "dashboard", label: "Início", icon: "home" },
    { route: "escalas", label: "Escalas", icon: "calendar" },
    { route: "ministerios", label: "Ministérios", icon: "users" },
    { route: "agenda", label: "Agenda", icon: "agenda" },
    { action: "more", label: "Mais", icon: "more" }
  ] : [
    { route: "dashboard", label: "Início", icon: "home" },
    { route: "ministerios", label: "Ministérios", icon: "users" },
    { route: "agenda", label: "Agenda", icon: "agenda" },
    { route: "indisponibilidade", label: "Indisponível", icon: "block" },
    { action: "more", label: "Mais", icon: "more" }
  ]).map((n) => n.route
    ? `<a href="#/${n.route}" data-nav="${n.route}" class="nav-link relative flex flex-col items-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400"><span class="nav-pill">${icon(n.icon, "h-6 w-6")}</span><span class="nav-label">${n.label}</span>${n.route === "dashboard" ? `<span data-conflict-badge class="absolute right-2 top-0.5 hidden min-w-[1.1rem] rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white"></span>` : ""}${n.route === "escalas" ? `<span data-chat-badge class="absolute right-2 top-0.5 hidden min-w-[1.1rem] rounded-full bg-brand-600 px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white ring-2 ring-white dark:ring-slate-900"></span>` : ""}${n.route === "ministerios" ? `<span data-min-badge class="absolute right-2 top-0.5 hidden min-w-[1.1rem] rounded-full bg-amber-500 px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white ring-2 ring-white dark:ring-slate-900"></span>` : ""}</a>`
    : `<button data-action="${n.action}" ${n.action === "more" ? 'data-nav-more' : ""} class="relative flex flex-col items-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400"><span class="nav-pill">${icon(n.icon, "h-6 w-6")}</span><span class="nav-label">${n.label}</span>${n.action === "more" ? `<span data-pending-badge class="absolute right-2 top-0.5 hidden min-w-[1.1rem] rounded-full bg-amber-500 px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white ring-2 ring-white dark:ring-slate-900"></span>` : ""}</button>`
  ).join("");

  $("#app").innerHTML = `
  <div class="min-h-screen">
    <aside class="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200/70 bg-white px-4 py-5 dark:border-slate-800 dark:bg-slate-900 lg:flex">
      <button data-action="igrejas" class="mb-6 flex w-full items-center gap-3 rounded-xl px-2 py-1 text-left hover:bg-slate-50 dark:hover:bg-slate-800" title="Trocar de igreja">
        ${logoMark("h-11 w-11", igrejaLogo())}
        <span class="min-w-0 flex-1 leading-tight"><span class="block truncate text-sm font-extrabold text-slate-900 dark:text-white">${esc(igrejaNome())}</span><span class="block truncate text-xs text-slate-500">${esc([state.igreja?.cidade, state.igreja?.uf].filter(Boolean).join(" - ") || "Escala Sim")}</span></span>
        ${icon("chevron", "h-4 w-4 shrink-0 rotate-90 text-slate-400")}
      </button>
      <nav class="thin-scroll flex-1 space-y-1 overflow-y-auto">${side}</nav>
      <div class="mt-3 flex items-center gap-1 border-t border-slate-100 pt-3 dark:border-slate-800">
        <a href="#/perfil" class="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" title="Meu perfil">
          ${avatar(p)}
          <span class="min-w-0 flex-1"><span class="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">${esc(p.name)}</span>${roleBadge(p.role)}</span>
        </a>
        <button data-action="theme" class="${UI.iconBtn} shrink-0" title="Alternar modo claro/escuro" aria-label="Alternar modo claro/escuro"><span data-theme-icon>${icon(isDark() ? "sun" : "moon")}</span></button>
        <button data-action="logout" class="${UI.iconBtn} shrink-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10" title="Sair" aria-label="Sair">${icon("logout")}</button>
      </div>
    </aside>

    <div class="lg:pl-64">
      <header class="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/70 bg-white/85 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/85 lg:hidden">
        <button data-action="igrejas" class="flex min-w-0 items-center gap-2 text-left" title="Trocar de igreja">
          ${logoMark("h-9 w-9", igrejaLogo())}
          <span class="truncate text-sm font-extrabold text-slate-900 dark:text-white">${esc(igrejaNome())}</span>
          ${icon("chevron", "h-4 w-4 shrink-0 rotate-90 text-slate-400")}
        </button>
        <div class="flex items-center gap-1">
          <button data-action="theme" class="${UI.iconBtn}" aria-label="Alternar tema"><span data-theme-icon>${icon(isDark() ? "sun" : "moon")}</span></button>
          <a href="#/perfil" aria-label="Meu perfil">${avatar(p, "h-9 w-9 text-xs")}</a>
        </div>
      </header>
      ${demoBannerHTML()}
      ${mudancaBannerHTML()}
      ${planBannerHTML()}
      <main id="view" class="pb-safe-nav mx-auto max-w-5xl px-4 pt-5 sm:px-6 lg:pt-8"></main>
    </div>

    <nav class="bottom-nav safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/70 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 lg:hidden">
      <div class="mx-auto grid max-w-md grid-cols-5 gap-1 px-2 pt-1.5 pb-1">${bottom}</div>
    </nav>
  </div>`;
  state.shellRendered = true;
}

function highlightNav(route) {
  const more = isLouvor() ? ["repertorio", "indisponibilidade", "membros", "relatorios", "perfil", "plano", "plataforma"]
    : ["membros", "relatorios", "perfil", "plano", "plataforma"];
  $$(".nav-link").forEach((a) => {
    const naBarra = !!a.closest(".bottom-nav");
    const active = a.dataset.nav === route || (route === "escala" && a.dataset.nav === "escalas") || (route === "ministerio" && a.dataset.nav === "ministerios")
      || (!naBarra && ["escala", "escalas"].includes(route) && a.dataset.nav === "ministerios");
    if (a.closest(".bottom-nav")) {
      a.classList.toggle("is-active", active);
      a.setAttribute("aria-current", active ? "page" : "false");
      return;
    }
    a.classList.toggle("text-brand-600", active);
    a.classList.toggle("dark:text-brand-400", active);
    if (a.closest("aside")) {
      a.classList.toggle("bg-brand-50", active);
      a.classList.toggle("dark:bg-brand-500/10", active);
    }
  });
  const moreBtn = $("[data-nav-more]");
  if (moreBtn) moreBtn.classList.toggle("is-active", more.includes(route));
}

function openMoreMenu() {
  const items = [
    isLouvor() && { route: "repertorio", label: "Repertório", icon: "music", desc: "Músicas, tons e cifras" },
    isLouvor() && { action: "metronome", label: "Metrônomo", icon: "metronome", desc: "Marque o tempo da música" },
    isLouvor() && { route: "indisponibilidade", label: "Datas indisponíveis", icon: "block", desc: "Bloqueie sua agenda" },
    { route: "membros", label: "Membros", icon: "users", desc: isAdmin() ? "Pessoas da igreja" : "Pessoas dos seus ministérios" },
    can.viewReports() && { route: "relatorios", label: "Relatórios", icon: "chart", desc: "Músicas mais tocadas" },
    isAdmin() && { route: "plano", label: "Plano", icon: "check", desc: "Usuários e assinatura da igreja" },
    { route: "perfil", label: "Meu perfil", icon: "user", desc: "Seus dados e ministérios" },
    state.dono && { route: "plataforma", label: "Painel do dono", icon: "shield", desc: "Todas as igrejas, pessoas e planos" }
  ].filter(Boolean);
  const m = openModal({
    title: "Menu",
    size: "sm",
    body: `
      <div class="space-y-2">
        ${items.map((i) => `
          <${i.action ? `button type="button" data-action="${i.action}"` : `a href="#/${i.route}"`} data-go class="flex w-full items-center gap-3 rounded-2xl p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
            <span class="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">${icon(i.icon)}</span>
            <span class="flex-1"><span class="block text-sm font-semibold text-slate-800 dark:text-slate-100">${i.label}</span><span class="block text-xs text-slate-500">${i.desc}</span></span>
            ${i.route === "membros" ? `<span data-pending-badge class="hidden rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white"></span>` : ""}
            ${i.route === "ministerios" ? `<span data-min-badge class="hidden rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white"></span>` : ""}
            ${icon("chevron", "h-4 w-4 text-slate-400")}
          </${i.action ? "button" : "a"}>`).join("")}
        <button data-go data-action="igrejas" class="flex w-full items-center gap-3 rounded-2xl p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
          <span class="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-lg dark:bg-brand-500/10">⛪</span>
          <span class="flex-1"><span class="block text-sm font-semibold text-slate-800 dark:text-slate-100">Minhas igrejas</span><span class="block text-xs text-slate-500">Trocar, entrar ou cadastrar outra</span></span>
          ${icon("chevron", "h-4 w-4 text-slate-400")}
        </button>
        <button data-go data-action="theme" class="flex w-full items-center gap-3 rounded-2xl p-3 hover:bg-slate-50 dark:hover:bg-slate-800">
          <span class="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" data-theme-icon>${icon(isDark() ? "sun" : "moon")}</span>
          <span class="text-sm font-semibold" data-theme-label>${isDark() ? "Modo claro" : "Modo escuro"}</span>
        </button>
        <button data-go data-action="logout" class="flex w-full items-center gap-3 rounded-2xl p-3 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10">
          <span class="grid h-10 w-10 place-items-center rounded-xl bg-rose-50 dark:bg-rose-500/10">${icon("logout")}</span>
          <span class="text-sm font-semibold">Sair</span>
        </button>
      </div>`
  });
  $$("[data-go]", m.el).forEach((a) => a.addEventListener("click", () => setTimeout(m.close, 0)));
  updateConflictBadge();
  updateMinBadge();
}

/** Convite para a equipe: código e link (Admin vê no topo de Membros). */
function inviteCardHTML() {
  const code = state.igreja?.codigo;
  if (!code || !can.manageMembers()) return "";
  const link = joinLink(code);
  const msg = `Oi! Entre na equipe de ${igrejaNome()} no Escala Sim: ${link}\n(ou use o código ${code})`;
  return `
    <div class="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div class="min-w-[15rem] flex-1">
        <p class="text-sm font-bold text-slate-900 dark:text-white">📨 Convide sua equipe</p>
        <p class="mt-0.5 text-xs text-slate-500">Quem entrar pelo link ou código fica aguardando sua aprovação aqui.</p>
        ${state.loaded.users ? `<a href="#/plano" class="mt-1 inline-block text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">👥 ${usuariosAtivos()} usuário${usuariosAtivos() === 1 ? "" : "s"} ativo${usuariosAtivos() === 1 ? "" : "s"} · plano ${limiteTexto()}</a>` : ""}
      </div>
      <button data-action="copy-invite" data-what="code" class="rounded-xl bg-slate-100 px-3 py-2 font-mono text-lg font-extrabold tracking-[0.2em] text-slate-900 hover:bg-slate-200 dark:bg-slate-800 dark:text-white" title="Copiar código">${esc(code)}</button>
      <div class="flex gap-2">
        <button data-action="copy-invite" data-what="link" class="${UI.secondary} px-3 py-2 text-xs">Copiar link</button>
        <a href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" class="${UI.primary} px-3 py-2 text-xs">WhatsApp</a>
      </div>
    </div>`;
}

/** Aviso do plano: teste grátis, limite de usuários (Admin) ou acesso suspenso. */
const planBannerHTML = () => `<div data-plan-banner>${planBannerInner()}</div>`;
function planBannerInner() {
  if (!state.igreja) return "";
  const pl = igrejaPlano();
  const link = `<a href="#/plano" class="ml-1 underline underline-offset-2">Ver planos</a>`;
  const diasTxt = (d) => (d <= 1 ? "1 dia" : `${d} dias`);
  if (igrejaReadOnly()) return `
    <div class="border-b border-rose-200 bg-rose-50 px-4 py-2 text-center text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
      🔒 ${esc(readOnlyMsg())} ${pl.status === "bloqueada" ? (isAdmin() ? "contato@escalasim.com.br" : "") : isAdmin() ? (state.igreja?.assinatura?.status === "atrasada" && state.igreja.assinatura.faturaUrl ? `<a href="${esc(state.igreja.assinatura.faturaUrl)}" target="_blank" rel="noopener" class="ml-1 underline underline-offset-2">Pagar fatura atrasada</a> ·` : "") + link : ""}
    </div>`;
  if (!isAdmin()) return "";
  // Cartão recusado: avisa os Admins em todas as telas, antes de perder o plano
  const as = state.igreja?.assinatura || {};
  if (as.status === "atrasada" && pl.status === "ativa") {
    const pagar = as.faturaUrl
      ? `<a href="${esc(as.faturaUrl)}" target="_blank" rel="noopener" class="ml-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-white hover:bg-rose-700">Pagar fatura</a>`
      : link;
    return `
    <div class="border-b border-rose-200 bg-rose-50 px-4 py-2 text-center text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
      ⚠️ O pagamento do plano não foi aprovado. Pague${pl.ate ? ` até <b>${new Date(pl.ate).toLocaleDateString("pt-BR")}</b>` : ""} para não perder o acesso (depois disso, a igreja volta ao grátis de ${FAIXAS[0].ate} usuários). ${pagar}
    </div>`;
  }
  const n = state.loaded.users ? usuariosAtivos() : 0;
  const faixa = faixaPara(Math.max(n, 1));
  if (pl.status === "teste" && pl.dias !== null) {
    if (pl.dias <= 3 && n > FAIXAS[0].ate) return `
    <div class="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
      ⏳ Seu teste termina em ${diasTxt(pl.dias)}. Você tem ${n} usuários: faixa de ${brl(faixa.preco)}/mês. ${link}
    </div>`;
    return `
    <div class="border-b border-brand-200 bg-brand-50 px-4 py-1.5 text-center text-xs font-semibold text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200">
      ✨ Teste grátis sem limite de usuários: ${pl.dias <= 1 ? "termina em 1 dia" : `${pl.dias} dias restantes`} ${link}
    </div>`;
  }
  if (!state.loaded.users) return "";
  if (pl.status === "carencia" && n > FAIXAS[0].ate) return `
    <div class="border-b border-amber-300 bg-amber-100 px-4 py-2 text-center text-xs font-semibold text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-50">
      ⏳ O teste grátis acabou. Assine até <b>${new Date(pl.ate).toLocaleDateString("pt-BR")}</b> para seguir com ${n} usuários (${brl(faixa.preco)}/mês). Depois disso, a igreja fica somente leitura. ${link}
    </div>`;
  const lim = limiteUsuarios();
  if (n > lim) return `
    <div class="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
      ⚠️ ${n} usuários ativos e o plano cobre ${limiteTexto(lim)}. Novas aprovações estão pausadas. ${link}
    </div>`;
  if (n === lim) return `
    <div class="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
      👥 Limite do plano atingido (${lim} usuários). ${link}
    </div>`;
  return "";
}
function updatePlanBanner() {
  const el = $("[data-plan-banner]");
  if (el) el.innerHTML = planBannerInner();
}

// ---------------------------------------------------------------------
// Assinatura por cartão (Asaas). O servidor (functions: assinaturaCriar,
// assinaturaAlterar, assinaturaCancelar e asaasWebhook) mantém
// igrejas/{id}.assinatura = { status: pendente|ativa|atrasada|cancelada,
// limite, valor, faturaUrl, proximoVencimento } e o plano.
// ---------------------------------------------------------------------
// Enquanto o Asaas está no Sandbox (teste), só o dono vê o botão do cartão.
// Chave de produção salva: cartão liberado para todos os Admins.
const CARTAO_ABERTO = true;
// Lembretes no WhatsApp (API oficial): só o dono vê até o número do Escala Sim estar pronto
const WHATS_ABERTO = true;
const whatsAberto = () => WHATS_ABERTO || state.dono;
// Lembretes no WhatsApp são pagos por mensagem: só no teste, na carência e nos planos pagos
const whatsNoPlano = (ig = state.igreja) => ["teste", "carencia", "ativa"].includes(igrejaPlano(ig).status);
const whatsLiberado = () => whatsAberto() && whatsNoPlano();
const cartaoLiberado = () => CARTAO_ABERTO || state.dono;
const FAIXAS_PAGAS = () => FAIXAS.filter((f) => f.preco);
const faixaLimite = (f) => (f.ate === Infinity ? 0 : f.ate);
const faixaDoLimite = (l) => FAIXAS.find((f) => faixaLimite(f) === (l || 0) && f.preco) || FAIXAS[FAIXAS.length - 1];
const fmtISO = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
const callFn = (name, data) => httpsCallable(getFunctions(app, "southamerica-east1"), name)({ igrejaId: state.igrejaId, ...data });

function assinaturaHTML({ precisa, alvo, n, msg }) {
  if (!isAdmin()) return "";
  const a = state.igreja?.assinatura || {};
  const pl = igrejaPlano();
  const box = (inner, tone = "bg-slate-50 dark:bg-slate-800/60") => `<div class="mt-5 rounded-2xl ${tone} p-4">${inner}</div>`;
  const faixaA = a.limite !== undefined ? faixaDoLimite(a.limite) : null;
  if (a.status === "ativa" || a.status === "atrasada") {
    const atrasada = a.status === "atrasada";
    return box(`
      <p class="text-sm font-bold text-slate-900 dark:text-white">💳 Assinatura no cartão · ${faixaLabel(faixaA)} · ${brl(a.valor || faixaA.preco)}/mês</p>
      ${atrasada
        ? `<p class="mt-1 text-xs font-semibold text-rose-700 dark:text-rose-300">O último pagamento não foi aprovado. Pague a fatura (pode usar outro cartão) para não perder o plano${pl.ate ? ` depois de ${new Date(pl.ate).toLocaleDateString("pt-BR")}` : ""}.</p>`
        : `<p class="mt-1 text-xs text-slate-500">${a.proximoVencimento ? `Próxima cobrança em ${fmtISO(a.proximoVencimento)}, no mesmo cartão.` : "Cobrança mensal automática no cartão."}</p>`}
      ${precisa && faixaA && faixaA.ate < alvo.ate ? `<p class="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">A equipe cresceu: troque para ${faixaLabel(alvo)} para aprovar mais pessoas.</p>` : ""}
      <div class="mt-3 flex flex-wrap gap-2">
        ${atrasada && a.faturaUrl ? `<a class="${UI.primary}" href="${esc(a.faturaUrl)}" target="_blank" rel="noopener">Pagar fatura</a>` : ""}
        <button class="${atrasada ? UI.secondary : UI.primary}" data-action="assinatura-faixa">Trocar faixa</button>
        <button class="${UI.ghost}" data-action="assinatura-cancelar">Cancelar assinatura</button>
      </div>`, atrasada ? "bg-rose-50 dark:bg-rose-500/10" : "bg-emerald-50 dark:bg-emerald-500/10");
  }
  const cancelada = a.status === "cancelada" && pl.status === "ativa" && pl.ate
    ? `<p class="mt-1 text-xs text-slate-500">Assinatura cancelada: o plano pago vale até ${new Date(pl.ate).toLocaleDateString("pt-BR")}. Depois disso, volta para o grátis (até ${FAIXAS[0].ate} usuários).</p>` : "";
  if (a.status === "pendente" && a.faturaUrl) return box(`
      <p class="text-sm font-bold text-slate-900 dark:text-white">Pagamento não concluído · ${faixaLabel(faixaA)} · ${brl(a.valor || faixaA.preco)}/mês</p>
      <p class="mt-1 text-xs text-slate-500">A assinatura começa quando o primeiro pagamento for aprovado. Se já pagou, aguarde alguns minutos: esta tela atualiza sozinha.</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <a class="${UI.primary}" href="${esc(a.faturaUrl)}" target="_blank" rel="noopener">Continuar pagamento</a>
        <button class="${UI.secondary}" data-action="assinatura-nova" data-limite="${faixaLimite(faixaA)}">Mudar dados ou faixa</button>
      </div>`, "bg-amber-50 dark:bg-amber-500/10");
  if (!cartaoLiberado() && !precisa && !cancelada) return "";
  // Plano ativado à mão pelo dono (sem assinatura no cartão): quem cuida é o dono
  if (planoManual()) return "";
  const f = precisa ? alvo : faixaPara(Math.max(n, FAIXAS[0].ate + 1));
  if (!cartaoLiberado()) return box(`
      <p class="text-sm font-bold text-slate-900 dark:text-white">Assinar ${faixaLabel(f)} · ${brl(f.preco)}/mês</p>
      ${precisa && alvo !== faixaPara(Math.max(n, 1)) ? `<p class="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">Necessário para aprovar mais pessoas.</p>` : ""}
      <p class="mt-1 text-xs text-slate-500">O pagamento é por Pix. Envie seu pedido: respondemos com os dados do Pix e ativamos sua igreja assim que o pagamento for confirmado.</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <a class="${UI.primary}" href="mailto:contato@escalasim.com.br?subject=${encodeURIComponent(`Assinatura Escala Sim - ${igrejaNome()}`)}&body=${encodeURIComponent(msg)}">✉️ Pedir assinatura por e-mail</a>
      </div>`);
  return box(`
      <p class="text-sm font-bold text-slate-900 dark:text-white">Assinar ${faixaLabel(f)} · ${brl(f.preco)}/mês</p>
      ${cancelada}
      ${precisa && alvo !== faixaPara(Math.max(n, 1)) ? `<p class="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">Necessário para aprovar mais pessoas.</p>` : ""}
      <p class="mt-1 text-xs text-slate-500">Pagamento mensal no <b>cartão de crédito</b>, cobrado automaticamente. Você pode escolher qualquer faixa na lista acima, trocar quando quiser ou voltar ao grátis.</p>
      ${pl.status === "teste" ? `<p class="mt-1 text-xs text-slate-500">Assinando durante o teste, a primeira cobrança é feita na hora e o plano pago começa no mesmo dia.</p>` : ""}
      <div class="mt-3 flex flex-wrap gap-2">
        <button class="${UI.primary}" data-action="assinatura-nova" data-limite="${faixaLimite(f)}">💳 Assinar com cartão</button>
        <a class="${UI.ghost}" href="mailto:contato@escalasim.com.br?subject=${encodeURIComponent(`Assinatura Escala Sim - ${igrejaNome()}`)}&body=${encodeURIComponent(msg)}">Prefiro Pix: falar com a gente</a>
      </div>`);
}

// Plano ativo colocado à mão pelo dono (sem cartão e sem data de fim)
function planoManual() {
  const ig = state.igreja || {};
  return igrejaPlano().status === "ativa" && !ig.plano?.ativaAte && !["ativa", "atrasada"].includes(ig.assinatura?.status);
}
const temAssinatura = () => ["ativa", "atrasada"].includes(state.igreja?.assinatura?.status);

/** Botão de cada faixa na lista: assinar, mudar para esta ou voltar ao grátis. */
function faixaAcaoHTML(f, n) {
  if (!isAdmin() || !cartaoLiberado() || planoManual()) return "";
  const a = state.igreja?.assinatura || {};
  const sm = "px-3 py-1.5 text-xs w-full sm:w-auto";
  if (!f.preco) {
    if (!temAssinatura()) return "";
    return n > f.ate
      ? `<span class="w-full text-[11px] text-slate-500 sm:w-28 sm:text-right">Para voltar ao grátis, fique com até ${f.ate} usuários ativos</span>`
      : `<button class="${UI.secondary} ${sm}" data-action="assinatura-cancelar">Voltar ao grátis</button>`;
  }
  if (f.ate < n) return `<span class="w-full text-[11px] text-slate-400 sm:w-28 sm:text-right">Vocês têm ${n} usuários ativos</span>`;
  if (temAssinatura()) {
    return faixaDoLimite(a.limite) === f
      ? `<span class="${UI.chip} bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">✓ Sua faixa</span>`
      : `<button class="${UI.secondary} ${sm}" data-action="assinatura-mudar" data-limite="${faixaLimite(f)}">${f.ate > faixaDoLimite(a.limite).ate ? "⬆️ Mudar para esta" : "⬇️ Mudar para esta"}</button>`;
  }
  return `<button class="${UI.primary} ${sm}" data-action="assinatura-nova" data-limite="${faixaLimite(f)}">Assinar</button>`;
}

async function mudarFaixa(limite, btn) {
  const a = state.igreja?.assinatura || {};
  const de = faixaDoLimite(a.limite), para = faixaDoLimite(Number(limite) || 0);
  if (de === para) return;
  const sobe = para.ate > de.ate;
  const ok = await confirmDialog(`Mudar de <b>${faixaLabel(de)}</b> (${brl(de.preco)}/mês) para <b>${faixaLabel(para)}</b> (${brl(para.preco)}/mês)?<br><br>${sobe ? "O novo limite de usuários vale <b>na hora</b>." : "O limite menor vale na hora."} O novo valor é cobrado a partir da próxima cobrança${a.proximoVencimento ? ` (${fmtISO(a.proximoVencimento)})` : ""}, no mesmo cartão.`, { title: sobe ? "Fazer upgrade" : "Fazer downgrade", confirmText: "Mudar faixa" });
  if (!ok) return;
  try {
    await withBusy(btn, () => (DEMO ? demoAssinatura("alterar", { limite: faixaLimite(para) }) : callFn("assinaturaAlterar", { limite: faixaLimite(para) })));
    toast(`Faixa alterada: ${faixaLabel(para)}.`);
  } catch (err) { console.error(err); toast(err?.message || "Não foi possível trocar a faixa.", "error", 6000); }
}

const faixaOpcoes = (escolhida, n) => FAIXAS_PAGAS().map((f) => {
  const cabe = f.ate >= n;
  return `<label class="flex items-center gap-3 rounded-2xl border p-3 ${cabe ? "cursor-pointer border-slate-200 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 dark:border-slate-700 dark:has-[:checked]:bg-brand-500/10" : "border-slate-100 opacity-50 dark:border-slate-800"}">
    <input type="radio" name="limite" value="${faixaLimite(f)}" ${f.ate === escolhida.ate && cabe ? "checked" : ""} ${cabe ? "" : "disabled"} class="h-4 w-4 accent-brand-600">
    <span class="flex-1 text-sm font-semibold text-slate-800 dark:text-slate-100">${faixaLabel(f)}${cabe ? "" : `<span class="block text-[11px] font-normal text-slate-500">Vocês têm ${n} usuários ativos</span>`}</span>
    <span class="text-sm font-extrabold text-slate-900 dark:text-white">${brl(f.preco)}<span class="text-[11px] font-normal text-slate-500">/mês</span></span>
  </label>`;
}).join("");

function cpfCnpjOk(v) {
  const d = String(v || "").replace(/\D/g, "");
  const dig = (s, pesos) => { const r = s.split("").reduce((a, c, i) => a + c * pesos[i], 0) % 11; return r < 2 ? 0 : 11 - r; };
  if (/^(\d)\1+$/.test(d)) return false;
  if (d.length === 11) return dig(d.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]) === +d[9] && dig(d.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === +d[10];
  if (d.length === 14) return dig(d.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === +d[12] && dig(d.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === +d[13];
  return false;
}

function openAssinar(limiteSugerido) {
  const n = usuariosAtivos();
  const sug = faixaDoLimite(Number(limiteSugerido) || 0);
  const m = openModal({
    title: "Assinar com cartão",
    body: `
      <form data-form="assinar" class="space-y-4">
        <div><p class="${UI.label}">Faixa</p><div class="space-y-2">${faixaOpcoes(sug.ate >= n ? sug : faixaPara(n), n)}</div></div>
        <div><label class="${UI.label}" for="as-nome">Nome de quem paga</label><input id="as-nome" name="nome" class="${UI.input}" maxlength="100" required placeholder="Pessoa ou igreja (como no CPF/CNPJ)"></div>
        <div><label class="${UI.label}" for="as-doc">CPF ou CNPJ</label><input id="as-doc" name="cpfCnpj" class="${UI.input}" inputmode="numeric" maxlength="18" required placeholder="Só números"></div>
        <div><label class="${UI.label}" for="as-email">E-mail para os recibos</label><input id="as-email" name="email" type="email" class="${UI.input}" required value="${esc(state.authUser?.email || "")}"></div>
        <p class="rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-800/60">Na próxima tela, do <b>Asaas</b> (nosso parceiro de pagamentos), você coloca os dados do cartão. O Escala Sim não vê nem guarda o número do cartão. A cobrança se repete todo mês no mesmo dia; dá para trocar de faixa ou cancelar aqui no Plano.</p>
        <p class="text-xs text-slate-500">Ao continuar, você concorda com os ${linkTermos()} (assinatura mensal com renovação automática, cancelamento a qualquer momento e direito de arrependimento em 7 dias) e a ${linkPrivacidade()}.</p>
      </form>`,
    footer: `<button class="${UI.secondary}" data-close>Voltar</button><button class="${UI.primary}" data-go>Continuar para o pagamento</button>`
  });
  $("[data-go]", m.el).addEventListener("click", async (e) => {
    const f = $("[data-form=assinar]", m.el);
    const dados = { limite: Number(f.limite.value), nome: f.nome.value.trim(), cpfCnpj: f.cpfCnpj.value.replace(/\D/g, ""), email: f.email.value.trim() };
    if (dados.nome.length < 3) return toast("Informe o nome de quem paga.", "warning");
    if (!cpfCnpjOk(dados.cpfCnpj)) return toast("CPF ou CNPJ inválido.", "warning");
    if (!f.email.checkValidity()) return toast("E-mail inválido.", "warning");
    try {
      const res = await withBusy(e.currentTarget, () => (DEMO ? demoAssinatura("criar", dados) : callFn("assinaturaCriar", dados)));
      const url = res?.data?.url;
      if (!url) { m.close(); return; }
      $("[data-body]", m.el).innerHTML = `
        <div class="py-4 text-center">
          <div class="text-4xl">💳</div>
          <p class="mt-3 font-bold text-slate-900 dark:text-white">Tudo pronto para o pagamento</p>
          <p class="mt-1 text-sm text-slate-500">Abra a página do Asaas e coloque os dados do cartão. Quando o pagamento for aprovado, o plano é ativado aqui sozinho.</p>
          <a class="${UI.primary} mt-5" href="${esc(url)}" target="_blank" rel="noopener">Abrir página de pagamento</a>
        </div>`;
      $("[data-footer]", m.el).innerHTML = `<button class="${UI.secondary}" data-close-x>Fechar</button>`;
      $("[data-close-x]", m.el).addEventListener("click", () => m.close());
    } catch (err) { console.error(err); toast(err?.message || "Não foi possível iniciar a assinatura.", "error", 6000); }
  });
}

function openTrocarFaixa() {
  const a = state.igreja?.assinatura || {};
  const n = usuariosAtivos();
  const atualF = faixaDoLimite(a.limite);
  const m = openModal({
    title: "Trocar faixa",
    size: "sm",
    body: `<form data-form="faixa" class="space-y-2">${faixaOpcoes(atualF.ate >= n ? atualF : faixaPara(n), n)}</form>
      <p class="mt-3 text-xs text-slate-500">O novo limite de usuários vale na hora. O novo valor é cobrado a partir da próxima cobrança, no mesmo cartão.</p>`,
    footer: `<button class="${UI.secondary}" data-close>Voltar</button><button class="${UI.primary}" data-go>Salvar</button>`
  });
  $("[data-go]", m.el).addEventListener("click", async (e) => {
    const limite = Number($("[data-form=faixa]", m.el).limite.value);
    if (faixaDoLimite(limite) === atualF) return m.close();
    try {
      await withBusy(e.currentTarget, () => (DEMO ? demoAssinatura("alterar", { limite }) : callFn("assinaturaAlterar", { limite })));
      m.close();
      toast(`Faixa alterada: ${faixaLabel(faixaDoLimite(limite))}.`);
    } catch (err) { console.error(err); toast(err?.message || "Não foi possível trocar a faixa.", "error", 6000); }
  });
}

async function cancelarAssinatura(btn) {
  const pl = igrejaPlano();
  const ok = await confirmDialog(`Cancelar a assinatura? Não haverá novas cobranças.${pl.ate ? ` O plano pago vale até <b>${new Date(pl.ate).toLocaleDateString("pt-BR")}</b>;` : ""} depois disso a igreja volta para o plano grátis (até ${FAIXAS[0].ate} usuários). Nenhum dado é apagado.`, { title: "Cancelar assinatura", confirmText: "Cancelar assinatura", danger: true });
  if (!ok) return;
  try {
    await withBusy(btn, () => (DEMO ? demoAssinatura("cancelar") : callFn("assinaturaCancelar", {})));
    toast("Assinatura cancelada.", "info");
  } catch (err) { console.error(err); toast(err?.message || "Não foi possível cancelar.", "error", 6000); }
}

// Demonstração: simula o Asaas (aprova o pagamento na hora)
async function demoAssinatura(acao, dados = {}) {
  await new Promise((r) => setTimeout(r, 500));
  const ref = doc(db, "igrejas", state.igrejaId);
  const a = state.igreja?.assinatura || {};
  if (acao === "cancelar") { await fsUpdateDoc(ref, { assinatura: { ...a, status: "cancelada", faturaUrl: null } }); return { data: {} }; }
  const limite = dados.limite;
  const valor = faixaDoLimite(limite).preco;
  const plano = { ...(state.igreja?.plano || {}), status: "ativa" };
  if (limite) plano.limite = limite; else delete plano.limite;
  if (acao === "alterar") { await fsUpdateDoc(ref, { plano, assinatura: { ...a, limite, valor } }); return { data: {} }; }
  const prox = new Date(); prox.setMonth(prox.getMonth() + 1);
  const proxISO = prox.toISOString().slice(0, 10);
  plano.ativaAte = Timestamp.fromMillis(prox.getTime() + 5 * 864e5);
  delete plano.testeAte;
  await fsUpdateDoc(ref, { plano, assinatura: { status: "ativa", limite, valor, proximoVencimento: proxISO, ultimoPagamento: new Date().toISOString().slice(0, 10) } });
  toast("🧪 Demonstração: no app de verdade abre a página de pagamento do Asaas. Aqui o pagamento foi aprovado na hora.", "info", 7000);
  return { data: {} };
}

const planoRoute = {
  render(el) {
    const pl = igrejaPlano();
    const n = usuariosAtivos(), lim = limiteUsuarios();
    const atual = faixaPara(Math.max(n, 1));
    // No limite (ou acima): oferece a faixa que libera a próxima pessoa
    const alvo = lim !== Infinity && n >= lim ? faixaPara(n + 1) : atual;
    const pago = pl.status === "ativa" ? (state.igreja?.plano?.limite ? faixaPara(state.igreja.plano.limite) : null) : null;
    const precisa = alvo.preco && !(pago && pago.ate >= (alvo === atual ? n : n + 1));
    const statusTxt = pl.status === "teste" ? `Teste grátis · ${pl.dias <= 0 ? "termina hoje" : `${pl.dias} dia${pl.dias === 1 ? "" : "s"} restante${pl.dias === 1 ? "" : "s"}`} · sem limite de usuários`
      : pl.status === "ativa" && state.igreja?.assinatura?.status === "cancelada" && pl.ate ? `Plano ativo até ${new Date(pl.ate).toLocaleDateString("pt-BR")} · assinatura cancelada`
      : pl.status === "ativa" ? (pago ? `Plano ativo · ${faixaLabel(pago)} · ${brl(pago.preco)}/mês` : "Plano ativo · sem limite de usuários")
      : pl.status === "bloqueada" ? "Acesso suspenso"
      : pl.status === "carencia" ? `Teste encerrado · ${pl.dias <= 1 ? "1 dia" : `${pl.dias} dias`} para assinar (até ${new Date(pl.ate).toLocaleDateString("pt-BR")})`
      : igrejaReadOnly() ? `Somente leitura · plano grátis cobre até ${FAIXAS[0].ate} usuários`
      : `Plano grátis · até ${FAIXAS[0].ate} usuários`;
    const pct = lim === Infinity ? 0 : Math.min(100, (n / lim) * 100);
    const over = n > lim;
    const msg = `Olá! Quero assinar o Escala Sim.\nIgreja: ${igrejaNome()} (${[state.igreja?.cidade, state.igreja?.uf].filter(Boolean).join("/")})\nCódigo: ${state.igreja?.codigo || ""}\nUsuários ativos: ${n}\nFaixa: ${faixaLabel(alvo)} · ${brl(alvo.preco)}/mês`;
    el.innerHTML = `
      ${pageHeader("Plano", `Assinatura · ${esc(igrejaNome())}`)}
      <div class="grid gap-5 lg:grid-cols-5">
        <section class="${UI.card} p-5 lg:col-span-2">
          <p class="text-xs font-bold uppercase tracking-wider text-slate-400">Situação</p>
          <p class="mt-1 text-base font-bold text-slate-900 dark:text-white">${esc(statusTxt)}</p>
          <div class="mt-5 flex items-end justify-between">
            <p class="text-sm text-slate-500">Usuários ativos</p>
            <p class="text-2xl font-extrabold ${over ? "text-amber-600" : "text-slate-900 dark:text-white"}">${n}<span class="text-sm font-semibold text-slate-400"> / ${lim === Infinity ? "∞" : lim}</span></p>
          </div>
          <div class="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div class="h-full rounded-full ${over ? "bg-amber-500" : "bg-brand-600"}" style="width:${pct}%"></div></div>
          <p class="mt-3 text-xs text-slate-500">Contam só membros <b>aprovados e ativos</b>. Pedidos em análise, recusados e desativados não contam.${convitesReservados() ? ` Convites aguardando primeiro acesso: ${convitesReservados()}.` : ""}</p>
          ${over ? `<p class="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">${
            igrejaReadOnly() ? `A igreja está <b>somente leitura</b>. Para voltar a editar, assine a faixa ao lado ou desative membros até ficar com ${FAIXAS[0].ate}. Nenhum dado é perdido.`
            : pl.status === "carencia" ? `Assine até ${new Date(pl.ate).toLocaleDateString("pt-BR")}. Depois disso, com mais de ${FAIXAS[0].ate} usuários, a igreja fica <b>somente leitura</b> até assinar.`
            : "Novas aprovações estão pausadas. Quem já está na equipe continua usando normalmente."}</p>` : ""}
          ${pl.status === "teste" ? `<p class="mt-3 rounded-xl bg-brand-50 p-3 text-xs text-brand-800 dark:bg-brand-500/10 dark:text-brand-200">Depois do teste, igrejas com até ${FAIXAS[0].ate} usuários continuam <b>grátis para sempre</b>. Com mais gente, há ${CARENCIA_DIAS} dias para assinar a faixa; depois disso, a igreja fica somente leitura até assinar.</p>` : ""}
        </section>
        <section class="${UI.card} p-5 lg:col-span-3">
          <p class="text-xs font-bold uppercase tracking-wider text-slate-400">Faixas</p>
          <ul class="mt-3 space-y-2">${FAIXAS.map((f, i) => {
            const isAtual = f === atual, isPago = pago && f === pago;
            return `
            <li class="flex flex-wrap items-center gap-3 rounded-2xl border p-3 sm:flex-nowrap ${isAtual ? "border-brand-400 bg-brand-50 dark:border-brand-500/50 dark:bg-brand-500/10" : "border-slate-200 dark:border-slate-700"}">
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-bold text-slate-900 dark:text-white">${faixaLabel(f, i)}</span>
                ${isAtual ? `<span class="block text-xs font-semibold text-brand-700 dark:text-brand-300">Faixa da sua igreja hoje (${n} usuário${n === 1 ? "" : "s"})</span>` : ""}
                ${isPago && !isAtual && !temAssinatura() ? `<span class="block text-xs text-slate-500">Faixa assinada</span>` : ""}
              </span>
              <span class="text-right"><span class="block text-base font-extrabold text-slate-900 dark:text-white">${brl(f.preco)}</span>${f.preco ? `<span class="block text-[11px] text-slate-500">por mês</span>` : ""}</span>
              ${faixaAcaoHTML(f, n)}
            </li>`;
          }).join("")}</ul>
          ${assinaturaHTML({ precisa, alvo, atual, n, msg })}
          <p class="mt-4 text-xs text-slate-500">💬 Os <b>lembretes no WhatsApp</b> fazem parte dos planos pagos (e do teste grátis). No plano grátis, os lembretes vão por e-mail e no celular.</p>
          <p class="mt-2 text-xs text-slate-400">Se a equipe crescer ou diminuir, o novo valor vale a partir da próxima cobrança.</p>
        </section>
      </div>`;
  },
  refresh(el) { this.render(el); }
};

// ---------------------------------------------------------------------
// PAINEL DO DONO (plataforma Escala Sim): todos os ministérios, pessoas e
// planos. Só aparece para quem está em plataforma/config.admins (criado
// pelo Console do Firebase). As regras do Firestore garantem o acesso.
// ---------------------------------------------------------------------
async function checkDono(user) {
  let dono = false;
  try {
    if (!DEMO || IS_DEV) {
      const snap = await getDoc(doc(db, "plataforma", "config"));
      dono = snap.exists() && (snap.data().admins || []).includes(user.uid);
    }
  } catch { dono = false; }
  if (state.authUser?.uid !== user.uid || state.dono === dono) return;
  state.dono = dono;
  if (state.shellRendered) { renderShell(); router(); }
}

const PLAT_FILTROS = [
  ["todos", "Todos"], ["teste", "Em teste"], ["carencia", "Carência"], ["gratis", "Grátis"],
  ["ativa", "Ativos"], ["bloqueada", "Bloqueados"], ["acima", "Acima do limite"]
];
const PLAT_STATUS = {
  teste: { label: "Teste", cls: "bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300" },
  carencia: { label: "Carência", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  gratis: { label: "Grátis", cls: "bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300" },
  ativa: { label: "Ativo", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  bloqueada: { label: "Bloqueado", cls: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" }
};
const tsMs = (v) => (v?.toMillis ? v.toMillis() : v ? Date.parse(v) || 0 : 0);
const fmtDia = (ms) => (ms ? new Date(ms).toLocaleDateString("pt-BR") : "—");

async function loadPlataforma() {
  const [igs, mems] = await Promise.all([getDocs(collection(db, "igrejas")), getDocs(collectionGroup(db, "membros"))]);
  const membros = [];
  mems.forEach((d) => {
    const parts = d.ref.path.split("/");
    if (parts[0] !== "igrejas" || parts.length !== 4) return;
    membros.push({ uid: d.id, igrejaId: parts[1], ...d.data() });
  });
  const igrejas = [];
  igs.forEach((d) => {
    const ig = { id: d.id, ...d.data() };
    const ms = membros.filter((m) => m.igrejaId === ig.id);
    ig.ativos = ms.filter((m) => isApproved(m) && m.active !== false).length;
    ig.pendentes = ms.filter((m) => m.status === "pending").length;
    ig.total = ms.length;
    ig.pl = igrejaPlano(ig);
    ig.limite = limiteUsuarios(ig);
    ig.acima = ig.ativos > ig.limite;
    ig.criador = ms.find((m) => m.uid === ig.criadoPor) || null;
    igrejas.push(ig);
  });
  igrejas.sort((a, b) => tsMs(b.criadoEm) - tsMs(a.criadoEm));
  state.plat = { ...state.plat, igrejas, membros, loaded: true, erro: "" };
}

function platStatusBadge(ig) {
  const s = PLAT_STATUS[ig.pl.status] || PLAT_STATUS.gratis;
  const extra = ig.pl.status === "teste" && ig.pl.dias != null ? ` · ${ig.pl.dias}d`
    : ig.pl.status === "carencia" ? ` · ${ig.pl.dias}d`
    : ig.pl.status === "ativa" ? ` · ${ig.limite === Infinity ? "sem limite" : `até ${ig.limite}`}` : "";
  return `<span class="${UI.chip} ${s.cls}">${s.label}${extra}</span>`;
}

function platFiltrar(igrejas, filtro, busca) {
  const q = norm(busca || "");
  return igrejas.filter((ig) => {
    if (filtro === "acima" ? !ig.acima : filtro !== "todos" && ig.pl.status !== filtro) return false;
    if (!q) return true;
    return [ig.nome, ig.cidade, ig.uf, ig.codigo, ig.criador?.name, ig.criador?.email].some((v) => norm(v || "").includes(q));
  });
}

const plataformaRoute = {
  render(el) {
    state.plat ||= { tab: "ministerios", filtro: "todos", busca: "", buscaPessoa: "", loaded: false };
    el.innerHTML = `
      ${pageHeader("Painel do Escala Sim", "Todas as igrejas e pessoas · só o dono vê esta página", `<button data-plat-reload class="${UI.secondary}">↻ Atualizar</button>`)}
      <div data-plat-body>${loadingBlock()}</div>`;
    $("[data-plat-reload]", el).addEventListener("click", () => this.load(el));
    if (state.plat.loaded) this.draw(el); else this.load(el);
  },
  async load(el) {
    const body = $("[data-plat-body]", el);
    if (body) body.innerHTML = loadingBlock();
    try { await loadPlataforma(); }
    catch (e) { console.error(e); state.plat.erro = firebaseErrorMessage(e); }
    if (state.currentView?.render === this.render) this.draw(el);
  },
  draw(el) {
    const body = $("[data-plat-body]", el);
    if (!body) return;
    const P = state.plat;
    if (P.erro) { body.innerHTML = emptyState("⚠️", "Não foi possível carregar o painel", esc(P.erro)); return; }
    const igs = P.igrejas;
    const pessoas = new Set(P.membros.filter((m) => isApproved(m) && m.active !== false).map((m) => m.uid));
    const semana = Date.now() - 7 * 864e5;
    const cnt = (st) => igs.filter((i) => i.pl.status === st).length;
    // Cartão (Asaas): valor da assinatura. Ativados à mão: preço da faixa (sem os ilimitados).
    const pagaCartao = (i) => ["ativa", "atrasada"].includes(i.assinatura?.status);
    const receita = igs.filter((i) => i.pl.status === "ativa" && (pagaCartao(i) || i.limite !== Infinity))
      .reduce((s, i) => s + (pagaCartao(i) ? Number(i.assinatura.valor) || 0 : faixaPara(i.limite)?.preco || 0), 0);
    const stat = (n, label, sub = "") => `
      <div class="${UI.card} p-4">
        <p class="text-2xl font-extrabold text-slate-900 dark:text-white">${n}</p>
        <p class="text-xs font-semibold text-slate-500">${label}</p>
        ${sub ? `<p class="mt-0.5 text-[11px] text-slate-400">${sub}</p>` : ""}
      </div>`;
    body.innerHTML = `
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        ${stat(igs.length, "Ministérios", (() => { const n = igs.filter((i) => tsMs(i.criadoEm) > semana).length; return `${n} novo${n === 1 ? "" : "s"} em 7 dias`; })())}
        ${stat(pessoas.size, "Pessoas ativas", `${P.membros.filter((m) => m.status === "pending").length} pedidos pendentes`)}
        ${stat(cnt("teste"), "Em teste")}
        ${stat(cnt("carencia") + igs.filter((i) => i.acima).length, "Precisam de atenção", "carência ou acima do limite")}
        ${stat(cnt("ativa"), "Ativos", `${cnt("bloqueada")} bloqueado${cnt("bloqueada") === 1 ? "" : "s"}`)}
        ${stat(brl(receita) === "Grátis" ? "R$ 0" : brl(receita), "Receita/mês", "cartão + faixas ativadas à mão")}
      </div>
      <div class="mt-6 flex gap-2">
        <button data-plat-tab="ministerios" class="${UI.pill(P.tab === "ministerios")}">⛪ Ministérios</button>
        <button data-plat-tab="pessoas" class="${UI.pill(P.tab === "pessoas")}">👥 Pessoas</button>
      </div>
      <div data-plat-tab-body class="mt-4"></div>`;
    $$("[data-plat-tab]", body).forEach((b) => b.addEventListener("click", () => { P.tab = b.dataset.platTab; this.draw(el); }));
    const tb = $("[data-plat-tab-body]", body);
    if (P.tab === "pessoas") this.drawPessoas(tb); else this.drawMinisterios(tb);
  },
  drawMinisterios(tb) {
    const P = state.plat;
    tb.innerHTML = `
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input data-plat-q type="search" class="${UI.input} sm:max-w-xs" placeholder="Buscar nome, cidade, código, admin…" value="${esc(P.busca)}">
        <div class="thin-scroll flex gap-2 overflow-x-auto pb-1">${PLAT_FILTROS.map(([k, l]) => {
          const n = k === "todos" ? P.igrejas.length : k === "acima" ? P.igrejas.filter((i) => i.acima).length : P.igrejas.filter((i) => i.pl.status === k).length;
          return `<button data-plat-f="${k}" class="${UI.pill(P.filtro === k)} px-3 py-1.5 text-xs">${l} <span class="opacity-60">${n}</span></button>`;
        }).join("")}</div>
      </div>
      <div data-plat-list class="mt-4 space-y-2"></div>`;
    const list = $("[data-plat-list]", tb);
    const draw = () => {
      const rows = platFiltrar(P.igrejas, P.filtro, P.busca);
      list.innerHTML = rows.length ? rows.map((ig) => `
        <button data-plat-ig="${esc(ig.id)}" class="${UI.card} flex w-full items-center gap-3 p-3 text-left transition hover:border-brand-300 dark:hover:border-brand-500/40">
          ${logoMark("h-11 w-11 shrink-0", ig.logo || undefined)}
          <span class="min-w-0 flex-1">
            <span class="flex flex-wrap items-center gap-2"><span class="truncate text-sm font-bold text-slate-900 dark:text-white">${esc(ig.nome)}</span>${platStatusBadge(ig)}${ig.acima ? `<span class="${UI.chip} bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">⚠️ acima do limite</span>` : ""}</span>
            <span class="mt-0.5 block truncate text-xs text-slate-500">${esc([ig.cidade, ig.uf].filter(Boolean).join("/") || "—")} · ${esc(ig.codigo || "")} · criado em ${fmtDia(tsMs(ig.criadoEm))}${ig.criador ? ` por ${esc(ig.criador.name || ig.criador.email || "")}` : ""}</span>
          </span>
          <span class="text-right">
            <span class="block text-lg font-extrabold leading-none text-slate-900 dark:text-white">${ig.ativos}</span>
            <span class="block text-[11px] text-slate-500">ativos${ig.pendentes ? ` · <b class="text-amber-600">${ig.pendentes} pend.</b>` : ""}</span>
          </span>
          ${icon("chevron", "h-4 w-4 shrink-0 text-slate-400")}
        </button>`).join("") : emptyState("🔎", "Nenhuma igreja encontrada", "Mude a busca ou o filtro.");
      $$("[data-plat-ig]", list).forEach((b) => b.addEventListener("click", () => openPlatIgreja(b.dataset.platIg)));
    };
    $("[data-plat-q]", tb).addEventListener("input", (e) => { P.busca = e.target.value; draw(); });
    $$("[data-plat-f]", tb).forEach((b) => b.addEventListener("click", () => { P.filtro = b.dataset.platF; this.drawMinisterios(tb); }));
    draw();
  },
  drawPessoas(tb) {
    const P = state.plat;
    const igNome = Object.fromEntries(P.igrejas.map((i) => [i.id, i.nome]));
    const porPessoa = new Map();
    for (const m of P.membros) {
      const k = m.uid;
      if (!porPessoa.has(k)) porPessoa.set(k, { uid: m.uid, name: m.name, email: m.email, phone: m.phone, igs: [] });
      porPessoa.get(k).igs.push(m);
    }
    const pessoas = [...porPessoa.values()].sort((a, b) => (a.name || "").localeCompare(b.name || "", "pt-BR"));
    tb.innerHTML = `
      <input data-plat-qp type="search" class="${UI.input} sm:max-w-sm" placeholder="Buscar pessoa por nome, e-mail ou telefone…" value="${esc(P.buscaPessoa)}">
      <p data-plat-count class="mt-2 text-xs text-slate-500"></p>
      <div data-plat-people class="mt-3 space-y-2"></div>`;
    const list = $("[data-plat-people]", tb);
    const draw = () => {
      const q = norm(P.buscaPessoa || "");
      const rows = q ? pessoas.filter((p) => [p.name, p.email, p.phone].some((v) => norm(v || "").includes(q))) : pessoas;
      $("[data-plat-count]", tb).textContent = `${rows.length} pessoa${rows.length === 1 ? "" : "s"}${rows.length > 100 ? " · mostrando as 100 primeiras" : ""}`;
      list.innerHTML = rows.length ? rows.slice(0, 100).map((p) => `
        <div class="${UI.card} flex items-start gap-3 p-3">
          ${avatar({ id: p.uid, name: p.name })}
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-bold text-slate-900 dark:text-white">${esc(p.name || "(sem nome)")}</p>
            <p class="truncate text-xs text-slate-500">${esc(p.email || "")}${p.phone ? ` · ${esc(p.phone)}` : ""}</p>
            <div class="mt-1.5 flex flex-wrap items-center gap-1.5">${p.uid === myAuthUid() ? "" : `<button data-plat-del="${esc(p.uid)}" class="${UI.chip} bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-300">🗑️ Excluir</button>`}${p.igs.map((m) => `
              <button data-plat-ig="${esc(m.igrejaId)}" class="${UI.chip} bg-slate-100 text-slate-700 hover:bg-brand-50 hover:text-brand-700 dark:bg-slate-800 dark:text-slate-200">
                ${esc(igNome[m.igrejaId] || m.igrejaId)} · ${ROLES[m.role]?.label || "User"}${m.status === "pending" ? " · ⏳ pendente" : m.active === false ? " · desativado" : m.status === "rejected" ? " · recusado" : ""}
              </button>`).join("")}</div>
          </div>
        </div>`).join("") : emptyState("🔎", "Ninguém encontrado");
      $$("[data-plat-ig]", list).forEach((b) => b.addEventListener("click", () => openPlatIgreja(b.dataset.platIg)));
      $$("[data-plat-del]", list).forEach((b) => b.addEventListener("click", () => {
        const pessoa = pessoas.find((x) => x.uid === b.dataset.platDel);
        if (pessoa) openExcluirPessoa(pessoa, igNome, () => {
          P.membros = P.membros.filter((x) => x.uid !== pessoa.uid);
          this.drawPessoas(tb);
        });
      }));
    };
    $("[data-plat-qp]", tb).addEventListener("input", (e) => { P.buscaPessoa = e.target.value; draw(); });
    draw();
  },
  refresh() {}
};

/** Detalhes de um ministério no painel do dono: dados, equipe e ações de plano. */
function openPlatIgreja(id) {
  const ig = state.plat?.igrejas.find((i) => i.id === id);
  if (!ig) return;
  const ms = state.plat.membros.filter((m) => m.igrejaId === id)
    .sort((a, b) => (a.role === "admin" ? -1 : 0) - (b.role === "admin" ? -1 : 0) || (a.name || "").localeCompare(b.name || "", "pt-BR"));
  const admins = ms.filter((m) => m.role === "admin" && m.email);
  const testeAte = tsMs(ig.plano?.testeAte);
  const statusTxt = ig.pl.status === "teste" ? `Teste grátis até ${fmtDia(testeAte)} (${ig.pl.dias} dia${ig.pl.dias === 1 ? "" : "s"})`
    : ig.pl.status === "carencia" ? `Carência: teste acabou em ${fmtDia(testeAte)}; ${ig.pl.dias} dia${ig.pl.dias === 1 ? "" : "s"} para assinar`
    : ig.pl.status === "gratis" ? `Plano grátis (até ${FAIXAS[0].ate} usuários)${ig.acima ? " · somente leitura por estar acima do limite" : ""}`
    : ig.pl.status === "ativa" ? `Ativo · ${ig.limite === Infinity ? "sem limite de usuários" : `${faixaLabel(faixaPara(ig.limite))} · ${brl(faixaPara(ig.limite).preco)}/mês`}`
    : "Bloqueado (somente leitura)";
  const as = ig.assinatura || {};
  const cartaoTxt = { ativa: "em dia", atrasada: "pagamento recusado/atrasado", pendente: "começou e não pagou", cancelada: "cancelada" }[as.status];
  const info = (k, v) => `<div><p class="text-[11px] font-semibold uppercase tracking-wide text-slate-400">${k}</p><p class="text-sm font-semibold text-slate-800 dark:text-slate-100">${v}</p></div>`;
  const act = (key, label, cls = UI.secondary) => `<button data-plat-act="${key}" class="${cls} px-3 py-2 text-xs">${label}</button>`;
  const m = openModal({
    title: esc(ig.nome),
    size: "lg",
    body: `
      <div class="space-y-5">
        <div class="flex flex-wrap items-center gap-2">${platStatusBadge(ig)}<span class="text-sm text-slate-600 dark:text-slate-300">${esc(statusTxt)}</span></div>
        ${cartaoTxt ? `<p class="text-sm text-slate-600 dark:text-slate-300">💳 Cartão (Asaas): <b>${cartaoTxt}</b>${as.valor ? ` · ${brl(Number(as.valor))}/mês` : ""}${as.proximoVencimento && as.status === "ativa" ? ` · próxima cobrança ${fmtISO(as.proximoVencimento)}` : ""}${ig.plano?.ativaAte ? ` · plano vale até ${fmtDia(tsMs(ig.plano.ativaAte))}` : ""}</p>` : ""}
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          ${info("Código", `<span class="font-mono">${esc(ig.codigo || "—")}</span>`)}
          ${info("Cidade", esc([ig.cidade, ig.uf].filter(Boolean).join("/") || "—"))}
          ${info("Criado em", fmtDia(tsMs(ig.criadoEm)))}
          ${info("Usuários ativos", `${ig.ativos}${ig.limite === Infinity ? "" : ` / ${ig.limite}`}${ig.pendentes ? ` <span class="text-amber-600">(+${ig.pendentes} pend.)</span>` : ""}`)}
        </div>
        ${admins.length ? `<div class="flex flex-wrap gap-2">${admins.map((a) => `<a href="mailto:${esc(a.email)}?subject=${encodeURIComponent(`Escala Sim - ${ig.nome}`)}" class="${UI.ghost} px-3 py-1.5 text-xs">✉️ ${esc(a.name || a.email)}</a>`).join("")}${admins.filter((a) => a.phone).map((a) => `<a href="https://wa.me/55${esc(String(a.phone).replace(/\D/g, ""))}" target="_blank" rel="noopener" class="${UI.ghost} px-3 py-1.5 text-xs">💬 WhatsApp ${esc(firstName(a.name || ""))}</a>`).join("")}</div>` : ""}

        <section class="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
          <p class="text-xs font-bold uppercase tracking-wider text-slate-400">Plano</p>
          <p class="mt-2 text-xs font-semibold text-slate-500">Teste grátis (sem limite de usuários)</p>
          <div class="mt-1.5 flex flex-wrap gap-2">${act("teste7", "+7 dias")}${act("teste15", "+15 dias")}${act("teste30", "+30 dias")}</div>
          <p class="mt-3 text-xs font-semibold text-slate-500">Ativar assinatura (pagamento confirmado)</p>
          <div class="mt-1.5 flex flex-wrap gap-2">${FAIXAS.slice(1).map((f) => act(`ativa${f.ate === Infinity ? "" : f.ate}`, `${faixaLabel(f)} · ${brl(f.preco)}`, UI.primary)).join("")}</div>
          <p class="mt-3 text-xs font-semibold text-slate-500">Outros</p>
          <div class="mt-1.5 flex flex-wrap gap-2">
            ${act("gratis", `Plano grátis (até ${FAIXAS[0].ate})`)}
            ${ig.pl.status === "bloqueada" ? "" : act("bloquear", "🔒 Bloquear", UI.danger)}
          </div>
          <p class="mt-3 text-[11px] text-slate-400">"101 ou mais" ativa sem limite de usuários (como a BDN). Bloquear deixa a igreja somente leitura; nenhum dado é apagado.</p>
        </section>

        <section>
          <p class="text-xs font-bold uppercase tracking-wider text-slate-400">Equipe (${ms.length})</p>
          <ul class="mt-2 divide-y divide-slate-100 dark:divide-slate-800">${ms.map((p) => `
            <li class="flex items-center gap-3 py-2">
              ${avatar({ id: p.uid, name: p.name }, "h-8 w-8 text-[10px]")}
              <span class="min-w-0 flex-1"><span class="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">${esc(p.name || "(sem nome)")}${p.uid === ig.criadoPor ? ` <span class="text-[11px] font-normal text-slate-400">· criou a igreja</span>` : ""}</span><span class="block truncate text-xs text-slate-500">${esc(p.email || "")}</span></span>
              ${roleBadge(p.role)}
              ${p.status === "pending" ? `<span class="${UI.chip} bg-amber-100 text-amber-800">pendente</span>` : p.active === false ? `<span class="${UI.chip} bg-slate-200 text-slate-600">desativado</span>` : p.status === "rejected" ? `<span class="${UI.chip} bg-rose-100 text-rose-700">recusado</span>` : ""}
            </li>`).join("") || `<li class="py-2 text-sm text-slate-500">Sem membros.</li>`}</ul>
        </section>

        <section class="rounded-2xl border border-rose-200 p-4 dark:border-rose-500/30">
          <p class="text-xs font-bold uppercase tracking-wider text-rose-500">Zona de perigo</p>
          <p class="mt-1 text-xs text-slate-500">Apaga a igreja e tudo dela, cancela a assinatura no cartão (se houver) e a tira de "minhas igrejas" de cada pessoa.</p>
          <button data-plat-excluir class="${UI.danger} mt-3 px-3 py-2 text-xs">🗑️ Excluir igreja</button>
        </section>
      </div>`
  });
  $("[data-plat-excluir]", m.el).addEventListener("click", () => {
    m.close();
    openExcluirMinisterio({ id, nome: ig.nome || "", ativos: ig.ativos, porDono: true, onDone: () => {
      state.plat.igrejas = state.plat.igrejas.filter((i) => i.id !== id);
      state.plat.membros = state.plat.membros.filter((x) => x.igrejaId !== id);
      const view = $("#view");
      if (view && state.currentView?.render === plataformaRoute.render) plataformaRoute.draw(view);
    } });
  });
  $$("[data-plat-act]", m.el).forEach((b) => b.addEventListener("click", async () => {
    const a = b.dataset.platAct;
    const DAY = 864e5;
    let plano, txt;
    if (a.startsWith("teste")) {
      const n = Number(a.slice(5));
      const base = Math.max(Date.now(), ig.pl.status === "teste" ? testeAte : 0);
      const ate = base + n * DAY;
      plano = { status: "teste", testeAte: Timestamp.fromMillis(ate) };
      txt = `Dar <b>+${n} dias</b> de teste grátis para <b>${esc(ig.nome)}</b>?<br>O teste vai até <b>${fmtDia(ate)}</b>, sem limite de usuários.`;
    } else if (a.startsWith("ativa")) {
      const lim = Number(a.slice(5)) || null;
      plano = lim ? { status: "ativa", limite: lim } : { status: "ativa" };
      const f = faixaPara(lim || Infinity);
      txt = `Ativar <b>${esc(ig.nome)}</b> na faixa <b>${faixaLabel(f)}</b> (${brl(f.preco)}/mês)?<br>Use depois de confirmar o pagamento.${lim && ig.ativos > lim ? `<br><br>⚠️ Hoje eles têm <b>${ig.ativos}</b> usuários ativos, acima dessa faixa: novas aprovações ficam pausadas.` : ""}`;
    } else if (a === "gratis") {
      plano = { status: "teste", testeAte: Timestamp.fromMillis(Date.now() - (CARENCIA_DIAS + 1) * DAY) };
      txt = `Colocar <b>${esc(ig.nome)}</b> no <b>plano grátis</b> (até ${FAIXAS[0].ate} usuários)?${ig.ativos > FAIXAS[0].ate ? `<br><br>⚠️ Eles têm <b>${ig.ativos}</b> usuários ativos: a igreja fica <b>somente leitura</b> até assinar ou desativar membros.` : ""}`;
    } else if (a === "bloquear") {
      plano = { status: "bloqueada" };
      txt = `Bloquear <b>${esc(ig.nome)}</b>?<br>Todos continuam vendo os dados, mas ninguém consegue criar ou editar nada até você liberar de novo.`;
    }
    if (!plano || !(await confirmDialog(txt, { title: "Alterar plano", confirmText: a === "bloquear" ? "Bloquear" : "Confirmar", danger: a === "bloquear" }))) return;
    b.disabled = true;
    try {
      await fsUpdateDoc(doc(db, "igrejas", id), { plano, planoAlteradoEm: serverTimestamp() });
      ig.plano = plano;
      ig.pl = igrejaPlano(ig);
      ig.limite = limiteUsuarios(ig);
      ig.acima = ig.ativos > ig.limite;
      toast("Plano atualizado.", "success");
      m.close();
      const view = $("#view");
      if (view && state.currentView?.render === plataformaRoute.render) plataformaRoute.draw(view);
      openPlatIgreja(id);
    } catch (e) {
      console.error(e);
      toast(firebaseErrorMessage(e), "error");
      b.disabled = false;
    }
  }));
}

/** Reduz a imagem escolhida para um quadrado pequeno (cabe no documento da igreja). */
function resizeLogo(file, size = 256) {
  return new Promise((resolve, reject) => {
    if (!/^image\//.test(file.type)) return reject(new Error("Escolha um arquivo de imagem (PNG ou JPG)."));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      let out = c.toDataURL("image/webp", 0.85);
      if (!out.startsWith("data:image/webp")) out = c.toDataURL("image/png");
      if (out.length > 300000) out = c.toDataURL("image/jpeg", 0.8);
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Não foi possível ler esta imagem.")); };
    img.src = url;
  });
}

// ---------------------------------------------------------------------
// Exclusões (feitas no servidor: excluirMinisterio, excluirPessoa, excluirMinhaConta)
// ---------------------------------------------------------------------
const excluindo = { igreja: null, conta: false };
const normNome = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");

/** Confirmação forte: a pessoa digita o nome do ministério. */
function openExcluirMinisterio({ id, nome, ativos = 0, porDono = false, onDone }) {
  const m = openModal({
    title: "Excluir igreja",
    size: "sm",
    body: `
      <div class="space-y-4 text-sm text-slate-600 dark:text-slate-300">
        <p class="rounded-xl bg-rose-50 p-3 font-semibold text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">⚠️ Isso apaga <b>para sempre</b> a igreja <b>${esc(nome)}</b>: escalas de todos os ministérios, músicas, chat, agenda, membros, convites e o código de entrada. Não dá para desfazer.</p>
        <ul class="list-disc space-y-1 pl-5 text-xs">
          <li>${ativos ? `As <b>${ativos}</b> pessoas da equipe perdem o acesso a esta igreja` : "A equipe perde o acesso a esta igreja"} (as contas delas continuam, para usar outras igrejas).</li>
          <li>Se houver assinatura no cartão, ela é cancelada e não há novas cobranças.</li>
        </ul>
        <div><label class="${UI.label}" for="ex-nome">Para confirmar, digite o nome da igreja</label>
          <input id="ex-nome" class="${UI.input}" autocomplete="off" placeholder="${esc(nome)}"></div>
      </div>`,
    footer: `<button class="${UI.secondary}" data-close>Cancelar</button><button class="${UI.btn} bg-rose-600 text-white hover:bg-rose-700" data-go disabled>Excluir para sempre</button>`
  });
  const go = $("[data-go]", m.el), inp = $("#ex-nome", m.el);
  inp.addEventListener("input", () => { go.disabled = normNome(inp.value) !== normNome(nome); });
  go.addEventListener("click", async () => {
    if (normNome(inp.value) !== normNome(nome)) return;
    try {
      excluindo.igreja = id;
      const res = await withBusy(go, async () => {
        if (DEMO) { await new Promise((r) => setTimeout(r, 400)); return { data: { demo: true } }; }
        return callFn("excluirMinisterio", { igrejaId: id, confirmacao: inp.value });
      });
      m.close();
      if (res?.data?.demo) return toast("🧪 Demonstração: nada foi apagado. No app de verdade, a igreja seria excluída agora.", "info", 7000);
      toast(`Igreja "${nome}" excluída.`, "success", 6000);
      onDone?.();
      // Era o ministério aberto: volta para a escolha de ministérios
      if (state.igrejaId === id && state.authUser) leaveIgreja(state.authUser, id, "");
    } catch (err) {
      excluindo.igreja = null;
      console.error(err); toast(err?.message || "Não foi possível excluir.", "error", 7000);
    }
  });
}

/** Dono: exclui a conta de uma pessoa (login + todos os ministérios). */
function openExcluirPessoa(p, igNome, onDone) {
  const unicaAdmin = p.igs.filter((m) => m.role === "admin").map((m) => igNome[m.igrejaId] || m.igrejaId);
  const m = openModal({
    title: "Excluir pessoa",
    size: "sm",
    body: `
      <div class="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        <p>Excluir <b>${esc(p.name || p.email || "esta pessoa")}</b>${p.email ? ` (${esc(p.email)})` : ""}?</p>
        <ul class="list-disc space-y-1 pl-5 text-xs">
          <li>Apaga o <b>login</b> e os dados da conta. Ela não consegue mais entrar (pode criar uma conta nova depois).</li>
          <li>Sai de <b>${p.igs.length}</b> igreja${p.igs.length === 1 ? "" : "s"}: ${p.igs.map((x) => esc(igNome[x.igrejaId] || x.igrejaId)).join(", ")}.</li>
          <li>Escalas antigas continuam mostrando o nome dela, para o histórico não quebrar.</li>
        </ul>
        ${unicaAdmin.length ? `<p class="rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">Ela é Admin em: ${unicaAdmin.map(esc).join(", ")}. Confira se essas igrejas têm outra pessoa Admin.</p>` : ""}
        <p class="text-xs font-semibold text-rose-600">Não dá para desfazer.</p>
      </div>`,
    footer: `<button class="${UI.secondary}" data-close>Cancelar</button><button class="${UI.btn} bg-rose-600 text-white hover:bg-rose-700" data-go>Excluir pessoa</button>`
  });
  $("[data-go]", m.el).addEventListener("click", async (e) => {
    try {
      const res = await withBusy(e.currentTarget, async () => {
        if (DEMO) { await new Promise((r) => setTimeout(r, 400)); return { data: { demo: true } }; }
        return callFn("excluirPessoa", { uid: p.uid });
      });
      m.close();
      if (res?.data?.demo) return toast("🧪 Demonstração: nada foi apagado. No app de verdade, a conta seria excluída agora.", "info", 7000);
      toast(`${p.name || "Pessoa"} excluída.`, "success");
      onDone?.();
    } catch (err) { console.error(err); toast(err?.message || "Não foi possível excluir.", "error", 7000); }
  });
}

/** Qualquer pessoa: excluir a própria conta. */
function openExcluirConta() {
  const minhas = state.minhasIgrejas || [];
  // Quem tem a Apple ligada confirma a identidade com ela e tem o token revogado antes de excluir
  const comApple = !DEMO && temProvedor(auth.currentUser, "apple");
  const m = openModal({
    title: "Excluir minha conta",
    size: "sm",
    body: `
      <div class="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        <p class="rounded-xl bg-rose-50 p-3 font-semibold text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">⚠️ Sua conta e seus dados pessoais são apagados <b>para sempre</b>. Não dá para desfazer.</p>
        <ul class="list-disc space-y-1 pl-5 text-xs">
          <li>Você sai de ${minhas.length > 1 ? `todas as suas <b>${minhas.length}</b> igrejas` : "sua igreja"} e não consegue mais entrar com este e-mail (pode criar uma conta nova depois).</li>
          <li>Escalas antigas continuam mostrando seu nome, para o histórico da equipe.</li>
          <li>Se você for a <b>única pessoa Admin</b> de uma igreja com mais gente, torne outra pessoa Admin antes (em Membros). Se estiver sozinha numa igreja, ela é excluída junto.</li>
        </ul>
        <div><label class="${UI.label}" for="ex-conta">Para confirmar, digite EXCLUIR</label>
          <input id="ex-conta" class="${UI.input}" autocomplete="off" placeholder="EXCLUIR"></div>
        ${comApple ? `<p class="rounded-xl bg-slate-100 p-3 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">${APPLE_ICON.replace("h-5 w-5", "mr-1 inline h-4 w-4 align-[-2px]")}Para excluir sua conta, confirme sua identidade com a Apple.</p>` : ""}
      </div>`,
    footer: `<button class="${UI.secondary}" data-close>Cancelar</button><button class="${UI.btn} bg-rose-600 text-white hover:bg-rose-700" data-go disabled>${comApple ? "Confirmar com a Apple e excluir" : "Excluir minha conta"}</button>`
  });
  const go = $("[data-go]", m.el), inp = $("#ex-conta", m.el);
  inp.addEventListener("input", () => { go.disabled = inp.value.trim().toUpperCase() !== "EXCLUIR"; });
  go.addEventListener("click", async () => {
    // Apple ligada: o popup abre já no clique (sem await antes), senão o Safari bloqueia
    let reauth = null;
    if (comApple) { try { reauth = reauthenticateWithPopup(auth.currentUser, provedorAuth("apple")); } catch (err) { reauth = Promise.reject(err); } }
    let revogacaoFalhou = false;
    if (reauth) {
      // 1) Reautenticar. Cancelou ou falhou: não exclui nada.
      let result;
      try { result = await withBusy(go, () => reauth); }
      catch (err) { const msg = socialErrorMessage(err, "Apple"); if (msg) toast(msg, "error", 9000); return; }
      // 2) Revogar o token da Apple. Se só isso falhar, a exclusão continua.
      try {
        const cred = OAuthProvider.credentialFromResult(result);
        if (!cred?.accessToken) throw Object.assign(new Error("sem token"), { code: "escalasim/sem-token" });
        await withBusy(go, () => revokeAccessToken(auth, cred.accessToken));
      } catch (err) {
        revogacaoFalhou = true;
        console.warn("Apple: revogação do token falhou", err?.code || ""); // nunca registra o token
      }
    }
    try {
      // 3) Excluir os dados e 4) por último o usuário: a Function faz nessa ordem
      excluindo.conta = true;
      const res = await withBusy(go, async () => {
        if (DEMO) { await new Promise((r) => setTimeout(r, 400)); return { data: { demo: true } }; }
        return callFn("excluirMinhaConta", {});
      });
      excluindo.conta = !res?.data?.demo;
      m.close();
      if (res?.data?.demo) return toast("🧪 Demonstração: nada foi apagado. No app de verdade, sua conta seria excluída e você sairia do app.", "info", 7000);
      if (revogacaoFalhou) toast("Sua conta foi excluída. Para concluir, remova o Escala Sim nos ajustes da sua Conta Apple, em \"Iniciar Sessão com a Apple\" (no iPhone: Ajustes > seu nome > Iniciar Sessão e Segurança).", "warning", 15000);
      else toast("Sua conta foi excluída. Até logo! 👋", "success", 8000);
      stopSubscriptions();
      await signOut(auth).catch(() => {});
    } catch (err) {
      excluindo.conta = false;
      console.error(err); toast(err?.message || "Não foi possível excluir a conta.", "error", 9000);
    }
  });
}

const myAuthUid = () => state.authUser?.uid;
/** Admin: nome, cidade e logo da igreja. */
function openIgrejaForm() {
  if (!isAdmin() || !state.igreja) return;
  const ig = state.igreja;
  let logo = ig.logo || "";
  const m = openModal({
    title: "Dados da igreja",
    body: `
      <form id="igEditForm" class="space-y-4" novalidate>
        <div class="flex items-center gap-4">
          <span data-logo-prev>${logoMark("h-20 w-20", logo || LOGO_SRC)}</span>
          <div class="flex flex-col gap-2">
            <label class="${UI.secondary} cursor-pointer text-center">📷 ${logo ? "Trocar logo" : "Enviar logo"}<input type="file" accept="image/*" data-logo-file class="hidden"></label>
            <button type="button" data-logo-rm class="text-left text-xs font-semibold text-rose-600 hover:underline ${logo ? "" : "hidden"}">Remover logo (voltar ao padrão)</button>
          </div>
        </div>
        <p class="-mt-2 text-xs text-slate-500">Aparece no topo do app para toda a equipe. Use uma imagem quadrada; ela é recortada no centro.</p>
        <div><label class="${UI.label}">Nome da igreja *</label><input name="igNome" required maxlength="80" class="${UI.input}" value="${esc(ig.nome || "")}"></div>
        <div class="grid grid-cols-[1fr_6rem] gap-3">
          <div><label class="${UI.label}">Cidade *</label><input name="cidade" required maxlength="60" class="${UI.input}" value="${esc(ig.cidade || "")}"></div>
          <div><label class="${UI.label}">UF *</label><select name="uf" required class="${UI.input}"><option value="">—</option>${UFS.map((u) => `<option ${u === ig.uf ? "selected" : ""}>${u}</option>`).join("")}</select></div>
        </div>
      </form>`,
    footer: `<button type="button" class="${UI.ghost} mr-auto px-3 text-rose-600 dark:text-rose-400" data-excluir>Excluir igreja</button><button class="${UI.secondary}" data-cancel>Cancelar</button><button class="${UI.primary}" data-save>${icon("check", "h-4 w-4")} Salvar</button>`
  });
  const f = $("#igEditForm", m.el);
  $("[data-excluir]", m.el).addEventListener("click", () => {
    m.close();
    openExcluirMinisterio({ id: state.igrejaId, nome: ig.nome || "", ativos: usuariosAtivos() });
  });
  const showLogo = () => {
    $("[data-logo-prev]", m.el).innerHTML = logoMark("h-20 w-20", logo || LOGO_SRC);
    $("[data-logo-rm]", m.el).classList.toggle("hidden", !logo);
  };
  $("[data-logo-file]", m.el).addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try { logo = await resizeLogo(file); showLogo(); }
    catch (err) { toast(err.message, "warning"); }
    e.target.value = "";
  });
  $("[data-logo-rm]", m.el).addEventListener("click", () => { logo = ""; showLogo(); });
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  $("[data-save]", m.el).addEventListener("click", async (e) => {
    const data = { nome: f.igNome.value.trim(), cidade: f.cidade.value.trim(), uf: f.uf.value };
    if (!data.nome || !data.cidade || !data.uf) return toast("Informe o nome da igreja, a cidade e a UF.", "warning");
    try {
      await withBusy(e.currentTarget, async () => {
        const batch = writeBatch(db);
        batch.update(doc(db, "igrejas", state.igrejaId), { ...data, logo: logo || deleteField(), atualizadoEm: serverTimestamp() });
        batch.set(doc(db, "contas", myId(), "igrejas", state.igrejaId), { nome: data.nome, cidade: data.cidade }, { merge: true });
        if (ig.codigo) batch.set(doc(db, "codigos", ig.codigo), { igrejaId: state.igrejaId, nome: data.nome, ministerios: ministerios().map((m) => ({ id: m.id, nome: m.nome, emoji: m.emoji || "" })) });
        await batch.commit();
      });
      m.close();
      toast("Dados da igreja salvos!");
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}

/** Minhas igrejas: trocar, entrar em outra ou cadastrar uma nova. */
function openIgrejasMenu() {
  const user = state.authUser;
  const m = openModal({
    title: "Minhas igrejas",
    size: "sm",
    body: `
      <div class="space-y-2">
        ${state.minhasIgrejas.map((ig) => {
          const cur = ig.id === state.igrejaId;
          return `
          <button data-ig="${esc(ig.id)}" class="flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${cur ? "border-brand-400 bg-brand-50 dark:border-brand-500/50 dark:bg-brand-500/10" : "border-slate-200 hover:border-brand-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"}">
            ${cur && state.igreja?.logo ? logoMark("h-10 w-10", state.igreja.logo) : `<span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-lg dark:bg-slate-800">⛪</span>`}
            <span class="min-w-0 flex-1"><span class="block truncate text-sm font-bold text-slate-900 dark:text-white">${esc(cur ? igrejaNome() : ig.nome || "Igreja")}</span>${ig.cidade ? `<span class="block truncate text-xs text-slate-500">${esc(ig.cidade)}</span>` : ""}</span>
            ${cur ? `<span class="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-white">Aberta</span>` : icon("chevron", "h-4 w-4 text-slate-400")}
          </button>`;
        }).join("")}
        <button data-other class="flex w-full items-center gap-3 rounded-2xl border border-dashed border-slate-300 p-3 text-left text-sm font-semibold text-slate-600 hover:border-brand-400 hover:text-brand-700 dark:border-slate-600 dark:text-slate-300">
          <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-50 dark:bg-slate-800">${icon("plus", "h-5 w-5")}</span>
          Entrar ou cadastrar outra igreja
        </button>
        ${isAdmin() && state.profile && isApproved(state.profile) ? `<button data-edit-ig class="${UI.secondary} mt-2 w-full">⚙️ Logo e dados da igreja</button>` : ""}
      </div>`
  });
  $("[data-edit-ig]", m.el)?.addEventListener("click", () => { m.close(); openIgrejaForm(); });
  $$("[data-ig]", m.el).forEach((b) => b.addEventListener("click", () => { m.close(); switchIgreja(b.dataset.ig); }));
  $("[data-other]", m.el).addEventListener("click", () => { m.close(); stopSubscriptions(); resetState(); renderWelcome(user); });
}

// ---------------------------------------------------------------------
// Roteador (hash)
// ---------------------------------------------------------------------
const routes = { plano: planoRoute, plataforma: plataformaRoute };
function router() {
  if (!state.shellRendered) return;
  const [, route = "dashboard", param] = (location.hash || "#/dashboard").split("/");
  const view = routes[route] || routes.dashboard;
  if (route === "audio") { location.hash = "#/ministerio/audio"; return; } // endereço antigo da aba Áudio
  if (["escalas", "escala", "repertorio", "relatorios"].includes(route) && !isLouvor()) { location.hash = "#/ministerios"; return; }
  if (route === "relatorios" && !can.viewReports()) { location.hash = "#/dashboard"; return; }
  if (route === "plano" && !isAdmin()) { location.hash = "#/dashboard"; return; }
  if (route === "plataforma" && !state.dono) { location.hash = "#/dashboard"; return; }
  state.currentView?.leave?.();
  state.currentView = { ...view, param };
  const el = $("#view");
  el.innerHTML = "";
  state.currentView.render(el, param);
  highlightNav(route);
  updateConflictBadge();
  updateChatBadge();
  window.scrollTo({ top: 0 });
}
window.addEventListener("hashchange", router);

const pageHeader = (title, subtitle = "", actions = "") => `
  <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">${title}</h1>
      ${subtitle ? `<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">${subtitle}</p>` : ""}
    </div>
    ${actions ? `<div class="flex flex-wrap gap-2">${actions}</div>` : ""}
  </div>`;

const allLoaded = () => Object.values(state.loaded).every(Boolean);

// ---------------------------------------------------------------------
// Componentes de escala
// ---------------------------------------------------------------------
function dateBlock(iso, highlight = false) {
  return `
    <div class="flex w-14 shrink-0 flex-col items-center justify-center rounded-2xl py-2 ${highlight ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"}">
      <span class="text-[10px] font-bold uppercase tracking-wider ${highlight ? "text-white/80" : "text-slate-400"}">${esc(fmtWeekdayShort(iso))}</span>
      <span class="text-xl font-extrabold leading-none">${esc(parseISO(iso).getDate())}</span>
      <span class="text-[10px] font-bold uppercase ${highlight ? "text-white/80" : "text-slate-400"}">${esc(fmtMonthShort(iso))}</span>
    </div>`;
}

function avatarStack(s, max = 5) {
  const uniq = [...new Map((s.participants || []).map((p) => [p.uid, p])).values()];
  const shown = uniq.slice(0, max).map((p) => avatar({ id: p.uid, name: p.name }, "h-7 w-7 text-[10px]")).join("");
  const more = uniq.length > max ? `<span class="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-600 ring-2 ring-white dark:bg-slate-700 dark:text-slate-200 dark:ring-slate-900">+${uniq.length - max}</span>` : "";
  return uniq.length ? `<div class="flex -space-x-2">${shown}${more}</div>` : `<span class="text-xs text-slate-400">Sem participantes</span>`;
}

// ---------------------------------------------------------------------
// VISÃO DO MÊS: quadro como a planilha antiga (funções x datas).
// Quadros fixos: Quinta 20:00, Domingo 10:00 (manhã) e Domingo 18:00 (noite).
// Qualquer outra escala vai para "Escalas extras".
// ---------------------------------------------------------------------
const MONTH_GROUPS = [
  { label: "Quinta", weekday: 4, time: "20:00" },
  { label: "Domingo · Manhã", weekday: 0, time: "10:00" },
  { label: "Domingo · Noite", weekday: 0, time: "18:00" }
];

// Primeiro nome; se houver dois membros com o mesmo primeiro nome, acrescenta a inicial do sobrenome
function shortNameFn() {
  const count = new Map();
  for (const u of state.users) { const k = norm(firstName(u.name)); count.set(k, (count.get(k) || 0) + 1); }
  return (p) => {
    const name = userById(p.uid)?.name || p.name || "";
    const first = firstName(name);
    if ((count.get(norm(first)) || 0) < 2) return first;
    const parts = name.trim().split(/\s+/);
    return parts.length > 1 ? `${first} ${parts[parts.length - 1][0]}.` : first;
  };
}

function monthOverviewHTML(items, ym) {
  const nav = calendarHTML(ym, () => "").split('<div class="grid grid-cols-7')[0];
  const today = todayISO();
  const shortName = shortNameFn();
  const head = `
    <div class="${UI.card} mb-4 px-3 pt-3 sm:px-5">
      ${nav}
      <div class="-mt-1 flex flex-wrap items-center justify-between gap-2 pb-3 text-[11px] text-slate-500" data-no-print>
        <span class="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
          <span class="inline-flex items-center gap-1"><span class="h-2.5 w-2.5 rounded bg-brand-600"></span>Você</span>
          <span class="inline-flex items-center gap-1"><span class="h-2.5 w-2.5 rounded bg-rose-500"></span>Indisponível</span>
          <span class="inline-flex items-center gap-1">⏳ Não confirmou</span>
          <span>Toque na data para abrir a escala</span>
        </span>
        <button data-action="print-page" class="${UI.ghost} px-2 py-1 text-xs">🖨️ Imprimir</button>
      </div>
    </div>`;
  if (!items.length) return head + emptyState("🗓️", "Nenhuma escala neste mês", "Use as setas para ver outros meses.");

  // Quatro quadros fixos, como na planilha. O resto vai para "Escalas extras".
  const sections = MONTH_GROUPS.map((g) => ({ label: g.label, items: items.filter((s) => parseISO(s.date).getDay() === g.weekday && s.time === g.time) }));
  const fixed = new Set(sections.flatMap((g) => g.items));
  sections.push({ label: "Escalas extras", items: items.filter((s) => !fixed.has(s)), extra: true });
  const shown = sections.filter((g) => g.items.length);

  const table = (g) => {
    const used = new Set(g.items.flatMap((s) => (s.participants || []).map((p) => p.function)));
    const fns = [...louvorFns().filter((f) => used.has(f)), ...[...used].filter((f) => !louvorFns().includes(f)).sort()];
    const th = g.items.map((s) => {
      const past = s.date < today;
      return `
        <th class="min-w-[7.5rem] border-b border-l border-slate-200 p-0 align-top dark:border-slate-700 ${past ? "opacity-60" : ""}">
          <a href="#/escala/${s.id}" class="block px-2 py-1.5 text-center hover:bg-slate-50 dark:hover:bg-slate-800">
            <span class="block text-xs font-extrabold text-slate-900 dark:text-white">${esc(fmtDate(s.date, { day: "2-digit", month: "2-digit" }))}${g.extra ? ` <span class="font-semibold text-slate-500">${esc(capitalize(fmtDate(s.date, { weekday: "short" })).replace(".", ""))}</span>` : ""}${s.time ? ` <span class="font-semibold text-slate-400">${esc(s.time)}</span>` : ""}</span>
            <span class="block truncate text-[10px] font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-400" title="${esc(s.title)}">${esc(s.title)}</span>
          </a>
        </th>`;
    }).join("");
    const rows = fns.map((fn) => `
      <tr>
        <th scope="row" class="sticky left-0 z-[1] whitespace-nowrap border-b border-slate-200 bg-white px-2 py-1.5 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-900">${esc((FUNCTION_STYLE[fn]?.icon || "🎵") + " " + fn)}</th>
        ${g.items.map((s) => {
          const ps = (s.participants || []).filter((p) => p.function === fn);
          const past = s.date < today;
          if (!ps.length) return `<td class="border-b border-l border-slate-200 dark:border-slate-700 ${past ? "opacity-60" : ""}"></td>`;
          return `<td class="border-b border-l border-slate-200 bg-emerald-50 px-1.5 py-1 text-center text-xs font-semibold text-emerald-900 dark:border-slate-700 dark:bg-emerald-500/10 dark:text-emerald-100 ${past ? "opacity-60" : ""}">${ps.map((p) => {
            const me = p.uid === myId();
            const unav = unavailabilityFor(p.uid, s.date);
            const wait = needsConfirmation(s) && !isConfirmed(s, p.uid);
            return `<span class="inline-block rounded px-1 ${me ? "bg-brand-600 text-white" : unav ? "bg-rose-500 text-white" : ""}" title="${esc(userById(p.uid)?.name || p.name || "")}${unav ? " · indisponível" : wait ? " · não confirmou" : ""}">${unav ? "⚠ " : wait ? "⏳ " : ""}${esc(shortName(p))}</span>`;
          }).join(" / ")}</td>`;
        }).join("")}
      </tr>`).join("");
    return `
      <section class="${UI.card} mb-4 overflow-hidden">
        <h2 class="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">${esc(g.label)}</h2>
        <div class="thin-scroll overflow-x-auto">
          <table class="w-full border-collapse text-sm">
            <thead><tr><th class="sticky left-0 z-[1] w-28 border-b border-slate-200 bg-white px-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-700 dark:bg-slate-900">Função</th>${th}</tr></thead>
            <tbody>${rows || `<tr><td colspan="${g.items.length + 1}" class="px-3 py-3 text-xs text-slate-500">Ninguém escalado ainda.</td></tr>`}</tbody>
          </table>
        </div>
      </section>`;
  };
  return head + shown.map(table).join("");
}

function scheduleCard(s) {
  const mine = isMine(s);
  const fns = myFunctionsIn(s);
  const today = todayISO();
  const conflicts = (s.participants || []).filter((p) => unavailabilityFor(p.uid, s.date));
  const pending = pendingUids(s);
  const d = daysUntil(s.date);
  const when = s.date === today ? "Hoje" : d === 1 ? "Amanhã" : d > 1 && d <= 7 ? `Em ${d} dias` : "";
  return `
    <a href="#/escala/${s.id}" class="${UI.card} group flex gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-md">
      ${dateBlock(s.date, mine && s.date >= today)}
      <div class="min-w-0 flex-1">
        <div class="flex items-start justify-between gap-2">
          <h3 class="truncate font-bold text-slate-900 dark:text-white">${esc(s.title)}</h3>
          ${when ? `<span class="${UI.chip} shrink-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">${when}</span>` : ""}
        </div>
        <p class="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">${icon("clock", "h-3.5 w-3.5")} ${esc(s.time || "--:--")} · ${(s.songs || []).length} música(s)
          ${s.messageCount && canSeeChat(s) ? (hasUnreadChat(s)
            ? `<span class="ml-auto inline-flex items-center gap-1 rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-white" title="Mensagens novas no chat">${icon("chat", "h-3.5 w-3.5")} nova</span>`
            : `<span class="ml-auto inline-flex items-center gap-1 text-slate-400" title="Mensagens no chat">${icon("chat", "h-3.5 w-3.5")} ${s.messageCount}</span>`) : ""}</p>
        <div class="mt-2.5 flex flex-wrap items-center gap-2">
          ${avatarStack(s)}
          ${mine ? `<span class="${UI.chip} bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-200">Você · ${esc(fns.join(", "))}</span>` : ""}
          ${iNeedToConfirm(s) ? `<span class="${UI.chip} bg-amber-400 text-amber-950">⏳ Confirme sua presença</span>`
            : pending.length ? `<span class="${UI.chip} bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" title="${esc(pending.map((u) => userById(u)?.name || "").filter(Boolean).join(", "))}">⏳ ${pending.length} sem confirmar</span>`
            : needsConfirmation(s) && scheduleUids(s).length ? `<span class="${UI.chip} bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">✓ Todos confirmados</span>` : ""}
          ${conflicts.length ? `<span class="${UI.chip} bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">⚠ ${conflicts.length} indisponível(is)</span>` : ""}
        </div>
      </div>
      <span class="hidden self-center text-slate-300 transition group-hover:text-brand-500 sm:block">${icon("chevron")}</span>
    </a>`;
}

function setlistRows(s, { compact = false } = {}) {
  const songs = s.songs || [];
  if (!songs.length) return `<p class="text-sm text-slate-500 dark:text-slate-400">Nenhuma música na escala ainda.</p>`;
  return `<ol class="space-y-2">${songs.map((it, i) => `
    <li class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl ${compact ? "bg-white/10 p-2.5" : "bg-slate-50 p-3 dark:bg-slate-800/60"}">
      <span class="grid h-8 w-8 shrink-0 place-items-center rounded-xl ${compact ? "bg-white/20 text-white" : "bg-white text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200"} text-sm font-bold">${i + 1}</span>
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-semibold ${compact ? "text-white" : "text-slate-900 dark:text-white"}">${esc(it.title)}</p>
        <p class="truncate text-xs ${compact ? "text-white/70" : "text-slate-500 dark:text-slate-400"}">${esc(it.artist || "")}${it.key ? ` · Tom <b>${esc(it.key)}</b>` : ""}${it.bpm ? ` · ${esc(it.bpm)} BPM` : ""}</p>
      </div>
      <div class="flex shrink-0 flex-wrap justify-end gap-1 ${hasExtraLinks(it) ? "basis-full !justify-start pl-11 sm:basis-auto sm:!justify-end sm:pl-0" : ""}">
        <a href="${esc(cifraUrlFor(it))}" target="_blank" rel="noopener" title="Abrir cifra no CifraClub" class="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold ${compact ? "bg-white/20 text-white hover:bg-white/30" : "bg-orange-100 text-orange-700 hover:bg-orange-200 dark:bg-orange-500/15 dark:text-orange-300"}">Cifra ${icon("external", "h-3.5 w-3.5")}</a>
        ${extraLinksHTML(it, { compact })}
        ${it.bpm ? `<button data-action="metro" data-bpm="${esc(it.bpm)}" data-title="${esc(it.title)}" title="Tocar BPM no metrônomo" class="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold ${compact ? "bg-white/20 text-white hover:bg-white/30" : "bg-brand-100 text-brand-700 hover:bg-brand-200 dark:bg-brand-500/15 dark:text-brand-300"}">${icon("play", "h-3.5 w-3.5")}<span class="hidden sm:inline">${esc(it.bpm)}</span></button>` : ""}
      </div>
    </li>`).join("")}</ol>`;
}

// ---------------------------------------------------------------------
// VIEW: Dashboard
// ---------------------------------------------------------------------
routes.dashboard = {
  render(el) {
    if (!allLoaded()) { el.innerHTML = loadingBlock(); return; }
    const me = state.profile;
    const today = todayISO();
    const mine = state.schedules.filter(isMine);
    const upcoming = mine.filter((s) => s.date >= today).sort(bySchedAsc);
    const monthKey = today.slice(0, 7);
    const monthCount = mine.filter((s) => s.date.startsWith(monthKey)).length;
    const yearCount = mine.filter((s) => s.date.startsWith(today.slice(0, 4))).length;
    const next = upcoming[0];
    const myUnav = state.unavail.filter((u) => u.userId === me.id && (u.end || u.start) >= today);
    const month = new Date().getMonth() + 1;
    const birthdays = activeUsers()
      .filter((u) => u.birthday && Number(u.birthday.split("-")[1]) === month)
      .sort((a, b) => Number(a.birthday.split("-")[2]) - Number(b.birthday.split("-")[2]));
    const hour = new Date().getHours();
    const greet = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
    const nextAll = state.schedules.filter((s) => s.date >= today && !isMine(s)).sort(bySchedAsc).slice(0, 3);

    const stat = (value, label, ic, color) => `
      <div class="${UI.card} p-4">
        <div class="flex items-center justify-between"><span class="grid h-9 w-9 place-items-center rounded-xl ${color}">${icon(ic, "h-5 w-5")}</span></div>
        <p class="mt-3 text-3xl font-extrabold text-slate-900 dark:text-white">${value}</p>
        <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${label}</p>
      </div>`;

    const conflicts = can.seeConflicts() ? scheduleConflicts() : [];
    const nextEvents = state.events.filter((e) => e.date >= today).slice(0, 4);

    const pendingCount = isAdmin() ? state.users.filter((u) => userStatus(u) === "pending").length : 0;
    const toConfirm = myPendingConfirmations();
    el.innerHTML = `
      <div data-push-nudge></div>
      <div data-whats-nudge></div>
      ${toConfirm.length ? `
        <section class="mb-4 overflow-hidden rounded-2xl border-2 border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10" role="status">
          <p class="flex items-center gap-2 px-4 pt-3 font-bold text-amber-900 dark:text-amber-100">⏳ Confirme sua presença ${toConfirm.length > 1 ? `<span class="rounded-full bg-amber-500 px-2 text-xs text-white">${toConfirm.length}</span>` : ""}</p>
          <ul class="divide-y divide-amber-200 dark:divide-amber-500/20">${toConfirm.map((s) => `
            <li class="flex items-center gap-3 px-4 py-2.5">
              <a href="#/escala/${s.id}" class="min-w-0 flex-1">
                <span class="block truncate text-sm font-semibold text-slate-900 dark:text-white">${esc(s.title)}</span>
                <span class="block truncate text-xs text-amber-800 dark:text-amber-200">${capitalize(fmtDate(s.date, { weekday: "short", day: "2-digit", month: "2-digit" }))}${s.time ? " · " + esc(s.time) : ""} · ${esc(myFunctionsIn(s).join(", "))}</span>
              </a>
              <button data-action="confirm-schedule" data-id="${s.id}" class="${UI.btn} shrink-0 bg-emerald-600 px-3 py-2 text-xs text-white hover:bg-emerald-700">${icon("check", "h-4 w-4")} Confirmar</button>
            </li>`).join("")}</ul>
        </section>` : ""}
      ${pendingCount ? `
        <a href="#/membros" class="mb-4 flex items-center gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-amber-900 transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200" role="status">
          <span class="text-2xl">🛡️</span>
          <span class="min-w-0 flex-1"><b>${pendingCount} novo${pendingCount > 1 ? "s" : ""} cadastro${pendingCount > 1 ? "s" : ""} aguardando aprovação</b><span class="block text-xs opacity-80">Toque para revisar em Membros</span></span>
          ${icon("chevron", "h-5 w-5 shrink-0")}
        </a>` : ""}
      ${choquesHTML(choquesEscalas())}
      ${conflicts.length ? `
        <section class="mb-6 overflow-hidden rounded-3xl border-2 border-rose-300 bg-rose-50 shadow-lg shadow-rose-500/10 dark:border-rose-500/50 dark:bg-rose-500/10" role="alert">
          <div class="flex items-center gap-3 bg-rose-600 px-5 py-3 text-white">
            <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/20">${icon("alert", "h-5 w-5")}</span>
            <div class="min-w-0">
              <p class="font-extrabold">${conflicts.length} conflito${conflicts.length > 1 ? "s" : ""} de data para ajustar</p>
              <p class="text-xs text-white/85">Membros marcaram indisponibilidade em datas em que já estavam escalados.</p>
            </div>
          </div>
          <ul class="divide-y divide-rose-200 dark:divide-rose-500/20">
            ${conflicts.map((c) => `
              <li class="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center">
                <div class="flex min-w-0 flex-1 items-center gap-3">
                  ${avatar({ id: c.uid, name: c.name }, "h-9 w-9 text-[10px]")}
                  <div class="min-w-0">
                    <p class="truncate text-sm font-bold text-slate-900 dark:text-white">${esc(c.name)} <span class="font-medium text-slate-500">· ${esc(c.fns.join(", "))}</span></p>
                    <p class="truncate text-xs text-rose-700 dark:text-rose-300">Indisponível em <b>${fmtDate(c.s.date)}</b> · ${esc(c.s.title)}${c.s.time ? " · " + esc(c.s.time) : ""}</p>
                  </div>
                </div>
                <div class="flex shrink-0 gap-2">
                  <a href="#/escala/${c.s.id}" class="${UI.secondary} px-3 py-2 text-xs">Abrir escala</a>
                  ${can.editScheduleFull(c.s) ? `<button data-action="resolve-conflict" data-id="${c.s.id}" data-uid="${c.uid}" class="${UI.btn} bg-rose-600 px-3 py-2 text-xs text-white hover:bg-rose-700">Remover da escala</button>` : ""}
                </div>
              </li>`).join("")}
          </ul>
        </section>` : ""}
      <div class="mb-6">
        <p class="text-sm text-slate-500 dark:text-slate-400">${capitalize(fmtLong(today))}</p>
        <h1 class="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">${greet}, ${esc(firstName(me.name))} 👋</h1>
        <div class="mt-2 flex flex-wrap gap-1.5">${roleBadge(me.role)}${isLouvor() ? (me.functions || []).map(fnBadge).join("") : minVisiveis().filter((m) => participa(m.id) && m.id !== LOUVOR_ID).map((m) => `<span class="${UI.chip} bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">${esc(m.emoji || "⛪")} ${esc(m.nome)}</span>`).join("")}</div>
      </div>
      ${dashMinHTML()}

      ${isLouvor() ? `<div class="grid grid-cols-3 gap-3">
        ${stat(upcoming.length, "Próximas escalas", "calendar", "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300")}
        ${stat(monthCount, "Neste mês", "clock", "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300")}
        ${stat(yearCount, `Em ${today.slice(0, 4)}`, "chart", "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300")}
      </div>` : ""}

      <div class="${isLouvor() ? "mt-6" : ""} grid gap-6 lg:grid-cols-3">
        <section class="min-w-0 lg:col-span-2">
          ${isLouvor() ? "" : dashMinOutrosHTML()}
          <div class="${isLouvor() ? "" : "hidden"}">
          <h2 class="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Sua próxima escala</h2>
          ${next ? `
            <div class="overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-indigo-700 p-5 text-white shadow-xl shadow-brand-700/20 sm:p-6">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-xs font-semibold uppercase tracking-wider text-white/70">${capitalize(fmtLong(next.date))} · ${esc(next.time || "")}</p>
                  <h3 class="mt-1 text-xl font-extrabold sm:text-2xl">${esc(next.title)}</h3>
                  <div class="mt-2 flex flex-wrap gap-1.5">${myFunctionsIn(next).map((f) => `<span class="${UI.chip} bg-white/20 text-white">${FUNCTION_STYLE[f]?.icon || "🎵"} ${esc(f)}</span>`).join("")}</div>
                </div>
                <span class="shrink-0 rounded-2xl bg-white/15 px-3 py-2 text-center">${daysUntil(next.date) === 0 ? `<span class="block text-base font-extrabold leading-tight">HOJE</span>` : `<span class="block text-2xl font-extrabold leading-none">${daysUntil(next.date)}</span><span class="text-[10px] font-semibold uppercase">${daysUntil(next.date) === 1 ? "dia" : "dias"}</span>`}</span>
              </div>
              ${next.notes ? `<p class="mt-4 rounded-2xl bg-white/10 p-3 text-sm text-white/90">📌 ${esc(next.notes)}</p>` : ""}
              <div class="mt-4">${setlistRows(next, { compact: true })}</div>
              <div class="mt-4 flex flex-wrap gap-2">
                <a href="#/escala/${next.id}" class="${UI.btn} bg-white text-brand-700 hover:bg-white/90">${icon("list", "h-4 w-4")} Ver escala completa</a>
              </div>
            </div>`
          : emptyState("🙌", "Você não está em nenhuma escala futura", "Quando um ministro te escalar, ela aparecerá aqui.", `<a href="#/escalas" class="${UI.secondary}">Ver todas as escalas</a>`)}

          ${upcoming.length > 1 ? `
            <h2 class="mb-3 mt-6 text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Suas outras escalas</h2>
            <div class="space-y-3">${upcoming.slice(1, 4).map(scheduleCard).join("")}</div>` : ""}

          ${nextAll.length ? `
            <h2 class="mb-3 mt-6 text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Próximas do louvor</h2>
            <div class="space-y-3">${nextAll.map(scheduleCard).join("")}</div>` : ""}
          </div>
        </section>

        <aside class="min-w-0 space-y-4">
          <div class="${UI.card} p-5">
            <div class="flex items-center gap-3">
              <span class="grid h-10 w-10 place-items-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">${icon("block")}</span>
              <div><p class="font-bold text-slate-900 dark:text-white">Datas indisponíveis</p><p class="text-xs text-slate-500">${myUnav.length ? `${mergeUnavail(myUnav).length} bloqueio(s) futuro(s)` : "Nenhum bloqueio futuro"}</p></div>
            </div>
            ${mergeUnavail(myUnav).slice(0, 3).map((r) => `<p class="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60"><b>${rangeLabel(r, true)}</b>${state.schedules.some((s) => s.date >= r.start && s.date <= r.end && isMine(s)) ? `<span class="pl-2 font-semibold text-rose-600">⚠ escalado</span>` : ""}</p>`).join("")}
            <div class="mt-4 grid grid-cols-2 gap-2">
              <a href="#/indisponibilidade" class="${UI.primary} col-span-2 px-3">${icon("block", "h-4 w-4")} Bloquear datas no calendário</a>
            </div>
          </div>

          <div class="${UI.card} p-5">
            <div class="mb-3 flex items-center justify-between">
              <p class="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">${icon("agenda", "h-5 w-5 text-brand-600")} Agenda da igreja</p>
              <a href="#/agenda" class="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">Ver agenda</a>
            </div>
            ${nextEvents.length ? `<ul class="space-y-2">${nextEvents.map((e) => `
              <li><a href="#/agenda" data-action="agenda-goto" data-date="${e.date}" class="flex items-center gap-3 rounded-xl p-1.5 hover:bg-slate-50 dark:hover:bg-slate-800">
                <span class="w-10 shrink-0 text-center"><span class="block text-[10px] font-bold uppercase text-slate-400">${esc(fmtWeekdayShort(e.date))}</span><span class="block text-base font-extrabold leading-none">${parseISO(e.date).getDate()}</span></span>
                <span class="h-8 w-1 shrink-0 rounded-full ${(EVENT_TYPES[e.type] || EVENT_TYPES.Outro).dot}"></span>
                <span class="min-w-0 flex-1"><span class="block truncate text-sm font-semibold">${esc(e.title)}</span><span class="block truncate text-xs text-slate-500">${esc(fmtMonthShort(e.date))}${e.time ? " · " + esc(e.time) : ""}${e.location ? " · " + esc(e.location) : ""}</span></span>
              </a></li>`).join("")}</ul>` : `<p class="text-xs text-slate-500">Nenhum evento agendado.</p>`}
          </div>

          <div class="grid grid-cols-2 gap-3 ${isLouvor() ? "" : "hidden"}">
            <button data-action="metronome" class="${UI.card} flex flex-col items-start gap-2 p-4 text-left transition hover:shadow-md"><span class="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">${icon("metronome")}</span><span class="text-sm font-bold">Metrônomo</span></button>
            <a href="#/repertorio" class="${UI.card} flex flex-col items-start gap-2 p-4 transition hover:shadow-md"><span class="grid h-9 w-9 place-items-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300">${icon("music")}</span><span class="text-sm font-bold">Repertório</span></a>
          </div>

          <div class="${UI.card} p-5">
            <p class="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">🎂 Aniversariantes de ${esc(fmtDate(today, { month: "long" }))}</p>
            ${birthdays.length ? `<ul class="mt-3 space-y-2">${birthdays.map((u) => {
              const day = Number(u.birthday.split("-")[2]);
              const isToday = day === new Date().getDate();
              return `<li class="flex items-center gap-3 ${isToday ? "rounded-xl bg-amber-50 p-2 dark:bg-amber-500/10" : ""}">${avatar(u, "h-8 w-8 text-[10px]")}<span class="min-w-0 flex-1"><span class="block truncate text-sm">${esc(u.name)}</span>${(() => { const t = minTagsCurtas(u); return t ? `<span class="mt-0.5 flex flex-wrap gap-1">${t}</span>` : ""; })()}</span><span class="text-xs font-bold ${isToday ? "text-amber-600" : "text-slate-400"}">${isToday ? "Hoje! 🎉" : pad(day) + "/" + pad(month)}</span></li>`;
            }).join("")}</ul>` : `<p class="mt-2 text-xs text-slate-500">Nenhum aniversariante neste mês.</p>`}
          </div>
        </aside>
      </div>`;
    refreshPushUI();
    refreshWhatsUI();
  }
};

// ---------------------------------------------------------------------
// VIEW: Lista de Escalas
// ---------------------------------------------------------------------
routes.escalas = {
  render(el) {
    const f = state.filters.escalas;
    el.innerHTML = `
      ${pageHeader("Escalas", "Cultos, ensaios e eventos do louvor", `${isLiderMin(LOUVOR_ID) ? `<button data-action="min-config" data-mid="${LOUVOR_ID}" class="${UI.secondary}">${icon("edit", "h-4 w-4")} Configurar</button>` : ""}${can.createSchedule() ? `<button data-action="new-schedule" class="${UI.primary}">${icon("plus", "h-4 w-4")} Nova escala</button>` : ""}`)}
      <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" data-no-print>
        <div class="no-scrollbar flex gap-2 overflow-x-auto" data-scope>
          <button data-v="all" class="${UI.pill(f.scope === "all")}">Todas as escalas</button>
          <button data-v="mine" class="${UI.pill(f.scope === "mine")}">Minhas escalas</button>
        </div>
        <div class="grid grid-cols-3 rounded-xl bg-slate-100 p-1 text-sm dark:bg-slate-800" data-when>
          <button data-v="week" class="rounded-lg px-4 py-1.5 font-semibold ${f.when === "week" ? "bg-white shadow dark:bg-slate-700" : "text-slate-500"}">Semana</button>
          <button data-v="upcoming" class="rounded-lg px-4 py-1.5 font-semibold ${f.when === "upcoming" ? "bg-white shadow dark:bg-slate-700" : "text-slate-500"}">Próximas</button>
          <button data-v="month" class="rounded-lg px-4 py-1.5 font-semibold ${f.when === "month" ? "bg-white shadow dark:bg-slate-700" : "text-slate-500"}">Mês</button>
        </div>
      </div>
      <div class="relative mb-5" data-no-print>
        <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">${icon("search", "h-4 w-4")}</span>
        <input data-q type="search" value="${esc(f.q)}" placeholder="Buscar por título, música ou membro…" class="${UI.input} pl-10">
      </div>
      <div data-list></div>
      <div class="mt-6" data-no-print>${pendCardHTML(LOUVOR_ID)}</div>`;
    $$("[data-scope] button", el).forEach((b) => b.addEventListener("click", () => { f.scope = b.dataset.v; this.render(el); }));
    $$("[data-when] button", el).forEach((b) => b.addEventListener("click", () => { f.when = b.dataset.v; this.render(el); }));
    $("[data-q]", el).addEventListener("input", debounce((e) => { f.q = e.target.value; this.refresh(el); }, 150));
    this.refresh(el);
  },
  refresh(el) {
    const list = $("[data-list]", el);
    if (!list) return this.render(el);
    refreshPend(el);
    if (!state.loaded.schedules) { list.innerHTML = loadingBlock(); return; }
    const f = state.filters.escalas;
    const today = todayISO();
    const q = norm(f.q);
    const [wStart, wEnd] = weekRange(today);
    let items = state.schedules.filter((s) => (f.when === "week" ? s.date >= wStart && s.date <= wEnd : f.when === "month" ? s.date?.startsWith(f.ym) : s.date >= today));
    if (f.scope === "mine") items = items.filter(isMine);
    if (q) items = items.filter((s) => norm([s.title, s.notes, ...(s.songs || []).map((x) => x.title), ...(s.participants || []).map((p) => p.name)].join(" ")).includes(q));
    items.sort(bySchedAsc);
    if (f.when === "month") {
      list.innerHTML = monthOverviewHTML(items, f.ym);
      bindCalendarNav(list, () => f.ym, (v) => { f.ym = v; }, () => this.refresh(el));
      return;
    }
    if (!items.length) {
      list.innerHTML = emptyState("🗓️", f.scope === "mine" ? "Você não está em nenhuma escala aqui" : "Nenhuma escala encontrada",
        f.when === "week" ? `Nada entre ${fmtDate(wStart, { day: "2-digit", month: "2-digit" })} e ${fmtDate(wEnd, { day: "2-digit", month: "2-digit" })}. Veja as próximas.` : "Não há escalas futuras com esse filtro.",
        can.createSchedule() ? `<button data-action="new-schedule" class="${UI.primary}">${icon("plus", "h-4 w-4")} Criar escala</button>` : "");
      return;
    }
    if (f.when === "week") {
      list.innerHTML = `<h2 class="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Semana de ${esc(fmtDate(wStart, { day: "2-digit", month: "2-digit" }))} a ${esc(fmtDate(wEnd, { day: "2-digit", month: "2-digit" }))}</h2>
        <div class="grid gap-3 md:grid-cols-2">${items.map(scheduleCard).join("")}</div>`;
      return;
    }
    const groups = new Map();
    for (const s of items) { const k = s.date.slice(0, 7); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
    list.innerHTML = [...groups.entries()].map(([k, arr]) => `
      <h2 class="mb-2 mt-5 text-xs font-bold uppercase tracking-wider text-slate-400 first:mt-0">${esc(capitalize(fmtMonthYear(k + "-01")))}</h2>
      <div class="grid gap-3 md:grid-cols-2">${arr.map(scheduleCard).join("")}</div>`).join("");
  }
};

// ---------------------------------------------------------------------
// CHAT DA ESCALA
// Mensagens em schedules/{id}/messages. A escala guarda um resumo
// (messageCount, lastMessageAt, lastMessageBy) para mostrar o contador e
// as mensagens não lidas nos cards sem precisar abrir cada chat.
// O "lido" fica salvo neste aparelho (localStorage).
// ---------------------------------------------------------------------
const CHAT_MAX = 1000;
const chatReadKey = () => `chatRead:${myId()}`;
const chatReadMap = () => { try { return JSON.parse(localStorage.getItem(chatReadKey()) || "{}"); } catch { return {}; } };
const chatLastRead = (sid) => chatReadMap()[sid] || 0;
function setChatRead(sid, ms) {
  const m = chatReadMap();
  if ((m[sid] || 0) >= ms) return;
  m[sid] = ms;
  localStorage.setItem(chatReadKey(), JSON.stringify(m));
}
const hasUnreadChat = (s) => canSeeChat(s) && !!s.lastMessageAt && s.lastMessageBy !== myId() && s.lastMessageAt > chatLastRead(s.id);
const canDeleteMessage = (s, m) => m.uid === myId() || isAdmin();
// O chat é visível só para quem está escalado (e para Admins)
const canSeeChat = (s) => !!s && (isAdmin() || isMine(s));

// Texto seguro com links clicáveis
const linkify = (text) => esc(text).replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a href="${u}" target="_blank" rel="noopener" class="underline break-all">${u}</a>`);
const msgTime = (m) => new Date(m.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
function msgDayLabel(ms) {
  const iso = toISO(new Date(ms));
  const t = todayISO();
  if (iso === t) return "Hoje";
  if (iso === addDays(t, -1)) return "Ontem";
  return capitalize(fmtDate(iso, { weekday: "long", day: "2-digit", month: "long" }));
}

function chatSectionHTML(s) {
  if (!canSeeChat(s)) return `
    <section id="chat" class="${UI.card} mt-5 p-6 text-center" data-chat-locked data-no-print>
      <div class="text-3xl">🔒</div>
      <p class="mt-2 font-bold text-slate-900 dark:text-white">Você não faz parte desta escala</p>
      <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">O chat é visível apenas para os membros escalados.</p>
    </section>`;
  return `
    <section id="chat" class="${UI.card} mt-5 flex flex-col overflow-hidden" data-chat data-no-print>
      <div class="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <h2 class="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">${icon("chat", "h-5 w-5 text-brand-600")} Chat da escala</h2>
        <span class="text-xs text-slate-400" data-chat-count></span>
      </div>
      <div data-chat-list class="thin-scroll h-[55vh] max-h-[32rem] min-h-[16rem] space-y-1 overflow-y-auto bg-slate-50/60 px-3 py-4 dark:bg-slate-950/40 sm:px-5">
        <div class="grid h-full place-items-center"><div class="spinner"></div></div>
      </div>
      <form data-chat-form class="flex items-end gap-2 border-t border-slate-100 p-3 dark:border-slate-800">
        <textarea data-chat-input rows="1" maxlength="${CHAT_MAX}" placeholder="Escreva uma mensagem…" class="${UI.input} max-h-36 min-h-[2.75rem] resize-none py-2.5" aria-label="Mensagem"></textarea>
        <button type="submit" data-chat-send class="${UI.primary} h-11 w-11 shrink-0 !p-0" title="Enviar" aria-label="Enviar">${icon("send", "h-5 w-5")}</button>
      </form>
    </section>`;
}

const chat = {
  sid: null, unsub: null, messages: [], el: null, loaded: false,

  start(sid, root) {
    this.stop();
    this.sid = sid;
    this.allowed = canSeeChat(scheduleById(sid));
    if (!this.allowed) return;
    this.el = $("[data-chat]", root);
    const q = query(igCol("schedules", sid, "messages"), orderBy("createdAt"), limitToLast(300));
    this.unsub = onSnapshot(q, (snap) => {
      this.loaded = true;
      this.messages = snap.docs.map((d) => {
        const x = d.data({ serverTimestamps: "estimate" });
        return { id: d.id, ...x, at: x.createdAt?.toMillis ? x.createdAt.toMillis() : (x.clientAt || Date.now()) };
      });
      this.renderList();
      this.markRead();
    }, (err) => {
      console.error("chat", err);
      const list = $("[data-chat-list]", this.el);
      if (list) list.innerHTML = `<p class="p-6 text-center text-sm text-rose-600">${err?.code === "permission-denied" ? "Sem permissão para ler o chat. Publique o firestore.rules atualizado no Console do Firebase." : "Não foi possível carregar o chat."}</p>`;
    });
    this.bindForm();
  },

  stop() {
    this.unsub?.();
    this.unsub = null; this.sid = null; this.el = null; this.messages = []; this.loaded = false; this.allowed = false;
  },

  markRead() {
    if (!this.sid || !this.allowed) return;
    const last = this.messages.length ? this.messages[this.messages.length - 1].at : 0;
    const s = scheduleById(this.sid);
    setChatRead(this.sid, Math.max(last, s?.lastMessageAt || 0));
    updateChatBadge();
  },

  renderList() {
    const list = this.el && $("[data-chat-list]", this.el);
    if (!list) return;
    const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 120;
    const s = scheduleById(this.sid);
    const count = $("[data-chat-count]", this.el);
    if (count) count.textContent = this.messages.length ? `${this.messages.length} mensage${this.messages.length === 1 ? "m" : "ns"}` : "";
    if (!this.messages.length) {
      list.innerHTML = `<div class="grid h-full place-items-center text-center"><div><p class="text-3xl">💬</p><p class="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Nenhuma mensagem ainda</p><p class="text-xs text-slate-400">Combine ensaios, tons e detalhes com a equipe.</p></div></div>`;
      return;
    }
    let html = "", lastDay = "", prev = null;
    for (const m of this.messages) {
      const day = msgDayLabel(m.at);
      if (day !== lastDay) {
        html += `<div class="sticky top-0 z-[1] flex justify-center py-2"><span class="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-slate-500 shadow-sm dark:bg-slate-800 dark:text-slate-300">${esc(day)}</span></div>`;
        lastDay = day; prev = null;
      }
      const mine = m.uid === myId();
      const grouped = prev && prev.uid === m.uid && m.at - prev.at < 5 * 60 * 1000;
      const del = canDeleteMessage(s, m) ? `<button type="button" data-chat-del="${m.id}" class="shrink-0 self-center rounded-full p-1 text-slate-400 opacity-100 transition hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100" title="Apagar mensagem" aria-label="Apagar mensagem">${icon("trash", "h-3.5 w-3.5")}</button>` : "";
      html += `
        <div class="group flex items-end gap-2 ${mine ? "flex-row-reverse" : ""} ${grouped ? "mt-0.5" : "mt-3"}">
          ${mine ? "" : grouped ? `<span class="w-8 shrink-0"></span>` : avatar({ id: m.uid, name: m.name }, "h-8 w-8 text-[10px]")}
          <div class="max-w-[78%] rounded-2xl px-3.5 py-2 text-sm shadow-sm ${mine ? "rounded-br-md bg-brand-600 text-white" : "rounded-bl-md bg-white text-slate-800 dark:bg-slate-800 dark:text-slate-100"}">
            ${!mine && !grouped ? `<p class="mb-0.5 text-xs font-bold text-brand-700 dark:text-brand-300">${esc(m.name || "Membro")}</p>` : ""}
            <p class="whitespace-pre-wrap break-words leading-snug">${linkify(m.text || "")}</p>
            <p class="mt-0.5 text-right text-[10px] ${mine ? "text-white/70" : "text-slate-400"}">${msgTime(m)}</p>
          </div>
          ${del}
        </div>`;
      prev = m;
    }
    list.innerHTML = html;
    $$("[data-chat-del]", list).forEach((b) => b.addEventListener("click", () => this.remove(b.dataset.chatDel)));
    if (nearBottom || !this._scrolledOnce) { list.scrollTop = list.scrollHeight; this._scrolledOnce = true; }
  },

  bindForm() {
    const form = $("[data-chat-form]", this.el);
    const input = $("[data-chat-input]", this.el);
    if (!form || !input) return;
    this._scrolledOnce = false;
    const grow = () => { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 144) + "px"; };
    input.addEventListener("input", grow);
    input.addEventListener("keydown", (e) => {
      // Enter envia; Shift+Enter quebra linha (no celular o Enter quebra linha)
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && window.matchMedia("(hover: hover)").matches) {
        e.preventDefault(); form.requestSubmit();
      }
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      if (text.length > CHAT_MAX) return toast(`A mensagem pode ter até ${CHAT_MAX} caracteres.`, "warning");
      const sid = this.sid;
      const now = Date.now();
      const p = state.profile;
      input.value = ""; grow(); input.focus();
      try {
        const batch = writeBatch(db);
        batch.set(doc(igCol("schedules", sid, "messages")), {
          text, uid: myId(), name: p.name, createdAt: serverTimestamp(), clientAt: now
        });
        batch.update(igDoc("schedules", sid), {
          messageCount: increment(1), lastMessageAt: now, lastMessageBy: myId(), lastMessageName: p.name
        });
        await batch.commit();
        setChatRead(sid, now);
      } catch (err) {
        console.error(err);
        if (!input.value) { input.value = text; grow(); }
        toast("Mensagem não enviada: " + firebaseErrorMessage(err), "error");
      }
    });
  },

  async remove(mid) {
    const sid = this.sid;
    if (!(await confirmDialog("Apagar esta mensagem para todos?", { title: "Apagar mensagem", confirmText: "Apagar", danger: true }))) return;
    try {
      const batch = writeBatch(db);
      batch.delete(igDoc("schedules", sid, "messages", mid));
      batch.update(igDoc("schedules", sid), { messageCount: increment(-1) });
      await batch.commit();
    } catch (err) { toast(firebaseErrorMessage(err), "error"); }
  }
};

// Bolinha de "mensagens novas" no menu Escalas (escalas futuras em que estou)
function updateChatBadge() {
  const today = todayISO();
  const n = state.schedules.filter((s) => s.date >= today && isMine(s) && hasUnreadChat(s) && s.id !== chat.sid).length;
  $$("[data-chat-badge]").forEach((el) => { el.textContent = n; el.classList.toggle("hidden", !n); });
}

// ---------------------------------------------------------------------
// VIEW: Detalhe da Escala
// ---------------------------------------------------------------------
routes.escala = {
  leave() { chat.stop(); },
  // Atualizações dos dados só redesenham a parte principal: o chat (e o texto
  // que está sendo digitado) fica intacto.
  refresh(el) {
    const main = $("[data-main]", el);
    const s = scheduleById(state.currentView?.param);
    if (!main || !s || chat.sid !== s.id || chat.allowed !== canSeeChat(s)) return this.render(el);
    main.innerHTML = this.mainHTML(s);
    chat.markRead();
  },
  render(el, id) {
    id = id || state.currentView?.param;
    if (!state.loaded.schedules || !state.loaded.users) { el.innerHTML = loadingBlock(); return; }
    const s = scheduleById(id);
    if (!s) {
      el.innerHTML = emptyState("🔎", "Escala não encontrada", "Ela pode ter sido excluída.", `<a href="#/escalas" class="${UI.secondary}">Voltar para escalas</a>`);
      return;
    }
    el.innerHTML = `<div data-main>${this.mainHTML(s)}</div>${chatSectionHTML(s)}`;
    chat.start(s.id, el);
  },
  mainHTML(s) {
    const creator = userById(s.createdBy);
    const groups = groupParticipants(s);
    const conflicts = (s.participants || []).filter((p) => unavailabilityFor(p.uid, s.date));
    return `
      <a href="#/escalas" class="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-brand-600">${icon("back", "h-4 w-4")} Escalas</a>
      <div class="${UI.card} overflow-hidden">
        <div class="flex flex-col gap-4 bg-gradient-to-br from-slate-50 to-white p-5 dark:from-slate-900 dark:to-slate-900 sm:flex-row sm:items-center sm:p-6">
          ${dateBlock(s.date, isMine(s))}
          <div class="min-w-0 flex-1">
            <h1 class="text-xl font-extrabold text-slate-900 dark:text-white sm:text-2xl">${esc(s.title)}</h1>
            <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">${capitalize(fmtLong(s.date))} · ${esc(s.time || "")}</p>
            <p class="mt-1 text-xs text-slate-400">Criada por ${esc(creator?.name || s.createdByName || "—")}${s.updatedByName && s.updatedBy !== s.createdBy ? ` · editada por ${esc(s.updatedByName)}` : ""}</p>
          </div>
          <div class="flex flex-wrap gap-2" data-no-print>
            ${canSeeChat(s) ? `<button data-action="goto-chat" class="${UI.secondary}" title="Chat da escala">${icon("chat", "h-4 w-4")}<span class="sm:hidden lg:inline">Chat</span>${s.messageCount ? `<span class="rounded-full bg-brand-600 px-1.5 text-[10px] font-bold leading-4 text-white">${s.messageCount}</span>` : ""}</button>` : ""}
            <button data-action="share-schedule" data-id="${s.id}" class="${UI.secondary}" title="Compartilhar no WhatsApp">${icon("share", "h-4 w-4")}<span class="sm:hidden lg:inline">Compartilhar</span></button>
            ${can.editScheduleFull(s) ? `<button data-action="edit-schedule" data-id="${s.id}" class="${UI.secondary}">${icon("edit", "h-4 w-4")} Editar</button>` : ""}
            ${can.deleteSchedule(s) ? `<button data-action="delete-schedule" data-id="${s.id}" class="${UI.danger}" title="Excluir">${icon("trash", "h-4 w-4")}</button>` : ""}
          </div>
        </div>
        ${s.notes ? `<div class="border-t border-slate-100 px-5 py-4 text-sm dark:border-slate-800 sm:px-6"><p class="${UI.label}">Observações</p><p class="roteiro text-slate-700 dark:text-slate-300">${esc(s.notes)}</p></div>` : ""}
      </div>

      ${myConfirmBannerHTML(s)}

      ${conflicts.length ? `
        <div class="mt-4 flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          ${icon("alert", "h-5 w-5 shrink-0")}
          <div><b>Atenção:</b> ${conflicts.map((p) => `${esc(p.name)} (${esc(p.function)})`).join(", ")} ${conflicts.length > 1 ? "registraram" : "registrou"} indisponibilidade nesta data.</div>
        </div>` : ""}

      <div class="mt-5 grid gap-5 lg:grid-cols-5">
        <section class="${UI.card} min-w-0 p-5 lg:col-span-3">
          <div class="mb-4 flex items-center justify-between gap-2">
            <h2 class="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">${icon("music", "h-5 w-5 text-brand-600")} Músicas</h2>
            ${can.editSetlist(s) ? `<button data-action="edit-setlist" data-id="${s.id}" class="${UI.secondary} px-3 py-2 text-xs" data-no-print>${icon("edit", "h-4 w-4")} Editar<span class="hidden sm:inline"> músicas</span></button>` : ""}
          </div>
          ${setlistRows(s)}

          <div class="mt-6 flex items-center justify-between gap-2 border-t border-slate-100 pt-5 dark:border-slate-800">
            <h2 class="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">${icon("list", "h-5 w-5 text-brand-600")} Comentários</h2>
            ${can.editSetlist(s) ? `<button data-action="edit-roteiro" data-id="${s.id}" class="${UI.secondary} px-3 py-2 text-xs" data-no-print>${icon("edit", "h-4 w-4")} Editar<span class="hidden sm:inline"> comentários</span></button>` : ""}
          </div>
          ${s.roteiro ? `<div class="roteiro mt-3 rounded-2xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">${esc(s.roteiro)}</div>`
                      : `<p class="mt-3 text-sm text-slate-500">Nenhum comentário cadastrado.</p>`}
        </section>

        <section class="${UI.card} min-w-0 p-5 lg:col-span-2">
          <h2 class="mb-4 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">${icon("users", "h-5 w-5 text-brand-600")} Equipe <span class="text-sm font-medium text-slate-400">(${scheduleUids(s).length})</span>
            ${needsConfirmation(s) && scheduleUids(s).length ? `<span class="ml-auto rounded-full px-2.5 py-1 text-xs font-bold ${pendingUids(s).length ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"}">${scheduleUids(s).length - pendingUids(s).length}/${scheduleUids(s).length} confirmados</span>` : ""}</h2>
          ${groups.length ? `<div class="space-y-4">${groups.map(([fn, ps]) => `
            <div>
              <div class="mb-2">${fnBadge(fn)}</div>
              <ul class="space-y-2">${ps.map((p) => {
                const u = userById(p.uid);
                const un = unavailabilityFor(p.uid, s.date);
                const wa = waLink(u?.phone, `Olá ${firstName(p.name)}! Sobre a escala "${s.title}" em ${fmtDate(s.date)}:`);
                const wait = needsConfirmation(s) && !isConfirmed(s, p.uid);
                return `<li class="flex items-center gap-3 rounded-xl ${un ? "bg-rose-50 dark:bg-rose-500/10" : ""} p-1.5">
                  <span class="${wait ? "opacity-50 grayscale" : ""}">${avatar({ id: p.uid, name: p.name }, "h-8 w-8 text-[10px]")}</span>
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-sm font-semibold ${p.uid === myId() ? "text-brand-700 dark:text-brand-300" : ""}">${esc(p.name)}${p.uid === myId() ? " (você)" : ""}</p>
                    ${un ? `<p class="truncate text-[11px] font-semibold text-rose-600">⚠ Indisponível${un.reason ? ": " + esc(un.reason) : ""}</p>` : ""}
                  </div>
                  ${confirmChip(s, p.uid)}
                  ${wa && p.uid !== myId() ? `<a href="${wa}" target="_blank" rel="noopener" class="${UI.iconBtn} text-emerald-600" title="WhatsApp">${icon("phone", "h-4 w-4")}</a>` : ""}
                </li>`;
              }).join("")}</ul>
            </div>`).join("")}</div>` : `<p class="text-sm text-slate-500">Nenhum participante escalado.</p>`}
        </section>
      </div>`;
  }
};

// ---------------------------------------------------------------------
// Componente: Seletor de participantes (agrupado por função)
// ---------------------------------------------------------------------
// Quantas vezes a pessoa já está escalada no Louvor no mês da data (sem contar a escala em edição).
// Cada função conta: escalada como Vocal e Violão no mesmo culto = 2.
// Nos outros ministérios (mid), conta as escalas daquele ministério no mês.
function vezesNoMes(uid, date, exceptId, mid = LOUVOR_ID) {
  const ym = String(date || "").slice(0, 7), porFn = {};
  let total = 0;
  if (!ym) return { total, porFn };
  const louvor = mid === LOUVOR_ID;
  for (const s of louvor ? state.schedules || [] : escalasMin(mid)) {
    if (s.id === exceptId || String(s.date || "").slice(0, 7) !== ym) continue;
    for (const p of (louvor ? s.participants : s.pessoas) || []) {
      if (p.uid !== uid) continue;
      const f = (louvor ? p.function : p.funcao) || "";
      total++; if (f) porFn[f] = (porFn[f] || 0) + 1;
    }
  }
  return { total, porFn };
}
const vezesCls = (total) => total >= 4 ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
  : total === 3 ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
  : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300";
function vezesChip({ total, porFn }, date) {
  const mes = date ? fmtDate(date, { month: "long" }) : "no mês";
  const cls = vezesCls(total);
  const det = Object.entries(porFn).map(([f, n]) => `${f}: ${n}`).join(" · ");
  return `<span class="shrink-0 rounded-full px-1.5 text-[10.5px] font-bold leading-[18px] ${cls}" title="Já escalado(a) ${total}× em ${esc(mes)}${det ? ` (${esc(det)})` : ""}">${total}× no mês</span>`;
}

function createParticipantPicker(host, initial, getDate, getRef = () => ({})) {
  const sel = new Map(); // key "uid|fn" -> {uid,name,function}
  for (const p of initial || []) sel.set(`${p.uid}|${p.function}`, { ...p });
  let showAll = false;
  let openFn = null; // função com a lista aberta
  const byName = (a, b) => (a.name || "").localeCompare(b.name || "", "pt-BR");

  // Uma pessoa na lista: foto, nome completo e avisos (indisponível / já escalada em outra função)
  function optionHTML(u, fn, date) {
    const un = unavailabilityFor(u.id, date);
    const other = [...sel.values()].filter((p) => p.uid === u.id && p.function !== fn).map((p) => p.function);
    const oc = ocupacoesDe(u.id, date, { mid: LOUVOR_ID, ...getRef() });
    const choque = oc.filter((x) => x.conflito), dia = oc.filter((x) => !x.conflito);
    const nm = vezesNoMes(u.id, date, getRef().id);
    return `
      <li role="option">
        <button type="button" data-pick-uid="${esc(u.id)}" data-search="${esc((u.name || "").toLowerCase())}"
          class="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left outline-none transition hover:bg-brand-50 focus-visible:bg-brand-50 dark:hover:bg-brand-500/10 dark:focus-visible:bg-brand-500/10">
          ${avatar(u, "h-8 w-8 text-[10px] !ring-0")}
          <span class="min-w-0 flex-1">
            <span class="flex items-center gap-1.5"><span class="truncate text-sm font-semibold text-slate-800 group-hover:text-brand-700 dark:text-slate-100 dark:group-hover:text-brand-200">${esc(u.name)}</span>${vezesChip(nm, date)}</span>
            ${un || other.length || oc.length ? `<span class="mt-0.5 flex flex-wrap gap-1">
              ${un ? `<span class="rounded-full bg-rose-100 px-1.5 text-[10.5px] font-bold leading-[18px] text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">⚠ Indisponível${un.reason ? `: ${esc(un.reason)}` : ""}</span>` : ""}
              ${other.length ? `<span class="rounded-full bg-slate-100 px-1.5 text-[10.5px] font-semibold leading-[18px] text-slate-600 dark:bg-slate-700 dark:text-slate-300">Já está como ${esc(other.join(", "))}</span>` : ""}
              ${choque.length ? `<span class="rounded-full bg-rose-100 px-1.5 text-[10.5px] font-bold leading-[18px] text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">⚠ Mesmo horário: ${esc(choque.map((x) => x.label).join(", "))}</span>` : ""}
              ${dia.length ? `<span class="rounded-full bg-amber-100 px-1.5 text-[10.5px] font-semibold leading-[18px] text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Neste dia: ${esc(dia.map((x) => x.label).join(", "))}</span>` : ""}
            </span>` : ""}
          </span>
          <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-600 text-white opacity-0 shadow-sm transition group-hover:opacity-100 group-focus-visible:opacity-100">${icon("plus", "h-4 w-4")}</span>
        </button>
      </li>`;
  }

  const groupHead = (label) => `<li class="px-2.5 pb-1 pt-2.5 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400">${esc(label)}</li>`;

  function dropdownHTML(fn, chosen, withFn, others, date) {
    const open = openFn === fn;
    const total = withFn.length + others.length;
    const label = chosen.length ? `Adicionar outra pessoa em ${fn}` : `Escolher ${fn}`;
    return `
      <div class="relative" data-dd="${esc(fn)}">
        <button type="button" data-dd-btn aria-haspopup="listbox" aria-expanded="${open}"
          class="flex w-full items-center gap-3 border bg-white px-3 py-2.5 text-left text-sm font-semibold transition dark:bg-slate-800
            ${open
              ? "rounded-t-2xl border-brand-400 text-brand-700 shadow-lg shadow-brand-900/10 dark:border-brand-500 dark:text-brand-200"
              : "rounded-2xl border-slate-200 text-slate-600 shadow-sm hover:border-brand-300 hover:text-brand-700 hover:shadow-md dark:border-slate-700 dark:text-slate-300"}">
          <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full ${open ? "bg-brand-600 text-white" : "bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-200"}">${icon("plus", "h-4 w-4")}</span>
          <span class="flex-1 truncate">${esc(label)}</span>
          <span class="shrink-0 text-xs font-medium text-slate-400">${total} ${total === 1 ? "pessoa" : "pessoas"}</span>
          <svg viewBox="0 0 20 20" fill="currentColor" class="h-5 w-5 shrink-0 text-slate-400 transition ${open ? "rotate-180 text-brand-500" : ""}"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/></svg>
        </button>
        ${open ? `
        <div data-dd-panel class="absolute inset-x-0 top-full z-30 -mt-px overflow-hidden rounded-b-2xl border border-t-0 border-brand-400 bg-white shadow-xl shadow-brand-900/15 dark:border-brand-500 dark:bg-slate-800">
          ${total > 6 ? `<div class="border-t border-slate-100 px-2.5 pt-2.5 dark:border-slate-700"><input data-dd-search type="search" placeholder="Buscar pelo nome…" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:bg-white dark:border-slate-700 dark:bg-slate-900"></div>` : `<div class="mx-3 border-t border-slate-100 dark:border-slate-700"></div>`}
          <ul role="listbox" class="thin-scroll max-h-72 overflow-y-auto p-1.5">
            ${withFn.length && others.length ? groupHead(`Com a função ${fn}`) : ""}
            ${withFn.map((u) => optionHTML(u, fn, date)).join("")}
            ${others.length ? groupHead("Outros membros") + others.map((u) => optionHTML(u, fn, date)).join("") : ""}
            <li data-dd-empty class="hidden px-3 py-4 text-center text-xs text-slate-400">Ninguém encontrado.</li>
          </ul>
        </div>` : ""}
      </div>`;
  }

  function add(uid, fn) {
    const u = userById(uid);
    sel.set(`${uid}|${fn}`, { uid, name: u?.name || "", function: fn });
    const un = unavailabilityFor(uid, getDate());
    if (un) toast(`${firstName(u?.name)} está indisponível em ${fmtDate(getDate())}${un.reason ? ` (${un.reason})` : ""}.`, "warning", 4500);
  }

  function render() {
    const date = getDate();
    const users = activeUsers().slice().sort(byName);
    const selectedUnav = [...new Set([...sel.values()].map((p) => p.uid))]
      .map((uid) => ({ uid, un: unavailabilityFor(uid, date), name: (userById(uid) || {}).name }))
      .filter((x) => x.un);
    const selectedChoque = [...new Set([...sel.values()].map((p) => p.uid))]
      .map((uid) => ({ uid, name: (userById(uid) || {}).name, oc: ocupacoesDe(uid, date, { mid: LOUVOR_ID, ...getRef() }).filter((x) => x.conflito) }))
      .filter((x) => x.oc.length);
    host.innerHTML = `
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p class="text-xs text-slate-500"><b data-count>${new Set([...sel.values()].map((p) => p.uid)).size}</b> pessoa(s) selecionada(s) ${date ? "" : "· <span class='text-amber-600'>defina a data para checar indisponibilidades</span>"}</p>
        <label class="flex items-center gap-2 text-xs font-medium text-slate-500"><input type="checkbox" data-showall ${showAll ? "checked" : ""} class="rounded accent-brand-600"> Listar todos os membros em cada função</label>
      </div>
      ${selectedChoque.length ? `<div class="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">⚠ <b>Escalados em outro ministério no mesmo horário:</b> ${selectedChoque.map((x) => `${esc(x.name)} (${esc(x.oc.map((o) => o.label).join(", "))})`).join("; ")}</div>` : ""}
      ${selectedUnav.length ? `<div class="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">⚠ <b>Indisponíveis nesta data:</b> ${selectedUnav.map((x) => `${esc(x.name)}${x.un.reason ? ` (${esc(x.un.reason)})` : ""}`).join(", ")}</div>` : ""}
      <div class="rounded-2xl border border-slate-200 shadow-sm dark:border-slate-700">
        ${louvorFns().map((fn, i) => {
          const st = FUNCTION_STYLE[fn] || { icon: "🎵", cls: "bg-slate-100 text-slate-700" };
          const chosen = [...sel.values()].filter((p) => p.function === fn);
          const chosenIds = new Set(chosen.map((p) => p.uid));
          const withFn = users.filter((u) => (u.functions || []).includes(fn) && !chosenIds.has(u.id));
          const others = showAll ? users.filter((u) => !(u.functions || []).includes(fn) && !chosenIds.has(u.id)) : [];
          const none = !withFn.length && !others.length;
          const round = `${i === 0 ? "rounded-t-2xl" : ""} ${i === louvorFns().length - 1 ? "rounded-b-2xl" : "border-b border-slate-200 dark:border-slate-700"}`;
          return `
            <div class="flex flex-col gap-3 p-3 sm:flex-row sm:items-start ${round} ${chosen.length ? "bg-brand-50/60 dark:bg-brand-500/5" : "bg-white dark:bg-slate-900"} ${openFn === fn ? "relative z-20" : ""}">
              <div class="flex items-center gap-2.5 sm:w-44 sm:shrink-0 sm:pt-1">
                <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-lg ${st.cls}">${st.icon}</span>
                <span class="text-sm font-extrabold text-slate-900 dark:text-white">${esc(fn)}</span>
                ${chosen.length ? `<span class="rounded-full bg-brand-600 px-2 text-[11px] font-bold leading-5 text-white">${chosen.length}</span>` : ""}
              </div>
              <div class="min-w-0 flex-1 space-y-2">
                ${chosen.length ? `<div class="flex flex-wrap gap-2">${chosen.map((p) => {
                  const u = userById(p.uid);
                  const nm = u?.name || p.name;
                  const un = unavailabilityFor(p.uid, date) || ocupacoesDe(p.uid, date, { mid: LOUVOR_ID, ...getRef() }).some((x) => x.conflito);
                  return `<span class="inline-flex max-w-full items-center gap-2 rounded-full border py-1 pl-1 pr-1.5 text-sm font-semibold shadow-sm ${un ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300" : "border-brand-200 bg-white text-slate-800 dark:border-brand-500/30 dark:bg-slate-800 dark:text-slate-100"}" title="${un ? "Indisponível" + (un.reason ? ": " + esc(un.reason) : "") : ""}">
                    ${avatar({ id: p.uid, name: nm }, "h-7 w-7 text-[10px] !ring-0")}
                    <span class="truncate">${esc(nm)}${un ? " ⚠" : ""}</span>
                    <button type="button" data-remove="${esc(`${p.uid}|${fn}`)}" class="grid h-6 w-6 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-slate-700" title="Remover" aria-label="Remover ${esc(nm)}">✕</button>
                  </span>`;
                }).join("")}</div>` : ""}
                ${none
                  ? `<p class="py-2 text-xs text-slate-400">${chosen.length ? "Todos os membros desta função já foram escalados." : "Nenhum membro com esta função cadastrada. Marque “Listar todos os membros” para escolher outra pessoa."}</p>`
                  : dropdownHTML(fn, chosen, withFn, others, date)}
              </div>
            </div>`;
        }).join("")}
      </div>`;

    $("[data-showall]", host).addEventListener("change", (e) => { showAll = e.target.checked; openFn = null; render(); });
    $$("[data-remove]", host).forEach((b) => b.addEventListener("click", () => { sel.delete(b.dataset.remove); render(); }));
    $$("[data-dd]", host).forEach((dd) => {
      const fn = dd.dataset.dd;
      $("[data-dd-btn]", dd).addEventListener("click", () => { openFn = openFn === fn ? null : fn; render(); });
      $("[data-dd-btn]", dd).addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" && openFn !== fn) { e.preventDefault(); openFn = fn; render(); }
      });
      const panel = $("[data-dd-panel]", dd);
      if (!panel) return;
      const items = () => $$("[data-pick-uid]", panel).filter((b) => !b.closest("li").classList.contains("hidden"));
      $$("[data-pick-uid]", panel).forEach((b) => b.addEventListener("click", () => {
        add(b.dataset.pickUid, fn); openFn = null; render();
        $(`[data-dd="${CSS.escape(fn)}"] [data-dd-btn]`, host)?.focus();
      }));
      panel.addEventListener("keydown", (e) => {
        const list = items(); const i = list.indexOf(document.activeElement);
        if (e.key === "ArrowDown") { e.preventDefault(); (list[i + 1] || list[0])?.focus(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); if (i <= 0) ($("[data-dd-search]", panel) || list.at(-1))?.focus(); else list[i - 1].focus(); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); openFn = null; render(); $(`[data-dd="${CSS.escape(fn)}"] [data-dd-btn]`, host)?.focus(); }
      });
      const search = $("[data-dd-search]", panel);
      if (search) {
        search.addEventListener("input", () => {
          const q = search.value.trim().toLowerCase();
          $$("[data-pick-uid]", panel).forEach((b) => b.closest("li").classList.toggle("hidden", !!q && !b.dataset.search.includes(q)));
          $$("li:not([role=option]):not([data-dd-empty])", panel).forEach((h) => h.classList.toggle("hidden", !!q));
          $("[data-dd-empty]", panel).classList.toggle("hidden", items().length > 0);
        });
        search.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); items()[0]?.click(); } });
        // No celular não foca a busca, para o teclado não cobrir a lista
        if (matchMedia("(pointer: fine)").matches) search.focus(); else panel.querySelector("[data-pick-uid]")?.focus({ preventScroll: true });
      } else items()[0]?.focus({ preventScroll: true });
      // garante que a lista aberta fique visível dentro da janela
      panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }

  // Fecha a lista ao clicar fora (e se desliga quando o formulário fecha)
  const outside = (e) => {
    if (!host.isConnected) { document.removeEventListener("mousedown", outside, true); return; }
    if (openFn && !e.target.closest?.("[data-dd]")) { openFn = null; render(); }
  };
  document.addEventListener("mousedown", outside, true);

  render();
  return {
    refresh: render,
    get: () => [...sel.values()].sort((a, b) => louvorFns().indexOf(a.function) - louvorFns().indexOf(b.function))
  };
}

// ---------------------------------------------------------------------
// Componente: Seletor de músicas do repertório
// Tela própria (cheia no celular, grande no computador), com a busca no
// topo: o teclado do celular não esconde a lista. Toque para marcar ou
// desmarcar; várias músicas de uma vez.
// ---------------------------------------------------------------------
function openSongPicker({ has, add, remove, count, onCreate, onFree, onClose }) {
  const root = document.createElement("div");
  root.dataset.modal = "1";
  root.className = "fixed inset-0 z-[60] flex justify-center sm:items-center sm:p-4";
  root.innerHTML = `
    <div class="absolute inset-0 hidden bg-slate-900/50 backdrop-blur-sm animate-fade sm:block" data-close></div>
    <div role="dialog" aria-modal="true" aria-label="Adicionar músicas" class="relative flex h-full w-full flex-col bg-white shadow-2xl animate-sheet dark:bg-slate-900 sm:h-[88vh] sm:max-w-2xl sm:rounded-3xl">
      <div class="flex items-center gap-2 border-b border-slate-100 px-3 py-3 dark:border-slate-800 sm:px-5">
        <button type="button" class="${UI.iconBtn}" data-close aria-label="Fechar">${icon("x")}</button>
        <h3 class="min-w-0 flex-1 truncate text-lg font-bold text-slate-900 dark:text-white">Adicionar músicas</h3>
        <button type="button" class="${UI.primary} px-4 py-2" data-close>${icon("check", "h-4 w-4")} Pronto</button>
      </div>
      <div class="border-b border-slate-100 px-3 py-3 dark:border-slate-800 sm:px-5">
        <div class="relative">
          <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">${icon("search", "h-4 w-4")}</span>
          <input data-q type="search" enterkeyhint="search" autocomplete="off" placeholder="Buscar por nome, artista ou tag…" class="${UI.input} pl-10">
        </div>
        <p data-count class="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400"></p>
      </div>
      <div data-list class="thin-scroll flex-1 overflow-y-auto overscroll-contain px-2 py-2 sm:px-3"></div>
    </div>`;
  document.body.appendChild(root);
  document.body.classList.add("overflow-hidden");
  const q = $("[data-q]", root), list = $("[data-list]", root), countEl = $("[data-count]", root);

  function draw() {
    const term = norm(q.value), raw = q.value.trim();
    const found = state.songs.filter((s) => !term || norm(`${s.title} ${s.artist} ${(s.tags || []).join(" ")}`).includes(term));
    const n = count();
    countEl.textContent = `${n} música${n === 1 ? "" : "s"} na escala · ${found.length} ${term ? `encontrada${found.length === 1 ? "" : "s"}` : "no repertório"}`;
    list.innerHTML = found.map((s) => {
      const on = has(s.id);
      return `
        <button type="button" data-song="${s.id}" aria-pressed="${on}" class="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition ${on ? "bg-brand-50 dark:bg-brand-500/10" : "hover:bg-slate-50 dark:hover:bg-slate-800"}">
          <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 dark:border-slate-600"}">${on ? icon("check", "h-3.5 w-3.5") : ""}</span>
          <span class="min-w-0 flex-1"><span class="block truncate text-[15px] font-semibold ${on ? "text-brand-700 dark:text-brand-200" : "text-slate-900 dark:text-white"}">${esc(s.title)}</span><span class="block truncate text-xs text-slate-500">${esc(s.artist || "")}</span></span>
          <span class="flex shrink-0 gap-1">${keyBadge(s.key)}${bpmBadge(s.bpm)}</span>
        </button>`;
    }).join("")
      + (raw && onCreate ? `<button type="button" data-create class="mt-1 flex w-full items-center gap-3 rounded-2xl ${found.length ? "border-t border-slate-100 dark:border-slate-800" : ""} px-3 py-3 text-left hover:bg-brand-50 dark:hover:bg-brand-500/10">
          <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-600 text-white shadow-sm">${icon("plus", "h-4 w-4")}</span>
          <span class="min-w-0 flex-1"><span class="block truncate text-sm font-bold text-brand-700 dark:text-brand-200">Cadastrar “${esc(raw)}” no repertório</span><span class="block text-xs text-slate-500">Abre o cadastro e já coloca na escala</span></span>
        </button>` : "")
      + (raw ? `<button type="button" data-free class="flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-xs font-semibold text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800">${icon("plus", "h-3.5 w-3.5")} Só nesta escala, sem cadastrar (música avulsa)</button>` : "")
      + (!found.length && !raw ? `<p class="px-3 py-6 text-center text-sm text-slate-400">Repertório vazio.</p>` : "")
      + (!found.length && raw ? `<p class="px-3 pb-1 pt-3 text-center text-sm text-slate-400">Nenhuma música encontrada para “${esc(raw)}”.</p>` : "");
  }

  const onKey = (e) => { if (e.key === "Escape" && root === $$("[data-modal]").pop()) close(); };
  function close() {
    root.remove();
    document.removeEventListener("keydown", onKey);
    if (!$("[data-modal]")) document.body.classList.remove("overflow-hidden");
    onClose?.();
  }
  list.addEventListener("click", (e) => {
    const b = e.target.closest("[data-song]");
    if (b) {
      const id = b.dataset.song;
      if (has(id)) remove(id); else { const song = songById(id); if (song) add(song); }
      const top = list.scrollTop;
      draw();
      list.scrollTop = top;
      return;
    }
    if (e.target.closest("[data-create]")) { const t = q.value.trim(); close(); onCreate(t); return; }
    if (e.target.closest("[data-free]")) { onFree(q.value.trim()); q.value = ""; draw(); toast("Música avulsa adicionada à escala."); }
  });
  q.addEventListener("input", () => { draw(); list.scrollTop = 0; });
  // "Buscar" no teclado do celular: fecha o teclado e mostra a lista inteira
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); q.blur(); } });
  $$("[data-close]", root).forEach((b) => b.addEventListener("click", close));
  document.addEventListener("keydown", onKey);
  draw();
  if (window.matchMedia("(min-width: 640px)").matches) setTimeout(() => q.focus(), 50);
}

// ---------------------------------------------------------------------
// Componente: Editor de músicas da escala (ordem, tom, BPM)
// ---------------------------------------------------------------------
function createSetlistEditor(host, initial) {
  let items = (initial || []).map((x) => ({ ...x }));
  const songItem = (s) => ({ songId: s.id, title: s.title, artist: s.artist || "", key: s.key || "", bpm: s.bpm || null, cifraUrl: s.cifraUrl || "" });

  // Cadastro de música sem sair da escala: abre por cima e já adiciona
  function newSong(prefill) {
    if (!can.createSong()) return;
    openSongForm(null, { prefill, onSaved: (song) => { items.push(songItem(song)); render(); } });
  }

  function render() {
    host.innerHTML = `
      <div class="space-y-2" data-items>
        ${items.length ? items.map((it, i) => `
          <div class="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/50">
            <div class="flex items-center gap-2">
              <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white text-xs font-bold shadow-sm dark:bg-slate-900">${i + 1}</span>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-semibold text-slate-900 dark:text-white">${esc(it.title)}</p>
                <p class="truncate text-xs text-slate-500">${esc(it.artist || (it.songId ? "" : "Música avulsa"))}</p>
                ${!it.songId && can.createSong() ? `<button type="button" data-register="${i}" class="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline dark:text-brand-300">${icon("plus", "h-3 w-3")} Cadastrar no repertório</button>` : ""}
              </div>
              <button type="button" data-up="${i}" class="${UI.iconBtn} h-8 w-8" ${i === 0 ? "disabled" : ""} title="Subir">${icon("up", "h-4 w-4")}</button>
              <button type="button" data-down="${i}" class="${UI.iconBtn} h-8 w-8" ${i === items.length - 1 ? "disabled" : ""} title="Descer">${icon("down", "h-4 w-4")}</button>
              <button type="button" data-remove="${i}" class="${UI.iconBtn} h-8 w-8 hover:!text-rose-600" title="Remover">${icon("x", "h-4 w-4")}</button>
            </div>
            <div class="mt-2 grid grid-cols-[1fr_1fr_auto] items-center gap-2 pl-9">
              <label class="flex items-center gap-1.5 text-xs text-slate-500">Tom <input data-key="${i}" list="keysList" value="${esc(it.key || "")}" class="${UI.input} !px-2 !py-1.5 text-center font-bold" placeholder="G"></label>
              <label class="flex items-center gap-1.5 text-xs text-slate-500">BPM <input data-bpm="${i}" type="number" min="30" max="260" inputmode="numeric" value="${esc(it.bpm || "")}" class="${UI.input} !px-2 !py-1.5 text-center" placeholder="—"></label>
              <a href="${esc(cifraUrlFor(it))}" target="_blank" rel="noopener" class="rounded-lg bg-orange-100 px-2 py-1.5 text-[11px] font-bold text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">Cifra ↗</a>
            </div>
            ${it.songId && songById(it.songId) && (songById(it.songId).youtubeUrl || songById(it.songId).extraUrl) ? `<div class="mt-2 flex flex-wrap gap-1.5 pl-9">${extraLinksHTML(it, { size: "xs" })}</div>` : ""}
          </div>`).join("") : `<p class="rounded-2xl border-2 border-dashed border-slate-200 p-4 text-center text-sm text-slate-400 dark:border-slate-700">Nenhuma música adicionada. Busque abaixo no repertório${can.createSong() ? " ou cadastre uma música nova" : ""}.</p>`}
      </div>
      <button type="button" data-open-picker class="${UI.input} mt-3 flex items-center gap-3 !py-3 text-left text-slate-500 hover:border-brand-400 dark:text-slate-400">
        ${icon("search", "h-4 w-4 shrink-0 text-slate-400")}<span class="flex-1 truncate">Buscar e adicionar músicas do repertório…</span>${icon("plus", "h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300")}
      </button>
      ${can.createSong() ? `<button type="button" data-new-song class="mt-2 inline-flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm font-semibold text-brand-600 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-500/10"><span class="grid h-6 w-6 place-items-center rounded-full bg-brand-100 dark:bg-brand-500/20">${icon("plus", "h-3.5 w-3.5")}</span> Cadastrar música nova no repertório</button>` : ""}
      <datalist id="keysList">${MUSIC_KEYS.map((k) => `<option value="${k}">`).join("")}</datalist>`;

    const move = (from, to) => { const [x] = items.splice(from, 1); items.splice(to, 0, x); render(); };
    $$("[data-up]", host).forEach((b) => b.addEventListener("click", () => move(+b.dataset.up, +b.dataset.up - 1)));
    $$("[data-down]", host).forEach((b) => b.addEventListener("click", () => move(+b.dataset.down, +b.dataset.down + 1)));
    $$("[data-remove]", host).forEach((b) => b.addEventListener("click", () => { items.splice(+b.dataset.remove, 1); render(); }));
    $$("[data-key]", host).forEach((inp) => inp.addEventListener("input", () => (items[+inp.dataset.key].key = inp.value.trim())));
    $$("[data-bpm]", host).forEach((inp) => inp.addEventListener("input", () => (items[+inp.dataset.bpm].bpm = inp.value ? Number(inp.value) : null)));
    $("[data-new-song]", host)?.addEventListener("click", () => newSong({ title: "" }));
    // Música avulsa -> cadastra no repertório e liga o item da escala a ela
    $$("[data-register]", host).forEach((b) => b.addEventListener("click", () => {
      const i = +b.dataset.register, it = items[i];
      openSongForm(null, { prefill: { title: it.title, key: it.key || "", bpm: it.bpm || "" }, onSaved: (song) => {
        if (items[i] !== it) return;
        items[i] = { ...it, songId: song.id, title: song.title, artist: song.artist || "", cifraUrl: song.cifraUrl || "", key: it.key || song.key || "", bpm: it.bpm || song.bpm || null };
        render();
      } });
    }));

    $("[data-open-picker]", host).addEventListener("click", () => openSongPicker({
      has: (id) => items.some((x) => x.songId === id),
      add: (song) => items.push(songItem(song)),
      remove: (id) => { items = items.filter((x) => x.songId !== id); },
      count: () => items.length,
      onCreate: can.createSong() ? (title) => newSong({ title: capitalize(title) }) : null,
      onFree: (title) => items.push({ songId: null, title, artist: "", key: "", bpm: null, cifraUrl: "" }),
      onClose: () => render()
    }));
  }
  render();
  return {
    get: () => items.map((it, i) => ({
      songId: it.songId || null, title: it.title, artist: it.artist || "",
      key: (it.key || "").trim(), bpm: it.bpm ? Number(it.bpm) : null, cifraUrl: it.cifraUrl || "", order: i + 1
    }))
  };
}

// ---------------------------------------------------------------------
// Formulário de Escala (criar / editar completo)
// ---------------------------------------------------------------------
function openScheduleForm(existing = null, prefill = {}) {
  const s = existing || { title: "", date: addDays(todayISO(), (7 - new Date().getDay()) % 7), time: "19:00", notes: "", participants: [], songs: [], roteiro: "", ...prefill };
  const m = openModal({
    title: existing ? "Editar escala" : "Nova escala",
    size: "xl",
    body: `
      <form id="schedForm" class="space-y-6" novalidate>
        <section class="grid gap-4 sm:grid-cols-6">
          ${louvorCultos().length ? `
          <div class="sm:col-span-2"><label class="${UI.label}">Data *</label><input name="date" type="date" required class="${UI.input}" value="${esc(s.date)}"></div>
          <div class="sm:col-span-2"><label class="${UI.label}">Culto</label><select name="culto" class="${UI.input}">${[...louvorCultos().map((c) => [c, c]), ["", "Outro (escrever o título)"]].map(([v, t]) => `<option value="${esc(v)}" ${v === (louvorCultos().includes(s.title) ? s.title : existing ? "" : louvorCultos()[0]) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></div>
          <div class="sm:col-span-2"><label class="${UI.label}">Horário</label><input name="time" type="time" class="${UI.input}" value="${esc(s.time)}"></div>
          <div class="sm:col-span-6"><label class="${UI.label}">Título da escala *</label>
            <input name="title" list="titlesList" required class="${UI.input}" value="${esc(s.title)}" placeholder="Ex: Culto de Domingo - Noite">
            <datalist id="titlesList">${[...new Set([...louvorCultos(), ...SCHEDULE_TITLES])].map((t) => `<option value="${esc(t)}">`).join("")}</datalist>
            <p class="mt-1 text-xs text-slate-500">Escolher o culto preenche o título e o horário; você pode ajustar o título (ex.: “… · Santa Ceia”).</p></div>` : `
          <div class="sm:col-span-6"><label class="${UI.label}">Título da escala *</label>
            <input name="title" list="titlesList" required class="${UI.input}" value="${esc(s.title)}" placeholder="Ex: Culto de Domingo - Noite">
            <datalist id="titlesList">${SCHEDULE_TITLES.map((t) => `<option value="${esc(t)}">`).join("")}</datalist></div>
          <div class="sm:col-span-3"><label class="${UI.label}">Data *</label><input name="date" type="date" required class="${UI.input}" value="${esc(s.date)}"></div>
          <div class="sm:col-span-3"><label class="${UI.label}">Horário</label><input name="time" type="time" class="${UI.input}" value="${esc(s.time)}"></div>`}
          <div class="sm:col-span-6"><label class="${UI.label}">Observações gerais</label><textarea name="notes" rows="2" class="${UI.input}" placeholder="Passagem de som às 17h30 · Dress code: preto">${esc(s.notes || "")}</textarea></div>
        </section>
        <section>
          <h4 class="mb-3 flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">${icon("users", "h-5 w-5 text-brand-600")} Participantes</h4>
          <div data-participants></div>
        </section>
        <section>
          <h4 class="mb-3 flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">${icon("music", "h-5 w-5 text-brand-600")} Músicas</h4>
          <div data-setlist></div>
        </section>
        <section>
          <div class="mb-2 flex items-center justify-between">
            <h4 class="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">${icon("list", "h-5 w-5 text-brand-600")} Comentários</h4>
            <button type="button" data-template class="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">Inserir modelo</button>
          </div>
          <textarea name="roteiro" rows="6" class="${UI.input} font-mono text-[13px]" placeholder="${esc(ROTEIRO_TEMPLATE)}">${esc(s.roteiro || "")}</textarea>
        </section>
      </form>`,
    footer: `<button class="${UI.secondary}" data-cancel>Cancelar</button><button class="${UI.primary}" data-save>${icon("check", "h-4 w-4")} ${existing ? "Salvar alterações" : "Criar escala"}</button>`
  });
  const form = $("#schedForm", m.el);
  const picker = createParticipantPicker($("[data-participants]", m.el), s.participants, () => form.date.value, () => ({ id: existing?.id, hora: form.time.value }));
  const setlist = createSetlistEditor($("[data-setlist]", m.el), s.songs);
  form.date.addEventListener("change", () => picker.refresh());
  form.time.addEventListener("change", () => picker.refresh());
  // Cultos pré-definidos do Louvor (Configurar): um toque preenche título e horário
  const usarCulto = (c) => { const h = cultoHora(LOUVOR_ID, c); if (h) { form.time.value = h; picker.refresh(); } };
  form.culto?.addEventListener("change", () => { const c = form.culto.value; if (!c) { form.title.value = ""; form.title.focus(); return; } form.title.value = c; usarCulto(c); });
  form.title.addEventListener("change", () => { const t = form.title.value.trim(); if (!form.culto) return; if (louvorCultos().includes(t)) { form.culto.value = t; form.culto._rsSync?.(); usarCulto(t); } });
  roundSelect(form.culto);
  // Nova escala: já começa com o primeiro culto (título e horário)
  if (!existing && form.culto?.value && !s.title) { form.title.value = form.culto.value; usarCulto(form.culto.value); }
  $("[data-template]", m.el).addEventListener("click", () => { if (!form.roteiro.value.trim() || confirm("Substituir os comentários atuais pelo modelo?")) form.roteiro.value = ROTEIRO_TEMPLATE; });
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  $("[data-save]", m.el).addEventListener("click", async (e) => {
    const title = form.title.value.trim();
    const date = form.date.value;
    if (!title || !date) return toast("Preencha o título e a data da escala.", "warning");
    const participants = picker.get();
    const time = form.time.value || "";
    if (existing && existing.date >= todayISO() && (existing.date !== date || (existing.time || "") !== time)
        && Object.keys(existing.confirmations || {}).some((u) => u !== existing.createdBy)
        && !(await confirmDialog("A data ou o horário mudou. As confirmações de presença serão zeradas e a equipe precisará confirmar de novo.", { title: "Mudar data da escala", confirmText: "Salvar mesmo assim" }))) return;
    const data = {
      title, date,
      time,
      notes: form.notes.value.trim(),
      participants,
      participantIds: [...new Set(participants.map((p) => p.uid))],
      confirmations: confirmationsForSave(existing, participants, date, time),
      songs: setlist.get(),
      roteiro: form.roteiro.value.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: myId(),
      updatedByName: state.profile.name
    };
    try {
      await withBusy(e.currentTarget, async () => {
        if (existing) {
          await updateDoc(igDoc("schedules", existing.id), data);
          toast("Escala atualizada!");
        } else {
          const ref = await addDoc(igCol("schedules"), { ...data, createdBy: myId(), createdByName: state.profile.name, createdAt: serverTimestamp() });
          toast("Escala criada com sucesso! 🎉");
          location.hash = `#/escala/${ref.id}`;
        }
      });
      m.close();
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}

function openSetlistEditor(s) {
  const m = openModal({
    title: "Músicas da escala",
    size: "lg",
    body: `<p class="mb-3 text-sm text-slate-500">${esc(s.title)} · ${fmtDate(s.date)} — ajuste a ordem, o tom e o BPM para esta escala.</p><div data-setlist></div>`,
    footer: `<button class="${UI.secondary}" data-cancel>Cancelar</button><button class="${UI.primary}" data-save>${icon("check", "h-4 w-4")} Salvar músicas</button>`
  });
  const editor = createSetlistEditor($("[data-setlist]", m.el), s.songs);
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  $("[data-save]", m.el).addEventListener("click", async (e) => {
    try {
      await withBusy(e.currentTarget, () => updateDoc(igDoc("schedules", s.id), {
        songs: editor.get(), updatedAt: serverTimestamp(), updatedBy: myId(), updatedByName: state.profile.name
      }));
      toast("Músicas atualizadas!"); m.close();
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}

function openRoteiroEditor(s) {
  const m = openModal({
    title: "Comentários da escala",
    size: "lg",
    body: `
      <div class="mb-2 flex items-center justify-between"><p class="text-sm text-slate-500">${esc(s.title)} · ${fmtDate(s.date)}</p>
      <button type="button" data-template class="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">Inserir modelo</button></div>
      <textarea data-roteiro rows="12" class="${UI.input} font-mono text-[13px]" placeholder="${esc(ROTEIRO_TEMPLATE)}">${esc(s.roteiro || "")}</textarea>
      <p class="mt-2 text-xs text-slate-400">Dica: use uma linha por momento do culto (horário - descrição).</p>`,
    footer: `<button class="${UI.secondary}" data-cancel>Cancelar</button><button class="${UI.primary}" data-save>${icon("check", "h-4 w-4")} Salvar comentários</button>`
  });
  const ta = $("[data-roteiro]", m.el);
  $("[data-template]", m.el).addEventListener("click", () => { if (!ta.value.trim() || confirm("Substituir os comentários atuais pelo modelo?")) ta.value = ROTEIRO_TEMPLATE; });
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  $("[data-save]", m.el).addEventListener("click", async (e) => {
    try {
      await withBusy(e.currentTarget, () => updateDoc(igDoc("schedules", s.id), {
        roteiro: ta.value.trim(), updatedAt: serverTimestamp(), updatedBy: myId(), updatedByName: state.profile.name
      }));
      toast("Comentários salvos!"); m.close();
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}

function shareSchedule(s) {
  const lines = [
    `*${s.title}*`,
    `📅 ${capitalize(fmtLong(s.date))}${s.time ? " · " + s.time : ""}`,
    s.notes ? `📌 ${s.notes}` : "",
    "",
    "*Equipe:*",
    ...groupParticipants(s).map(([fn, ps]) => `${FUNCTION_STYLE[fn]?.icon || "•"} ${fn}: ${ps.map((p) => p.name).join(", ")}`),
    "",
    "*Músicas:*",
    ...(s.songs || []).map((it, i) => `${i + 1}. ${it.title}${it.artist ? " - " + it.artist : ""}${it.key ? ` (${it.key})` : ""}${it.bpm ? ` · ${it.bpm} BPM` : ""}`)
  ].filter((l, i, arr) => !(l === "" && arr[i - 1] === ""));
  const text = lines.join("\n");
  if (navigator.share) navigator.share({ title: s.title, text }).catch(() => {});
  else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

// ---------------------------------------------------------------------
// VIEW: Agenda da igreja (calendário de eventos)
// ---------------------------------------------------------------------
const eventTypeBadge = (t) => `<span class="${UI.chip} ${(EVENT_TYPES[t] || EVENT_TYPES.Outro).cls}">${esc(t || "Outro")}</span>`;

routes.agenda = {
  render(el) {
    el.innerHTML = `
      ${pageHeader("Agenda da igreja", "Cultos, eventos, ensaios e reuniões", can.createEvent() ? `<button data-action="new-event" class="${UI.primary}">${icon("plus", "h-4 w-4")} Novo evento</button>` : "")}
      <div class="grid gap-5 lg:grid-cols-5">
        <section class="${UI.card} p-3 sm:p-5 lg:col-span-3" data-cal></section>
        <section class="${UI.card} p-5 lg:col-span-2" data-daypanel></section>
      </div>
      <section class="${UI.card} mt-5 p-5" data-upcoming></section>`;
    this.refresh(el);
  },
  refresh(el) {
    const cal = $("[data-cal]", el);
    if (!cal) return this.render(el);
    if (!state.loaded.events || !state.loaded.schedules) { cal.innerHTML = loadingBlock(); return; }
    const f = state.filters.agenda;
    const today = todayISO();
    cal.innerHTML = calendarHTML(f.ym, (iso) => {
      const evs = eventsOn(iso);
      const sch = schedulesOn(iso);
      const sel = iso === f.selected;
      const isToday = iso === today;
      return `
        <button type="button" data-day="${iso}" class="flex min-h-[3.25rem] flex-col items-stretch rounded-xl border p-1 text-left transition sm:min-h-[5.5rem] sm:p-1.5
          ${sel ? "border-brand-500 bg-brand-50 dark:bg-brand-500/10" : "border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60"} ${iso < today ? "opacity-60" : ""}">
          <span class="mx-auto grid h-6 w-6 place-items-center rounded-full text-xs font-bold sm:mx-0 ${isToday ? "bg-brand-600 text-white" : "text-slate-700 dark:text-slate-200"}">${parseISO(iso).getDate()}</span>
          <span class="mt-1 flex flex-wrap justify-center gap-0.5 sm:hidden">
            ${evs.slice(0, 3).map((e) => `<span class="h-1.5 w-1.5 rounded-full ${(EVENT_TYPES[e.type] || EVENT_TYPES.Outro).dot}"></span>`).join("")}
            ${sch.length ? `<span class="h-1.5 w-1.5 rounded-full bg-slate-800 dark:bg-white"></span>` : ""}
          </span>
          <span class="mt-1 hidden space-y-0.5 sm:block">
            ${evs.slice(0, 2).map((e) => `<span class="block truncate rounded px-1 text-[10px] font-semibold ${(EVENT_TYPES[e.type] || EVENT_TYPES.Outro).cls}">${e.time ? esc(e.time) + " " : ""}${esc(e.title)}</span>`).join("")}
            ${evs.length > 2 ? `<span class="block px-1 text-[10px] text-slate-400">+${evs.length - 2}</span>` : ""}
            ${sch.length ? `<span class="block truncate rounded bg-slate-800 px-1 text-[10px] font-semibold text-white dark:bg-white dark:text-slate-900">🎵 ${sch.length} escala${sch.length > 1 ? "s" : ""}</span>` : ""}
          </span>
        </button>`;
    }) + `
      <div class="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
        ${Object.entries(EVENT_TYPES).map(([k, v]) => `<span class="inline-flex items-center gap-1"><span class="h-2 w-2 rounded-full ${v.dot}"></span>${k}</span>`).join("")}
        <span class="inline-flex items-center gap-1"><span class="h-2 w-2 rounded-full bg-slate-800 dark:bg-white"></span>Escala do louvor</span>
      </div>`;
    bindCalendarNav(cal, () => f.ym, (v) => { f.ym = v; }, () => this.refresh(el));
    $$("[data-day]", cal).forEach((b) => b.addEventListener("click", () => {
      f.selected = b.dataset.day;
      this.refresh(el);
      if (window.innerWidth < 1024) $("[data-day-panel]", el)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }));

    // Painel do dia selecionado
    const d = f.selected;
    const evs = eventsOn(d);
    const sch = schedulesOn(d);
    $("[data-daypanel]", el).innerHTML = `
      <div data-day-panel class="scroll-mt-20">
        <p class="text-xs font-bold uppercase tracking-wider text-slate-400">${d === today ? "Hoje" : "Dia selecionado"}</p>
        <h2 class="text-lg font-bold text-slate-900 dark:text-white">${esc(capitalize(fmtLong(d)))}</h2>
        <div class="mt-4 space-y-3">
          ${evs.map((e) => `
            <div class="rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
              <div class="flex items-start gap-2">
                <span class="mt-1 h-10 w-1 shrink-0 rounded-full ${(EVENT_TYPES[e.type] || EVENT_TYPES.Outro).dot}"></span>
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1.5"><p class="font-bold text-slate-900 dark:text-white">${esc(e.title)}</p>${eventTypeBadge(e.type)}</div>
                  <p class="mt-0.5 text-xs text-slate-500">${e.time ? `🕒 ${esc(e.time)}${e.endTime ? " – " + esc(e.endTime) : ""}` : "Dia todo"}${e.location ? ` · 📍 ${esc(e.location)}` : ""}</p>
                  ${e.description ? `<p class="roteiro mt-1.5 text-sm text-slate-600 dark:text-slate-300">${esc(e.description)}</p>` : ""}
                </div>
              </div>
              ${can.createSchedule() || can.editEvent(e) ? `<div class="mt-3 flex flex-wrap justify-end gap-2">
                ${can.createSchedule() ? `<button data-action="event-to-schedule" data-id="${e.id}" class="${UI.secondary} px-3 py-1.5 text-xs">${icon("plus", "h-4 w-4")} Criar escala</button>` : ""}
                ${can.editEvent(e) ? `<button data-action="edit-event" data-id="${e.id}" class="${UI.secondary} px-3 py-1.5 text-xs">${icon("edit", "h-4 w-4")} Editar</button>
                <button data-action="delete-event" data-id="${e.id}" class="${UI.danger} px-3 py-1.5 text-xs" title="Excluir">${icon("trash", "h-4 w-4")}</button>` : ""}
              </div>` : ""}
            </div>`).join("")}
          ${sch.map((x) => `
            <a href="#/escala/${x.id}" class="flex items-center gap-3 rounded-2xl bg-slate-50 p-3 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800">
              <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-800 text-white dark:bg-white dark:text-slate-900">🎵</span>
              <span class="min-w-0 flex-1"><span class="block truncate text-sm font-semibold">${esc(x.title)}</span><span class="block text-xs text-slate-500">Escala do louvor · ${esc(x.time || "")}${isMine(x) ? " · <b class='text-brand-600'>você está escalado</b>" : ""}</span></span>
              ${icon("chevron", "h-4 w-4 text-slate-400")}
            </a>`).join("")}
          ${!evs.length && !sch.length ? `<p class="rounded-2xl border-2 border-dashed border-slate-200 p-5 text-center text-sm text-slate-400 dark:border-slate-700">Nada agendado neste dia.</p>` : ""}
          ${can.createEvent() ? `<button data-action="new-event" data-date="${d}" class="${UI.secondary} w-full">${icon("plus", "h-4 w-4")} Adicionar evento neste dia</button>` : ""}
        </div>
      </div>`;

    // Próximos eventos
    const upcoming = state.events.filter((e) => e.date >= today).slice(0, 10);
    $("[data-upcoming]", el).innerHTML = `
      <h2 class="mb-3 text-lg font-bold text-slate-900 dark:text-white">Próximos eventos</h2>
      ${upcoming.length ? `<ul class="grid gap-2 md:grid-cols-2">${upcoming.map((e) => `
        <li><button data-action="agenda-goto" data-date="${e.date}" class="flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
          ${dateBlock(e.date)}
          <span class="min-w-0 flex-1"><span class="block truncate font-semibold">${esc(e.title)}</span><span class="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">${eventTypeBadge(e.type)}${e.time ? esc(e.time) : ""}${e.location ? " · " + esc(e.location) : ""}</span></span>
        </button></li>`).join("")}</ul>` : `<p class="text-sm text-slate-500">Nenhum evento futuro cadastrado.</p>`}`;
  }
};

function openEventForm(existing = null, date = null) {
  const e = existing || { title: "", type: "Culto", date: date || todayISO(), time: "19:00", endTime: "", location: "", description: "" };
  const m = openModal({
    title: existing ? "Editar evento" : "Novo evento",
    size: "md",
    body: `
      <form id="eventForm" class="grid gap-4 sm:grid-cols-2" novalidate>
        <div class="sm:col-span-2"><label class="${UI.label}">Título *</label><input name="title" list="titlesList2" required class="${UI.input}" value="${esc(e.title)}" placeholder="Ex: Culto de Domingo">
          <datalist id="titlesList2">${SCHEDULE_TITLES.map((t) => `<option value="${esc(t)}">`).join("")}</datalist></div>
        <div class="sm:col-span-2"><label class="${UI.label}">Tipo</label>
          ${carrosselHTML(Object.keys(EVENT_TYPES).map((t) => `
            <label class="shrink-0 cursor-pointer"><input type="radio" name="type" value="${t}" class="peer sr-only" ${e.type === t ? "checked" : ""}>
              <span class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition peer-checked:border-slate-900 peer-checked:bg-slate-900 peer-checked:text-white dark:border-slate-700 dark:text-slate-300 dark:peer-checked:border-white dark:peer-checked:bg-white dark:peer-checked:text-slate-900"><span class="h-2 w-2 rounded-full ${EVENT_TYPES[t].dot}"></span>${t}</span></label>`).join(""))}</div>
        <div class="sm:col-span-2"><label class="${UI.label}">Data *</label><input name="date" type="date" required class="${UI.input}" value="${esc(e.date)}"></div>
        <div><label class="${UI.label}">Início</label><input name="time" type="time" class="${UI.input}" value="${esc(e.time)}"></div>
        <div><label class="${UI.label}">Término</label><input name="endTime" type="time" class="${UI.input}" value="${esc(e.endTime || "")}"></div>
        <div class="sm:col-span-2"><label class="${UI.label}">Local</label><input name="location" class="${UI.input}" value="${esc(e.location || "")}" placeholder="Ex: Templo principal"></div>
        <div class="sm:col-span-2"><label class="${UI.label}">Descrição</label><textarea name="description" rows="3" class="${UI.input}" placeholder="Detalhes, preletor, observações…">${esc(e.description || "")}</textarea></div>
        ${existing ? "" : `<div class="sm:col-span-2"><label class="${UI.label}">Repetir</label>
          <select name="repeat" class="${UI.input}">
            <option value="0">Não repetir</option>
            <option value="4">Toda semana por 1 mês (4x)</option>
            <option value="13">Toda semana por 3 meses (13x)</option>
            <option value="26">Toda semana por 6 meses (26x)</option>
            <option value="52">Toda semana por 1 ano (52x)</option>
          </select></div>`}
      </form>`,
    footer: `<button class="${UI.secondary}" data-cancel>Cancelar</button><button class="${UI.primary}" data-save>${icon("check", "h-4 w-4")} Salvar</button>`
  });
  const form = $("#eventForm", m.el);
  initCarrossel(form);
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  $("[data-save]", m.el).addEventListener("click", async (ev) => {
    const data = {
      title: form.title.value.trim(),
      type: $("input[name=type]:checked", form)?.value || "Outro",
      date: form.date.value,
      time: form.time.value || "",
      endTime: form.endTime.value || "",
      location: form.location.value.trim(),
      description: form.description.value.trim(),
      updatedAt: serverTimestamp()
    };
    if (!data.title || !data.date) return toast("Informe o título e a data do evento.", "warning");
    if (data.endTime && data.time && data.endTime < data.time) return toast("O término deve ser depois do início.", "warning");
    try {
      await withBusy(ev.currentTarget, async () => {
        if (existing) {
          await updateDoc(igDoc("events", existing.id), data);
        } else {
          const times = Math.max(1, Number(form.repeat.value) || 1);
          const batch = writeBatch(db);
          const seriesId = times > 1 ? `s${Date.now()}` : null;
          for (let i = 0; i < times; i++) {
            batch.set(doc(igCol("events")), {
              ...data, date: addDays(data.date, i * 7), seriesId,
              createdBy: myId(), createdByName: state.profile.name, createdAt: serverTimestamp()
            });
          }
          await batch.commit();
        }
      });
      state.filters.agenda.selected = data.date;
      state.filters.agenda.ym = data.date.slice(0, 7);
      toast(existing ? "Evento atualizado!" : "Evento adicionado à agenda! 📅");
      m.close();
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}

/** Exclui um evento; se fizer parte de uma série semanal, oferece excluir os próximos também. */
function deleteEvent(e) {
  const future = e.seriesId ? state.events.filter((x) => x.seriesId === e.seriesId && x.date >= e.date) : [e];
  const m = openModal({
    title: "Excluir evento",
    size: "sm",
    body: `<p class="text-sm text-slate-600 dark:text-slate-300">Excluir <b>${esc(e.title)}</b> de ${fmtDate(e.date)}?${future.length > 1 ? `<br><br>Este evento se repete toda semana (${future.length} ocorrências a partir desta data).` : ""}</p>`,
    footer: `<button class="${UI.secondary}" data-cancel>Cancelar</button>
      ${future.length > 1 ? `<button class="${UI.danger}" data-all>Este e os próximos</button>` : ""}
      <button class="${UI.btn} bg-rose-600 text-white hover:bg-rose-700" data-one>${future.length > 1 ? "Somente este" : "Excluir"}</button>`
  });
  const run = async (list) => {
    try {
      const batch = writeBatch(db);
      list.forEach((x) => batch.delete(igDoc("events", x.id)));
      await batch.commit();
      toast(list.length > 1 ? `${list.length} eventos excluídos.` : "Evento excluído.");
      m.close();
    } catch (err) { toast(firebaseErrorMessage(err), "error"); }
  };
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  $("[data-one]", m.el).addEventListener("click", () => run([e]));
  $("[data-all]", m.el)?.addEventListener("click", () => run(future.filter((x) => can.editEvent(x))));
}

// ---------------------------------------------------------------------
// VIEW: Repertório
// ---------------------------------------------------------------------
routes.repertorio = {
  render(el) {
    const f = state.filters.repertorio;
    el.innerHTML = `
      ${pageHeader("Repertório", "Músicas, tons, BPM e cifras", can.createSong() ? `<button data-action="new-song" class="${UI.primary}">${icon("plus", "h-4 w-4")} Nova música</button>` : "")}
      <div class="mb-3 grid gap-2 sm:grid-cols-[1fr_auto]">
        <div class="relative">
          <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">${icon("search", "h-4 w-4")}</span>
          <input data-q type="search" value="${esc(f.q)}" placeholder="Buscar por nome ou cantor/banda…" class="${UI.input} pl-10">
        </div>
        <select data-key class="${UI.input} sm:w-40"><option value="">Todos os tons</option></select>
      </div>
      <div class="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible" data-tags></div>
      <div data-list></div>`;
    $("[data-q]", el).addEventListener("input", debounce((e) => { f.q = e.target.value; this.refresh(el); }, 150));
    $("[data-key]", el).addEventListener("change", (e) => { f.key = e.target.value; this.refresh(el); });
    this.refresh(el);
  },
  refresh(el) {
    const list = $("[data-list]", el);
    if (!list) return this.render(el);
    const f = state.filters.repertorio;
    // opções de tom e tags (dinâmicas)
    const keys = [...new Set(state.songs.map((s) => s.key).filter(Boolean))].sort();
    $("[data-key]", el).innerHTML = `<option value="">Todos os tons</option>` + keys.map((k) => `<option ${k === f.key ? "selected" : ""}>${esc(k)}</option>`).join("");
    const tags = [...new Set([...SONG_TAGS, ...state.songs.flatMap((s) => s.tags || [])])];
    $("[data-tags]", el).innerHTML = [`<button data-tag="" class="${UI.pill(!f.tag)}">Todas</button>`, ...tags.map((t) => `<button data-tag="${esc(t)}" class="${UI.pill(f.tag === t)}">${esc(t)}</button>`)].join("");
    $$("[data-tag]", el).forEach((b) => b.addEventListener("click", () => { f.tag = b.dataset.tag; this.refresh(el); }));

    if (!state.loaded.songs) { list.innerHTML = loadingBlock(); return; }
    const q = norm(f.q);
    const stats = computeSongStats(pastSchedules());
    const items = state.songs.filter((s) =>
      (!q || norm(`${s.title} ${s.artist}`).includes(q)) &&
      (!f.key || s.key === f.key) &&
      (!f.tag || (s.tags || []).includes(f.tag)));
    if (!items.length) {
      list.innerHTML = emptyState("🎵", state.songs.length ? "Nenhuma música encontrada" : "Repertório vazio",
        state.songs.length ? "Tente outro filtro." : "Cadastre as músicas que o louvor toca.",
        can.createSong() && !state.songs.length ? `<button data-action="new-song" class="${UI.primary}">${icon("plus", "h-4 w-4")} Cadastrar música</button>` : "");
      return;
    }
    list.innerHTML = `<p class="mb-3 text-xs font-medium text-slate-400">${items.length} música(s)</p>
      <div class="grid gap-3 md:grid-cols-2">${items.map((s) => {
        const st = stats.get(s.id);
        return `
        <div class="${UI.card} flex flex-col p-4">
          <div class="flex items-start gap-3">
            <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-100 to-brand-50 text-lg font-extrabold text-brand-700 dark:from-brand-500/20 dark:to-brand-500/5 dark:text-brand-300">${esc(s.key || "♪")}</span>
            <div class="min-w-0 flex-1">
              <h3 class="truncate font-bold text-slate-900 dark:text-white">${esc(s.title)}</h3>
              <p class="truncate text-sm text-slate-500 dark:text-slate-400">${esc(s.artist || "—")}</p>
            </div>
            ${can.editSong(s) || can.deleteSong() ? `<div class="flex shrink-0">
              ${can.editSong(s) ? `<button data-action="edit-song" data-id="${s.id}" class="${UI.iconBtn}" title="Editar">${icon("edit", "h-4 w-4")}</button>` : ""}
              ${can.deleteSong() ? `<button data-action="delete-song" data-id="${s.id}" class="${UI.iconBtn} hover:!text-rose-600" title="Excluir">${icon("trash", "h-4 w-4")}</button>` : ""}
            </div>` : ""}
          </div>
          <div class="mt-3 flex flex-wrap gap-1.5">${keyBadge(s.key)}${bpmBadge(s.bpm)}${(s.tags || []).map(tagBadge).join("")}</div>
          <div class="mt-auto flex items-center justify-between gap-2 pt-4">
            <p class="text-[11px] text-slate-400">${st ? `Tocada ${st.count}x · última em ${fmtDate(st.last)}` : "Ainda não tocada"}</p>
            <div class="flex flex-wrap justify-end gap-1.5">
              ${extraLinksHTML(s)}
              <a href="${esc(cifraUrlFor(s))}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 rounded-xl bg-orange-100 px-3 py-1.5 text-xs font-bold text-orange-700 hover:bg-orange-200 dark:bg-orange-500/15 dark:text-orange-300">Cifra ${icon("external", "h-3.5 w-3.5")}</a>
              ${s.bpm ? `<button data-action="metro" data-bpm="${esc(s.bpm)}" data-title="${esc(s.title)}" class="inline-flex items-center gap-1 rounded-xl bg-brand-100 px-3 py-1.5 text-xs font-bold text-brand-700 hover:bg-brand-200 dark:bg-brand-500/15 dark:text-brand-300">${icon("play", "h-3.5 w-3.5")} ${esc(s.bpm)}</button>` : ""}
            </div>
          </div>
        </div>`;
      }).join("")}</div>`;
  }
};

// opts.prefill: campos já preenchidos (ex.: o nome digitado na busca da escala)
// opts.onSaved(song): chamado com a música criada, para já usá-la na escala
function openSongForm(existing = null, opts = {}) {
  const s = { title: "", artist: "", key: "", bpm: "", cifraUrl: "", youtubeUrl: "", extraUrl: "", extraLabel: "", tags: [], ...(opts.prefill || {}), ...(existing || {}) };
  const tags = new Set(s.tags || []);
  const m = openModal({
    title: existing ? "Editar música" : "Nova música",
    size: "md",
    body: `
      ${opts.onSaved ? `<p class="mb-4 flex items-start gap-2 rounded-2xl bg-brand-50 px-3 py-2.5 text-xs text-brand-800 dark:bg-brand-500/10 dark:text-brand-200">${icon("music", "h-4 w-4 shrink-0")} <span>A música vai para o <b>repertório</b> e já entra na lista desta escala.</span></p>` : ""}
      <form id="songForm" class="grid gap-4 sm:grid-cols-2" novalidate>
        <div class="sm:col-span-2"><label class="${UI.label}">Nome da música *</label><input name="title" required class="${UI.input}" value="${esc(s.title)}" placeholder="Ex: Grande é o Senhor"></div>
        <div class="sm:col-span-2"><label class="${UI.label}">Cantor / Banda</label><input name="artist" class="${UI.input}" value="${esc(s.artist)}" placeholder="Ex: Bola de Neve Music"></div>
        <div><label class="${UI.label}">Tonalidade padrão</label><input name="key" list="songKeys" class="${UI.input}" value="${esc(s.key)}" placeholder="Ex: G, Em, C#m"><datalist id="songKeys">${MUSIC_KEYS.map((k) => `<option value="${k}">`).join("")}</datalist></div>
        <div><label class="${UI.label}">BPM padrão</label>
          <div class="flex gap-2"><input name="bpm" type="number" min="30" max="260" inputmode="numeric" class="${UI.input}" value="${esc(s.bpm)}" placeholder="Ex: 72">
          <button type="button" data-test-bpm class="${UI.secondary} px-3" title="Testar no metrônomo">${icon("play", "h-4 w-4")}</button></div></div>
        <div class="sm:col-span-2"><label class="${UI.label}">Link da cifra (CifraClub)</label>
          <div class="flex gap-2"><input name="cifraUrl" type="url" class="${UI.input}" value="${esc(s.cifraUrl)}" placeholder="https://www.cifraclub.com.br/...">
          <button type="button" data-search-cifra class="${UI.secondary} shrink-0 px-3" title="Buscar no CifraClub">${icon("search", "h-4 w-4")}</button></div></div>
        <div class="sm:col-span-2"><label class="${UI.label}">Link do YouTube</label>
          <div class="flex gap-2"><input name="youtubeUrl" type="url" class="${UI.input}" value="${esc(s.youtubeUrl)}" placeholder="https://www.youtube.com/watch?v=...">
          <button type="button" data-search-yt class="${UI.secondary} shrink-0 px-3" title="Buscar no YouTube">${icon("search", "h-4 w-4")}</button></div></div>
        <div class="sm:col-span-2"><label class="${UI.label}">Link adicional</label>
          <div class="grid gap-2 sm:grid-cols-[10rem_1fr]">
            <input name="extraLabel" maxlength="30" class="${UI.input}" value="${esc(s.extraLabel)}" placeholder="Nome (ex: Playback)">
            <input name="extraUrl" type="url" class="${UI.input}" value="${esc(s.extraUrl)}" placeholder="https://... (Spotify, Drive, partitura…)">
          </div></div>
        <div class="sm:col-span-2"><label class="${UI.label}">Classificações</label>
          ${carrosselHTML("", "data-tags")}
          <div class="mt-2 flex gap-2"><input data-newtag class="${UI.input}" placeholder="Outra classificação…"><button type="button" data-addtag class="${UI.secondary} px-3">${icon("plus", "h-4 w-4")}</button></div>
        </div>
      </form>`,
    footer: `<button class="${UI.secondary}" data-cancel>Cancelar</button><button class="${UI.primary}" data-save>${icon("check", "h-4 w-4")} ${opts.onSaved ? "Salvar e usar na escala" : "Salvar"}</button>`
  });
  const form = $("#songForm", m.el);
  // Abrindo com o nome já preenchido, o cursor vai para o próximo campo
  if (s.title && !existing) setTimeout(() => (window.matchMedia("(min-width: 640px)").matches ? form.artist : null)?.focus(), 60);
  const renderTags = () => {
    const all = [...new Set([...SONG_TAGS, ...tags])];
    $("[data-tags]", m.el).innerHTML = all.map((t) => `<button type="button" data-t="${esc(t)}" class="shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition ${tags.has(t) ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 text-slate-600 hover:border-brand-300 dark:border-slate-700 dark:text-slate-300"}">${tags.has(t) ? "✓ " : ""}${esc(t)}</button>`).join("");
    $$("[data-t]", m.el).forEach((b) => b.addEventListener("click", () => { tags.has(b.dataset.t) ? tags.delete(b.dataset.t) : tags.add(b.dataset.t); renderTags(); }));
  };
  renderTags();
  initCarrossel(m.el);
  const addTag = () => {
    const v = $("[data-newtag]", m.el).value.trim();
    if (!v) return;
    tags.add(capitalize(v)); $("[data-newtag]", m.el).value = ""; renderTags();
    // Mostra a classificação nova (fica no fim da lista)
    $(`[data-t="${CSS.escape(capitalize(v))}"]`, m.el)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  $("[data-addtag]", m.el).addEventListener("click", addTag);
  $("[data-newtag]", m.el).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } });
  $("[data-search-cifra]", m.el).addEventListener("click", () => window.open(cifraUrlFor({ title: form.title.value, artist: form.artist.value }), "_blank", "noopener"));
  $("[data-search-yt]", m.el).addEventListener("click", () => window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(`${form.title.value} ${form.artist.value}`.trim())}`, "_blank", "noopener"));
  $("[data-test-bpm]", m.el).addEventListener("click", () => { const b = Number(form.bpm.value); if (b) metroPanel.open({ bpm: b, title: form.title.value || "Teste" }); else toast("Informe o BPM primeiro.", "warning"); });
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  $("[data-save]", m.el).addEventListener("click", async (e) => {
    const title = form.title.value.trim();
    if (!title) return toast("Informe o nome da música.", "warning");
    if (!existing) {
      const twin = state.songs.find((x) => norm(x.title) === norm(title) && norm(x.artist || "") === norm(form.artist.value));
      if (twin && !(await confirmDialog(`Já existe <b>${esc(twin.title)}</b>${twin.artist ? ` (${esc(twin.artist)})` : ""} no repertório. Cadastrar outra mesmo assim?`, { title: "Música repetida", confirmText: "Cadastrar mesmo assim" }))) return;
    }
    const cifraUrl = form.cifraUrl.value.trim();
    const youtubeUrl = form.youtubeUrl.value.trim();
    const extraUrl = form.extraUrl.value.trim();
    const badUrl = (u) => u && !/^https?:\/\//i.test(u);
    if (badUrl(cifraUrl)) return toast("O link da cifra deve começar com http(s)://", "warning");
    if (badUrl(youtubeUrl)) return toast("O link do YouTube deve começar com http(s)://", "warning");
    if (badUrl(extraUrl)) return toast("O link adicional deve começar com http(s)://", "warning");
    const data = {
      title, artist: form.artist.value.trim(), key: form.key.value.trim(),
      bpm: form.bpm.value ? Math.min(260, Math.max(30, Number(form.bpm.value))) : null,
      cifraUrl, youtubeUrl, extraUrl, extraLabel: extraUrl ? form.extraLabel.value.trim() : "",
      tags: [...tags], updatedAt: serverTimestamp()
    };
    try {
      let newId = null;
      await withBusy(e.currentTarget, async () => {
        if (existing) await updateDoc(igDoc("songs", existing.id), data);
        else newId = (await addDoc(igCol("songs"), { ...data, createdBy: myId(), createdByName: state.profile.name, createdAt: serverTimestamp() })).id;
      });
      toast(existing ? "Música atualizada!" : opts.onSaved ? "Música cadastrada e adicionada à escala! 🎶" : "Música adicionada ao repertório! 🎶");
      m.close();
      if (newId) opts.onSaved?.({ id: newId, ...data });
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}

// ---------------------------------------------------------------------
// VIEW: Membros
// ---------------------------------------------------------------------
routes.membros = {
  render(el) {
    const f = state.filters.membros;
    if (f.min && !minsVisiveis().some((m) => m.id === f.min)) { f.min = ""; f.fn = ""; }
    el.innerHTML = `
      ${pageHeader("Membros", `Equipe · ${esc(igrejaNome())}`, can.manageMembers() ? `<button data-action="new-member" class="${UI.primary}">${icon("plus", "h-4 w-4")} Novo membro</button>` : "")}
      ${inviteCardHTML()}
      <div class="relative mb-3">
        <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">${icon("search", "h-4 w-4")}</span>
        <input data-q type="search" value="${esc(f.q)}" placeholder="Buscar membro…" class="${UI.input} pl-10">
      </div>
      <div class="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        <button data-min="" class="${UI.pill(!f.min)}">Todos</button>
        ${minsVisiveis().map((m) => `<button data-min="${esc(m.id)}" class="${UI.pill(f.min === m.id)}">${esc(m.emoji || "⛪")} ${esc(m.nome)}</button>`).join("")}
      </div>
      ${f.min === LOUVOR_ID ? `<div class="no-scrollbar -mt-3 mb-5 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        <button data-fn="" class="${UI.pill(!f.fn)} !py-1 text-xs">Todas as funções</button>
        ${louvorFns().map((fn) => `<button data-fn="${esc(fn)}" class="${UI.pill(f.fn === fn)} !py-1 text-xs">${FUNCTION_STYLE[fn]?.icon || "🎵"} ${esc(fn)}</button>`).join("")}
      </div>` : ""}
      ${verWhatsMembros() ? `<div class="no-scrollbar -mt-3 mb-5 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        <button data-wa="sim" class="${UI.pill(f.wa === "sim")} !py-1 text-xs">💬 Com WhatsApp</button>
        <button data-wa="nao" class="${UI.pill(f.wa === "nao")} !py-1 text-xs">Sem WhatsApp</button>
      </div>` : ""}
      <div data-list></div>`;
    $$("[data-wa]", el).forEach((b) => b.addEventListener("click", () => { f.wa = f.wa === b.dataset.wa ? "" : b.dataset.wa; this.render(el); }));
    $("[data-q]", el).addEventListener("input", debounce((e) => { f.q = e.target.value; this.refresh(el); }, 150));
    $$("[data-fn]", el).forEach((b) => b.addEventListener("click", () => { f.fn = b.dataset.fn; this.render(el); }));
    $$("[data-min]", el).forEach((b) => b.addEventListener("click", () => { f.min = b.dataset.min; f.fn = ""; this.render(el); }));
    this.refresh(el);
  },
  refresh(el) {
    const list = $("[data-list]", el);
    if (!list) return this.render(el);
    if (!state.loaded.users) { list.innerHTML = loadingBlock(); return; }
    const f = state.filters.membros;
    const q = norm(f.q);
    const today = todayISO();
    let items = state.users.filter((u) =>
      (isAdmin() || u.active !== false) && isApproved(u) && membroVisivel(u) &&
      (!q || norm(`${u.name} ${u.email} ${u.phone}`).includes(q)) &&
      (!f.min || participa(f.min, u) || lideraMin(f.min, u)) &&
      (!f.fn || f.min !== LOUVOR_ID || (u.functions || []).includes(f.fn)));
    const verWa = verWhatsMembros();
    const baseWa = verWa ? items.filter((u) => u.active !== false) : [];
    const nWa = baseWa.filter((u) => u.whatsLembretes === true).length;
    if (verWa && f.wa) items = items.filter((u) => (u.whatsLembretes === true) === (f.wa === "sim"));
    const invites = isAdmin() ? state.invites.filter((i) => !q || norm(`${i.name} ${i.email}`).includes(q)) : [];
    const pend = isAdmin() ? pendingUsers().filter((u) => !q || norm(`${u.name} ${u.email}`).includes(q))
      .sort((a, b) => (userStatus(a) === "pending" ? 0 : 1) - (userStatus(b) === "pending" ? 0 : 1) || byName(a, b)) : [];
    const pendingHTML = pend.length ? `
      <div class="mb-5 rounded-2xl border-2 border-brand-200 bg-brand-50 p-4 dark:border-brand-500/30 dark:bg-brand-500/10" data-pending>
        ${(() => { const n = pend.filter((u) => userStatus(u) === "pending").length;
          return `<p class="text-sm font-bold text-brand-800 dark:text-brand-200">${n ? `🛡️ Novos cadastros aguardando aprovação (${n})` : "🚫 Cadastros recusados"}</p>`; })()}
        <p class="mt-0.5 text-xs text-brand-700/80 dark:text-brand-200/80">Só quem for aprovado consegue ver escalas, membros e repertório.</p>
        <ul class="mt-3 space-y-2">${pend.map((u) => {
          const rej = userStatus(u) === "rejected";
          return `
          <li class="flex flex-wrap items-center gap-3 rounded-xl bg-white/90 p-3 dark:bg-slate-900/70 ${rej ? "opacity-70" : ""}">
            ${avatar(u, "h-10 w-10 text-xs")}
            <div class="min-w-0 flex-1">
              <p class="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">${esc(u.name)}${rej ? `<span class="${UI.chip} bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">Recusado</span>` : ""}</p>
              <p class="truncate text-xs text-slate-500">${ehEmailOculto(u.email) ? "E-mail oculto (Apple)" : esc(u.email || "")}${u.phone ? ` · ${esc(u.phone)}` : ""}${u.birthday ? ` · 🎂 ${esc(fmtDate(u.birthday, { day: "2-digit", month: "2-digit" }))}` : ""}</p>
              <div class="mt-1 flex flex-wrap gap-1">${membroMinHTML(u)}</div>
            </div>
            <div class="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
              <select data-approve-role="${u.id}" class="${UI.input} !w-auto !py-1.5 text-xs" title="Perfil de acesso">
                ${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${k === (u.role || "user") ? "selected" : ""}>${r.label}</option>`).join("")}
              </select>
              <button data-action="approve-member" data-id="${u.id}" class="${UI.btn} bg-emerald-600 px-3 py-1.5 text-xs text-white hover:bg-emerald-700">${icon("check", "h-4 w-4")} Aprovar</button>
              ${rej
                ? `<button data-action="delete-member" data-id="${u.id}" class="${UI.danger} px-3 py-1.5 text-xs" title="Excluir">${icon("trash", "h-4 w-4")}</button>`
                : `<button data-action="reject-member" data-id="${u.id}" class="${UI.secondary} px-3 py-1.5 text-xs">Recusar</button>`}
            </div>
          </li>`;
        }).join("")}</ul>
      </div>` : "";
    const invitesHTML = invites.length ? `
      <div class="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
        <p class="text-sm font-bold text-amber-800 dark:text-amber-300">⏳ Aguardando primeiro acesso (${invites.length})</p>
        <p class="mt-0.5 text-xs text-amber-700/80 dark:text-amber-300/80">E-mails que já tinham conta no Escala Sim. O cadastro é ativado quando a pessoa entrar.</p>
        <ul class="mt-3 space-y-2">${invites.map((i) => `
          <li class="flex items-center gap-3 rounded-xl bg-white/80 p-2.5 dark:bg-slate-900/60">
            ${avatar({ id: i.email, name: i.name }, "h-9 w-9 text-xs")}
            <span class="min-w-0 flex-1"><span class="block truncate text-sm font-semibold text-slate-900 dark:text-white">${esc(i.name)}</span><span class="block truncate text-xs text-slate-500">${esc(i.email)}</span></span>
            <button data-action="resend-invite" data-email="${esc(i.email)}" class="${UI.secondary} px-3 py-1.5 text-xs" title="Reenviar link de senha">Reenviar link</button>
            <button data-action="cancel-invite" data-email="${esc(i.email)}" class="${UI.iconBtn} hover:!text-rose-600" title="Cancelar">${icon("x", "h-4 w-4")}</button>
          </li>`).join("")}</ul>
      </div>` : "";
    if (!items.length) { list.innerHTML = pendingHTML + invitesHTML + emptyState("👥", "Nenhum membro encontrado"); return; }
    list.innerHTML = `${pendingHTML}${invitesHTML}<p class="mb-3 text-xs font-medium text-slate-400">${items.length} membro(s)${verWa ? ` · <span class="font-semibold text-emerald-600 dark:text-emerald-400">💬 ${nWa} de ${baseWa.length} ativaram o lembrete no WhatsApp</span>` : ""}</p>
      <div class="grid gap-3 md:grid-cols-2">${items.map((u) => {
        const wa = waLink(u.phone);
        const un = unavailabilityFor(u.id, today);
        return `
        <div class="${UI.card} p-4 ${u.active === false ? "opacity-60" : ""}">
          <div class="flex items-start gap-3">
            ${avatar(u, "h-12 w-12 text-sm")}
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <h3 class="truncate font-bold text-slate-900 dark:text-white">${esc(u.name)}</h3>
                ${roleBadge(u.role)}
                ${u.active === false ? `<span class="${UI.chip} bg-slate-200 text-slate-600">Desativado</span>` : ""}
              </div>
              <p class="truncate text-xs text-slate-500">${esc(u.email || "")}</p>
              <div class="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500">
                ${u.phone ? `<span>📱 ${esc(formatPhone(u.phone))}</span>` : ""}
                ${u.birthday ? `<span>🎂 ${esc(fmtDate(u.birthday, { day: "2-digit", month: "2-digit" }))}</span>` : ""}
                ${un ? `<span class="font-semibold text-rose-600">⚠ Indisponível hoje</span>` : ""}
                ${whatsLiberado() && (verWa || u.id === myId()) ? (u.whatsLembretes === true ? `<span class="font-semibold text-emerald-600 dark:text-emerald-400">💬 WhatsApp</span>` : `<span class="text-slate-400">sem lembrete no WhatsApp</span>`) : ""}
              </div>
            </div>
          </div>
          <div class="mt-3 flex flex-wrap gap-1.5">${membroMinHTML(u)}</div>
          <div class="mt-3 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            ${wa ? `<a href="${wa}" target="_blank" rel="noopener" class="${UI.btn} bg-emerald-50 px-3 py-1.5 text-xs text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300">${icon("phone", "h-4 w-4")} WhatsApp</a>` : ""}
            ${can.manageMembers() ? `
              <button data-action="edit-member" data-id="${u.id}" class="${UI.secondary} px-3 py-1.5 text-xs">${icon("edit", "h-4 w-4")} Editar</button>
              ${u.id !== myId() ? `<button data-action="toggle-member" data-id="${u.id}" class="${UI.secondary} px-3 py-1.5 text-xs">${u.active === false ? "Reativar" : "Desativar"}</button>
              <button data-action="delete-member" data-id="${u.id}" class="${UI.danger} px-3 py-1.5 text-xs" title="Excluir">${icon("trash", "h-4 w-4")}</button>` : ""}` : ""}
          </div>
        </div>`;
      }).join("")}</div>`;
  }
};

// Ministérios da pessoa em etiquetas curtas (card de aniversariantes do Início)
function minTagsCurtas(u) {
  const curto = (n) => { const t = String(n || "").trim(); return t.length > 12 ? t.slice(0, 11) + "." : t; };
  return [...new Set([...meusMin(u), ...(u.lidera || [])])].map((id) => {
    const m = minById(id) || (id === LOUVOR_ID ? MIN_LOUVOR : null);
    if (!m || m.ativo === false) return "";
    return `<span class="rounded-full bg-slate-100 px-1.5 py-px text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300" title="${esc(m.nome)}">${esc(m.emoji || "⛪")} ${esc(curto(m.nome))}</span>`;
  }).join("");
}

// Quem ativou o lembrete no WhatsApp: só administradores veem de todos
function verWhatsMembros() { return whatsLiberado() && isAdmin(); }

// Ministérios da pessoa (e as funções no Louvor) nos cartões de Membros
function membroMinHTML(u) {
  const ids = [...new Set([...meusMin(u), ...(u.lidera || [])])];
  const chips = ids.map((id) => {
    const m = minById(id) || (id === LOUVOR_ID ? MIN_LOUVOR : null);
    if (!m || m.ativo === false) return "";
    const lider = lideraMin(id, u);
    const base = `<span class="${UI.chip} bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">${esc(m.emoji || "⛪")} ${esc(m.nome)}${lider ? " · líder" : ""}</span>`;
    return id === LOUVOR_ID ? base + (u.functions || []).map(fnBadge).join("") : base;
  }).join("");
  return chips || `<span class="text-xs text-slate-400">Sem ministério definido</span>`;
}

// Chips de seleção múltipla das funções no ministério
function functionChipsHTML(selected = []) {
  const fns = new Set(selected);
  return `<div class="flex flex-wrap gap-2">${louvorFns().map((fn) => `
    <label class="cursor-pointer"><input type="checkbox" name="functions" value="${esc(fn)}" class="peer sr-only" ${fns.has(fn) ? "checked" : ""}>
      <span class="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:text-white dark:border-slate-700 dark:text-slate-300">${FUNCTION_STYLE[fn]?.icon || "🎵"} ${esc(fn)}</span></label>`).join("")}
  </div>`;
}

/**
 * Valida aniversário e funções. Retorna a mensagem de erro ou null.
 * requireAll: true no cadastro de novos usuários (campos obrigatórios).
 */
function validateMemberData({ birthday, functions, ministerios }, requireAll = false) {
  if (requireAll && !birthday) return "Informe a data de aniversário.";
  if (birthday && !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return "Data de aniversário inválida.";
  if (birthday && birthday > todayISO()) return "A data de aniversário não pode ser maior que a data atual.";
  if (Array.isArray(ministerios)) {
    if (!ministerios.length) return "Selecione ao menos um ministério.";
    if (requireAll && ministerios.includes(LOUVOR_ID) && !(functions || []).length) return "Selecione ao menos uma função no louvor.";
  } else if (requireAll && !(functions || []).length) return "Selecione ao menos uma função no ministério.";
  return null;
}

/**
 * Formulário de membro.
 * mode: "new" (admin cria conta) | "admin" (admin edita) | "self" (perfil próprio)
 */
function memberFormHTML(u, mode) {
  return `
    <form id="memberForm" class="grid gap-4 sm:grid-cols-2" novalidate>
      <div class="sm:col-span-2"><label class="${UI.label}">Nome completo *</label><input name="name" required class="${UI.input}" value="${esc(u.name || "")}"></div>
      <div><label class="${UI.label}">Telefone (WhatsApp)</label><input name="phone" type="tel" inputmode="numeric" class="${UI.input}" value="${esc(formatPhone(u.phone))}" placeholder="(15) 99999-9999"></div>
      <div><label class="${UI.label}">Data de aniversário${mode === "new" ? " *" : ""}</label><input name="birthday" type="date" max="${todayISO()}" ${mode === "new" ? "required" : ""} class="${UI.input}" value="${esc(u.birthday || "")}"></div>
      <div class="${mode === "new" ? "" : "sm:col-span-2"}"><label class="${UI.label}">E-mail ${mode === "new" ? "*" : "(login)"}</label>
        <input name="email" type="email" class="${UI.input} ${mode === "new" ? "" : "bg-slate-50 text-slate-500 dark:bg-slate-800/50"}" value="${esc(u.email || "")}" ${mode === "new" ? "required" : "readonly"}></div>
      ${mode === "new" ? `<div><label class="${UI.label}">Senha inicial *</label><input name="password" type="text" minlength="6" class="${UI.input}" placeholder="mín. 6 caracteres"></div>` : ""}
      ${mode !== "self" ? `
        <div class="sm:col-span-2"><label class="${UI.label}">Perfil de acesso</label>
          <div class="grid grid-cols-3 gap-2">${Object.entries(ROLES).map(([k, r]) => `
            <label class="cursor-pointer"><input type="radio" name="role" value="${k}" class="peer sr-only" ${(u.role || "user") === k ? "checked" : ""} ${u.id === myId() ? "disabled" : ""}>
              <span class="block rounded-xl border border-slate-200 px-3 py-2.5 text-center text-sm font-semibold text-slate-600 transition peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:text-white peer-disabled:opacity-60 dark:border-slate-700 dark:text-slate-300">${r.label}</span></label>`).join("")}
          </div>
          ${u.id === myId() ? `<p class="mt-1 text-xs text-slate-400">Você não pode alterar o seu próprio perfil de acesso.</p>` : `<p class="mt-1 text-xs text-slate-400"><b>Admin:</b> acesso total · <b>Ministro:</b> cria escalas e músicas · <b>User:</b> visualiza e edita músicas/comentários.</p>`}
        </div>` : ""}
      <div class="sm:col-span-2"><label class="${UI.label}">Ministérios${mode === "new" ? " *" : ""}</label>
        ${minChipsHTML(ministerios(), mode === "new" ? [] : meusMin(u))}
      </div>
      <div data-louvor-fns class="sm:col-span-2 ${mode !== "new" && meusMin(u).includes(LOUVOR_ID) ? "" : "hidden"}"><label class="${UI.label}">Funções no louvor${mode === "new" ? " * <span class='normal-case font-normal'>(selecione ao menos uma)</span>" : ""}</label>
        ${functionChipsHTML(u.functions)}
      </div>
      ${mode !== "self" && isAdmin() ? `
        <div class="sm:col-span-2"><label class="${UI.label}">Líder de <span class="normal-case font-normal">(monta a escala desses ministérios)</span></label>
          ${minChipsHTML(ministerios(), u.lidera || [], "lidera")}
        </div>` : ""}
    </form>`;
}

function readMemberForm(form) {
  return {
    name: form.name.value.trim(),
    phone: form.phone.value.trim(),
    birthday: form.birthday.value || "",
    functions: $$("input[name=functions]:checked", form).map((i) => i.value),
    ...(form.querySelector("input[name=ministerios]") ? { ministerios: $$("input[name=ministerios]:checked", form).map((i) => i.value) } : {}),
    ...(form.querySelector("input[name=lidera]") ? { lidera: $$("input[name=lidera]:checked", form).map((i) => i.value) } : {})
  };
}

/** Cria a conta no Firebase Auth usando uma instância secundária,
 *  para que o Admin continue logado na instância principal. */
async function createAuthAccount(email, password) {
  const secondary = initializeApp(firebaseConfig, `secondary-${Date.now()}`);
  try {
    const secAuth = getAuth(secondary);
    const cred = await createUserWithEmailAndPassword(secAuth, email, password);
    await signOut(secAuth);
    return cred.user.uid;
  } finally {
    await deleteApp(secondary).catch(() => {});
  }
}

function openMemberForm(existing = null) {
  const mode = existing ? "admin" : "new";
  const u = existing || { role: "user", functions: [] };
  const m = openModal({
    title: existing ? "Editar membro" : "Novo membro",
    size: "lg",
    body: memberFormHTML(u, mode) + (mode === "new" ? `<p class="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">A conta será criada com a senha inicial informada. Oriente o membro a trocá-la em "Esqueci minha senha".</p>` : ""),
    footer: `<button class="${UI.secondary}" data-cancel>Cancelar</button><button class="${UI.primary}" data-save>${icon("check", "h-4 w-4")} Salvar</button>`
  });
  const form = $("#memberForm", m.el);
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  $("[data-save]", m.el).addEventListener("click", async (e) => {
    const data = readMemberForm(form);
    if (!data.name) return toast("Informe o nome.", "warning");
    // Quem lidera um ministério também participa dele
    if (data.lidera && data.ministerios) data.ministerios = [...new Set([...data.ministerios, ...data.lidera])];
    const invalid = validateMemberData(data, !existing);
    if (invalid) return toast(invalid, "warning");
    const roleInput = $("input[name=role]:checked", form);
    const role = roleInput && !roleInput.disabled ? roleInput.value : (u.role || "user");
    let reinvited = null;
    try {
      await withBusy(e.currentTarget, async () => {
        if (existing) {
          await updateDoc(igDoc("membros", existing.id), { ...data, role, updatedAt: serverTimestamp() });
        } else {
          const email = form.email.value.trim().toLowerCase();
          const password = form.password.value;
          if (!email || password.length < 6) throw Object.assign(new Error("Informe e-mail e senha inicial (mín. 6 caracteres)."), { code: "custom" });
          if (state.users.some((x) => (x.email || "").toLowerCase() === email)) {
            throw Object.assign(new Error("Já existe um membro com este e-mail."), { code: "custom" });
          }
          try {
            const uid = await createAuthAccount(email, password);
            const batch = writeBatch(db);
            batch.set(igDoc("membros", uid), { ...data, email, role, active: true, status: "approved", createdAt: serverTimestamp(), createdBy: myId() });
            batch.set(doc(db, "contas", uid, "igrejas", state.igrejaId), { nome: igrejaNome(), cidade: state.igreja?.cidade || "", entrouEm: serverTimestamp() });
            await batch.commit();
          } catch (err) {
            if (err?.code !== "auth/email-already-in-use") throw err;
            // O e-mail já tem conta no Escala Sim (outra igreja ou cadastro
            // antigo). O cadastro fica pré-aprovado (convite) e é ativado
            // quando a pessoa entrar com a conta que já tem.
            await setDoc(doc(db, "convites", `${state.igrejaId}_${email}`), { ...data, email, role, igrejaId: state.igrejaId, igrejaNome: igrejaNome(), createdAt: serverTimestamp(), createdBy: myId(), createdByName: state.profile.name });
            reinvited = { email };
          }
        }
      });
      m.close();
      if (reinvited) {
        await confirmDialog(`O e-mail <b>${esc(reinvited.email)}</b> já tem uma conta no Escala Sim (de outra igreja ou de um cadastro anterior), por isso a senha inicial não foi aplicada.<br><br>
            Peça para a pessoa <b>entrar com a senha que já usa</b> (ou usar "Esqueci minha senha"). Assim que ela entrar, o cadastro em ${esc(igrejaNome())} é ativado com os dados que você informou.`,
          { title: "Convite enviado", confirmText: "Entendi", hideCancel: true });
      } else toast(existing ? "Membro atualizado!" : "Membro cadastrado! 🙌");
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}

// ---------------------------------------------------------------------
// VIEW: Indisponibilidade
// ---------------------------------------------------------------------
/**
 * Períodos da lista de indisponibilidades, sempre a partir do mês atual:
 * Mês atual · Trimestre (este mês + 2) · Anual (este mês + 11).
 * Assim um bloqueio no ano seguinte (ex.: maio) aparece no "Anual".
 */
function periodRange(period) {
  const ym = todayISO().slice(0, 7);
  const months = period === "quarter" ? 3 : period === "year" ? 12 : 1;
  const endYm = shiftMonth(ym, months - 1);
  const start = `${ym}-01`;
  const end = lastDayOfMonth(endYm);
  const lbl = (x) => `${capitalize(fmtMonthShort(`${x}-01`))}/${x.slice(2, 4)}`;
  return { start, end, label: months === 1 ? capitalize(fmtDate(start, { month: "long", year: "numeric" })) : `${lbl(ym)} a ${lbl(endYm)}` };
}

/** Bloqueia/libera um dia para o membro (sem motivo). Ranges antigos são divididos. */
/**
 * Junta indisponibilidades em dias seguidos (ou sobrepostos) num único
 * período, para exibir "14/12–18/12" em vez de um chip por dia.
 * Cada período guarda os ids dos documentos que o formam.
 */
function mergeUnavail(items) {
  const out = [];
  for (const u of [...items].sort((a, b) => a.start.localeCompare(b.start))) {
    const end = u.end || u.start;
    const last = out[out.length - 1];
    if (last && u.start <= addDays(last.end, 1)) {
      if (end > last.end) last.end = end;
      last.ids.push(u.id);
    } else out.push({ userId: u.userId, start: u.start, end, ids: [u.id] });
  }
  return out;
}
const ddmm = (iso) => fmtDate(iso, { day: "2-digit", month: "2-digit" });
const rangeLabel = (r, weekdayOnSingle = false) => r.end !== r.start
  ? `${ddmm(r.start)}–${ddmm(r.end)}`
  : weekdayOnSingle ? capitalize(fmtDate(r.start, { weekday: "short", day: "2-digit", month: "2-digit" })) : ddmm(r.start);

async function toggleBlock(uid, date) {
  const key = uid + date;
  if (state.pendingBlocks.has(key)) return;
  const user = userById(uid);
  const existing = unavailabilityFor(uid, date);
  state.pendingBlocks.add(key);
  try {
    if (existing) {
      const end = existing.end || existing.start;
      if (existing.start === end) {
        await deleteDoc(igDoc("unavailability", existing.id));
      } else {
        const batch = writeBatch(db);
        const base = { userId: existing.userId, userName: existing.userName || user?.name || "", createdBy: myId(), createdAt: serverTimestamp() };
        batch.delete(igDoc("unavailability", existing.id));
        if (existing.start < date) batch.set(doc(igCol("unavailability")), { ...base, start: existing.start, end: addDays(date, -1) });
        if (end > date) batch.set(doc(igCol("unavailability")), { ...base, start: addDays(date, 1), end });
        await batch.commit();
      }
      toast(`${fmtDate(date)} liberado.`, "info", 1800);
    } else {
      const scheduled = state.schedules.filter((x) => x.date === date && (x.participantIds || []).includes(uid));
      if (scheduled.length) {
        const who = uid === myId() ? "Você já está escalado(a)" : `${esc(firstName(user?.name))} já está escalado(a)`;
        const ok = await confirmDialog(`${who} em <b>${scheduled.map((x) => esc(x.title)).join(", ")}</b> no dia ${fmtDate(date)}.<br><br>Ao bloquear, os <b>ministros e administradores</b> verão um aviso de conflito para ajustar a escala.`,
          { title: "Conflito com escala", confirmText: "Bloquear mesmo assim", danger: true });
        if (!ok) return;
      }
      await addDoc(igCol("unavailability"), {
        userId: uid, userName: user?.name || "", start: date, end: date, createdBy: myId(), createdAt: serverTimestamp()
      });
      toast(scheduled.length ? "Data bloqueada. A liderança foi avisada do conflito." : `${fmtDate(date)} bloqueado.`, scheduled.length ? "warning" : "success", scheduled.length ? 4500 : 1800);
    }
  } catch (err) {
    console.error(err); toast(firebaseErrorMessage(err), "error");
  } finally {
    state.pendingBlocks.delete(key);
  }
}

routes.indisponibilidade = {
  render(el) {
    const f = state.filters.indisp;
    if (!f.target || !isAdmin()) f.target = myId();
    el.innerHTML = `
      ${pageHeader("Datas indisponíveis", "Toque nas datas do calendário para bloquear ou liberar")}
      <div class="grid gap-5 lg:grid-cols-5">
        <section class="${UI.card} p-3 sm:p-5 lg:col-span-3">
          ${isAdmin() ? `<div class="mb-4"><label class="${UI.label}">Bloqueando datas de</label><select data-target class="${UI.input}"></select></div>` : ""}
          <div data-cal></div>
        </section>
        <section class="${UI.card} p-5 lg:col-span-2">
          <h2 class="mb-3 text-lg font-bold text-slate-900 dark:text-white">Indisponibilidades da equipe</h2>
          <div class="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-sm dark:bg-slate-800" data-period></div>
          <div class="relative mb-4">
            <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">${icon("search", "h-4 w-4")}</span>
            <input data-q type="search" value="${esc(f.q)}" placeholder="Filtrar por membro…" class="${UI.input} pl-10">
          </div>
          <div data-team></div>
        </section>
      </div>`;
    $("[data-q]", el).addEventListener("input", debounce((e) => { f.q = e.target.value; this.refresh(el); }, 150));
    $("[data-target]", el)?.addEventListener("change", (e) => { f.target = e.target.value; this.refresh(el); });
    this.refresh(el);
  },
  refresh(el) {
    const calEl = $("[data-cal]", el);
    if (!calEl) return this.render(el);
    if (!state.loaded.unavail || !state.loaded.users || !state.loaded.schedules) { calEl.innerHTML = loadingBlock(); return; }
    const f = state.filters.indisp;
    const today = todayISO();
    const target = f.target || myId();
    const targetUser = userById(target);

    const sel = $("[data-target]", el);
    if (sel) sel.innerHTML = activeUsers().map((u) => `<option value="${u.id}" ${u.id === target ? "selected" : ""}>${esc(u.name)}${u.id === myId() ? " (você)" : ""}</option>`).join("");

    // ---- Calendário de bloqueio ----
    calEl.innerHTML = calendarHTML(f.ym, (iso) => {
      const past = iso < today;
      const un = unavailabilityFor(target, iso);
      const scheduled = state.schedules.some((x) => x.date === iso && (x.participantIds || []).includes(target));
      const pending = state.pendingBlocks.has(target + iso);
      const cls = un
        ? (scheduled ? "bg-rose-600 text-white ring-2 ring-rose-300" : "bg-rose-500 text-white")
        : past ? "text-slate-300 dark:text-slate-600" : "text-slate-700 hover:bg-rose-50 dark:text-slate-200 dark:hover:bg-rose-500/10";
      return `
        <button type="button" data-block="${iso}" ${past ? "disabled" : ""} title="${un ? "Indisponível — toque para liberar" : past ? "" : "Toque para bloquear"}"
          class="relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm font-bold transition active:scale-95 sm:aspect-auto sm:h-14 ${cls} ${past ? "cursor-not-allowed" : ""} ${iso === today && !un ? "ring-2 ring-brand-500" : ""} ${pending ? "animate-pulse" : ""}">
          <span>${parseISO(iso).getDate()}</span>
          ${un ? `<span class="text-[9px] font-semibold leading-none opacity-90">${scheduled ? "⚠ escala" : "bloq."}</span>` : ""}
          ${scheduled && !un ? `<span class="absolute bottom-1.5 h-1.5 w-1.5 rounded-full bg-brand-500"></span>` : ""}
        </button>`;
    }) + `
      <div class="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
        <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded bg-rose-500"></span>Indisponível</span>
        <span class="inline-flex items-center gap-1.5"><span class="h-1.5 w-1.5 rounded-full bg-brand-500"></span>Escalado(a)</span>
        <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded ring-2 ring-brand-500"></span>Hoje</span>
      </div>
      ${(() => {
        const next = state.unavail.filter((u) => u.userId === target && (u.end || u.start) >= today);
        return `<div class="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <p class="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Próximas datas bloqueadas ${target !== myId() ? `de ${esc(firstName(targetUser?.name))}` : ""}</p>
          ${next.length ? `<div class="flex flex-wrap gap-1.5">${mergeUnavail(next).map((r) => `
            <span class="inline-flex items-center gap-1 rounded-full bg-rose-100 py-1 pl-3 pr-1 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
              ${rangeLabel(r)}
              <button data-action="delete-unavail" data-ids="${r.ids.join(",")}" data-label="${rangeLabel(r)}" class="grid h-5 w-5 place-items-center rounded-full hover:bg-rose-200 dark:hover:bg-rose-500/30" title="Liberar">${icon("x", "h-3 w-3")}</button>
            </span>`).join("")}</div>` : `<p class="text-xs text-slate-400">Nenhuma data bloqueada.</p>`}
        </div>`;
      })()}`;
    bindCalendarNav(calEl, () => f.ym, (v) => { f.ym = v; }, () => this.refresh(el));
    $$("[data-block]", calEl).forEach((b) => b.addEventListener("click", async () => {
      await toggleBlock(target, b.dataset.block);
      this.refresh(el);
    }));

    // ---- Lista da equipe com filtros ----
    const pr = periodRange(f.period);
    $("[data-period]", el).innerHTML = [["month", "Mês atual"], ["quarter", "Trimestre"], ["year", "Anual"]].map(([v, l]) =>
      `<button type="button" data-p="${v}" class="rounded-lg px-2 py-1.5 font-semibold ${f.period === v ? "bg-white shadow dark:bg-slate-700" : "text-slate-500"}">${l}</button>`).join("");
    $$("[data-p]", el).forEach((b) => b.addEventListener("click", () => { f.period = b.dataset.p; this.refresh(el); }));

    const q = norm(f.q);
    const groups = new Map();
    for (const u of state.unavail) {
      const end = u.end || u.start;
      if (u.start > pr.end || end < pr.start) continue;
      const usr = userById(u.userId);
      const name = usr?.name || u.userName || "—";
      if (q && !norm(name).includes(q)) continue;
      if (!groups.has(u.userId)) groups.set(u.userId, { usr: usr || { id: u.userId, name }, items: [], days: 0 });
      const g = groups.get(u.userId);
      g.items.push(u);
      const a = u.start < pr.start ? pr.start : u.start;
      const b = end > pr.end ? pr.end : end;
      g.days += daysBetween(a, b) + 1;
    }
    const list = [...groups.values()].sort((a, b) => byName(a.usr, b.usr));
    $("[data-team]", el).innerHTML = `
      <p class="mb-3 text-xs text-slate-500">${pr.label} · <b>${list.length}</b> membro(s) com indisponibilidade</p>
      ${list.length ? `<ul class="space-y-3">${list.map((g) => `
        <li class="rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <div class="flex items-center gap-3">
            ${avatar(g.usr, "h-9 w-9 text-[10px]")}
            <p class="min-w-0 flex-1 truncate text-sm font-semibold">${esc(g.usr.name)}${g.usr.id === myId() ? " (você)" : ""}</p>
            <span class="${UI.chip} bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">${g.days} dia${g.days > 1 ? "s" : ""}</span>
          </div>
          <div class="mt-2 flex flex-wrap gap-1.5 pl-12">${mergeUnavail(g.items).map((r) => {
            const end = r.end;
            const conflict = state.schedules.some((x) => x.date >= r.start && x.date <= end && (x.participantIds || []).includes(r.userId));
            const days = daysBetween(r.start, r.end) + 1;
            return `<span class="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${end < today ? "bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400" : conflict ? "bg-rose-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"}" title="${conflict ? "Conflito com escala" : days > 1 ? `${days} dias` : ""}">
              ${rangeLabel(r, true)}${conflict && end >= today ? " ⚠" : ""}
              ${can.manageUnavail(r) ? `<button data-action="delete-unavail" data-ids="${r.ids.join(",")}" data-label="${rangeLabel(r)}" class="ml-0.5 opacity-60 hover:opacity-100" title="Remover">${icon("x", "h-3 w-3")}</button>` : ""}
            </span>`;
          }).join("")}</div>
        </li>`).join("")}</ul>` : `<p class="rounded-2xl border-2 border-dashed border-slate-200 p-5 text-center text-sm text-slate-400 dark:border-slate-700">Nenhuma indisponibilidade ${q ? "para este filtro" : "no período"}.</p>`}`;
  }
};

// ---------------------------------------------------------------------
// VIEW: Relatórios (histórico de músicas tocadas)
// ---------------------------------------------------------------------
/**
 * Ranking de escalas por membro (Admin): total no período, funções exercidas,
 * última escala, próximas escalas e dias indisponíveis no período.
 */
function memberRankingHTML(scheds, start, end, sort = "desc") {
  const today = todayISO();
  const rows = activeUsers().map((u) => {
    const mine = scheds.filter((s) => (s.participantIds || []).includes(u.id));
    const byFn = {};
    for (const s of mine) for (const p of s.participants || []) if (p.uid === u.id) byFn[p.function] = (byFn[p.function] || 0) + 1;
    const last = mine.map((s) => s.date).sort().pop() || "";
    const upcoming = state.schedules.filter((s) => s.date > today && (s.participantIds || []).includes(u.id)).length;
    let unavDays = 0;
    for (const x of state.unavail) {
      if (x.userId !== u.id) continue;
      const a = x.start < start ? start : x.start;
      const b = (x.end || x.start) > end ? end : (x.end || x.start);
      if (a <= b) unavDays += daysBetween(a, b) + 1;
    }
    return { u, n: mine.length, byFn, last, upcoming, unavDays };
  });
  rows.sort((a, b) => sort === "asc" ? a.n - b.n || byName(a.u, b.u) : b.n - a.n || byName(a.u, b.u));
  const max = Math.max(1, ...rows.map((r) => r.n));
  const total = rows.reduce((a, r) => a + r.n, 0);
  const avg = rows.length ? (total / rows.length).toFixed(1).replace(".", ",") : "0";
  const idle = rows.filter((r) => !r.n).length;
  const medal = (i) => sort === "desc" ? (["🥇", "🥈", "🥉"][i] || `${i + 1}º`) : `${i + 1}º`;
  return `
    <section class="${UI.card} mb-5 p-5">
      <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="text-lg font-bold text-slate-900 dark:text-white">🏅 Ranking de escalas dos membros</h2>
          <p class="text-xs text-slate-500">Escalas realizadas no período selecionado · média de <b>${avg}</b> por membro · <b>${idle}</b> membro(s) sem escala</p>
        </div>
        <div class="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-xs dark:bg-slate-800">
          <button data-rank-sort="desc" class="rounded-lg px-3 py-1.5 font-semibold ${sort === "desc" ? "bg-white shadow dark:bg-slate-700" : "text-slate-500"}">Mais escalados</button>
          <button data-rank-sort="asc" class="rounded-lg px-3 py-1.5 font-semibold ${sort === "asc" ? "bg-white shadow dark:bg-slate-700" : "text-slate-500"}">Menos escalados</button>
        </div>
      </div>
      ${rows.length ? `<ol class="space-y-2">${rows.map((r, i) => `
        <li class="rounded-2xl ${r.n ? "bg-slate-50 dark:bg-slate-800/60" : "bg-amber-50/60 dark:bg-amber-500/5"} p-3">
          <div class="flex items-center gap-3">
            <span class="w-8 shrink-0 text-center text-sm font-extrabold ${i < 3 && sort === "desc" ? "text-lg" : "text-slate-400"}">${medal(i)}</span>
            ${avatar(r.u, "h-9 w-9 text-[10px]")}
            <div class="min-w-0 flex-1">
              <div class="flex items-baseline justify-between gap-2">
                <p class="truncate text-sm font-semibold text-slate-900 dark:text-white">${esc(r.u.name)}</p>
                <span class="shrink-0 text-base font-extrabold text-slate-900 dark:text-white">${r.n}<span class="ml-0.5 text-xs font-medium text-slate-400">escala${r.n === 1 ? "" : "s"}</span></span>
              </div>
              <div class="mt-1 h-2 overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-700"><div class="h-full rounded-full bg-gradient-to-r from-brand-500 to-indigo-500" style="width:${r.n ? Math.max(4, (r.n / max) * 100) : 0}%"></div></div>
            </div>
          </div>
          <div class="mt-2 flex flex-wrap items-center gap-1.5 pl-11 sm:pl-[5.25rem]">
            ${Object.entries(r.byFn).sort((a, b) => b[1] - a[1]).map(([fn, c]) => `<span class="${UI.chip} ${(FUNCTION_STYLE[fn] || {}).cls || "bg-slate-100"}">${(FUNCTION_STYLE[fn] || {}).icon || "🎵"} ${esc(fn)} ${c}</span>`).join("")}
            <span class="text-[11px] text-slate-500">${r.last ? `Última: ${fmtDate(r.last)}` : "Sem escalas no período"} · Próximas: <b>${r.upcoming}</b>${r.unavDays ? ` · <span class="text-rose-600">${r.unavDays} dia(s) indisponível</span>` : ""}</span>
          </div>
        </li>`).join("")}</ol>` : `<p class="text-sm text-slate-500">Nenhum membro ativo.</p>`}
    </section>`;
}

routes.relatorios = {
  render(el) {
    const f = state.filters.relatorios;
    const ministers = activeUsers().filter((u) => (u.functions || []).includes("Ministro"));
    el.innerHTML = `
      ${pageHeader("Relatórios", "Histórico gerado automaticamente a partir das escalas passadas")}
      <div class="${UI.card} mb-5 grid gap-3 p-4 sm:grid-cols-4">
        <div class="sm:col-span-2"><label class="${UI.label}">Período</label>
          <select data-preset class="${UI.input}">
            ${[["30", "Últimos 30 dias"], ["90", "Últimos 3 meses"], ["180", "Últimos 6 meses"], ["365", "Últimos 12 meses"], ["year", "Este ano"], ["all", "Todo o histórico"], ["custom", "Personalizado"]]
              .map(([v, l]) => `<option value="${v}" ${f.preset === v ? "selected" : ""}>${l}</option>`).join("")}
          </select></div>
        <div class="sm:col-span-2"><label class="${UI.label}">Ministro</label>
          <select data-minister class="${UI.input}"><option value="">Todos os ministros</option>${ministers.map((u) => `<option value="${u.id}" ${f.minister === u.id ? "selected" : ""}>${esc(u.name)}</option>`).join("")}</select></div>
        <div data-custom class="grid grid-cols-2 gap-3 sm:col-span-4 ${f.preset === "custom" ? "" : "hidden"}">
          <div><label class="${UI.label}">De</label><input data-start type="date" value="${esc(f.start)}" class="${UI.input}"></div>
          <div><label class="${UI.label}">Até</label><input data-end type="date" value="${esc(f.end)}" class="${UI.input}"></div>
        </div>
      </div>
      <div data-list></div>`;
    $("[data-preset]", el).addEventListener("change", (e) => { f.preset = e.target.value; $("[data-custom]", el).classList.toggle("hidden", f.preset !== "custom"); this.refresh(el); });
    $("[data-minister]", el).addEventListener("change", (e) => { f.minister = e.target.value; this.refresh(el); });
    $("[data-start]", el).addEventListener("change", (e) => { f.start = e.target.value; this.refresh(el); });
    $("[data-end]", el).addEventListener("change", (e) => { f.end = e.target.value; this.refresh(el); });
    this.refresh(el);
  },
  refresh(el) {
    const list = $("[data-list]", el);
    if (!list) return this.render(el);
    if (!allLoaded()) { list.innerHTML = loadingBlock(); return; }
    const f = state.filters.relatorios;
    const today = todayISO();
    let start = "0000-00-00", end = today;
    if (["30", "90", "180", "365"].includes(f.preset)) start = addDays(today, -Number(f.preset));
    else if (f.preset === "year") start = `${today.slice(0, 4)}-01-01`;
    else if (f.preset === "custom") { start = f.start || start; end = f.end && f.end < today ? f.end : today; }

    let scheds = pastSchedules().filter((s) => s.date >= start && s.date <= end);
    if (f.minister) scheds = scheds.filter((s) => (s.participants || []).some((p) => p.uid === f.minister && p.function === "Ministro"));
    const stats = [...computeSongStats(scheds).values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
    const totalPlays = stats.reduce((a, s) => a + s.count, 0);
    const max = stats[0]?.count || 1;
    const tagCount = {};
    for (const st of stats) for (const t of songById(st.songId)?.tags || []) tagCount[t] = (tagCount[t] || 0) + st.count;
    const topTag = Object.entries(tagCount).sort((a, b) => b[1] - a[1])[0];

    const rankingHTML = isAdmin() ? memberRankingHTML(scheds, start, end, f.rankSort) : "";

    // músicas do repertório não tocadas no período
    const playedIds = new Set(stats.map((s) => s.songId).filter(Boolean));
    const notPlayed = state.songs.filter((s) => !playedIds.has(s.id));

    const kpi = (v, l) => `<div class="${UI.card} p-4"><p class="text-2xl font-extrabold text-slate-900 dark:text-white">${v}</p><p class="text-xs text-slate-500">${l}</p></div>`;
    list.innerHTML = `
      <div class="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        ${kpi(scheds.length, "Escalas no período")}
        ${kpi(stats.length, "Músicas diferentes")}
        ${kpi(totalPlays, "Execuções")}
        ${kpi(topTag ? esc(topTag[0]) : "—", "Classificação + tocada")}
      </div>
      ${rankingHTML}
      <div class="grid gap-5 lg:grid-cols-3">
        <section class="${UI.card} min-w-0 p-5 lg:col-span-2">
          <h2 class="mb-4 text-lg font-bold text-slate-900 dark:text-white">🏆 Músicas mais tocadas</h2>
          ${stats.length ? `<ol class="space-y-3">${stats.map((s, i) => `
            <li>
              <div class="flex items-center gap-3">
                <span class="w-6 text-center text-sm font-extrabold ${i < 3 ? "text-brand-600" : "text-slate-400"}">${i + 1}</span>
                <div class="min-w-0 flex-1">
                  <div class="flex items-baseline justify-between gap-2">
                    <p class="truncate text-sm font-semibold text-slate-900 dark:text-white">${esc(s.title)} <span class="font-normal text-slate-400">${esc(s.artist ? "· " + s.artist : "")}</span></p>
                    <span class="shrink-0 text-sm font-bold">${s.count}x</span>
                  </div>
                  <div class="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div class="h-full rounded-full bg-gradient-to-r from-brand-500 to-indigo-500" style="width:${Math.max(4, (s.count / max) * 100)}%"></div></div>
                  <p class="mt-1 text-[11px] text-slate-400">Última vez: ${fmtDate(s.last)}${s.lastKey ? ` · Tom ${esc(s.lastKey)}` : ""}</p>
                </div>
              </div>
            </li>`).join("")}</ol>` : emptyState("📊", "Sem dados no período", "As estatísticas aparecem conforme as escalas com músicas forem acontecendo.")}
        </section>
        <div class="space-y-5">
          <section class="${UI.card} p-5">
            <h2 class="mb-1 text-lg font-bold text-slate-900 dark:text-white">💤 Não tocadas no período</h2>
            <p class="mb-3 text-xs text-slate-500">${notPlayed.length} música(s) do repertório</p>
            <ul class="thin-scroll max-h-72 space-y-1 overflow-y-auto">${notPlayed.map((s) => `<li class="truncate text-sm text-slate-600 dark:text-slate-300">• ${esc(s.title)}</li>`).join("") || `<li class="text-sm text-slate-500">Todas foram tocadas! 🎉</li>`}</ul>
          </section>
        </div>
      </div>
      <section class="${UI.card} mt-5 p-5">
        <h2 class="mb-4 text-lg font-bold text-slate-900 dark:text-white">🗂️ Histórico de escalas</h2>
        ${scheds.length ? `<div class="thin-scroll overflow-x-auto"><table class="w-full min-w-[560px] text-left text-sm">
          <thead><tr class="text-xs uppercase tracking-wider text-slate-400"><th class="py-2 pr-3">Data</th><th class="py-2 pr-3">Escala</th><th class="py-2 pr-3">Ministro</th><th class="py-2">Músicas</th></tr></thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">${[...scheds].sort(bySchedDesc).map((s) => `
            <tr class="align-top"><td class="whitespace-nowrap py-2.5 pr-3 font-semibold">${fmtDate(s.date)}</td>
              <td class="py-2.5 pr-3"><a href="#/escala/${s.id}" class="font-semibold text-brand-600 hover:underline dark:text-brand-400">${esc(s.title)}</a></td>
              <td class="py-2.5 pr-3 text-slate-600 dark:text-slate-300">${esc((s.participants || []).filter((p) => p.function === "Ministro").map((p) => p.name).join(", ") || "—")}</td>
              <td class="py-2.5 text-slate-600 dark:text-slate-300">${esc((s.songs || []).map((x) => x.title).join(" · ") || "—")}</td></tr>`).join("")}
          </tbody></table></div>` : `<p class="text-sm text-slate-500">Nenhuma escala no período.</p>`}
      </section>`;
    $$("[data-rank-sort]", list).forEach((b) => b.addEventListener("click", () => { f.rankSort = b.dataset.rankSort; this.refresh(el); }));
  }
};

// ---------------------------------------------------------------------
// VIEW: Meu perfil
// ---------------------------------------------------------------------
routes.perfil = {
  render(el) {
    const p = state.profile;
    el.innerHTML = `
      ${pageHeader("Meu perfil", "Seus dados e ministérios")}
      <div class="grid gap-5 lg:grid-cols-3">
        <section class="${UI.card} p-5 text-center lg:col-span-1">
          <div class="flex justify-center">${avatar(p, "h-20 w-20 text-2xl")}</div>
          ${fotoPerfilHTML(p)}
          <h2 class="mt-3 text-lg font-bold text-slate-900 dark:text-white">${esc(p.name)}</h2>
          <p class="text-sm text-slate-500">${esc(p.email)}</p>
          ${formasDeEntrar(state.authUser) ? `<p class="mt-0.5 text-xs text-slate-400">Entra com ${formasDeEntrar(state.authUser)}</p>` : ""}
          <div class="mt-2 flex flex-wrap justify-center gap-1.5">${roleBadge(p.role)}</div>
          <div class="mt-4 space-y-2">
            <button data-action="igrejas" class="${UI.secondary} w-full">⛪ Minhas igrejas</button>
            ${isAdmin() ? `<button data-action="edit-igreja" class="${UI.secondary} w-full">⚙️ Logo e dados da igreja</button>` : ""}
            ${isStandalone() ? "" : `<button data-action="instalar-app" class="${UI.secondary} w-full">📲 Como instalar o app</button>`}
            ${Object.entries(PROVEDORES).filter(([k]) => !temProvedor(state.authUser, k)).map(([k, pv]) => `<button data-action="ligar-provedor" data-provedor="${k}" class="${UI.secondary} w-full">${pv.icon} Ligar conta ${pv.nome}</button>`).join("")}
            ${temSenha(state.authUser) ? `<button data-action="reset-password" class="${UI.secondary} w-full">Redefinir senha por e-mail</button>` : ""}
            <button data-action="theme" class="${UI.secondary} w-full"><span data-theme-icon>${icon(isDark() ? "sun" : "moon")}</span><span data-theme-label>${isDark() ? "Modo claro" : "Modo escuro"}</span></button>
            <button data-action="logout" class="${UI.danger} w-full">${icon("logout", "h-4 w-4")} Sair</button>
            <button data-action="excluir-conta" class="mt-1 w-full text-center text-xs font-semibold text-slate-400 hover:text-rose-600 hover:underline">Excluir minha conta</button>
            <p class="pt-1 text-center text-xs text-slate-400">${linkTermos("hover:underline")} · ${linkPrivacidade("hover:underline")}</p>
            <button data-action="novidades" class="w-full text-center text-xs text-slate-400 hover:text-brand-600 hover:underline">Escala Sim ${versaoTexto()} · Novidades</button>
          </div>
          <div data-push-box class="mt-5 border-t border-slate-100 pt-4 text-left dark:border-slate-800"></div>
          <div data-whats-box class="${whatsAberto() ? "mt-4 border-t border-slate-100 pt-4 text-left dark:border-slate-800" : "hidden"}">${whatsBoxHTML()}</div>
        </section>
        <section class="${UI.card} p-5 lg:col-span-2">
          ${memberFormHTML(p, "self")}
          <div class="mt-5 flex justify-end"><button data-save class="${UI.primary}">${icon("check", "h-4 w-4")} Salvar meus dados</button></div>
        </section>
      </div>`;
    refreshPushUI();
    $("[data-save]", el).addEventListener("click", async (e) => {
      const data = readMemberForm($("#memberForm", el));
      delete data.lidera; // só o Admin define quem lidera
      if (!data.name) return toast("Informe seu nome.", "warning");
      const invalid = validateMemberData(data);
      if (invalid) return toast(invalid, "warning");
      try {
        await withBusy(e.currentTarget, () => updateDoc(igDoc("membros", myId()), { ...data, updatedAt: serverTimestamp() }));
        updateProfile(auth.currentUser, { displayName: data.name }).catch(() => {});
        state.profile = { ...state.profile, ...data };
        refreshWhatsUI();
        toast("Perfil atualizado!");
      } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
    });
  },
  // Não re-renderiza a cada snapshot para não apagar o que está sendo digitado
  refresh() {}
};

// ---------------------------------------------------------------------
// Ações globais (delegação de eventos via data-action)
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// Lembretes no WhatsApp (quadro em "Meu perfil" e aviso no início)
//   membros/{uid}.whatsLembretes = true: a pessoa aceitou receber, pelo
//   número do Escala Sim, o lembrete da escala 2 dias antes.
// ---------------------------------------------------------------------
// Meu perfil: de onde vem a foto e os botões de trocar/remover
function fotoPerfilHTML(p) {
  const temG = fotoGoogleOk(p.fotoGoogle);
  const usandoG = temG && !p.fotoGoogleOff;
  const temManual = typeof p.foto === "string" && FOTO_MANUAL_RE.test(p.foto);
  const link = "text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400";
  return `<div class="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
    ${usandoG ? `<span class="text-xs text-slate-400">Foto da sua conta Google</span><button data-action="foto-google" data-on="0" class="${link}">Usar outra foto</button>`
      : `<label class="${link} cursor-pointer">${temManual ? "Trocar foto" : "📷 Adicionar foto"}<input type="file" accept="image/*" data-foto-input class="sr-only"></label>
        ${temManual ? `<button data-action="foto-remover" class="text-xs font-semibold text-slate-400 hover:text-rose-600 hover:underline">Remover</button>` : ""}
        ${temG ? `<button data-action="foto-google" data-on="1" class="${link}">Usar a foto do Google</button>` : ""}`}
  </div>`;
}
// Recorta em quadrado e reduz para 160 px (JPEG ~5-15 KB)
function reduzirFoto(file, lado = 160) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const m = Math.min(img.naturalWidth, img.naturalHeight);
      const c = document.createElement("canvas"); c.width = c.height = lado;
      c.getContext("2d").drawImage(img, (img.naturalWidth - m) / 2, (img.naturalHeight - m) / 2, m, m, 0, 0, lado, lado);
      URL.revokeObjectURL(url);
      let q = 0.82, out = c.toDataURL("image/jpeg", q);
      while (out.length > 28000 && q > 0.4) { q -= 0.12; out = c.toDataURL("image/jpeg", q); }
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("imagem")); };
    img.src = url;
  });
}
async function salvarFoto(dados, msg) {
  try {
    await updateDoc(igDoc("membros", myId()), { ...dados, updatedAt: serverTimestamp() });
    toast(msg);
  } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
}

// Escolheu o arquivo da foto (Meu perfil)
document.addEventListener("change", async (e) => {
  const inp = e.target.closest?.("[data-foto-input]");
  if (!inp || !inp.files?.[0]) return;
  const f = inp.files[0]; inp.value = "";
  if (!/^image\//.test(f.type)) return toast("Escolha uma imagem (foto).", "warning");
  try { await salvarFoto({ foto: await reduzirFoto(f) }, "Foto atualizada! 📷"); }
  catch { toast("Não consegui abrir essa imagem. Tente outra.", "error"); }
});

function whatsBoxHTML() {
  const p = state.profile || {};
  if (!whatsNoPlano()) return `
    <p class="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">💬 Lembretes no WhatsApp</p>
    <p class="mt-2 flex items-center gap-2 text-sm font-semibold"><span class="h-2 w-2 rounded-full bg-slate-400"></span>Indisponível no plano grátis</p>
    <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">O lembrete no WhatsApp faz parte dos planos pagos. Você continua recebendo os lembretes por e-mail e no celular.</p>
    ${isAdmin() ? `<a href="#/plano" class="${UI.secondary} mt-3 w-full">Ver planos</a>` : ""}`;
  const on = p.whatsLembretes === true;
  const tel = String(p.phone || "").replace(/\D/g, "").length >= 10;
  return `
    <p class="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">💬 Lembretes no WhatsApp</p>
    <p class="mt-2 flex items-center gap-2 text-sm font-semibold"><span class="h-2 w-2 rounded-full ${on ? "bg-emerald-500" : "bg-slate-400"}"></span>${on ? "Ativados" : "Desativados"}</p>
    <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">${on
      ? `Você recebe o lembrete de cada escala <b>2 dias antes</b> no WhatsApp ${tel ? `<b>${esc(formatPhone(p.phone))}</b>` : ""}, pelo número do Escala Sim.`
      : "Receba o lembrete de cada escala 2 dias antes, no seu WhatsApp, pelo número do Escala Sim."}</p>
    ${!tel ? `<p class="mt-2 rounded-xl bg-amber-50 p-2.5 text-xs font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">Preencha o telefone (WhatsApp) ao lado e toque em Salvar meus dados.</p>` : ""}
    ${on ? `<button data-action="whats-off" class="${UI.secondary} mt-3 w-full">Desativar</button>`
      : `<button data-action="whats-on" class="${UI.primary} mt-3 w-full" ${tel ? "" : "disabled"}>💬 Ativar lembretes no WhatsApp</button>`}`;
}
function refreshWhatsUI() {
  const box = document.querySelector("[data-whats-box]");
  if (box && whatsAberto()) box.innerHTML = whatsBoxHTML();
  const nudge = document.querySelector("[data-whats-nudge]");
  if (nudge) {
    const p = state.profile || {};
    const show = whatsLiberado() && p.whatsLembretes === undefined && String(p.phone || "").replace(/\D/g, "").length >= 10 && !localStorage.getItem(`whatsNudge:${myId()}`);
    nudge.innerHTML = !show ? "" : `
      <div class="mb-4 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-600 text-lg text-white">💬</span>
        <span class="min-w-0 flex-1 text-sm"><b>Lembrete da escala no WhatsApp</b><span class="block text-xs opacity-80">Receba 2 dias antes, no ${esc(formatPhone(p.phone))}.</span></span>
        <button data-action="whats-on" class="${UI.primary} shrink-0 px-3 py-2 text-xs">Ativar</button>
        <button data-action="whats-nudge-dismiss" class="shrink-0 rounded-lg p-1 text-emerald-700/70 hover:bg-emerald-100 dark:text-emerald-200/70 dark:hover:bg-emerald-500/20" aria-label="Dispensar">${icon("x", "h-4 w-4")}</button>
      </div>`;
  }
}
async function setWhatsLembretes(on, btn) {
  if (on && !whatsNoPlano()) return toast("O lembrete no WhatsApp faz parte dos planos pagos.", "warning");
  if (on && String(state.profile?.phone || "").replace(/\D/g, "").length < 10) return toast("Preencha seu telefone (WhatsApp) em Meu perfil primeiro.", "warning");
  try {
    await withBusy(btn, () => updateDoc(igDoc("membros", myId()), { whatsLembretes: on, whatsLembretesEm: serverTimestamp(), updatedAt: serverTimestamp() }));
    state.profile = { ...state.profile, whatsLembretes: on };
    refreshWhatsUI();
    toast(on ? "Pronto! Você vai receber o lembrete 2 dias antes de cada escala. 💬" : "Lembretes no WhatsApp desativados.");
  } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
}

// ---------------------------------------------------------------------
// Notificações push (quadro em "Meu perfil" e aviso no início)
// ---------------------------------------------------------------------
const PUSH_TEXT = {
  "demo": ["Desligadas na demonstração", "No app de verdade, cada membro ativa aqui e recebe as mensagens do chat das suas escalas e lembretes 7, 3 e 1 dia antes."],
  "no-key": ["Ainda não configuradas", "Falta colar a chave Web Push (VAPID) em firebase-config.js."],
  "ios-install": ["Instale o app primeiro", "No iPhone/iPad: abra no Safari, toque em Compartilhar → <b>Adicionar à Tela de Início</b> e abra o app pelo ícone. Depois volte aqui."],
  "unsupported": ["Não suportadas", "Este navegador não recebe notificações. Tente pelo Chrome (Android/PC) ou pelo app instalado no iPhone."],
  "denied": ["Bloqueadas", "As notificações foram bloqueadas para este site. Libere nas configurações do navegador (ícone de cadeado na barra de endereço) ou do celular e recarregue a página."],
  "on": ["Ativadas neste aparelho", "Você recebe as mensagens do chat das suas escalas e lembretes 7, 3 e 1 dia antes de cada escala."],
  "off": ["Desativadas neste aparelho", "Ative para receber as mensagens do chat das suas escalas e lembretes 7, 3 e 1 dia antes."]
};

async function refreshPushUI() {
  if (!state.profile) return;
  const uid = myId();
  const st = await pushStatus(uid).catch(() => "unsupported");
  const box = document.querySelector("[data-push-box]");
  if (box) {
    if (st === "no-key" && !isAdmin()) { box.innerHTML = ""; }
    else {
      const [title, text] = PUSH_TEXT[st];
      const dot = st === "on" ? "bg-emerald-500" : st === "off" || st === "demo" ? "bg-slate-400" : "bg-amber-500";
      box.innerHTML = `
        <p class="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">${icon("bell", "h-4 w-4")} Notificações</p>
        <p class="mt-2 flex items-center gap-2 text-sm font-semibold"><span class="h-2 w-2 rounded-full ${dot}"></span>${title}</p>
        <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">${text}</p>
        ${st === "off" ? `<button data-action="push-enable" class="${UI.primary} mt-3 w-full">${icon("bell", "h-4 w-4")} Ativar notificações</button>` : ""}
        ${st === "on" ? `<button data-action="push-disable" class="${UI.secondary} mt-3 w-full">Desativar neste aparelho</button>` : ""}`;
    }
  }
  const nudge = document.querySelector("[data-push-nudge]");
  if (nudge) {
    const show = (st === "off" || st === "ios-install") && !localStorage.getItem(`pushNudge:${uid}`);
    nudge.innerHTML = !show ? "" : `
      <div class="mb-4 flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-brand-900 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-100">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-600 text-white">${icon("bell", "h-5 w-5")}</span>
        <span class="min-w-0 flex-1 text-sm"><b>Receba avisos no celular</b><span class="block text-xs opacity-80">${st === "off" ? "Mensagens do chat das suas escalas e lembretes 7, 3 e 1 dia antes." : "No iPhone, adicione o app à Tela de Início para receber notificações."}</span></span>
        ${st === "off" ? `<button data-action="push-enable" class="${UI.primary} shrink-0 px-3 py-2 text-xs">Ativar</button>` : `<a href="#/perfil" class="${UI.secondary} shrink-0 px-3 py-2 text-xs">Como?</a>`}
        <button data-action="push-nudge-dismiss" class="shrink-0 rounded-lg p-1 text-brand-700/70 hover:bg-brand-100 dark:text-brand-200/70 dark:hover:bg-brand-500/20" aria-label="Dispensar">${icon("x", "h-4 w-4")}</button>
      </div>`;
  }
}

// =====================================================================
// MINISTÉRIOS (versão 2.0): a igreja tem vários ministérios.
//  - Louvor (id "louvor"): escala completa (schedules, songs, chat...).
//  - Os outros ("simples"): igrejas/{ig}/ministerios/{mid}/escalas/{id}
//    { date, culto, titulo, obs, pessoas: [{uid, nome, funcao}], pessoaIds,
//      confirmacoes: {uid: ts}, enviados: {...} (marcas do servidor) }
//  - membros/{uid}.ministerios: de quais participa (sem o campo = só Louvor)
//  - membros/{uid}.lidera: de quais é líder (só o Admin muda)
// =====================================================================
const LOUVOR_ID = "louvor";
const MIN_LOUVOR = { id: LOUVOR_ID, nome: "Louvor", emoji: "🎤", tipo: "louvor", ordem: 0 };
const CULTOS_PADRAO = ["Quinta", "Domingo Manhã", "Domingo Noite", "Extra"];
const MIN_AVISOS_PADRAO = { emailAtivo: true, pushAtivo: true, whatsappAtivo: true, lembretesDias: [7, 3] };
// Ícones para escolher no cadastro do ministério
const MIN_ICONES = [
  ["🎤", "Louvor"], ["🎸", "Banda"], ["🎹", "Teclado / Instrumentos"], ["🎚️", "Áudio / Som"], ["💡", "Iluminação"],
  ["💻", "Projeção"], ["🎥", "Mídia / Filmagem"], ["📸", "Fotografia"], ["📡", "Transmissão"], ["📣", "Comunicação"],
  ["🤝", "Recepção"], ["🚪", "Portaria"], ["🚗", "Estacionamento"], ["🛡️", "Segurança"], ["⛑️", "Primeiros socorros"],
  ["🧸", "Infantil"], ["👶", "Berçário"], ["🧒", "Adolescentes"], ["🔥", "Jovens"], ["👫", "Casais"],
  ["👨", "Homens"], ["👩", "Mulheres"], ["👵", "Terceira idade"], ["🙏", "Intercessão"], ["📖", "Ensino / EBD"],
  ["🎓", "Discipulado"], ["🏠", "Células / Pequenos grupos"], ["🕊️", "Evangelismo"], ["🌍", "Missões"], ["❤️", "Ação social"],
  ["🍞", "Diaconia"], ["🍷", "Santa Ceia"], ["💧", "Batismo"], ["💃", "Dança"], ["🎭", "Teatro"],
  ["🍽️", "Cantina / Cozinha"], ["☕", "Café"], ["🌸", "Decoração"], ["🧹", "Limpeza"], ["🛠️", "Manutenção"],
  ["📋", "Secretaria"], ["💰", "Tesouraria"], ["⛪", "Outro"]
];
const MIN_SUGESTOES = [
  { nome: "Áudio", emoji: "🎚️", funcoes: ["Mesa de som", "Projeção", "Transmissão"] },
  { nome: "Recepção", emoji: "🤝", funcoes: ["Porta", "Boas-vindas", "Estacionamento"] },
  { nome: "Infantil", emoji: "🧸", funcoes: ["Professor(a)", "Auxiliar", "Berçário"] },
  { nome: "Mídia", emoji: "🎥", funcoes: ["Câmera", "Fotos", "Redes sociais"] },
  { nome: "Intercessão", emoji: "🙏", funcoes: [] },
  { nome: "Diaconia", emoji: "🍞", funcoes: ["Ceia", "Ofertas"] },
  { nome: "Limpeza", emoji: "🧹", funcoes: [] }
];
const MIN_STATUS = {
  ok: { label: "Confirmada", emoji: "✅", dot: "bg-emerald-500", bar: "border-l-emerald-500", chip: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300", cell: "bg-emerald-600 text-white" },
  pend: { label: "Aguardando", emoji: "⏳", dot: "bg-amber-500", bar: "border-l-amber-500", chip: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300", cell: "bg-amber-500 text-white" },
  vago: { label: "Sem ninguém", emoji: "❌", dot: "bg-rose-500", bar: "border-l-rose-500", chip: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300", cell: "bg-rose-600 text-white" }
};

// ---- Quem participa / lidera
const meusMin = (p = state.profile) => (Array.isArray(p?.ministerios) ? p.ministerios : [LOUVOR_ID]);
const participa = (mid, p = state.profile) => meusMin(p).includes(mid);
const lideraMin = (mid, p = state.profile) => (p?.lidera || []).includes(mid);
const isLiderMin = (mid) => isAdmin() || lideraMin(mid);
// Configuração do ministério: pedir confirmação da escala (padrão: sim). Desligada, quem é escalado já fica confirmado.
function exigeConfirmacao(mid) { return minById(mid)?.confirmacao !== false; }
// Ministérios cujos membros a pessoa pode ver (Admin vê todos)
const minsVisiveis = () => ministerios().filter((m) => isAdmin() || participa(m.id) || lideraMin(m.id));
const membroVisivel = (u) => isAdmin() || u.id === myId() || minsVisiveis().some((m) => participa(m.id, u) || lideraMin(m.id, u));
const isLouvor = () => isAdmin() || participa(LOUVOR_ID);
// Lidera algum ministério (vê a ocupação das pessoas em todos, para avisar conflitos)
const souLider = () => isAdmin() || isMinistro() || (state.profile?.lidera || []).length > 0;
const podeVerMin = (mid) => (mid === LOUVOR_ID ? isLouvor() : isAdmin() || participa(mid) || lideraMin(mid));

// ---- Lista de ministérios da igreja (Louvor sempre primeiro)
function ministerios({ todos = false } = {}) {
  const list = state.ministerios.filter((m) => todos || m.ativo !== false);
  if (!list.some((m) => m.id === LOUVOR_ID)) list.unshift(MIN_LOUVOR);
  return list.sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR", { sensitivity: "base" }));
}
const minById = (id) => state.ministerios.find((m) => m.id === id) || (id === LOUVOR_ID ? MIN_LOUVOR : null);
const minLabel = (id) => { const m = minById(id); return m ? `${m.emoji || "⛪"} ${m.nome}` : id; };
const minSimples = () => ministerios().filter((m) => m.tipo !== "louvor");
const minVisiveis = () => ministerios().filter((m) => podeVerMin(m.id));
const minEquipe = (mid) => activeUsers().filter((u) => participa(mid, u) || lideraMin(mid, u)).sort(byName);
const minLideres = (mid) => activeUsers().filter((u) => lideraMin(mid, u)).sort(byName);
const minCultos = (m) => (m?.cultos?.length ? m.cultos : CULTOS_PADRAO);
// Cultos pré-definidos do Louvor (sem padrão: só os que o líder configurou)
const louvorCultos = () => minById(LOUVOR_ID)?.cultos || [];
const minAvisos = (m) => ({ ...MIN_AVISOS_PADRAO, ...(m?.avisos || {}) });
const slugMin = (nome) => norm(nome).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "ministerio";

// ---- Escalas dos ministérios simples
const cultoOrdem = (e) => { const c = minCultos(minById(e._mid)); const i = c.indexOf(e.culto); return i < 0 ? 9 : i; };
const escKey = (e) => `${e.date || ""}-${String(cultoOrdem(e)).padStart(2, "0")}`;
const escalasMin = (mid) => [...(state.minEscalas[mid] || [])].sort((a, b) => escKey(a).localeCompare(escKey(b)));
const escalasMinOn = (mid, iso) => escalasMin(mid).filter((e) => e.date === iso);
const escalasMinProximas = (mid) => escalasMin(mid).filter((e) => e.date >= todayISO());
const naEscala = (e, uid = myId()) => (e.pessoaIds || []).includes(uid);
const confirmou = (e, uid = myId()) => !exigeConfirmacao(e._mid) || !!(e.confirmacoes || {})[uid];
function escStatus(e) {
  const ids = e.pessoaIds || [];
  if (!ids.length) return "vago";
  return ids.every((u) => confirmou(e, u)) ? "ok" : "pend";
}
// Todas as minhas escalas futuras nos ministérios simples
const minhasEscalasMin = () => minSimples().flatMap((m) => escalasMinProximas(m.id).filter((e) => naEscala(e)));
// ---- Ocupação: onde cada pessoa está escalada num dia (todos os ministérios)
const horaMin = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(h || ""); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const cultoHora = (mid, culto) => ((minById(mid)?.cultoHoras || {})[culto] || "");
function escalasNoDia(iso) {
  const out = [];
  const listas = { ...state.ocupMin, ...state.minEscalas };
  for (const [mid, lista] of Object.entries(listas)) {
    const m = minById(mid);
    if (!m || m.ativo === false) continue;
    for (const e of lista) {
      if (e.date !== iso) continue;
      const hora = cultoHora(mid, e.culto);
      out.push({ mid, id: e.id, culto: e.culto || "", hora, uids: e.pessoaIds || [],
        label: `${m.emoji || "⛪"} ${m.nome}${e.culto ? ` (${e.culto}${hora ? " · " + hora : ""})` : ""}` });
    }
  }
  for (const x of (isLouvor() ? state.schedules : state.ocupLouvor) || []) {
    if (x.date !== iso) continue;
    out.push({ mid: LOUVOR_ID, id: x.id, culto: "", hora: x.time || "", uids: x.participantIds || [],
      label: `🎤 Louvor (${x.title || "escala"}${x.time ? " · " + x.time : ""})` });
  }
  return out;
}
// Mesmo culto: horários a menos de 2h um do outro; sem horário, mesmo nome de culto
function mesmoCulto(a, b) {
  const ha = horaMin(a.hora), hb = horaMin(b.hora);
  if (ha != null && hb != null) return Math.abs(ha - hb) < 120;
  return !!a.culto && !!b.culto && norm(a.culto) === norm(b.culto);
}
// Onde mais a pessoa está escalada nesse dia. ref = a escala que está sendo montada {mid, id, culto, hora}
function ocupacoesDe(uid, iso, ref = {}) {
  if (!iso || !uid) return [];
  return escalasNoDia(iso)
    .filter((x) => x.uids.includes(uid) && !(x.mid === ref.mid && x.id && x.id === ref.id))
    .map((x) => ({ ...x, conflito: mesmoCulto(ref, x) }));
}
// Pessoas escaladas em dois lugares no mesmo culto (para quem lidera um dos lados)
function choquesEscalas(soMid = null) {
  if (!souLider() || !state.loaded.users) return [];
  const hoje = todayISO();
  const dias = new Set();
  for (const lista of [...Object.values(state.minEscalas), ...Object.values(state.ocupMin)]) for (const e of lista) if (e.date >= hoje) dias.add(e.date);
  for (const x of (isLouvor() ? state.schedules : state.ocupLouvor) || []) if (x.date >= hoje) dias.add(x.date);
  const out = [];
  for (const iso of [...dias].sort()) {
    const xs = escalasNoDia(iso);
    for (let i = 0; i < xs.length; i++) {
      for (let j = i + 1; j < xs.length; j++) {
        const a = xs[i], b = xs[j];
        if (!mesmoCulto(a, b)) continue;
        if (!isLiderMin(a.mid) && !isLiderMin(b.mid)) continue;
        if (soMid && a.mid !== soMid && b.mid !== soMid) continue;
        for (const uid of a.uids) {
          if (!b.uids.includes(uid)) continue;
          const u = userById(uid);
          if (u && u.active === false) continue;
          out.push({ date: iso, uid, name: u?.name || "Alguém", a, b });
        }
      }
    }
  }
  return out;
}
// Link para ajustar um dos lados (só o que a pessoa lidera)
function choqueAjusteHTML(x) {
  if (!isLiderMin(x.mid)) return "";
  const nome = x.mid === LOUVOR_ID ? "Louvor" : (minById(x.mid)?.nome || "");
  return x.mid === LOUVOR_ID
    ? `<a href="#/escala/${esc(x.id)}" class="${UI.secondary} px-3 py-2 text-xs">Ajustar ${esc(nome)}</a>`
    : `<button data-action="min-edit" data-mid="${esc(x.mid)}" data-id="${esc(x.id)}" class="${UI.secondary} px-3 py-2 text-xs">Ajustar ${esc(nome)}</button>`;
}
function choquesHTML(lista) {
  if (!lista.length) return "";
  return `
    <section class="mb-6 overflow-hidden rounded-3xl border-2 border-rose-300 bg-rose-50 shadow-lg shadow-rose-500/10 dark:border-rose-500/50 dark:bg-rose-500/10" role="alert" data-choques>
      <div class="flex items-center gap-3 bg-rose-600 px-5 py-3 text-white">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/20">${icon("alert", "h-5 w-5")}</span>
        <div class="min-w-0">
          <p class="font-extrabold">${lista.length} conflito${lista.length > 1 ? "s" : ""} de horário para ajustar</p>
          <p class="text-xs text-white/85">Pessoas escaladas em dois ministérios no mesmo culto.</p>
        </div>
      </div>
      <ul class="divide-y divide-rose-200 dark:divide-rose-500/20">
        ${lista.map((c) => `
          <li class="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center">
            <div class="flex min-w-0 flex-1 items-center gap-3">
              ${avatar({ id: c.uid, name: c.name }, "h-9 w-9 text-[10px]")}
              <div class="min-w-0">
                <p class="truncate text-sm font-bold text-slate-900 dark:text-white">${esc(c.name)} <span class="font-medium text-slate-500">· ${esc(capitalize(fmtDate(c.date, { weekday: "short", day: "2-digit", month: "2-digit" })))}</span></p>
                <p class="text-xs text-rose-700 dark:text-rose-300">${esc(c.a.label)} <b>e</b> ${esc(c.b.label)}</p>
              </div>
            </div>
            <div class="flex shrink-0 flex-wrap gap-2">${choqueAjusteHTML(c.a)}${choqueAjusteHTML(c.b)}</div>
          </li>`).join("")}
      </ul>
    </section>`;
}

// ---------------------------------------------------------------------
// Dados
// ---------------------------------------------------------------------
function stopMinisterios() {
  state.minListUnsub?.();
  state.minListUnsub = null;
  Object.values(state.minUnsubs).forEach((u) => u());
  state.minUnsubs = {};
  Object.values(state.pendUnsubs).forEach((u) => u());
  state.pendUnsubs = {}; state.pendencias = {};
  Object.values(state.ocupUnsubs).forEach((u) => u());
  state.ocupUnsubs = {}; state.ocupMin = {}; state.ocupLouvor = [];
  state.ministerios = []; state.minLoaded = false; state.minEscalas = {}; state.minEscalasLoaded = {};
}
function subscribeMinisterios() {
  stopMinisterios();
  const igId = state.igrejaId;
  state.minListUnsub = onSnapshot(igCol("ministerios"), (snap) => {
    if (state.igrejaId !== igId) return;
    state.ministerios = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    state.minLoaded = true;
    if (isAdmin() && !snap.docs.some((d) => d.id === LOUVOR_ID) && !igrejaReadOnly()) {
      setDoc(igDoc("ministerios", LOUVOR_ID), { nome: "Louvor", emoji: "🎤", tipo: "louvor", ordem: 0, criadoEm: serverTimestamp() }).catch(() => {});
    }
    syncMinEscalas();
    syncCodigoMinisterios();
    scheduleRefresh();
  }, (err) => {
    console.warn("ministerios", err);
    state.minLoaded = true;
    scheduleRefresh();
  });
}
// Assina as escalas só dos ministérios que a pessoa pode ver
function syncMinEscalas() {
  syncPendencias();
  syncOcupacoes();
  const want = new Set(minSimples().filter((m) => podeVerMin(m.id)).map((m) => m.id));
  for (const mid of Object.keys(state.minUnsubs)) {
    if (!want.has(mid)) { state.minUnsubs[mid](); delete state.minUnsubs[mid]; delete state.minEscalas[mid]; delete state.minEscalasLoaded[mid]; }
  }
  for (const mid of want) {
    if (state.minUnsubs[mid]) continue;
    state.minUnsubs[mid] = onSnapshot(igCol("ministerios", mid, "escalas"), (snap) => {
      state.minEscalas[mid] = snap.docs.map((d) => ({ id: d.id, _mid: mid, ...d.data() }));
      state.minEscalasLoaded[mid] = true;
      scheduleRefresh();
      updateMinBadge();
    }, (err) => {
      console.warn("escalas", mid, err);
      state.minEscalas[mid] = []; state.minEscalasLoaded[mid] = true;
      scheduleRefresh();
    });
  }
}
// Ocupação (só para líderes): escalas futuras dos ministérios que a pessoa não vê,
// usadas apenas para avisar conflitos de horário. Nada disso aparece nas telas.
function syncOcupacoes() {
  const lider = souLider();
  const want = new Set(lider ? minSimples().filter((m) => !podeVerMin(m.id)).map((m) => m.id) : []);
  if (lider && !isLouvor()) want.add("@louvor");
  for (const k of Object.keys(state.ocupUnsubs)) {
    if (!want.has(k)) { state.ocupUnsubs[k](); delete state.ocupUnsubs[k]; if (k === "@louvor") state.ocupLouvor = []; else delete state.ocupMin[k]; }
  }
  const desde = addDays(todayISO(), -1);
  for (const k of want) {
    if (state.ocupUnsubs[k]) continue;
    const ref = k === "@louvor" ? igCol("schedules") : igCol("ministerios", k, "escalas");
    state.ocupUnsubs[k] = onSnapshot(query(ref, where("date", ">=", desde)), (snap) => {
      const docs = snap.docs.map((d) => ({ id: d.id, _mid: k === "@louvor" ? LOUVOR_ID : k, ...d.data() }));
      if (k === "@louvor") state.ocupLouvor = docs; else state.ocupMin[k] = docs;
      scheduleRefresh();
    }, (err) => { console.warn("ocupacao", k, err); });
  }
}
// Pendências: de cada ministério que a pessoa pode ver (Louvor incluído)
function syncPendencias() {
  const want = new Set(ministerios().filter((m) => podeVerMin(m.id)).map((m) => m.id));
  for (const mid of Object.keys(state.pendUnsubs)) {
    if (!want.has(mid)) { state.pendUnsubs[mid](); delete state.pendUnsubs[mid]; delete state.pendencias[mid]; }
  }
  for (const mid of want) {
    if (state.pendUnsubs[mid]) continue;
    state.pendUnsubs[mid] = onSnapshot(igCol("ministerios", mid, "pendencias"), (snap) => {
      state.pendencias[mid] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      scheduleRefresh();
    }, (err) => { console.warn("pendencias", mid, err); state.pendencias[mid] = []; scheduleRefresh(); });
  }
}

// O código de convite leva a lista de ministérios (para quem vai entrar escolher)
function syncCodigoMinisterios() {
  if (!isAdmin() || !state.igreja?.codigo || DEMO) return;
  const lista = ministerios().map((m) => ({ id: m.id, nome: m.nome, emoji: m.emoji || "" }));
  const key = JSON.stringify(lista);
  if (state.minCodigoSync === key) return;
  state.minCodigoSync = key;
  setDoc(doc(db, "codigos", state.igreja.codigo), { igrejaId: state.igrejaId, nome: state.igreja.nome, ministerios: lista }).catch((err) => console.warn("codigo", err));
}
// Selo: minhas escalas (ministérios simples) nos próximos 30 dias sem confirmar
function updateMinBadge() {
  const limit = addDays(todayISO(), 30);
  const n = minhasEscalasMin().filter((e) => !confirmou(e) && e.date <= limit).length;
  $$("[data-min-badge]").forEach((el) => { el.textContent = n; el.classList.toggle("hidden", !n); });
}

// ---------------------------------------------------------------------
// Componentes
// ---------------------------------------------------------------------
function minPessoasHTML(e, { mini = false } = {}) {
  const ps = e.pessoas || [];
  if (!ps.length) return `<span class="text-sm font-bold text-rose-600 dark:text-rose-400">❌ Ninguém escalado</span>`;
  return `<span class="flex flex-wrap gap-1">${ps.map((p) => {
    const ok = confirmou(e, p.uid);
    const me = p.uid === myId();
    return `<span class="${UI.chip} whitespace-nowrap ${ok ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"} ${me ? "ring-2 ring-brand-400" : ""}" title="${ok ? "Confirmou" : "Ainda não confirmou"}">${ok ? "✅" : "⏳"} ${esc(mini ? firstName(p.nome) : p.nome)}${p.funcao ? ` <span class="opacity-70">· ${esc(p.funcao)}</span>` : ""}</span>`;
  }).join("")}</span>`;
}

function minRowHTML(e, { showMin = false } = {}) {
  const m = minById(e._mid);
  const S = MIN_STATUS[escStatus(e)];
  const mine = naEscala(e);
  const leader = isLiderMin(e._mid);
  const unav = (e.pessoaIds || []).some((u) => unavailabilityFor(u, e.date));
  return `
    <div class="flex items-start gap-3 rounded-2xl border-l-4 ${S.bar} bg-slate-50 p-2.5 dark:bg-slate-800/60">
      ${dateBlock(e.date, mine && e.date >= todayISO())}
      <div class="min-w-0 flex-1">
        <p class="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">${showMin && m ? `${esc(m.emoji || "⛪")} ${esc(m.nome)} · ` : ""}${esc(e.culto || "")}${e.titulo ? ` · <span class="italic">${esc(e.titulo)}</span>` : ""}</p>
        <div class="mt-1">${minPessoasHTML(e, { mini: true })}</div>
        ${e.obs ? `<p class="mt-1 text-xs text-slate-500">📝 ${esc(e.obs)}</p>` : ""}
        ${unav && leader ? `<p class="mt-1"><span class="${UI.chip} bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">⚠ alguém marcou indisponível</span></p>` : ""}
      </div>
      <div class="flex shrink-0 flex-col items-end gap-1">
        ${mine && e.date >= todayISO() && exigeConfirmacao(e._mid) ? `<button data-action="min-confirm" data-mid="${e._mid}" data-id="${e.id}" class="rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${confirmou(e) ? "bg-slate-200 text-slate-600 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200" : "bg-emerald-600 text-white hover:bg-emerald-700"}">${confirmou(e) ? "Desfazer" : "Confirmar"}</button>` : ""}
        ${leader ? `<div class="flex">
          ${(e.pessoas || []).length ? `<button data-action="min-aviso" data-mid="${e._mid}" data-id="${e.id}" class="${UI.iconBtn} h-8 w-8" title="Avisar pelo WhatsApp" aria-label="Avisar">${icon("bell", "h-4 w-4")}</button>` : ""}
          <button data-action="min-edit" data-mid="${e._mid}" data-id="${e.id}" class="${UI.iconBtn} h-8 w-8" title="Editar" aria-label="Editar">${icon("edit", "h-4 w-4")}</button>
        </div>` : ""}
      </div>
    </div>`;
}

// Cartões do Início: minhas próximas escalas nos outros ministérios (até 14 dias)
function dashMinHTML() {
  const mine = minhasEscalasMin().filter((e) => daysUntil(e.date) <= 14).sort((a, b) => escKey(a).localeCompare(escKey(b)));
  if (!mine.length) return "";
  return `<div class="mb-6 space-y-2">${mine.slice(0, 4).map((e) => {
    const m = minById(e._mid) || {};
    const d = daysUntil(e.date);
    const ok = confirmou(e);
    const minha = (e.pessoas || []).find((p) => p.uid === myId());
    return `
      <a href="#/ministerio/${e._mid}" class="flex items-center gap-3 rounded-2xl border-l-4 ${ok ? "border-l-emerald-500" : "border-l-amber-500"} bg-white p-3 shadow-sm ring-1 ring-slate-200/70 transition hover:bg-slate-50 dark:bg-slate-900 dark:ring-slate-800 dark:hover:bg-slate-800/60">
        <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-900 text-lg text-white dark:bg-slate-700">${esc(m.emoji || "⛪")}</span>
        <span class="min-w-0 flex-1">
          <span class="block text-xs font-semibold text-slate-500">${esc(m.nome || "Ministério")} · ${d === 0 ? "hoje" : d === 1 ? "amanhã" : `em ${d} dias`}${minha?.funcao ? ` · ${esc(minha.funcao)}` : ""}</span>
          <span class="block truncate text-sm font-bold text-slate-900 dark:text-white">${esc(capitalize(fmtDate(e.date, { weekday: "long", day: "2-digit", month: "2-digit" })))} · ${esc(e.culto || "")}</span>
        </span>
        ${ok ? `<span class="${UI.chip} ${MIN_STATUS.ok.chip}">✅ Confirmado</span>`
          : `<button data-action="min-confirm" data-mid="${e._mid}" data-id="${e.id}" class="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">Confirmar</button>`}
      </a>`;
  }).join("")}</div>`;
}

// Início de quem não é do Louvor: próximas escalas dos seus ministérios
function dashMinOutrosHTML() {
  const mins = minVisiveis().filter((m) => m.tipo !== "louvor");
  if (!mins.length) return emptyState("⛪", "Você ainda não participa de nenhum ministério", "Escolha os seus em Meu perfil.", `<a href="#/perfil" class="${UI.primary}">Ir para Meu perfil</a>`);
  return mins.map((m) => {
    const prox = escalasMinProximas(m.id).sort((a, b) => escKey(a).localeCompare(escKey(b))).slice(0, 3);
    return `
      <div class="mb-6">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">${esc(m.emoji || "⛪")} Próximas · ${esc(m.nome)}</h2>
          <a href="#/ministerio/${esc(m.id)}" class="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">Ver tudo</a>
        </div>
        ${prox.length ? `<div class="space-y-2">${prox.map((e) => minRowHTML(e)).join("")}</div>`
          : `<p class="${UI.card} p-4 text-sm text-slate-500">Nenhuma escala marcada ainda.</p>`}
      </div>`;
  }).join("");
}

// ---- Pendências do ministério (lista de tarefas com checkbox)
//   Admin e o líder do ministério cadastram e gerenciam; quem participa só vê.
const podeGerirPend = (mid) => isLiderMin(mid) && !igrejaReadOnly();
const tsMsPend = (t) => (t?.toMillis ? t.toMillis() : typeof t === "number" ? t : 0);
function pendOrdenadas(mid) {
  const l = state.pendencias[mid] || [];
  const abertas = l.filter((x) => !x.feito).sort((a, b) => (a.prazo || "9999").localeCompare(b.prazo || "9999") || tsMsPend(a.criadoEm) - tsMsPend(b.criadoEm));
  const feitas = l.filter((x) => x.feito).sort((a, b) => tsMsPend(b.feitoEm) - tsMsPend(a.feitoEm));
  return { abertas, feitas };
}
// Moldura (fixa): o campo de digitar não se perde quando a lista atualiza
function pendCardHTML(mid) {
  return `
    <section class="${UI.card} p-5" data-pend="${esc(mid)}">
      <div class="mb-3 flex items-center justify-between gap-2">
        <h2 class="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">📋 Pendências <span data-pend-count class="hidden rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold normal-case tracking-normal text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"></span></h2>
        ${podeGerirPend(mid) ? "" : `<span class="text-xs text-slate-400">Só a liderança edita</span>`}
      </div>
      ${podeGerirPend(mid) ? `
        <form data-pend-form class="mb-3 flex flex-wrap gap-2" novalidate>
          <input name="texto" maxlength="300" autocomplete="off" placeholder="Nova pendência (ex.: comprar pilhas)" class="${UI.input} min-w-[12rem] flex-1">
          <input name="prazo" type="date" title="Prazo (opcional)" class="${UI.input} !w-auto">
          <button type="submit" class="${UI.primary}">${icon("plus", "h-4 w-4")} Adicionar</button>
        </form>` : ""}
      <div data-pend-list></div>
    </section>`;
}
function pendItemHTML(mid, x, gerir) {
  const atrasada = !x.feito && x.prazo && x.prazo < todayISO();
  const prazo = x.prazo ? `<span class="${UI.chip} ${atrasada ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}">${atrasada ? "⚠ venceu " : "até "}${esc(fmtDate(x.prazo, { day: "2-digit", month: "2-digit" }))}</span>` : "";
  const quem = x.feito && x.feitoPorNome ? `<span class="block text-[11px] text-slate-400">Concluída por ${esc(firstName(x.feitoPorNome))}${x.feitoEm ? ` em ${esc(new Date(tsMsPend(x.feitoEm)).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }))}` : ""}</span>` : "";
  return `
    <li class="group flex items-start gap-3 rounded-xl px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/60">
      <input type="checkbox" data-pend-check="${esc(x.id)}" data-mid="${esc(mid)}" ${x.feito ? "checked" : ""} ${gerir ? "" : "disabled"}
        aria-label="${x.feito ? "Reabrir" : "Concluir"}: ${esc(x.texto)}"
        class="mt-0.5 h-5 w-5 shrink-0 rounded-md accent-emerald-600 ${gerir ? "cursor-pointer" : "cursor-not-allowed opacity-70"}">
      <span class="min-w-0 flex-1">
        <span class="text-sm ${x.feito ? "text-slate-400 line-through" : "font-medium text-slate-800 dark:text-slate-100"}">${esc(x.texto)}</span>
        ${prazo ? ` ${prazo}` : ""}${quem}
      </span>
      ${gerir ? `
        <span class="flex shrink-0 gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button type="button" data-action="pend-edit" data-mid="${esc(mid)}" data-id="${esc(x.id)}" class="${UI.iconBtn} h-8 w-8" aria-label="Editar">${icon("edit", "h-4 w-4")}</button>
          <button type="button" data-action="pend-del" data-mid="${esc(mid)}" data-id="${esc(x.id)}" class="${UI.iconBtn} h-8 w-8 hover:text-rose-600" aria-label="Excluir">${icon("trash", "h-4 w-4")}</button>
        </span>` : ""}
    </li>`;
}
// Atualiza a lista dentro da moldura (e liga o formulário uma vez)
function refreshPend(root) {
  const box = root?.querySelector("[data-pend]");
  if (!box) return;
  const mid = box.dataset.pend;
  const gerir = podeGerirPend(mid);
  const form = box.querySelector("[data-pend-form]");
  if (form && !form._ok) {
    form._ok = true;
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const texto = form.texto.value.trim();
      if (!texto) return toast("Escreva a pendência.", "warning");
      const btn = form.querySelector("button[type=submit]");
      try {
        await withBusy(btn, () => addDoc(igCol("ministerios", mid, "pendencias"), {
          texto, feito: false, prazo: form.prazo.value || "",
          criadoEm: serverTimestamp(), criadoPor: myId(), criadoPorNome: state.profile.name
        }));
        form.reset(); form.texto.focus();
      } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
    });
  }
  const list = box.querySelector("[data-pend-list]");
  if (!(mid in state.pendencias)) { list.innerHTML = `<p class="text-xs text-slate-400">Carregando…</p>`; return; }
  const { abertas, feitas } = pendOrdenadas(mid);
  const cnt = box.querySelector("[data-pend-count]");
  cnt.textContent = `${abertas.length} aberta${abertas.length === 1 ? "" : "s"}`;
  cnt.classList.toggle("hidden", !abertas.length);
  state.filters.pendFeitas ||= {};
  list.innerHTML = `
    ${abertas.length ? `<ul class="-mx-2 space-y-0.5">${abertas.map((x) => pendItemHTML(mid, x, gerir)).join("")}</ul>`
      : `<p class="rounded-xl border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500 dark:border-slate-700">${feitas.length ? "Tudo em dia! 🎉" : gerir ? "Nenhuma pendência. Use o campo acima para anotar o que precisa ser feito." : "Nenhuma pendência no momento."}</p>`}
    ${feitas.length ? `
      <details data-pend-feitas class="mt-3" ${state.filters.pendFeitas[mid] ? "open" : ""}>
        <summary class="cursor-pointer select-none text-xs font-semibold text-slate-500 hover:text-brand-600">Concluídas (${feitas.length})</summary>
        <ul class="-mx-2 mt-1 space-y-0.5">${feitas.map((x) => pendItemHTML(mid, x, gerir)).join("")}</ul>
      </details>` : ""}`;
  list.querySelector("[data-pend-feitas]")?.addEventListener("toggle", (ev) => { state.filters.pendFeitas[mid] = ev.target.open; });
}
// Marcar / desmarcar
document.addEventListener("change", async (ev) => {
  const cb = ev.target.closest?.("[data-pend-check]");
  if (!cb) return;
  const mid = cb.dataset.mid, id = cb.dataset.pendCheck;
  if (!podeGerirPend(mid)) { cb.checked = !cb.checked; return; }
  cb.disabled = true;
  try {
    await updateDoc(igDoc("ministerios", mid, "pendencias", id), cb.checked
      ? { feito: true, feitoEm: serverTimestamp(), feitoPor: myId(), feitoPorNome: state.profile.name }
      : { feito: false, feitoEm: deleteField(), feitoPor: deleteField(), feitoPorNome: deleteField() });
    if (cb.checked) toast("Pendência concluída ✅");
  } catch (err) { cb.checked = !cb.checked; cb.disabled = false; console.error(err); toast(firebaseErrorMessage(err), "error"); }
});
function openPendEdit(mid, id) {
  const x = (state.pendencias[mid] || []).find((p) => p.id === id);
  if (!x || !podeGerirPend(mid)) return;
  const m = openModal({
    title: "Editar pendência", size: "sm",
    body: `<form class="space-y-4" novalidate>
      <div><label class="${UI.label}">Pendência *</label><textarea name="texto" rows="3" maxlength="300" class="${UI.input}">${esc(x.texto)}</textarea></div>
      <div><label class="${UI.label}">Prazo (opcional)</label><input name="prazo" type="date" value="${esc(x.prazo || "")}" class="${UI.input}"></div>
    </form>`,
    footer: `<button data-cancel class="${UI.secondary}">Cancelar</button><button data-save class="${UI.primary}">${icon("check", "h-4 w-4")} Salvar</button>`
  });
  const form = $("form", m.el);
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  $("[data-save]", m.el).addEventListener("click", async (ev) => {
    const texto = form.texto.value.trim();
    if (!texto) return toast("Escreva a pendência.", "warning");
    try {
      await withBusy(ev.currentTarget, () => updateDoc(igDoc("ministerios", mid, "pendencias", id), { texto, prazo: form.prazo.value || "", atualizadoEm: serverTimestamp() }));
      m.close(); toast("Pendência atualizada!");
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}
async function excluirPend(mid, id) {
  const x = (state.pendencias[mid] || []).find((p) => p.id === id);
  if (!x || !podeGerirPend(mid)) return;
  if (!(await confirmDialog(`Excluir a pendência <b>${esc(x.texto)}</b>?`, { title: "Excluir pendência", confirmText: "Excluir", danger: true }))) return;
  try { await deleteDoc(igDoc("ministerios", mid, "pendencias", id)); toast("Pendência excluída."); }
  catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
}

// ---------------------------------------------------------------------
// Telas
// ---------------------------------------------------------------------
routes.ministerios = {
  render(el) {
    el.innerHTML = `
      ${pageHeader("Ministérios", `Os ministérios de ${esc(igrejaNome())}`, isAdmin() ? `<button data-action="min-admin" class="${UI.primary}">${icon("edit", "h-4 w-4")} Gerenciar ministérios</button>` : "")}
      <div data-min-list></div>`;
    this.refresh(el);
  },
  refresh(el) {
    const box = $("[data-min-list]", el);
    if (!box) return this.render(el);
    if (!state.minLoaded) { box.innerHTML = loadingBlock(); return; }
    const vis = minVisiveis();
    const outros = isAdmin() ? [] : ministerios().filter((m) => !podeVerMin(m.id));
    const meus = vis.filter((m) => participa(m.id) || lideraMin(m.id));
    const demais = vis.filter((m) => !meus.includes(m));
    const titulo = (t) => `<h2 class="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">${t}</h2>`;
    const grade = (lista) => `<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">${lista.map(card).join("")}</div>`;
    const card = (m) => {
        const louvor = m.tipo === "louvor";
        const prox = louvor
          ? (state.schedules || []).filter((s) => s.date >= todayISO() && (s.participantIds || []).includes(myId())).sort(bySchedAsc)[0]
          : escalasMinProximas(m.id).find((e) => naEscala(e));
        const pend = louvor ? 0 : escalasMinProximas(m.id).filter((e) => naEscala(e) && !confirmou(e) && e.date <= addDays(todayISO(), 30)).length;
        const lid = minLideres(m.id);
        return `
          <a href="${louvor ? "#/escalas" : `#/ministerio/${m.id}`}" class="${UI.card} block p-5 transition hover:-translate-y-0.5 hover:shadow-md">
            <div class="flex items-center gap-3">
              <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-2xl dark:bg-brand-500/10">${esc(m.emoji || "⛪")}</span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-lg font-extrabold text-slate-900 dark:text-white">${esc(m.nome)}</span>
                <span class="block truncate text-xs text-slate-500">${minEquipe(m.id).length} pessoa(s)${lid.length ? ` · Líder: ${esc(lid.map((u) => firstName(u.name)).join(", "))}` : ""}</span>
              </span>
              ${pend ? `<span class="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white">${pend}</span>` : ""}
            </div>
            <p class="mt-3 text-sm ${prox ? "font-semibold text-slate-700 dark:text-slate-200" : "text-slate-400"}">${prox
              ? `📅 Sua próxima: ${esc(capitalize(fmtDate(prox.date, { weekday: "short", day: "2-digit", month: "2-digit" })))}${louvor ? ` · ${esc(prox.title || "")}` : ` · ${esc(prox.culto || "")}`}`
              : "Você não tem escala marcada."}</p>
            ${(() => { const n = (state.pendencias[m.id] || []).filter((x) => !x.feito).length; return n ? `<p class="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">📋 ${n} pendência${n === 1 ? "" : "s"} em aberto</p>` : ""; })()}
            ${isLiderMin(m.id) ? `<p class="mt-2 text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">${isAdmin() ? "Admin" : "Você é líder"}</p>` : ""}
          </a>`;
    };
    box.innerHTML = `
      ${vis.length ? (meus.length && demais.length
        ? `<section>${titulo("Meus ministérios")}${grade(meus)}</section><section class="mt-8">${titulo("Outros ministérios")}${grade(demais)}</section>`
        : `${meus.length ? titulo("Meus ministérios") : ""}${grade(vis)}`) : emptyState("⛪", "Você ainda não participa de nenhum ministério", "Escolha os seus em Meu perfil.", `<a href="#/perfil" class="${UI.primary}">Ir para Meu perfil</a>`)}
      ${outros.length ? `<p class="mt-6 text-xs text-slate-500">Outros ministérios da igreja: ${outros.map((m) => esc(`${m.emoji || ""} ${m.nome}`)).join(" · ")}. Para participar, marque em <a href="#/perfil" class="font-semibold text-brand-600 hover:underline dark:text-brand-400">Meu perfil</a>.</p>` : ""}`;
  }
};

routes.ministerio = {
  render(el, mid) {
    const m = minById(mid);
    if (state.minLoaded && (!m || m.tipo === "louvor")) { location.hash = m ? "#/escalas" : "#/ministerios"; return; }
    if (!m) { el.innerHTML = loadingBlock(); return; }
    if (!podeVerMin(mid)) {
      el.innerHTML = pageHeader(`${esc(m.emoji || "⛪")} ${esc(m.nome)}`) + emptyState("🔒", "Você não participa deste ministério", "Para ver as escalas, marque este ministério em Meu perfil.", `<a href="#/perfil" class="${UI.primary}">Ir para Meu perfil</a>`);
      return;
    }
    const leader = isLiderMin(mid);
    state.filters.min[mid] ||= { ym: todayISO().slice(0, 7) };
    el.innerHTML = `
      ${pageHeader(`${esc(m.emoji || "⛪")} ${esc(m.nome)}`, `<a href="#/ministerios" class="hover:underline">Ministérios</a> · ${esc(igrejaNome())}`, leader ? `
        <button data-action="min-resumo" data-mid="${mid}" class="${UI.secondary}">💬 Resumo para o grupo</button>
        <button data-action="min-config" data-mid="${mid}" class="${UI.secondary}">${icon("bell", "h-4 w-4")} Configurar</button>
        <button data-action="min-new" data-mid="${mid}" class="${UI.primary}">${icon("plus", "h-4 w-4")} Nova escala</button>` : "")}
      <div data-min-choques></div>
      <div data-min-mine></div>
      <div class="grid gap-5 lg:grid-cols-5">
        <section class="${UI.card} p-3 sm:p-5 lg:col-span-3" data-min-cal></section>
        <section class="${UI.card} flex flex-col p-5 lg:col-span-2" data-min-next></section>
      </div>
      <div class="mt-5">${pendCardHTML(mid)}</div>
      <div class="mt-5 grid gap-5 lg:grid-cols-2">
        <section class="${UI.card} p-5" data-min-stats></section>
        <section class="${UI.card} p-5" data-min-team></section>
      </div>`;
    this.refresh(el, mid);
  },
  refresh(el, mid = state.currentView?.param) {
    const cal = $("[data-min-cal]", el);
    const m = minById(mid);
    if (!cal || !m || !podeVerMin(mid)) return this.render(el, mid);
    if (!state.minEscalasLoaded[mid] || !state.loaded.users) { cal.innerHTML = loadingBlock(); return; }
    const f = state.filters.min[mid];
    const today = todayISO();
    const leader = isLiderMin(mid);
    refreshPend(el);
    $("[data-min-choques]", el).innerHTML = leader ? choquesHTML(choquesEscalas(mid)) : "";

    // Minha próxima escala
    const mine = escalasMinProximas(mid).filter((e) => naEscala(e));
    const e0 = mine[0];
    $("[data-min-mine]", el).innerHTML = e0 ? (() => {
      const d = daysUntil(e0.date);
      const minha = (e0.pessoas || []).find((p) => p.uid === myId());
      return `
      <section class="mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-slate-800 to-slate-950 p-5 text-white shadow-lg dark:from-slate-800 dark:to-black">
        <p class="text-xs font-semibold uppercase tracking-wider text-white/60">${esc(m.emoji || "⛪")} Sua próxima escala</p>
        <div class="mt-2 flex items-center gap-4">
          <div class="min-w-0 flex-1">
            <p class="text-xl font-extrabold">${esc(capitalize(fmtLong(e0.date)))}</p>
            <p class="text-sm text-white/80">${esc(e0.culto || "")}${e0.titulo ? " · " + esc(e0.titulo) : ""}${minha?.funcao ? ` · ${esc(minha.funcao)}` : ""}</p>
            ${mine.filter((x) => !confirmou(x)).length > 1 ? `<p class="mt-1 text-xs text-white/70">${mine.filter((x) => !confirmou(x)).length} escalas sem confirmar</p>` : ""}
          </div>
          <span class="shrink-0 rounded-2xl bg-white/10 px-3 py-2 text-center">${d === 0 ? `<span class="block text-base font-extrabold">HOJE</span>` : `<span class="block text-2xl font-extrabold leading-none">${d}</span><span class="text-[10px] font-semibold uppercase">${d === 1 ? "dia" : "dias"}</span>`}</span>
        </div>
        ${!confirmou(e0) ? `<button data-action="min-confirm" data-mid="${mid}" data-id="${e0.id}" class="${UI.btn} mt-4 w-full bg-emerald-500 text-white hover:bg-emerald-600">${icon("check", "h-4 w-4")} Confirmar presença</button>` : `<p class="mt-3 text-sm font-semibold text-emerald-300">✅ Presença confirmada</p>`}
      </section>`;
    })() : "";

    // Calendário
    cal.innerHTML = calendarHTML(f.ym, (iso) => {
      const items = escalasMinOn(mid, iso);
      return `
        <button type="button" data-min-day="${iso}" class="flex min-h-[3.25rem] flex-col items-stretch rounded-xl border border-transparent p-1 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60 sm:min-h-[5.5rem] sm:p-1.5 ${iso < today ? "opacity-60" : ""}">
          <span class="mx-auto grid h-6 w-6 place-items-center rounded-full text-xs font-bold sm:mx-0 ${iso === today ? "bg-brand-600 text-white" : "text-slate-700 dark:text-slate-200"}">${parseISO(iso).getDate()}</span>
          <span class="mt-1 flex flex-wrap justify-center gap-0.5 sm:hidden">${items.map((e) => `<span class="h-1.5 w-1.5 rounded-full ${MIN_STATUS[escStatus(e)].dot}"></span>`).join("")}</span>
          <span class="mt-1 hidden space-y-0.5 sm:block">
            ${items.slice(0, 3).map((e) => { const S = MIN_STATUS[escStatus(e)]; return `<span class="block truncate rounded px-1 text-[10px] font-semibold ${S.cell}" title="${esc(e.culto)}">${S.emoji} ${esc(e.culto || "")}</span>`; }).join("")}
            ${items.length > 3 ? `<span class="block px-1 text-[10px] text-slate-400">+${items.length - 3}</span>` : ""}
          </span>
        </button>`;
    }) + `
      <div class="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
        ${Object.values(MIN_STATUS).map((s) => `<span class="inline-flex items-center gap-1"><span class="h-2 w-2 rounded-full ${s.dot}"></span>${s.label}</span>`).join("")}
        <span class="ml-auto">Toque em um dia para ver${leader ? " ou criar" : ""} a escala</span>
      </div>`;
    bindCalendarNav(cal, () => f.ym, (v) => { f.ym = v; }, () => this.refresh(el, mid));
    $$("[data-min-day]", cal).forEach((b) => b.addEventListener("click", () => openMinDay(mid, b.dataset.minDay)));

    // Próximas
    const next = escalasMinProximas(mid);
    $("[data-min-next]", el).innerHTML = `
      <h2 class="mb-3 flex items-center justify-between text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Próximas escalas <span class="text-xs font-semibold normal-case tracking-normal">${next.length}</span></h2>
      ${next.length ? `<div class="thin-scroll -mr-2 max-h-[32rem] space-y-2 overflow-y-auto pr-2">${next.map((e) => minRowHTML(e)).join("")}</div>`
        : emptyState(m.emoji || "⛪", "Nenhuma escala futura", leader ? "Toque em Nova escala ou em um dia do calendário." : "")}`;

    // Participações no mês
    const team = minEquipe(mid);
    const counts = new Map(team.map((u) => [u.id, { user: u, n: 0 }]));
    for (const e of escalasMin(mid).filter((x) => x.date?.startsWith(f.ym))) {
      for (const p of e.pessoas || []) {
        if (!counts.has(p.uid)) counts.set(p.uid, { user: userById(p.uid) || { name: p.nome }, n: 0 });
        counts.get(p.uid).n++;
      }
    }
    const rows = [...counts.values()].sort((a, b) => b.n - a.n || String(a.user.name).localeCompare(String(b.user.name), "pt-BR"));
    $("[data-min-stats]", el).innerHTML = `
      <h2 class="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">📊 Participações · ${esc(capitalize(fmtMonthYear(f.ym + "-01")))}</h2>
      ${rows.length ? `<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">${rows.map((r) => `
        <div class="flex items-center gap-2 rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
          ${avatar(r.user, "h-8 w-8 text-[10px]")}
          <span class="min-w-0 flex-1 truncate text-xs font-semibold">${esc(firstName(r.user.name))}</span>
          <span class="text-lg font-extrabold ${r.n ? "text-slate-900 dark:text-white" : "text-slate-300 dark:text-slate-600"}">${r.n}</span>
        </div>`).join("")}</div>` : `<p class="text-sm text-slate-500">Ninguém na equipe ainda.</p>`}`;

    // Equipe
    $("[data-min-team]", el).innerHTML = `
      <h2 class="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">👥 Equipe <span class="font-semibold normal-case tracking-normal">(${team.length})</span></h2>
      <ul class="space-y-2">${team.map((u) => `
        <li class="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
          ${avatar(u)}
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-semibold">${esc(u.name)}${u.id === myId() ? ` <span class="text-[10px] font-bold text-brand-600">você</span>` : ""}${lideraMin(mid, u) ? ` <span class="${UI.chip} ml-1 bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Líder</span>` : ""}</p>
            <p class="flex flex-wrap gap-x-3 text-[11px] text-slate-500">
              ${u.phone ? `<span>📱 ${esc(formatPhone(u.phone))}</span>` : `<span class="italic">sem telefone</span>`}
              ${whatsLiberado() && (leader || u.id === myId()) ? (u.whatsLembretes === true ? `<span class="font-semibold text-emerald-600 dark:text-emerald-400">💬 lembrete no WhatsApp</span>` : `<span class="text-slate-400">sem lembrete no WhatsApp</span>`) : ""}
            </p>
          </div>
          ${u.phone && u.id !== myId() ? `<a href="${waLink(u.phone)}" target="_blank" rel="noopener" class="${UI.iconBtn} h-8 w-8 text-emerald-600" title="WhatsApp" aria-label="WhatsApp">${icon("phone", "h-4 w-4")}</a>` : ""}
        </li>`).join("")}</ul>
      <p class="mt-3 text-xs text-slate-500">Quem participa marca este ministério em <b>Meu perfil</b>${isAdmin() ? `; você também pode marcar em <a href="#/membros" class="font-semibold text-brand-600 hover:underline dark:text-brand-400">Membros</a>` : ""}.</p>`;
  }
};

// ---------------------------------------------------------------------
// Modais e ações
// ---------------------------------------------------------------------
const escalaMin = (mid, id) => (state.minEscalas[mid] || []).find((e) => e.id === id);

function openMinDay(mid, iso) {
  const items = escalasMinOn(mid, iso);
  const leader = isLiderMin(mid);
  if (!items.length && leader) return openMinForm(mid, null, { date: iso });
  const m = openModal({
    title: capitalize(fmtLong(iso)),
    body: items.length ? `<div class="space-y-2">${items.map((e) => minRowHTML(e)).join("")}</div>` : `<p class="text-sm text-slate-500">Nenhuma escala neste dia.</p>`,
    footer: leader ? `<button data-add class="${UI.primary}">${icon("plus", "h-4 w-4")} Adicionar escala neste dia</button>` : ""
  });
  $("[data-add]", m.el)?.addEventListener("click", () => { m.close(); openMinForm(mid, null, { date: iso }); });
  m.el.addEventListener("click", (ev) => { if (ev.target.closest("[data-action^='min-']")) m.close(); });
}

// ---- Lista suspensa arredondada no lugar do <select> nativo (que o navegador desenha quadrado).
// O <select> continua no formulário (escondido): quem lê .value e ouve "change" não muda nada.
// Se as opções do select mudarem, chame sel._rsSync() para atualizar o texto do botão.
function roundSelect(sel) {
  if (!sel || sel._rsSync) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-haspopup", "listbox");
  btn.className = `${sel.className} flex items-center gap-2 text-left`;
  sel.classList.add("hidden");
  sel.after(btn);
  let panel = null;
  const sync = () => {
    const o = sel.options[sel.selectedIndex];
    const vazio = (!o || o.value === "") && !("rsAcao" in sel.dataset);
    btn.innerHTML = `<span class="min-w-0 flex-1 truncate ${vazio ? "text-slate-400" : ""}">${esc(o ? o.text : "")}</span>
      <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4 shrink-0 text-slate-400"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/></svg>`;
  };
  const close = () => {
    if (!panel) return;
    panel.remove(); panel = null;
    btn.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", fora, true);
    document.removeEventListener("keydown", tecla, true);
    window.removeEventListener("resize", close);
    document.removeEventListener("scroll", rolar, true);
  };
  const rolar = (ev) => { if (panel && !panel.contains(ev.target)) close(); };
  const fora = (ev) => { if (panel && !panel.contains(ev.target) && !btn.contains(ev.target)) close(); };
  const tecla = (ev) => { if (ev.key === "Escape") { ev.stopPropagation(); close(); btn.focus(); } };
  const escolher = (i) => {
    close();
    if (sel.selectedIndex !== i) { sel.selectedIndex = i; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    sync(); btn.focus();
  };
  btn.addEventListener("click", () => {
    if (panel) return close();
    const r = btn.getBoundingClientRect();
    const larg = Math.max(r.width, 180);
    const baixo = window.innerHeight - r.bottom;
    const altura = Math.min(288, Math.max(baixo, r.top) - 16);
    const paraCima = baixo < 200 && r.top > baixo;
    panel = document.createElement("div");
    panel.setAttribute("role", "listbox");
    panel.className = "thin-scroll fixed z-[60] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/15 animate-fade dark:border-slate-700 dark:bg-slate-800";
    Object.assign(panel.style, {
      left: `${Math.min(r.left, window.innerWidth - larg - 8)}px`, width: `${larg}px`, maxHeight: `${altura}px`,
      ...(paraCima ? { bottom: `${window.innerHeight - r.top + 6}px` } : { top: `${r.bottom + 6}px` })
    });
    panel.innerHTML = [...sel.options].map((o, i) => `
      <button type="button" role="option" data-i="${i}" ${o.disabled ? "disabled" : ""} aria-selected="${i === sel.selectedIndex}"
        class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm outline-none transition hover:bg-brand-50 focus-visible:bg-brand-50 disabled:opacity-40 dark:hover:bg-brand-500/10 dark:focus-visible:bg-brand-500/10
          ${i === sel.selectedIndex ? "font-semibold text-brand-700 dark:text-brand-200" : o.value === "" ? "text-slate-400" : "text-slate-700 dark:text-slate-200"}">
        <span class="min-w-0 flex-1 truncate">${esc(o.text)}</span>${o.dataset.vezes !== undefined ? `<span class="shrink-0 rounded-full px-1.5 text-[10.5px] font-bold leading-[18px] ${vezesCls(Number(o.dataset.vezes))}" title="${esc(o.dataset.vezesTitle || "")}">${esc(o.dataset.vezes)}× no mês</span>` : ""}${i === sel.selectedIndex && o.value !== "" ? icon("check", "h-4 w-4 shrink-0") : ""}
      </button>`).join("");
    panel.addEventListener("click", (ev) => { const b = ev.target.closest("[data-i]"); if (b && !b.disabled) escolher(Number(b.dataset.i)); });
    panel.addEventListener("keydown", (ev) => {
      const itens = [...panel.querySelectorAll("[data-i]:not(:disabled)")];
      const k = itens.indexOf(document.activeElement);
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); itens[Math.max(0, Math.min(itens.length - 1, k + (ev.key === "ArrowDown" ? 1 : -1)))]?.focus(); }
    });
    document.body.appendChild(panel);
    btn.setAttribute("aria-expanded", "true");
    (panel.querySelector('[aria-selected="true"]') || panel.querySelector("[data-i]:not(:disabled)"))?.focus({ preventScroll: true });
    panel.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    setTimeout(() => {
      document.addEventListener("pointerdown", fora, true);
      document.addEventListener("keydown", tecla, true);
      window.addEventListener("resize", close);
      document.addEventListener("scroll", rolar, true);
    });
  });
  sel.addEventListener("change", sync);
  sel._rsSync = sync;
  sync();
}

function openMinForm(mid, existing = null, prefill = {}) {
  const min = minById(mid);
  if (!min || !isLiderMin(mid)) return;
  const e = existing || { date: prefill.date || todayISO(), culto: minCultos(min)[0], titulo: "", obs: "", pessoas: [] };
  const cultos = minCultos(min).includes(e.culto) || !e.culto ? minCultos(min) : [...minCultos(min), e.culto];
  const funcoes = min.funcoes || [];
  let pessoas = (e.pessoas || []).map((p) => ({ ...p }));
  const team = minEquipe(mid);
  const m = openModal({
    title: existing ? `Editar escala · ${min.nome}` : `Nova escala · ${min.nome}`,
    size: "lg",
    body: `
      <form class="space-y-4" novalidate>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${UI.label}">Data *</label><input name="date" type="date" required value="${esc(e.date)}" class="${UI.input}"></div>
          <div><label class="${UI.label}">Culto</label><select name="culto" class="${UI.input}">${cultos.map((c) => `<option ${c === e.culto ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
        </div>
        <div><label class="${UI.label}">Nome da escala (opcional)</label><input name="titulo" maxlength="120" value="${esc(e.titulo || "")}" placeholder="Ex.: Santa Ceia" class="${UI.input}"></div>
        <div>
          <label class="${UI.label}">Pessoas escaladas</label>
          <div data-rows class="space-y-2"></div>
          <div data-add-wrap class="mt-2"></div>
          ${!team.length ? `<p class="mt-1.5 text-xs text-slate-500">Ninguém participa deste ministério ainda. As pessoas marcam o ministério em Meu perfil (ou o Admin, em Membros).</p>` : ""}
        </div>
        <div><label class="${UI.label}">Observação (opcional)</label><textarea name="obs" rows="2" maxlength="1000" class="${UI.input}" placeholder="Ex.: chegar 30 min antes">${esc(e.obs || "")}</textarea></div>
        ${existing ? `<p class="text-xs text-slate-500">Quem continuar na escala mantém a confirmação. Quem entrar agora começa como "aguardando".</p>` : ""}
      </form>`,
    footer: `
      ${existing ? `<button data-del class="${UI.danger} mr-auto">${icon("trash", "h-4 w-4")} Excluir</button>` : ""}
      <button data-cancel class="${UI.secondary}">Cancelar</button>
      <button data-save class="${UI.primary}">${icon("check", "h-4 w-4")} Salvar</button>`
  });
  const form = $("form", m.el);
  const refAtual = () => ({ mid, id: existing?.id, culto: form.culto.value, hora: cultoHora(mid, form.culto.value) });
  const draw = () => {
    const date = form.date.value;
    $("[data-rows]", m.el).innerHTML = pessoas.length ? pessoas.map((p, i) => {
      const un = unavailabilityFor(p.uid, date);
      const outras = ocupacoesDe(p.uid, date, refAtual());
      const choque = outras.filter((x) => x.conflito), mesmoDia = outras.filter((x) => !x.conflito);
      return `
        <div class="rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
          <div class="flex items-center gap-2">
            ${avatar(userById(p.uid) || { name: p.nome }, "h-8 w-8 text-[10px]")}
            <span class="min-w-0 flex-1 truncate text-sm font-semibold">${esc(p.nome)}</span>
            ${funcoes.length ? `<select data-fn="${i}" class="${UI.input} w-36 py-1.5 text-xs"><option value="">Função…</option>${[...new Set([...funcoes, p.funcao].filter(Boolean))].map((fn) => `<option ${fn === p.funcao ? "selected" : ""}>${esc(fn)}</option>`).join("")}</select>` : ""}
            <button type="button" data-rm="${i}" class="${UI.iconBtn} h-8 w-8" aria-label="Tirar da escala">${icon("x", "h-4 w-4")}</button>
          </div>
          ${un ? `<p class="mt-1 text-xs font-semibold text-rose-600">⚠ Marcou indisponibilidade nesta data.</p>` : ""}
          ${choque.length ? `<p class="mt-1 text-xs font-semibold text-rose-600">⚠ Conflito: no mesmo horário está em ${esc(choque.map((x) => x.label).join(", "))}</p>` : ""}
          ${mesmoDia.length ? `<p class="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">Também escalado(a) neste dia: ${esc(mesmoDia.map((x) => x.label).join(", "))}</p>` : ""}
        </div>`;
    }).join("") : `<p class="rounded-xl border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500 dark:border-slate-700">Ninguém escalado ainda.</p>`;
    drawAdd();
    $$("[data-rm]", m.el).forEach((b) => b.addEventListener("click", () => { pessoas.splice(Number(b.dataset.rm), 1); draw(); }));
    $$("[data-fn]", m.el).forEach((s) => { s.addEventListener("change", () => { pessoas[Number(s.dataset.fn)].funcao = s.value; }); roundSelect(s); });
  };
  // "+ Adicionar pessoa": lista que abre embaixo do botão (mesmo visual da escolha do Louvor),
  // com foto, busca e avisos (vezes no mês, indisponível, mesmo horário, neste dia)
  let addOpen = false;
  function drawAdd() {
    const wrap = $("[data-add-wrap]", m.el);
    const date = form.date.value;
    const used = new Set(pessoas.map((p) => p.uid));
    const livres = team.filter((u) => !used.has(u.id));
    const chip = (cls, t) => `<span class="rounded-full px-1.5 text-[10.5px] font-bold leading-[18px] ${cls}">${t}</span>`;
    const opt = (u) => {
      const un = unavailabilityFor(u.id, date);
      const oc = ocupacoesDe(u.id, date, refAtual());
      const choque = oc.filter((x) => x.conflito), dia = oc.filter((x) => !x.conflito);
      return `
        <li role="option">
          <button type="button" data-add-uid="${esc(u.id)}" data-search="${esc(norm(u.name || ""))}"
            class="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left outline-none transition hover:bg-brand-50 focus-visible:bg-brand-50 dark:hover:bg-brand-500/10 dark:focus-visible:bg-brand-500/10">
            ${avatar(u, "h-8 w-8 text-[10px] !ring-0")}
            <span class="min-w-0 flex-1">
              <span class="flex items-center gap-1.5"><span class="truncate text-sm font-semibold text-slate-800 group-hover:text-brand-700 dark:text-slate-100 dark:group-hover:text-brand-200">${esc(u.name)}</span>${vezesChip(vezesNoMes(u.id, date, existing?.id, mid), date)}</span>
              ${un || oc.length ? `<span class="mt-0.5 flex flex-wrap gap-1">
                ${un ? chip("bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300", `⚠ Indisponível${un.reason ? `: ${esc(un.reason)}` : ""}`) : ""}
                ${choque.length ? chip("bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300", `⚠ Mesmo horário: ${esc(choque.map((x) => x.label).join(", "))}`) : ""}
                ${dia.length ? chip("bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300", `Neste dia: ${esc(dia.map((x) => x.label).join(", "))}`) : ""}
              </span>` : ""}
            </span>
            <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-600 text-white opacity-0 shadow-sm transition group-hover:opacity-100 group-focus-visible:opacity-100">${icon("plus", "h-4 w-4")}</span>
          </button>
        </li>`;
    };
    const open = addOpen && livres.length > 0;
    wrap.innerHTML = `
      <button type="button" data-add-btn aria-haspopup="listbox" aria-expanded="${open}" ${livres.length ? "" : "disabled"}
        class="flex w-full items-center gap-3 border bg-white px-3 py-2.5 text-left text-sm font-semibold transition disabled:opacity-50 dark:bg-slate-800
          ${open ? "rounded-t-2xl border-brand-400 text-brand-700 shadow-lg shadow-brand-900/10 dark:border-brand-500 dark:text-brand-200"
                 : "rounded-2xl border-slate-200 text-slate-600 shadow-sm hover:border-brand-300 hover:text-brand-700 hover:shadow-md dark:border-slate-700 dark:text-slate-300"}">
        <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full ${open ? "bg-brand-600 text-white" : "bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-200"}">${icon("plus", "h-4 w-4")}</span>
        <span class="flex-1 truncate">${pessoas.length ? "Adicionar outra pessoa" : "Adicionar pessoa"}</span>
        <span class="shrink-0 text-xs font-medium text-slate-400">${livres.length} ${livres.length === 1 ? "pessoa" : "pessoas"}</span>
        <svg viewBox="0 0 20 20" fill="currentColor" class="h-5 w-5 shrink-0 text-slate-400 transition ${open ? "rotate-180 text-brand-500" : ""}"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/></svg>
      </button>
      ${open ? `
      <div class="-mt-px overflow-hidden rounded-b-2xl border border-t-0 border-brand-400 bg-white shadow-xl shadow-brand-900/15 dark:border-brand-500 dark:bg-slate-800">
        ${livres.length > 6 ? `<div class="border-t border-slate-100 px-2.5 pt-2.5 dark:border-slate-700"><input data-add-search type="search" placeholder="Buscar pelo nome…" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:bg-white dark:border-slate-700 dark:bg-slate-900"></div>` : `<div class="mx-3 border-t border-slate-100 dark:border-slate-700"></div>`}
        <ul role="listbox" class="thin-scroll max-h-80 overflow-y-auto p-1.5">
          ${livres.map(opt).join("")}
          <li data-add-empty class="hidden px-3 py-4 text-center text-xs text-slate-400">Ninguém encontrado.</li>
        </ul>
      </div>` : ""}`;
    $("[data-add-btn]", wrap).addEventListener("click", () => { addOpen = !addOpen; drawAdd(); if (addOpen) ($("[data-add-search]", wrap) || $("[data-add-uid]", wrap))?.focus({ preventScroll: true }); if (addOpen) wrap.scrollIntoView({ block: "nearest", behavior: "smooth" }); });
    $$("[data-add-uid]", wrap).forEach((b) => b.addEventListener("click", () => {
      const u = userById(b.dataset.addUid);
      if (!u) return;
      pessoas.push({ uid: u.id, nome: u.name, funcao: "" });
      addOpen = false; draw();
      const un = unavailabilityFor(u.id, form.date.value);
      if (un) toast(`${firstName(u.name)} está indisponível em ${fmtDate(form.date.value)}${un.reason ? ` (${un.reason})` : ""}.`, "warning", 4500);
    }));
    $("[data-add-search]", wrap)?.addEventListener("input", (ev) => {
      const q = norm(ev.target.value.trim());
      let n = 0;
      $$("[data-add-uid]", wrap).forEach((b) => { const ok = !q || b.dataset.search.includes(q); b.parentElement.classList.toggle("hidden", !ok); n += ok; });
      $("[data-add-empty]", wrap).classList.toggle("hidden", n > 0);
    });
  }
  m.el.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && addOpen) { ev.stopPropagation(); addOpen = false; drawAdd(); } }, true);
  roundSelect(form.culto);
  form.date.addEventListener("change", draw);
  form.culto.addEventListener("change", draw);
  draw();
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  $("[data-del]", m.el)?.addEventListener("click", async () => {
    if (!(await confirmDialog(`Excluir a escala de <b>${esc(fmtDate(existing.date))}</b> (${esc(existing.culto || "")})?`, { title: "Excluir escala", confirmText: "Excluir", danger: true }))) return;
    try { await deleteDoc(igDoc("ministerios", mid, "escalas", existing.id)); m.close(); toast("Escala excluída."); }
    catch (err) { toast(firebaseErrorMessage(err), "error"); }
  });
  $("[data-save]", m.el).addEventListener("click", async (ev) => {
    const date = form.date.value;
    if (!date) return toast("Informe a data.", "warning");
    const ids = pessoas.map((p) => p.uid);
    const conf = Object.fromEntries(Object.entries(existing?.confirmacoes || {}).filter(([u]) => ids.includes(u)));
    const data = {
      date, culto: form.culto.value, titulo: form.titulo.value.trim(), obs: form.obs.value.trim(),
      pessoas: pessoas.map((p) => ({ uid: p.uid, nome: p.nome, funcao: p.funcao || "" })),
      pessoaIds: ids, confirmacoes: conf,
      updatedAt: serverTimestamp(), updatedBy: myId(), updatedByName: state.profile.name
    };
    try {
      await withBusy(ev.currentTarget, async () => {
        if (existing) await updateDoc(igDoc("ministerios", mid, "escalas", existing.id), data);
        else await addDoc(igCol("ministerios", mid, "escalas"), { ...data, createdBy: myId(), createdAt: serverTimestamp() });
      });
      m.close();
      toast(existing ? "Escala atualizada!" : "Escala criada! 🙌");
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}

async function minToggleConfirm(mid, id, btn) {
  const e = escalaMin(mid, id);
  if (!e || !naEscala(e) || !exigeConfirmacao(mid)) return;
  const undo = confirmou(e);
  try {
    await withBusy(btn, () => updateDoc(igDoc("ministerios", mid, "escalas", id), { [`confirmacoes.${myId()}`]: undo ? deleteField() : serverTimestamp() }));
    toast(undo ? "Confirmação desfeita." : "Presença confirmada! 🙌");
  } catch (err) { toast(firebaseErrorMessage(err), "error"); }
}

function minTextoEscala(e, nome) {
  const m = minById(e._mid) || {};
  const minha = (e.pessoas || []).find((p) => p.nome === nome);
  return [`Olá${nome ? ", " + firstName(nome) : ""}! ${m.emoji || ""}`.trim(), "",
    `Lembrete da escala do ministério ${m.nome || ""}:`,
    `📅 ${capitalize(fmtLong(e.date))} · ${e.culto || ""}${e.titulo ? " · " + e.titulo : ""}`,
    minha?.funcao ? `🎯 Sua função: ${minha.funcao}` : "",
    e.obs ? `📝 ${e.obs}` : "", "",
    `${exigeConfirmacao(e._mid) ? "Confirme sua presença" : "Veja a escala"} no app: ${new URL("./", location.href).href}#/ministerio/${e._mid}`].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
}

// Aviso manual: abre o WhatsApp de cada pessoa com a mensagem pronta
function openMinAviso(mid, id) {
  const e = escalaMin(mid, id);
  if (!e || !isLiderMin(mid)) return;
  const m = openModal({
    title: "Avisar pelo WhatsApp",
    body: `<p class="text-sm text-slate-500">Toque em cada pessoa para abrir o WhatsApp com a mensagem pronta.</p>
      <ul class="mt-3 space-y-2">${(e.pessoas || []).map((p) => {
        const u = userById(p.uid);
        const link = u?.phone ? waLink(u.phone, minTextoEscala(e, p.nome)) : "";
        return `<li class="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
          ${avatar(u || { name: p.nome }, "h-8 w-8 text-[10px]")}
          <span class="min-w-0 flex-1 truncate text-sm font-semibold">${esc(p.nome)} ${confirmou(e, p.uid) ? "✅" : "⏳"}</span>
          ${link ? `<a href="${link}" target="_blank" rel="noopener" class="${UI.btn} bg-emerald-600 px-3 py-1.5 text-xs text-white hover:bg-emerald-700">💬 Avisar</a>` : `<span class="text-xs text-slate-400">sem telefone</span>`}
        </li>`;
      }).join("")}</ul>`,
    footer: `<button data-cancel class="${UI.primary}">Fechar</button>`
  });
  $("[data-cancel]", m.el).addEventListener("click", m.close);
}

// Resumo dos próximos 30 dias para colar no grupo do ministério
function minResumoGrupo(mid) {
  const m = minById(mid);
  if (!m || !isLiderMin(mid)) return;
  const limit = addDays(todayISO(), 30);
  const linhas = escalasMinProximas(mid).filter((e) => e.date <= limit).map((e) => {
    const S = MIN_STATUS[escStatus(e)];
    const ps = (e.pessoas || []).map((p) => `${confirmou(e, p.uid) ? "✅" : "⏳"} ${firstName(p.nome)}${p.funcao ? ` (${p.funcao})` : ""}`).join(", ");
    return `${S.emoji} *${capitalize(fmtDate(e.date, { weekday: "short", day: "2-digit", month: "2-digit" }))}* · ${e.culto || ""}${e.titulo ? " · " + e.titulo : ""}\n    ${ps || "❌ ninguém escalado"}`;
  });
  if (!linhas.length) return toast("Nenhuma escala nos próximos 30 dias.", "info");
  const texto = `${m.emoji || "⛪"} *Escala ${m.nome} · próximos 30 dias*\n\n${linhas.join("\n")}\n\n${exigeConfirmacao(mid) ? `✅ confirmado  ⏳ aguardando\nConfirme no app` : "Veja no app"}: ${new URL("./", location.href).href}#/ministerio/${mid}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
}

// Configurar (líder): cultos, funções e lembretes automáticos
function openMinConfig(mid) {
  const min = minById(mid);
  if (!min || !isLiderMin(mid)) return;
  const av = minAvisos(min);
  const chk = (name, label, on, help = "") => `
    <label class="flex items-start gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
      <input type="checkbox" name="${name}" ${on ? "checked" : ""} class="mt-0.5 h-4 w-4 accent-brand-600">
      <span><span class="block text-sm font-semibold">${label}</span>${help ? `<span class="block text-xs text-slate-500">${help}</span>` : ""}</span>
    </label>`;
  const confirmacaoHTML = `
        <p class="text-sm font-bold text-slate-900 dark:text-white">Confirmação da escala</p>
        ${chk("confirmacao", "Pedir que cada pessoa confirme a escala", min.confirmacao !== false, "Ligado: quem é escalado confirma a presença no app. Desligado: a confirmação é automática, ao ser escalado.")}`;
  const louvor = min.tipo === "louvor";
  const m = openModal({
    title: `Configurar · ${min.nome}`,
    size: "lg",
    body: `
      <form class="space-y-4" novalidate>
        ${confirmacaoHTML}
        <div><label class="${UI.label}">Cultos (separados por vírgula${louvor ? ", opcional" : ""})</label><input name="cultos" value="${esc((louvor ? min.cultos || [] : minCultos(min)).join(", "))}" placeholder="${louvor ? "Ex.: Culto de Domingo - Manhã, Culto de Domingo - Noite, Quinta-feira" : ""}" class="${UI.input}">${louvor ? `<p class="mt-1 text-xs text-slate-500">Aparecem no campo Culto, em Nova escala: escolher o culto preenche o título e o horário.</p>` : ""}</div>
        <div>
          <p class="${UI.label}">Horário de cada culto (opcional)</p>
          <p class="mb-2 text-xs text-slate-500">Com o horário, o app avisa quem já está escalado no Louvor ou em outro ministério no mesmo culto.</p>
          <div data-horas class="grid gap-2 sm:grid-cols-2"></div>
        </div>
        ${louvor ? `<div><label class="${UI.label}">Outros instrumentos (separados por vírgula, opcional)</label><input name="funcoes" value="${esc((min.funcoes || []).join(", "))}" placeholder="Ex.: Flauta, Violino, Trompete" class="${UI.input}"><p class="mt-1 text-xs text-slate-500">Já vêm prontos: ${esc(FUNCTIONS_BASE.join(", "))}. Os que você incluir aqui aparecem no cadastro dos membros e na escala.</p></div>` : ""}
        ${louvor ? "" : `<div><label class="${UI.label}">Funções na escala (separadas por vírgula, opcional)</label><input name="funcoes" value="${esc((min.funcoes || []).join(", "))}" placeholder="Ex.: Porta, Estacionamento" class="${UI.input}"></div>
        <p class="text-sm font-bold text-slate-900 dark:text-white">Lembretes automáticos (todo dia às 9h)</p>
        <div class="grid gap-2 sm:grid-cols-3">
          ${chk("emailAtivo", "✉️ E-mail", av.emailAtivo)}
          ${chk("pushAtivo", "📱 Celular", av.pushAtivo, "Para quem ativou as notificações")}
          ${chk("whatsappAtivo", "💬 WhatsApp", av.whatsappAtivo, "Só 2 dias antes, para quem ativou")}
        </div>
        <div><label class="${UI.label}">E-mail e celular: quantos dias antes</label><input name="dias" value="${esc((av.lembretesDias || []).join(", "))}" placeholder="7, 3" class="${UI.input}"></div>`}
      </form>`,
    footer: `<button data-cancel class="${UI.secondary}">Cancelar</button><button data-save class="${UI.primary}">${icon("check", "h-4 w-4")} Salvar</button>`
  });
  const form = $("form", m.el);
  const lista = (v, max) => [...new Set(String(v).split(",").map((x) => x.trim()).filter(Boolean))].slice(0, max).map((x) => x.slice(0, 40));
  const horas = { ...(min.cultoHoras || {}) };
  const drawHoras = () => {
    $$("[data-hora]", m.el).forEach((i) => { horas[i.dataset.hora] = i.value; });
    $("[data-horas]", m.el).innerHTML = lista(form.cultos.value, 20).map((c) => `
      <label class="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
        <span class="min-w-0 flex-1 truncate text-sm font-semibold">${esc(c)}</span>
        <input type="time" data-hora="${esc(c)}" value="${esc(horas[c] || "")}" class="${UI.input} w-32 py-1.5 text-sm">
      </label>`).join("");
  };
  drawHoras();
  form.cultos.addEventListener("change", drawHoras);
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  $("[data-save]", m.el).addEventListener("click", async (ev) => {
    const cultos = lista(form.cultos.value, 20);
    if (!cultos.length && !louvor) return toast("Informe ao menos um culto.", "warning");
    const dias = louvor ? [] : [...new Set(String(form.dias.value).split(/[,\s]+/).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 30))].sort((a, b) => b - a);
    $$("[data-hora]", m.el).forEach((i) => { horas[i.dataset.hora] = i.value; });
    const cultoHoras = Object.fromEntries(cultos.filter((c) => /^\d{2}:\d{2}$/.test(horas[c] || "")).map((c) => [c, horas[c]]));
    const data = louvor ? { cultos, cultoHoras, funcoes: lista(form.funcoes.value, 40).filter((f) => !FUNCTIONS_BASE.some((b) => norm(b) === norm(f))), confirmacao: form.confirmacao.checked, atualizadoEm: serverTimestamp() } : {
      cultos, cultoHoras, funcoes: lista(form.funcoes.value, 40), confirmacao: form.confirmacao.checked,
      avisos: { emailAtivo: form.emailAtivo.checked, pushAtivo: form.pushAtivo.checked, whatsappAtivo: form.whatsappAtivo.checked, lembretesDias: dias },
      atualizadoEm: serverTimestamp()
    };
    try { await withBusy(ev.currentTarget, () => updateDoc(igDoc("ministerios", mid), data)); m.close(); toast("Configuração salva!"); }
    catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}

// ---- Admin: criar, editar e excluir ministérios; escolher líderes
function openMinAdmin() {
  if (!isAdmin()) return;
  const draw = (m) => {
    const lista = ministerios({ todos: true });
    m.el.querySelector("[data-body]").innerHTML = `
      <ul class="space-y-2">${lista.map((x) => `
        <li class="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60 ${x.ativo === false ? "opacity-60" : ""}">
          <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-xl dark:bg-slate-900">${esc(x.emoji || "⛪")}</span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm font-bold">${esc(x.nome)}${x.ativo === false ? " · desativado" : ""}</span>
            <span class="block truncate text-xs text-slate-500">${minEquipe(x.id).length} pessoa(s) · ${x.tipo === "louvor" ? "escala completa (músicas, chat)" : "escala por culto"}${minLideres(x.id).length ? ` · Líder: ${esc(minLideres(x.id).map((u) => firstName(u.name)).join(", "))}` : ""}</span>
          </span>
          <button data-edit="${x.id}" class="${UI.iconBtn} h-8 w-8" aria-label="Editar">${icon("edit", "h-4 w-4")}</button>
        </li>`).join("")}</ul>
      <button data-novo-min class="${UI.primary} mt-4 w-full">${icon("plus", "h-4 w-4")} Cadastrar novo ministério</button>`;
    $$("[data-edit]", m.el).forEach((b) => b.addEventListener("click", () => openMinEdit(minById(b.dataset.edit) || MIN_LOUVOR)));
    $("[data-novo-min]", m.el).addEventListener("click", () => openMinEdit(null));
  };
  const m = openModal({ title: "Ministérios da igreja", size: "lg", body: `<div data-body></div>`, footer: `<button data-cancel class="${UI.primary}">Fechar</button>` });
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  draw(m);
  state.minAdminRedraw = () => document.body.contains(m.el) && draw(m);
}

function openMinEdit(existing, sug = {}) {
  if (!isAdmin()) return;
  const louvor = existing?.id === LOUVOR_ID;
  const x = existing || { nome: sug.nome || "", emoji: sug.emoji || "⛪", funcoes: sug.funcoes || [], cultos: CULTOS_PADRAO, ativo: true };
  const mid = existing?.id || "";
  const lideresAtuais = new Set(mid ? activeUsers().filter((u) => lideraMin(mid, u)).map((u) => u.id) : []);
  const m = openModal({
    title: existing ? `Editar · ${x.nome}` : "Novo ministério",
    size: "lg",
    body: `
      <form class="space-y-4" novalidate>
        <div class="grid gap-3 sm:grid-cols-[1fr_15rem]">
          <div><label class="${UI.label}">Nome *</label><input name="nome" maxlength="40" required value="${esc(x.nome)}" ${louvor ? "readonly" : ""} class="${UI.input}" placeholder="Ex.: Recepção"></div>
          <div><label class="${UI.label}">Ícone</label><select name="emoji" class="${UI.input}">${(MIN_ICONES.some(([e]) => e === x.emoji) ? MIN_ICONES : [[x.emoji || "⛪", "Atual"], ...MIN_ICONES])
            .map(([e, n]) => `<option value="${esc(e)}" ${e === (x.emoji || "⛪") ? "selected" : ""}>${esc(e)}  ${esc(n)}</option>`).join("")}</select></div>
        </div>
        ${louvor ? `<p class="text-xs text-slate-500">O Louvor tem a escala completa (músicas, chat, repertório).</p>` : `
        <div><label class="${UI.label}">Funções na escala (separadas por vírgula, opcional)</label><input name="funcoes" value="${esc((x.funcoes || []).join(", "))}" class="${UI.input}" placeholder="Ex.: Porta, Estacionamento"></div>`}
        <div><label class="${UI.label}">Líderes <span class="normal-case font-normal">(montam a escala deste ministério)</span></label>
          <div class="flex flex-wrap gap-2">${activeUsers().sort(byName).map((u) => `
            <label class="cursor-pointer"><input type="checkbox" name="lider" value="${u.id}" class="peer sr-only" ${lideresAtuais.has(u.id) ? "checked" : ""}>
              <span class="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:text-white dark:border-slate-700 dark:text-slate-300">${esc(u.name)}</span></label>`).join("")}</div>
          <p class="mt-1 text-xs text-slate-400">O líder passa a participar do ministério automaticamente.${louvor ? " O perfil Ministro não é líder: continua montando as escalas do Louvor como antes." : ""}</p>
        </div>
        ${existing && !louvor ? `<label class="flex items-center gap-2 text-sm"><input type="checkbox" name="ativo" ${x.ativo !== false ? "checked" : ""} class="h-4 w-4 accent-brand-600"> Ministério ativo</label>` : ""}
      </form>`,
    footer: `
      ${existing && !louvor ? `<button data-del class="${UI.danger} mr-auto">${icon("trash", "h-4 w-4")} Excluir</button>` : ""}
      <button data-cancel class="${UI.secondary}">Cancelar</button>
      <button data-save class="${UI.primary}">${icon("check", "h-4 w-4")} Salvar</button>`
  });
  const form = $("form", m.el);
  roundSelect(form.emoji);
  // Ministério novo: sugere o ícone pelo nome, até a pessoa escolher um
  let iconeEscolhido = !!existing;
  form.emoji.addEventListener("change", () => { iconeEscolhido = true; });
  form.nome.addEventListener("input", () => {
    if (iconeEscolhido) return;
    const n = norm(form.nome.value);
    const achou = n.length >= 3 && MIN_ICONES.find(([, nome]) => norm(nome).split(/\s*\/\s*/).some((p) => p.startsWith(n) || n.startsWith(p)));
    form.emoji.value = achou ? achou[0] : "⛪";
    form.emoji._rsSync?.();
  });
  $("[data-cancel]", m.el).addEventListener("click", m.close);
  $("[data-del]", m.el)?.addEventListener("click", async () => {
    const n = (state.minEscalas[mid] || []).length;
    if (!(await confirmDialog(`Excluir o ministério <b>${esc(x.nome)}</b>?${n ? ` As <b>${n} escala(s)</b> dele deixam de aparecer.` : ""} As pessoas continuam na igreja.`, { title: "Excluir ministério", confirmText: "Excluir", danger: true }))) return;
    try {
      const b = writeBatch(db);
      for (const u of state.users.filter((u) => participa(mid, u) || lideraMin(mid, u))) {
        b.update(igDoc("membros", u.id), { ministerios: meusMin(u).filter((v) => v !== mid), lidera: (u.lidera || []).filter((v) => v !== mid) });
      }
      for (const e of state.minEscalas[mid] || []) b.delete(igDoc("ministerios", mid, "escalas", e.id));
      b.delete(igDoc("ministerios", mid));
      await b.commit();
      m.close(); toast("Ministério excluído."); state.minAdminRedraw?.();
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
  $("[data-save]", m.el).addEventListener("click", async (ev) => {
    const nome = form.nome.value.trim();
    if (!nome) return toast("Informe o nome do ministério.", "warning");
    const id = mid || (() => { let s = slugMin(nome); let i = 2; while (minById(s)) s = `${slugMin(nome)}-${i++}`; return s; })();
    if (!existing && id === LOUVOR_ID) return toast("Já existe o Louvor.", "warning");
    const data = louvor
      ? { nome: "Louvor", tipo: "louvor", emoji: form.emoji.value.trim() || "🎤", atualizadoEm: serverTimestamp() }
      : { nome, tipo: "simples", emoji: form.emoji.value.trim() || "⛪",
          funcoes: [...new Set(form.funcoes.value.split(",").map((v) => v.trim()).filter(Boolean))].slice(0, 40),
          ativo: form.ativo ? form.ativo.checked : true, atualizadoEm: serverTimestamp() };
    try {
      await withBusy(ev.currentTarget, async () => {
        const b = writeBatch(db);
        if (existing) b.set(igDoc("ministerios", id), data, { merge: true });
        else b.set(igDoc("ministerios", id), { ...data, cultos: CULTOS_PADRAO, avisos: MIN_AVISOS_PADRAO, ordem: ministerios({ todos: true }).length, criadoEm: serverTimestamp(), criadoPor: myId() });
        {
          const novos = new Set($$("input[name=lider]:checked", form).map((i) => i.value));
          for (const u of activeUsers()) {
            const era = lideraMin(id, u), sera = novos.has(u.id);
            if (era === sera) continue;
            const lidera = sera ? [...new Set([...(u.lidera || []), id])] : (u.lidera || []).filter((v) => v !== id);
            b.update(igDoc("membros", u.id), sera ? { lidera, ministerios: [...new Set([...meusMin(u), id])] } : { lidera });
          }
        }
        await b.commit();
      });
      m.close();
      toast(existing ? "Ministério atualizado!" : `Ministério ${nome} criado! 🎉`);
      state.minAdminRedraw?.();
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  });
}

// ---- Escolha de ministérios (cadastro, Meu perfil e Membros)
// lista: [{id, nome, emoji}] ; selected: ids marcados
// Lista horizontal sem quebra de linha e sem barra de rolagem: setas para os lados
function carrosselHTML(itens, attrs = "") {
  const seta = (lado) => `<button type="button" data-carr="${lado}" class="${UI.iconBtn} invisible h-8 w-8 shrink-0" aria-label="${lado < 0 ? "Anteriores" : "Próximos"}">${icon("chevron", `h-4 w-4${lado < 0 ? " rotate-180" : ""}`)}</button>`;
  return `<div class="flex items-center gap-1" data-carrossel>${seta(-1)}<div class="no-scrollbar flex min-w-0 flex-1 gap-2 overflow-x-auto overflow-y-hidden scroll-smooth py-0.5" data-carr-trilho ${attrs}>${itens}</div>${seta(1)}</div>`;
}
function initCarrossel(root) {
  $$("[data-carrossel]", root).forEach((box) => {
    const trilho = $("[data-carr-trilho]", box);
    const atualizar = () => {
      const max = trilho.scrollWidth - trilho.clientWidth;
      $("[data-carr='-1']", box).classList.toggle("invisible", trilho.scrollLeft <= 1);
      $("[data-carr='1']", box).classList.toggle("invisible", trilho.scrollLeft >= max - 1);
    };
    $$("[data-carr]", box).forEach((b) => b.addEventListener("click", () =>
      trilho.scrollBy({ left: Number(b.dataset.carr) * trilho.clientWidth * 0.8 })));
    trilho.addEventListener("scroll", atualizar, { passive: true });
    new ResizeObserver(atualizar).observe(trilho);
    new MutationObserver(atualizar).observe(trilho, { childList: true }); // itens redesenhados
    // Mostra o item marcado (ex.: ao editar um evento do tipo "Outro")
    const marcado = $("input:checked", trilho)?.closest("label");
    if (marcado) trilho.scrollLeft = Math.max(0, marcado.offsetLeft - trilho.offsetLeft - 8);
    atualizar();
  });
}
function minChipsHTML(lista, selected = [], name = "ministerios") {
  const sel = new Set(selected);
  return `<div class="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">${lista.map((m) => `
    <label class="cursor-pointer"><input type="checkbox" name="${name}" value="${esc(m.id)}" ${name === "ministerios" ? "data-min-chip" : ""} class="peer sr-only" ${sel.has(m.id) ? "checked" : ""}>
      <span class="flex w-full items-center justify-center gap-1 whitespace-nowrap rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:text-white dark:border-slate-700 dark:text-slate-300">${esc(m.emoji || "⛪")} ${esc(m.nome)}</span></label>`).join("")}
  </div>`;
}
// Mostra as funções do Louvor (instrumentos) só quando o Louvor está marcado
function toggleLouvorFns(form) {
  const box = form?.querySelector("[data-louvor-fns]");
  if (!box) return;
  const louvorChip = form.querySelector(`input[name=ministerios][value="${LOUVOR_ID}"]`);
  box.classList.toggle("hidden", !!louvorChip && !louvorChip.checked);
}
document.addEventListener("change", (ev) => { if (ev.target.matches?.("[data-min-chip]")) toggleLouvorFns(ev.target.form); });

const isHttpUrl = (v) => { try { return /^https?:$/.test(new URL(v).protocol); } catch { return false; } };

const actions = {
  theme: toggleTheme,
  igrejas: () => openIgrejasMenu(),
  "edit-igreja": () => openIgrejaForm(),
  "excluir-conta": () => openExcluirConta(),
  "copy-invite": async (d) => {
    const text = d.what === "code" ? state.igreja?.codigo : joinLink(state.igreja?.codigo);
    try { await navigator.clipboard.writeText(text); toast(d.what === "code" ? "Código copiado!" : "Link copiado!"); }
    catch { prompt("Copie:", text); }
  },
  more: openMoreMenu,
  metronome: () => metroPanel.open({ title: "" }),
  metro: (d) => metroPanel.open({ bpm: Number(d.bpm), title: d.title || "" }),
  logout: async () => {
    if (!(await confirmDialog(DEMO ? "Sair do modo demonstração? Os dados fictícios voltam ao início." : "Deseja sair da sua conta?", { title: "Sair", confirmText: "Sair" }))) return;
    metronome.stop();
    await forgetDevice(myId());
    await signOut(auth);
  },
  "toggle-password": (_d, btn) => {
    const input = btn.parentElement.querySelector("input");
    if (!input) return;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.innerHTML = icon(show ? "eyeOff" : "eye");
    btn.setAttribute("aria-label", show ? "Esconder senha" : "Mostrar senha");
    btn.title = show ? "Esconder senha" : "Mostrar senha";
    input.focus({ preventScroll: true });
    try { input.setSelectionRange(input.value.length, input.value.length); } catch {}
  },
  "print-page": () => window.print(),
  // Popup aberto já no clique (o despachante de ações chama sem await antes)
  "ligar-provedor": (d, btn) => ligarProvedor(d.provedor, btn, () => { if (location.hash.startsWith("#/perfil")) router(); }),
  "reset-password": async () => {
    try { await sendPasswordResetEmail(auth, state.profile.email); toast("Enviamos um link de redefinição para seu e-mail."); }
    catch (err) { toast(firebaseErrorMessage(err), "error"); }
  },

  "min-admin": () => openMinAdmin(),
  "min-new": (d) => openMinForm(d.mid),
  "min-edit": (d) => { const e = escalaMin(d.mid, d.id); if (e) openMinForm(d.mid, e); },
  "min-confirm": (d, btn) => minToggleConfirm(d.mid, d.id, btn),
  "min-aviso": (d) => openMinAviso(d.mid, d.id),
  "min-resumo": (d) => minResumoGrupo(d.mid),
  "min-config": (d) => openMinConfig(d.mid),
  "pend-edit": (d) => openPendEdit(d.mid, d.id),
  "pend-del": (d) => excluirPend(d.mid, d.id),

  "new-schedule": () => can.createSchedule() ? openScheduleForm() : toast("Sem permissão.", "error"),
  "edit-schedule": (d) => { const s = scheduleById(d.id); if (s && can.editScheduleFull(s)) openScheduleForm(s); },
  "edit-setlist": (d) => { const s = scheduleById(d.id); if (s && can.editSetlist(s)) openSetlistEditor(s); else toast("Só quem está na escala pode editar as músicas.", "warning"); },
  "edit-roteiro": (d) => { const s = scheduleById(d.id); if (s && can.editSetlist(s)) openRoteiroEditor(s); else toast("Só quem está na escala pode editar os comentários.", "warning"); },
  "share-schedule": (d) => { const s = scheduleById(d.id); if (s) shareSchedule(s); },
  "goto-chat": () => {
    const sec = $("#chat");
    if (!sec) return;
    sec.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => $("[data-chat-input]", sec)?.focus({ preventScroll: true }), 400);
  },
  "delete-schedule": async (d) => {
    const s = scheduleById(d.id);
    if (!s || !can.deleteSchedule(s)) return toast("Você só pode excluir escalas criadas por você.", "error");
    if (!(await confirmDialog(`Excluir a escala <b>${esc(s.title)}</b> de ${fmtDate(s.date)}? Esta ação não pode ser desfeita.`, { title: "Excluir escala", confirmText: "Excluir", danger: true }))) return;
    try {
      // Apaga também as mensagens do chat (subcoleção não é apagada sozinha)
      // (só é possível ler o chat quem está na escala ou é Admin; se não der, a escala é excluída mesmo assim)
      try {
        const msgs = await getDocs(igCol("schedules", s.id, "messages"));
        const refs = msgs.docs.map((m) => m.ref);
        for (let i = 0; i < refs.length; i += 450) {
          const b = writeBatch(db);
          refs.slice(i, i + 450).forEach((r) => b.delete(r));
          await b.commit();
        }
      } catch (e2) { console.warn("chat cleanup", e2); }
      await deleteDoc(igDoc("schedules", s.id));
      toast("Escala excluída."); location.hash = "#/escalas";
    }
    catch (err) { toast(firebaseErrorMessage(err), "error"); }
  },

  "new-song": () => can.createSong() ? openSongForm() : toast("Sem permissão.", "error"),
  "edit-song": (d) => { const s = songById(d.id); if (s && can.editSong(s)) openSongForm(s); },
  "delete-song": async (d) => {
    const s = songById(d.id);
    if (!s || !can.deleteSong()) return;
    if (!(await confirmDialog(`Excluir <b>${esc(s.title)}</b> do repertório? As escalas que já usam essa música manterão o registro.`, { title: "Excluir música", confirmText: "Excluir", danger: true }))) return;
    try { await deleteDoc(igDoc("songs", s.id)); toast("Música excluída."); }
    catch (err) { toast(firebaseErrorMessage(err), "error"); }
  },

  "new-member": async () => { if (can.manageMembers() && (await checkLimite())) openMemberForm(); },
  "edit-member": (d) => { const u = userById(d.id); if (u && can.manageMembers()) openMemberForm(u); },
  "toggle-member": async (d) => {
    const u = userById(d.id);
    if (!u || !can.manageMembers()) return;
    const activate = u.active === false;
    if (activate && isApproved(u) && !(await checkLimite())) return;
    if (!(await confirmDialog(`${activate ? "Reativar" : "Desativar"} o acesso de <b>${esc(u.name)}</b>?`, { confirmText: activate ? "Reativar" : "Desativar", danger: !activate }))) return;
    try { await updateDoc(igDoc("membros", u.id), { active: activate }); toast(activate ? "Acesso reativado." : "Acesso desativado."); }
    catch (err) { toast(firebaseErrorMessage(err), "error"); }
  },
  "approve-member": async (d, btn) => {
    const u = userById(d.id);
    if (!u || !isAdmin()) return;
    const role = $(`[data-approve-role="${d.id}"]`)?.value || u.role || "user";
    if (u.active !== false && !(await checkLimite())) return;
    try {
      await withBusy(btn, () => updateDoc(igDoc("membros", u.id), { status: "approved", role, active: true, approvedBy: myId(), approvedByName: state.profile.name, approvedAt: serverTimestamp() }));
      toast(`${firstName(u.name)} foi aprovado(a) como ${ROLES[role]?.label || role}. ✅`);
    } catch (err) { toast(firebaseErrorMessage(err), "error"); }
  },
  "reject-member": async (d) => {
    const u = userById(d.id);
    if (!u || !isAdmin()) return;
    if (!(await confirmDialog(`Recusar o cadastro de <b>${esc(u.name)}</b> (${esc(u.email || "")})?<br><br><span class="text-xs">A pessoa continua sem acesso. Depois você pode aprovar ou excluir o cadastro.</span>`, { title: "Recusar cadastro", confirmText: "Recusar", danger: true }))) return;
    try { await updateDoc(igDoc("membros", u.id), { status: "rejected", rejectedBy: myId(), rejectedAt: serverTimestamp() }); toast("Cadastro recusado."); }
    catch (err) { toast(firebaseErrorMessage(err), "error"); }
  },
  "resend-invite": async (d) => {
    try { await sendPasswordResetEmail(auth, d.email); toast(`Link de senha reenviado para ${d.email}.`); }
    catch (err) { toast(firebaseErrorMessage(err), "error"); }
  },
  "cancel-invite": async (d) => {
    if (!(await confirmDialog(`Cancelar o recadastro de <b>${esc(d.email)}</b>?`, { title: "Cancelar recadastro", confirmText: "Cancelar recadastro", danger: true }))) return;
    try { await deleteDoc(doc(db, "convites", `${state.igrejaId}_${d.email}`)); toast("Convite cancelado."); }
    catch (err) { toast(firebaseErrorMessage(err), "error"); }
  },
  "delete-member": async (d) => {
    const u = userById(d.id);
    if (!u || !can.manageMembers() || u.id === myId()) return;
    const today = todayISO();
    const futureScheds = state.schedules.filter((x) => x.date >= today && (x.participantIds || []).includes(u.id));
    const unavs = state.unavail.filter((x) => x.userId === u.id);
    const msg = `Excluir <b>${esc(u.name)}</b> (${esc(u.email || "")}) da igreja?<br><br>
      <ul class="list-disc space-y-1 pl-5 text-xs">
        <li>O cadastro e o <b>e-mail</b> serão apagados do banco de dados.</li>
        <li>${unavs.length} data(s) indisponível(is) serão apagadas.</li>
        <li>Será removido(a) de ${futureScheds.length} escala(s) futura(s). O histórico de escalas passadas é mantido.</li>
        <li>Se voltar à igreja, poderá se <b>cadastrar novamente com o mesmo e-mail</b>.</li>
      </ul>`;
    if (!(await confirmDialog(msg, { title: "Excluir membro", confirmText: "Excluir", danger: true }))) return;
    try {
      const batch = writeBatch(db);
      batch.delete(igDoc("membros", u.id));
      unavs.forEach((x) => batch.delete(igDoc("unavailability", x.id)));
      futureScheds.forEach((x) => {
        const participants = (x.participants || []).filter((p) => p.uid !== u.id);
        batch.update(igDoc("schedules", x.id), {
          participants, participantIds: [...new Set(participants.map((p) => p.uid))],
          updatedAt: serverTimestamp(), updatedBy: myId(), updatedByName: state.profile.name
        });
      });
      // Escalas futuras dos outros ministérios
      for (const [mid, lista] of Object.entries(state.minEscalas)) {
        for (const e of lista.filter((x) => x.date >= today && (x.pessoaIds || []).includes(u.id))) {
          const pessoas = (e.pessoas || []).filter((p) => p.uid !== u.id);
          const confirmacoes = { ...(e.confirmacoes || {}) }; delete confirmacoes[u.id];
          batch.update(igDoc("ministerios", mid, "escalas", e.id), { pessoas, pessoaIds: [...new Set(pessoas.map((p) => p.uid))], confirmacoes, atualizadoEm: serverTimestamp() });
        }
      }
      await batch.commit();
      toast(`${firstName(u.name)} foi excluído(a) da igreja.`);
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  },

  "confirm-schedule": async (d, btn) => {
    const s = scheduleById(d.id);
    if (!s || !isMine(s) || !needsConfirmation(s)) return;
    const undo = !!d.undo;
    if (undo && !(await confirmDialog(`Desfazer a confirmação de presença em <b>${esc(s.title)}</b> (${fmtDate(s.date)})? Quem criou a escala será avisado.`, { title: "Desfazer confirmação", confirmText: "Desfazer", danger: true }))) return;
    try {
      await withBusy(btn, () => updateDoc(igDoc("schedules", s.id), { [`confirmations.${myId()}`]: undo ? deleteField() : serverTimestamp() }));
      toast(undo ? "Confirmação desfeita." : "Presença confirmada! ✅");
    } catch (err) { console.error(err); toast(firebaseErrorMessage(err), "error"); }
  },

  "resolve-conflict": async (d) => {
    const s = scheduleById(d.id);
    if (!s || !can.editScheduleFull(s)) return;
    const p = (s.participants || []).find((x) => x.uid === d.uid);
    if (!(await confirmDialog(`Remover <b>${esc(p?.name || "")}</b> da escala <b>${esc(s.title)}</b> (${fmtDate(s.date)})? Depois, abra a escala para escolher um substituto.`, { title: "Ajustar escala", confirmText: "Remover da escala", danger: true }))) return;
    const participants = (s.participants || []).filter((x) => x.uid !== d.uid);
    try {
      await updateDoc(igDoc("schedules", s.id), {
        participants, participantIds: [...new Set(participants.map((x) => x.uid))],
        updatedAt: serverTimestamp(), updatedBy: myId(), updatedByName: state.profile.name
      });
      toast("Conflito resolvido. Lembre-se de escalar um substituto.", "success", 4500);
    } catch (err) { toast(firebaseErrorMessage(err), "error"); }
  },

  "new-event": (d) => can.createEvent() && openEventForm(null, d.date || null),
  "edit-event": (d) => { const e = state.events.find((x) => x.id === d.id); if (e && can.editEvent(e)) openEventForm(e); },
  "delete-event": (d) => { const e = state.events.find((x) => x.id === d.id); if (e && can.editEvent(e)) deleteEvent(e); },
  "event-to-schedule": (d) => {
    const e = state.events.find((x) => x.id === d.id);
    if (!e || !can.createSchedule()) return;
    openScheduleForm(null, { title: e.title, date: e.date, time: e.time || "19:00", notes: [e.location ? `Local: ${e.location}` : "", e.description].filter(Boolean).join("\n") });
  },
  "agenda-goto": (d) => {
    state.filters.agenda.selected = d.date;
    state.filters.agenda.ym = d.date.slice(0, 7);
    if (location.hash !== "#/agenda") location.hash = "#/agenda"; else router();
  },
  "logout-now": async () => { await forgetDevice(state.authUser?.uid); stopSubscriptions(); await signOut(auth); },
  "push-enable": async (d, btn) => {
    try {
      const st = await withBusy(btn, () => enablePush(myId()));
      if (st === "on") toast("Notificações ativadas neste aparelho! 🔔");
      else if (st === "denied") toast("As notificações foram bloqueadas. Libere nas configurações do navegador/celular.", "warning", 6000);
      else toast("Notificações não ativadas.", "info");
    } catch (err) { console.error(err); toast("Não foi possível ativar: " + (err?.message || err), "error", 6000); }
    refreshPushUI();
  },
  "push-disable": async (d, btn) => {
    await withBusy(btn, () => disablePush(myId()));
    toast("Notificações desativadas neste aparelho.", "info");
    refreshPushUI();
  },
  "mudanca-ver": () => openMudanca(),
  "instalar-app": () => openInstalar(),
  "novidades": () => openNovidades(),
  "whats-on": (d, btn) => setWhatsLembretes(true, btn),
  "foto-google": (d) => salvarFoto({ fotoGoogleOff: d.on !== "1" }, d.on === "1" ? "Usando a foto da sua conta Google." : "Pronto! Agora você pode adicionar outra foto."),
  "foto-remover": () => salvarFoto({ foto: deleteField() }, "Foto removida."),
  "whats-off": (d, btn) => setWhatsLembretes(false, btn),
  "whats-nudge-dismiss": () => { localStorage.setItem(`whatsNudge:${myId()}`, "1"); refreshWhatsUI(); },
  "assinatura-nova": (d) => openAssinar(d.limite),
  "assinatura-faixa": () => openTrocarFaixa(),
  "assinatura-mudar": (d, btn) => mudarFaixa(d.limite, btn),
  "assinatura-cancelar": (d, btn) => cancelarAssinatura(btn),
  "mudanca-fechar": () => {
    if (enderecoAtual === "antigo") sessionStorage.setItem("escalasim:mudancaFechado", "1");
    else localStorage.setItem("escalasim:mudancaFechado", "1");
    updateMudancaBanner();
  },
  "demo-switch": (d) => { if (d.persona !== DEMO) window.__louvorDemoApi?.switchPersona(d.persona); },
  "demo-restart": async () => {
    if (await confirmDialog("Voltar a demonstração aos dados iniciais? O que você criou ou alterou será descartado.", { title: "Recomeçar", confirmText: "Recomeçar" })) window.__louvorDemoApi?.restartDemo();
  },
  "demo-exit": () => window.__louvorDemoApi?.exitDemo(),
  "push-nudge-dismiss": () => { localStorage.setItem(`pushNudge:${myId()}`, "1"); refreshPushUI(); },

  "new-unavail": () => { location.hash = "#/indisponibilidade"; },
  "delete-unavail": async (d) => {
    // Um chip pode representar vários dias seguidos (ids separados por vírgula)
    const ids = String(d.ids || d.id || "").split(",").filter(Boolean);
    const items = ids.map((id) => state.unavail.find((x) => x.id === id)).filter((u) => u && can.manageUnavail(u));
    if (!items.length) return;
    const many = d.label && d.label.includes("–");
    const msg = many ? `Liberar o período <b>${esc(d.label)}</b>?` : `Liberar a data <b>${esc(d.label || "")}</b>?`;
    if (!(await confirmDialog(msg, { title: "Remover indisponibilidade", confirmText: "Liberar", danger: true }))) return;
    try {
      const batch = writeBatch(db);
      items.forEach((u) => batch.delete(igDoc("unavailability", u.id)));
      await batch.commit();
      toast(many ? "Período liberado." : "Data liberada.");
    } catch (err) { toast(firebaseErrorMessage(err), "error"); }
  }
};

// Máscara de telefone em todos os campos type="tel": (11) 91234-5678 ou (11) 1234-5678
const maskPhone = (v) => {
  let d = phoneDigits(v);
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2); // colou com +55
  d = d.slice(0, 11);
  if (!d) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};
document.addEventListener("input", (e) => {
  const el = e.target;
  if (!(el instanceof HTMLInputElement) || el.type !== "tel") return;
  // Apagou só um "(", ")", " " ou "-": deixa assim, para o próximo apagar remover o número
  if (e.inputType?.startsWith("delete") && phoneDigits(el.value).length === phoneDigits(el.dataset.ultimo || "").length) {
    el.dataset.ultimo = el.value; return;
  }
  el.value = maskPhone(el.value);
  el.dataset.ultimo = el.value;
});

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-action]");
  if (!t) return;
  const fn = actions[t.dataset.action];
  if (!fn) return;
  e.preventDefault();
  fn(t.dataset, t, e);
});

// ---------------------------------------------------------------------
// Inicialização
// ---------------------------------------------------------------------
function init() {
  // Oficial: mantém o título do index.html (o app instalado não muda); teste: Escala Sim
  if (IS_DEV) document.title = `[TESTE] ${APP_NAME}`;
  metroPanel.mount($("#metronome-host"));
  syncThemeColor();
  if (!isConfigured) { renderSetupNeeded(); return; }
  auth.languageCode = "pt-BR"; // tela do Google e e-mails do Firebase em português
  onAuthStateChanged(auth, (user) => {
    stopAccount();
    stopSubscriptions();
    resetState();
    Object.assign(state, { authUser: user, igrejaId: null, conta: null, minhasIgrejas: [], invitesChecked: false, convitesSemVerificar: null, verificacaoAdiada: false, dono: false, plat: null });
    if (!user) { renderLogin("login"); return; }
    // Algumas contas Microsoft (de empresa) não informam e-mail; o app precisa dele
    if (!user.email && !DEMO) { toast("Esta conta não informou um e-mail. Entre com outra forma de login.", "error", 9000); signOut(auth).catch(() => {}); return; }
    ligarApplePendente(user);
    $("#app").innerHTML = `<div class="flex min-h-screen items-center justify-center">${loadingBlock()}</div>`;
    if (state.pendingProfile) { saveContaPerfil(user, state.pendingProfile).catch(() => {}); return entrarNaConta(user); }
    // Entrou com Google ou Microsoft e ainda não aceitou os termos: pede antes de seguir
    if (temSocial(user) && !DEMO) return exigirTermosSocial(user);
    entrarNaConta(user);
  });
}

init();
