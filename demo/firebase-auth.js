// =====================================================================
//  Modo demonstração: login simulado. Entra direto com a pessoa escolhida
//  (Admin, Ministro ou Membro). "Sair" encerra a demonstração.
// =====================================================================
import { DEMO_PERSONAS, exitDemo } from "./store.js";

const persona = () => DEMO_PERSONAS[sessionStorage.getItem("louvorDemo")] || DEMO_PERSONAS.admin;
const makeUser = (p) => ({ uid: p.uid, email: p.email, displayName: p.name, emailVerified: true });
let current = makeUser(persona());
const auth = { currentUser: current, demo: true };

export function getAuth(app) { return app && app.name && app.name !== "[DEFAULT]" ? { currentUser: null, secondary: true } : auth; }
export function onAuthStateChanged(a, cb) { setTimeout(() => cb(current), 0); return () => {}; }
export async function signInWithEmailAndPassword() { return { user: current }; }
export async function createUserWithEmailAndPassword(a, email) {
  if (!a.secondary) { const e = new Error("demo"); e.code = "auth/operation-not-allowed"; throw e; }
  // Admin criando um membro: gera um id novo
  return { user: { uid: "demo-" + Math.random().toString(36).slice(2, 10), email } };
}
export async function signOut(a) { if (a && a.secondary) return; exitDemo(); }
export async function sendPasswordResetEmail() {}
export async function updateProfile() {}
