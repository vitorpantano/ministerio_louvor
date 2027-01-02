// =====================================================================
//  Modo demonstração: login simulado. Entra direto com a pessoa escolhida
//  (Admin, Ministro ou Membro). "Sair" encerra a demonstração.
// =====================================================================
import { DEMO_PERSONAS, exitDemo } from "./store.js";

const persona = () => DEMO_PERSONAS[window.__LOUVOR_DEMO] || DEMO_PERSONAS.admin;
const makeUser = (p) => ({
  uid: p.uid, email: p.email, displayName: p.name, emailVerified: true,
  // Na demonstração entram com e-mail e senha (a Admin, com o Google); ligar outra conta só vale nesta aba
  // A Marina (Admin) "entra com o Google" para mostrar a foto da conta Google
  providerData: p.uid === "demo-admin"
    ? [{ providerId: "google.com", email: p.email, photoURL: "demo/fotos/marina.svg" }]
    : [{ providerId: "password", email: p.email }],
  async getIdToken() { return "demo"; }
});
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

// Login com Google, Microsoft e Apple (simulado)
export class GoogleAuthProvider {
  setCustomParameters() { return this; }
  addScope() { return this; }
}
const espera = () => new Promise((r) => setTimeout(r, 600));
export class OAuthProvider extends GoogleAuthProvider {
  constructor(providerId) { super(); this.providerId = providerId; }
  static credentialFromError() { return null; }
  static credentialFromResult() { return { accessToken: "demo" }; }
}
export async function signInWithPopup() { await espera(); return { user: current }; }
export async function linkWithPopup(user, provider) {
  await espera();
  const id = provider?.providerId || "google.com";
  if (!user.providerData.some((p) => p.providerId === id)) user.providerData.push({ providerId: id, email: user.email });
  return { user };
}
export async function sendEmailVerification() {}
export async function reload() {}
export async function linkWithCredential(user) { return { user }; }
export async function reauthenticateWithPopup(user) { await espera(); return { user }; }
export async function revokeAccessToken() {}
export function getAdditionalUserInfo() { return null; }
