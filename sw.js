// =====================================================================
//  sw.js - Service Worker do app
//  Recebe as notificações push (Firebase Cloud Messaging) e as exibe,
//  mesmo com o app fechado. Ao tocar na notificação, abre a escala.
// =====================================================================
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const APP_NAME = "Louvor BDN Sorocaba";
const asset = (p) => new URL(p, self.registration.scope).href;

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { data: { body: event.data && event.data.text() } }; }
  const d = payload.data || payload.notification || {};
  const options = {
    body: d.body || "",
    icon: asset("assets/icon-192.png"),
    badge: asset("assets/favicon-64.png"),
    data: { url: d.url || "" },
    lang: "pt-BR"
  };
  if (d.tag) { options.tag = d.tag; options.renotify = true; }
  event.waitUntil(self.registration.showNotification(d.title || APP_NAME, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const scope = self.registration.scope;
  const raw = (event.notification.data && event.notification.data.url) || "";
  // Só abre endereços do próprio app
  const url = raw.startsWith(scope) ? raw : scope;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const win = wins.find((w) => w.url.startsWith(scope));
    if (win) {
      try { await win.focus(); } catch {}
      try { await win.navigate(url); } catch { win.postMessage({ type: "open", url }); }
      return;
    }
    await self.clients.openWindow(url);
  })());
});
