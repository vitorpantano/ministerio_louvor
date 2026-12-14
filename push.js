// =====================================================================
//  push.js - Notificações push (Firebase Cloud Messaging)
//  Cada aparelho que ativa as notificações vira um documento em
//  pushTokens/{token} = { uid, url, device, updatedAt }.
//  O envio é feito pelas Cloud Functions (pasta functions/).
// =====================================================================
import { app, db } from "./firebase-config.js";
import * as cfg from "./firebase-config.js";
import { getMessaging, getToken, deleteToken, isSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";
import { doc, setDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const VAPID_KEY = typeof cfg.vapidKey === "string" && !cfg.vapidKey.startsWith("COLE_") ? cfg.vapidKey : "";
const flagKey = (uid) => `push:${uid}`;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const appBaseUrl = () => new URL("./", location.href).href;

let swRegPromise = null;
function swRegistration() {
  if (!swRegPromise) swRegPromise = navigator.serviceWorker.register("./sw.js", { scope: "./" });
  return swRegPromise;
}

// Situação das notificações neste aparelho:
// "demo" | "no-key" | "ios-install" | "unsupported" | "denied" | "on" | "off"
export async function pushStatus(uid) {
  if (window.__LOUVOR_DEMO) return "demo";
  if (!VAPID_KEY) return "no-key";
  const basic = "serviceWorker" in navigator && "Notification" in window && "PushManager" in window;
  if (!basic && isIOS() && !isStandalone()) return "ios-install";
  if (!basic || !(await isSupported().catch(() => false))) return isIOS() && !isStandalone() ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && localStorage.getItem(flagKey(uid)) ? "on" : "off";
}

async function saveToken(uid) {
  const reg = await swRegistration();
  const token = await getToken(getMessaging(app), { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
  if (!token) throw new Error("Não foi possível obter o registro deste aparelho.");
  await setDoc(doc(db, "pushTokens", token), {
    uid,
    url: appBaseUrl(),
    device: navigator.userAgent.slice(0, 200),
    updatedAt: serverTimestamp()
  });
  localStorage.setItem(flagKey(uid), token);
  return token;
}

// Precisa ser chamado a partir de um clique (exigência do iPhone/Safari)
export async function enablePush(uid) {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "off";
  await saveToken(uid);
  return "on";
}

export async function disablePush(uid) {
  const token = localStorage.getItem(flagKey(uid));
  localStorage.removeItem(flagKey(uid));
  if (token) await deleteDoc(doc(db, "pushTokens", token)).catch(() => {});
  await deleteToken(getMessaging(app)).catch(() => {});
}

// Ao abrir o app: renova o registro (os tokens mudam de tempos em tempos)
export async function refreshPush(uid) {
  try {
    if ((await pushStatus(uid)) !== "on") return;
    const old = localStorage.getItem(flagKey(uid));
    const token = await saveToken(uid);
    if (old && old !== token) await deleteDoc(doc(db, "pushTokens", old)).catch(() => {});
  } catch (err) { console.warn("push refresh", err); }
}

// Ao sair da conta: este aparelho para de receber avisos desta pessoa,
// mas a preferência fica guardada para quando ela entrar de novo.
export async function forgetDevice(uid) {
  const token = uid && localStorage.getItem(flagKey(uid));
  if (token) await deleteDoc(doc(db, "pushTokens", token)).catch(() => {});
}

// Notificação clicada com o app aberto, mas sem navegação automática
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data && e.data.type === "open" && typeof e.data.url === "string" && e.data.url.startsWith(appBaseUrl())) {
      location.href = e.data.url;
    }
  });
}
