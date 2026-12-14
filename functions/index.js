// =====================================================================
//  Cloud Functions · Notificações push (Firebase Cloud Messaging)
//
//  1) notificarChat     -> a cada nova mensagem no chat de uma escala,
//                          avisa os outros participantes da escala.
//  2) lembretesEscalas  -> todo dia às 9h (horário de Brasília) lembra
//                          quem está escalado daqui a 7, 3 ou 1 dia.
//
//  Os aparelhos ficam em pushTokens/{token} = { uid, url, ... }.
//  Eles são gravados pelo próprio app quando a pessoa ativa as
//  notificações em "Meu perfil".
// =====================================================================
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { setGlobalOptions, logger } = require("firebase-functions/v2");
const admin = require("firebase-admin");

// ---------------------------------------------------------------------
// REGIÃO: precisa ser a MESMA do seu banco Firestore.
// Veja em Firebase Console > Firestore Database (campo "Local"):
//   southamerica-east1 (São Paulo) -> "southamerica-east1"
//   nam5 (Estados Unidos)          -> "us-central1"
//   eur3 (Europa)                  -> "europe-west1"
// ---------------------------------------------------------------------
const REGION = "southamerica-east1";

const TIME_ZONE = "America/Sao_Paulo";
const REMIND_DAYS = [7, 3, 1];

// Poucas instâncias e pouca memória: o uso é pequeno e isso segura custos.
setGlobalOptions({ region: REGION, maxInstances: 3, memory: "256MiB" });

admin.initializeApp();
const db = admin.firestore();

// No emulador local não envia de verdade, só registra no log.
const DRY_RUN = process.env.FUNCTIONS_EMULATOR === "true";

// ---------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------
const chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };
const cut = (text, n) => { const t = String(text || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

// Data de hoje (YYYY-MM-DD) no fuso de Brasília
function todayISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
function fmtDay(iso) {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${WEEKDAYS[d.getUTCDay()]}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

// Só avisa membros ativos e aprovados (cadastros antigos sem status contam como aprovados)
async function activeUids(uids) {
  const unique = [...new Set(uids.filter(Boolean))];
  if (!unique.length) return [];
  const snaps = await db.getAll(...unique.map((u) => db.doc(`users/${u}`)));
  return snaps
    .filter((s) => s.exists && s.get("active") !== false && (s.get("status") || "approved") === "approved")
    .map((s) => s.id);
}

// Envia para todos os aparelhos dos usuários.
// build(uid) devolve { title, body, path, tag } ou null para pular.
async function sendToUsers(uids, build) {
  const targets = await activeUids(uids);
  if (!targets.length) return { sent: 0, failed: 0 };

  const tokens = [];
  for (const part of chunk(targets, 30)) {
    const snap = await db.collection("pushTokens").where("uid", "in", part).get();
    snap.forEach((d) => tokens.push({ token: d.id, ...d.data() }));
  }
  if (!tokens.length) return { sent: 0, failed: 0 };

  const messages = [];
  const owners = [];
  for (const t of tokens) {
    const n = build(t.uid);
    if (!n) continue;
    const base = typeof t.url === "string" && t.url.startsWith("https://") ? t.url : "";
    messages.push({
      token: t.token,
      // Mensagem só com "data": quem mostra a notificação é o sw.js do app
      data: {
        title: n.title,
        body: n.body,
        url: base ? base + (n.path || "") : "",
        tag: n.tag || ""
      },
      webpush: { headers: { Urgency: "high", TTL: String(n.ttl || 86400) } }
    });
    owners.push(t);
  }
  if (!messages.length) return { sent: 0, failed: 0 };

  if (DRY_RUN) {
    logger.info("[DRY_RUN] notificações", messages.map((m, i) => ({ uid: owners[i].uid, ...m.data })));
    return { sent: messages.length, failed: 0 };
  }

  let sent = 0, failed = 0;
  const stale = [];
  for (const part of chunk(messages.map((m, i) => [m, owners[i]]), 500)) {
    const res = await admin.messaging().sendEach(part.map(([m]) => m));
    res.responses.forEach((r, i) => {
      if (r.success) { sent++; return; }
      failed++;
      const code = r.error && r.error.code;
      if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token" || code === "messaging/invalid-argument") {
        stale.push(part[i][1].token);
      } else {
        logger.warn("Falha ao enviar push", code, r.error && r.error.message);
      }
    });
  }
  // Remove aparelhos que não existem mais (app desinstalado, permissão revogada...)
  for (const part of chunk(stale, 400)) {
    const batch = db.batch();
    part.forEach((t) => batch.delete(db.doc(`pushTokens/${t}`)));
    await batch.commit();
  }
  return { sent, failed, removed: stale.length };
}

// ---------------------------------------------------------------------
// 1) Nova mensagem no chat da escala
// ---------------------------------------------------------------------
exports.notificarChat = onDocumentCreated("schedules/{sid}/messages/{mid}", async (event) => {
  const msg = event.data && event.data.data();
  if (!msg || !msg.text) return;
  const sid = event.params.sid;

  const snap = await db.doc(`schedules/${sid}`).get();
  if (!snap.exists) return;
  const s = snap.data();

  // Só quem está na escala recebe; quem enviou não recebe a própria mensagem
  const recipients = (s.participantIds || []).filter((u) => u && u !== msg.uid);
  const result = await sendToUsers(recipients, () => ({
    title: `💬 ${cut(s.title || "Escala", 60)}`,
    body: `${cut(msg.name || "Alguém", 40)}: ${cut(msg.text, 160)}`,
    path: `#/escala/${sid}`,
    tag: `chat-${sid}`,
    ttl: 6 * 3600
  }));
  logger.info("Chat", { sid, recipients: recipients.length, ...result });
});

// ---------------------------------------------------------------------
// 2) Lembretes: 7, 3 e 1 dia antes da escala (todo dia às 9h)
// ---------------------------------------------------------------------
exports.lembretesEscalas = onSchedule({ schedule: "0 9 * * *", timeZone: TIME_ZONE, retryCount: 0 }, async () => {
  const today = todayISO();
  const byDate = new Map(REMIND_DAYS.map((n) => [addDays(today, n), n]));

  const snap = await db.collection("schedules").where("date", "in", [...byDate.keys()]).get();
  let total = 0;
  for (const d of snap.docs) {
    const s = d.data();
    const days = byDate.get(s.date);
    if (!days) continue;
    const when = days === 1 ? "amanhã" : `em ${days} dias`;
    const hour = s.time ? ` às ${s.time}` : "";
    const fnsOf = (uid) => [...new Set((s.participants || []).filter((p) => p.uid === uid).map((p) => p.function).filter(Boolean))];

    const result = await sendToUsers(s.participantIds || [], (uid) => {
      const fns = fnsOf(uid);
      return {
        title: days === 1 ? `⏰ Sua escala é amanhã!` : `📅 Lembrete: escala ${when}`,
        body: `${cut(s.title || "Escala", 60)} · ${fmtDay(s.date)}${hour}${fns.length ? ` · Você: ${fns.join(", ")}` : ""}`,
        path: `#/escala/${d.id}`,
        tag: `lembrete-${d.id}`,
        ttl: 12 * 3600
      };
    });
    total += result.sent;
    logger.info("Lembrete", { sid: d.id, date: s.date, days, ...result });
  }
  logger.info(`Lembretes de ${today}: ${snap.size} escala(s), ${total} notificação(ões).`);
});
