// =====================================================================
//  Cloud Functions · Notificações push (Firebase Cloud Messaging)
//
//  1) notificarChat     -> a cada nova mensagem no chat de uma escala,
//                          avisa os outros participantes da escala.
//  2) lembretesEscalas  -> todo dia às 9h (horário de Brasília) lembra
//                          quem está escalado: celular e e-mail 7, 3 e 1
//                          dia antes; WhatsApp só 2 dias antes (cada
//                          mensagem do WhatsApp é paga).
//  5) notificarConfirmacao -> quando alguém confirma (ou desfaz) a presença
//                          numa escala, avisa quem criou a escala.
//
//  3) lembretesAudio     -> todo dia às 9h17 lembra quem está escalado no
//                          MINISTÉRIO DE ÁUDIO, por e-mail, WhatsApp
//                          (API oficial, 2 dias antes) e notificação no celular.
//  4) lembretesAudioAgora -> o mesmo envio, chamado pelo botão
//                          "Simular hoje" / "Enviar agora" da aba Áudio.
//
//  6) contarMembros       -> mantém igrejas/{ig}.contagem.ativos (usado no
//                          limite de usuários do plano) e limpa "meus
//                          ministérios" de quem foi excluído.
//
//  Os aparelhos ficam em pushTokens/{token} = { uid, url, ... }.
//  Eles são gravados pelo próprio app quando a pessoa ativa as
//  notificações em "Meu perfil".
//
//  MULTI-MINISTÉRIO (Escala Sim): cada ministério fica em igrejas/{ig}/...
//  Enquanto a migração da BDN não foi feita (não existe meta/migracao),
//  os lembretes também rodam no formato antigo (raiz do banco). Depois da
//  migração, o formato antigo é ignorado para não mandar lembrete em dobro.
// =====================================================================
const { onDocumentCreated, onDocumentUpdated, onDocumentWritten } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, onRequest, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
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
const REMIND_DAYS = [7, 3, 1];   // celular e e-mail
const WHATS_DIAS = 2;              // WhatsApp: um lembrete só, 2 dias antes

// Poucas instâncias e pouca memória: o uso é pequeno e isso segura custos.
setGlobalOptions({ region: REGION, maxInstances: 3, memory: "256MiB" });

admin.initializeApp();
const db = admin.firestore();

// No emulador local não envia de verdade, só registra no log.
const DRY_RUN = process.env.FUNCTIONS_EMULATOR === "true";

// ---------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// E-mail (Gmail com senha de app, no Secret Manager)
//   npx firebase-tools functions:secrets:set GMAIL_USER
//   npx firebase-tools functions:secrets:set GMAIL_APP_PASSWORD
// Envio pela Brevo (recomendado): GMAIL_USER = login SMTP da Brevo
// (termina em @smtp-brevo.com) e GMAIL_APP_PASSWORD = chave SMTP da Brevo.
// Assim os e-mails saem assinados pelo domínio (SPF/DKIM/DMARC ok).
// Envio pelo Gmail (antigo): os e-mails saem como contato@escalasim.com.br. Para isso, a conta
// GMAIL_USER precisa ter esse endereço em "Enviar e-mail como" (Gmail →
// Configurações → Contas e importação). Se não tiver, o Gmail troca o
// remetente pelo próprio endereço da conta; nada deixa de ser enviado.
// ---------------------------------------------------------------------
const GMAIL_USER = defineSecret("GMAIL_USER");
const GMAIL_APP_PASSWORD = defineSecret("GMAIL_APP_PASSWORD");
const EMAIL_FROM = "contato@escalasim.com.br";
const APP_URL = "https://app.escalasim.com.br/";
// Endereço antigo (GitHub Pages): redireciona para o novo.
const APP_URL_ANTIGO = "https://vitorpantano.github.io/ministerio_louvor/";

function emailConfigurado() {
  const user = String(GMAIL_USER.value() || "").trim();
  const pass = String(GMAIL_APP_PASSWORD.value() || "").replace(/\s/g, "");
  return !!(user && pass && user !== "-" && pass !== "-");
}
let transporter = null;
// nome: nome de quem envia (ex.: "Louvor BDN Sorocaba"); o endereço é sempre EMAIL_FROM
async function enviarEmail(para, cc, assunto, texto, nome = "Escala Sim") {
  if (!emailConfigurado()) throw new Error("Gmail não configurado (secrets GMAIL_USER / GMAIL_APP_PASSWORD)");
  if (!transporter) {
    const nodemailer = require("nodemailer");
    const user = String(GMAIL_USER.value()).trim();
    const pass = String(GMAIL_APP_PASSWORD.value()).replace(/\s/g, "");
    // Brevo (envio assinado pelo domínio escalasim.com.br): o login do SMTP
    // da Brevo termina em @smtp-brevo.com. Qualquer outro login = Gmail.
    transporter = /@smtp-brevo\.com$/i.test(user)
      ? nodemailer.createTransport({ host: "smtp-relay.brevo.com", port: 587, secure: false, auth: { user, pass } })
      : nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  }
  const remetente = String(nome || "Escala Sim").replace(/["<>\r\n]/g, "").trim() || "Escala Sim";
  await transporter.sendMail({ from: { name: remetente, address: EMAIL_FROM }, replyTo: EMAIL_FROM, to: para, cc: cc || undefined, subject: assunto, text: texto });
}

// ---------------------------------------------------------------------
// WhatsApp (API oficial da Meta: WhatsApp Cloud API)
//   Um número só (o do Escala Sim) manda os lembretes de todos os
//   ministérios. Só recebe quem ligou "Receber lembretes no WhatsApp"
//   em Meu perfil (membros/{uid}.whatsLembretes == true).
//   As mensagens usam o modelo aprovado pela Meta (WHATS_MODELO); o
//   texto do modelo está em NOTIFICACOES.md.
//
//   npx firebase-tools functions:secrets:set WHATSAPP_TOKEN     (token de acesso)
//   npx firebase-tools functions:secrets:set WHATSAPP_PHONE_ID  (ID do número)
//   Enquanto o número não estiver pronto, grave "-" nos dois: nada é enviado.
// ---------------------------------------------------------------------
const WHATSAPP_TOKEN = defineSecret("WHATSAPP_TOKEN");
const WHATSAPP_PHONE_ID = defineSecret("WHATSAPP_PHONE_ID");
const WHATS_API = "https://graph.facebook.com/v23.0";
const WHATS_MODELO = { nome: "lembrete_escala", idioma: "pt_BR" };

function whatsConfigurado() {
  const t = String(WHATSAPP_TOKEN.value() || "").trim();
  const id = String(WHATSAPP_PHONE_ID.value() || "").trim();
  return !!(t && t !== "-" && /^\d{5,}$/.test(id));
}
// Telefone do cadastro -> só dígitos com DDI (Brasil: 55 + DDD + número)
const numeroWhats = (tel) => { const d = String(tel || "").replace(/\D/g, ""); return d.length === 10 || d.length === 11 ? "55" + d : d; };
const whatsValido = (tel) => /^\d{12,15}$/.test(numeroWhats(tel));
// Os valores do modelo não podem ter quebra de linha, tab nem muitos espaços
const paramWhats = (t) => cut(String(t || "").replace(/[\r\n\t]+/g, " "), 120) || "—";

// params: [nome, ministério, escala, data, função, link]
async function enviarWhats(telefone, params) {
  if (!whatsConfigurado()) throw new Error("WhatsApp não configurado (secrets WHATSAPP_TOKEN / WHATSAPP_PHONE_ID)");
  const res = await fetch(`${WHATS_API}/${String(WHATSAPP_PHONE_ID.value()).trim()}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${String(WHATSAPP_TOKEN.value()).trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: numeroWhats(telefone),
      type: "template",
      template: {
        name: WHATS_MODELO.nome,
        language: { code: WHATS_MODELO.idioma },
        components: [{ type: "body", parameters: params.map((t) => ({ type: "text", text: paramWhats(t) })) }]
      }
    })
  });
  if (!res.ok) {
    let msg = "";
    try { const j = await res.json(); msg = j?.error?.message || JSON.stringify(j).slice(0, 200); } catch { /* sem corpo */ }
    throw new Error(`WhatsApp ${res.status}: ${msg}`);
  }
}
const querWhats = (m) => m && m.whatsLembretes === true && whatsValido(m.phone);

// WhatsApp é pago por mensagem: só no teste grátis, na carência (2 dias
// depois do teste) e nos planos pagos. No plano grátis (até 5) não envia.
// Mesma regra de igrejaPlano() no app.
const CARENCIA_MS = 2 * 864e5;
const msDe = (t) => (t && t.toMillis ? t.toMillis() : (t ? Date.parse(t) || 0 : 0));
function whatsNoPlano(plano) {
  const p = plano || {};
  const agora = Date.now();
  if (p.status === "ativa") { const fim = msDe(p.ativaAte); return !fim || agora < fim; }
  if (p.status === "bloqueada") return false;
  const ate = msDe(p.testeAte);
  return !ate || agora < ate + CARENCIA_MS;
}
async function whatsDoPlano(ig) {
  if (!ig) return true; // formato antigo (antes da migração)
  const snap = await db.doc(`igrejas/${ig}`).get();
  return snap.exists && whatsNoPlano(snap.get("plano"));
}
const MOTIVO_PLANO = "plano grátis: o WhatsApp é só dos planos pagos";

// Onde ficam os dados: formato antigo (ig = null) ou dentro do ministério
const base = (ig) => (ig ? `igrejas/${ig}/` : "");
const membrosCol = (ig) => (ig ? `igrejas/${ig}/membros` : "users");
// Caminho aberto ao tocar na notificação (?ig= abre o ministério certo)
const appPath = (ig, hash) => (ig ? `?ig=${encodeURIComponent(ig)}${hash}` : hash);

// O formato antigo só vale até a migração (meta/migracao)
async function legadoAtivo() {
  return !(await db.doc("meta/migracao").get()).exists;
}
// Ministérios que recebem lembretes (suspensos ficam de fora)
async function ministerios() {
  const snap = await db.collection("igrejas").select("nome", "plano", "modulos").get();
  return snap.docs.filter((d) => (d.get("plano") || {}).status !== "bloqueada").map((d) => ({ id: d.id, ...d.data() }));
}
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
async function activeUids(uids, ig = null) {
  const unique = [...new Set(uids.filter(Boolean))];
  if (!unique.length) return [];
  const snaps = await db.getAll(...unique.map((u) => db.doc(`${membrosCol(ig)}/${u}`)));
  return snaps
    .filter((s) => s.exists && s.get("active") !== false && (s.get("status") || "approved") === "approved")
    .map((s) => s.id);
}

// Mudança de endereço: aparelhos registrados no endereço antigo abrem o
// endereço novo ao tocar na notificação. Se a pessoa já ativou as
// notificações no app novo do MESMO aparelho, o registro antigo é ignorado
// (senão a notificação chegaria duas vezes).
function ajustarAparelhos(lista) {
  const antigo = (t) => typeof t.url === "string" && t.url.startsWith(APP_URL_ANTIGO);
  const novos = new Set(lista.filter((t) => !antigo(t)).map((t) => `${t.uid}|${t.device || ""}`));
  return lista
    .filter((t) => !(antigo(t) && t.device && novos.has(`${t.uid}|${t.device}`)))
    .map((t) => (antigo(t) ? { ...t, url: APP_URL + t.url.slice(APP_URL_ANTIGO.length) } : t));
}

// Envia para todos os aparelhos dos usuários.
// build(uid) devolve { title, body, path, tag } ou null para pular.
async function sendToUsers(uids, build, ig = null) {
  const targets = await activeUids(uids, ig);
  if (!targets.length) return { sent: 0, failed: 0 };

  const todos = [];
  for (const part of chunk(targets, 30)) {
    const snap = await db.collection("pushTokens").where("uid", "in", part).get();
    snap.forEach((d) => todos.push({ token: d.id, ...d.data() }));
  }
  const tokens = ajustarAparelhos(todos);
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
async function avisarChat(event, ig) {
  const msg = event.data && event.data.data();
  if (!msg || !msg.text) return;
  const sid = event.params.sid;

  const snap = await db.doc(`${base(ig)}schedules/${sid}`).get();
  if (!snap.exists) return;
  const s = snap.data();

  // Só quem está na escala recebe; quem enviou não recebe a própria mensagem
  const recipients = (s.participantIds || []).filter((u) => u && u !== msg.uid);
  const result = await sendToUsers(recipients, () => ({
    title: `💬 ${cut(s.title || "Escala", 60)}`,
    body: `${cut(msg.name || "Alguém", 40)}: ${cut(msg.text, 160)}`,
    path: appPath(ig, `#/escala/${sid}`),
    tag: `chat-${sid}`,
    ttl: 6 * 3600
  }), ig);
  logger.info("Chat", { ig, sid, recipients: recipients.length, ...result });
}
exports.notificarChat = onDocumentCreated("schedules/{sid}/messages/{mid}", (event) => avisarChat(event, null));
exports.notificarChatMinisterio = onDocumentCreated("igrejas/{ig}/schedules/{sid}/messages/{mid}", (event) => avisarChat(event, event.params.ig));

// ---------------------------------------------------------------------
// 2) Lembretes: 7, 3 e 1 dia antes da escala (todo dia às 9h)
// ---------------------------------------------------------------------
// Quem recebe o lembrete por e-mail: ativo, aprovado, com e-mail e sem ter
// desligado (emailLembretes: false no cadastro)
async function destinatariosEmail(uids, ig) {
  const unique = [...new Set((uids || []).filter(Boolean))];
  if (!unique.length) return [];
  const snaps = await db.getAll(...unique.map((u) => db.doc(`${membrosCol(ig)}/${u}`)));
  return snaps
    .filter((s) => s.exists && s.get("active") !== false && (s.get("status") || "approved") === "approved"
      && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s.get("email") || "").trim()) && s.get("emailLembretes") !== false)
    .map((s) => ({ uid: s.id, name: String(s.get("name") || ""), email: String(s.get("email")).trim() }));
}

function textoLembreteEscala({ s, sid, ig, days, nome, fns, pendente, ministerio }) {
  const primeiro = String(nome || "").trim().split(/\s+/)[0] || "";
  const link = `${APP_URL}${appPath(ig, `#/escala/${sid}`)}`;
  const musicas = (s.songs || []).map((m, i) => `  ${i + 1}. ${m.title || "Música"}${m.artist ? ` — ${m.artist}` : ""}${m.key ? ` (tom ${m.key})` : ""}`);
  const linhas = [
    `Olá${primeiro ? " " + primeiro : ""}! 🎶`,
    "",
    days === 1 ? "⏰ Sua escala é AMANHÃ!" : `📅 Faltam ${days} dias para a sua escala.`,
    "",
    `🗓️ ${fmtDay(s.date)}${s.time ? ` às ${s.time}` : ""}`,
    `🎤 ${s.title || "Escala"}`
  ];
  if (fns.length) linhas.push(`🎸 Você: ${fns.join(", ")}`);
  if (musicas.length) linhas.push("", "Músicas:", ...musicas);
  else linhas.push("", "As músicas ainda não foram definidas.");
  linhas.push("", pendente
    ? `⏳ Você ainda não confirmou sua presença. Confirme no app:\n${link}`
    : `✅ Presença confirmada. Veja a escala completa no app:\n${link}`);
  linhas.push("", "Deus abençoe! 🙌", `${ministerio || "Escala Sim"}`, "", "—", "Lembrete automático do Escala Sim (escalasim.com.br).");
  return linhas.join("\n");
}

// Quem recebe o lembrete no WhatsApp: ativo, aprovado, com telefone e que
// ligou "Receber lembretes no WhatsApp" (whatsLembretes: true)
async function destinatariosWhats(uids, ig) {
  const unique = [...new Set((uids || []).filter(Boolean))];
  if (!unique.length) return [];
  const snaps = await db.getAll(...unique.map((u) => db.doc(`${membrosCol(ig)}/${u}`)));
  return snaps
    .filter((s) => s.exists && s.get("active") !== false && (s.get("status") || "approved") === "approved" && querWhats(s.data()))
    .map((s) => ({ uid: s.id, name: String(s.get("name") || ""), phone: String(s.get("phone")) }));
}

async function lembretesDe(ig, today, ministerio = "") {
  const byDate = new Map([...REMIND_DAYS, WHATS_DIAS].map((n) => [addDays(today, n), n]));
  const comEmail = emailConfigurado();
  const comWhats = whatsConfigurado();
  const planoWhats = await whatsDoPlano(ig);
  let emails = 0, falhasEmail = 0, whats = 0, falhasWhats = 0;

  const snap = await db.collection(`${base(ig)}schedules`).where("date", "in", [...byDate.keys()]).get();
  // Confirmação desligada no Louvor (ministerios/louvor.confirmacao = false): todos já estão confirmados
  const exige = snap.empty || (await db.doc(`${base(ig)}ministerios/louvor`).get()).get("confirmacao") !== false;
  let total = 0;
  for (const d of snap.docs) {
    const s = d.data();
    const days = byDate.get(s.date);
    if (!days) continue;
    const when = days === 1 ? "amanhã" : `em ${days} dias`;
    const hour = s.time ? ` às ${s.time}` : "";
    const fnsOf = (uid) => [...new Set((s.participants || []).filter((p) => p.uid === uid).map((p) => p.function).filter(Boolean))];

    // WhatsApp: só no lembrete de 2 dias (e só ele, nesse dia)
    if (days === WHATS_DIAS) {
      if (!planoWhats || (!comWhats && !DRY_RUN)) continue;
      const link = `${APP_URL}${appPath(ig, `#/escala/${d.id}`)}`;
      for (const p of await destinatariosWhats(s.participantIds, ig)) {
        const params = [String(p.name).trim().split(/\s+/)[0], ministerio || "Escala Sim", s.title || "Escala", `${fmtDay(s.date)}${hour}`, fnsOf(p.uid).join(", ") || "equipe", link];
        if (DRY_RUN) { logger.info("[DRY_RUN] WhatsApp", { para: p.phone, params }); whats++; continue; }
        try {
          await enviarWhats(p.phone, params);
          whats++;
        } catch (err) {
          falhasWhats++;
          logger.warn("Falha no WhatsApp do lembrete", { ig, sid: d.id, uid: p.uid, erro: err.message });
        }
      }
      continue;
    }

    const result = await sendToUsers(s.participantIds || [], (uid) => {
      const fns = fnsOf(uid);
      const pending = exige && uid !== s.createdBy && !(s.confirmations && s.confirmations[uid]);
      return {
        title: days === 1 ? `⏰ Sua escala é amanhã!` : `📅 Lembrete: escala ${when}`,
        body: `${cut(s.title || "Escala", 60)} · ${fmtDay(s.date)}${hour}${fns.length ? ` · Você: ${fns.join(", ")}` : ""}${pending ? " · ⏳ Toque para confirmar sua presença" : ""}`,
        path: appPath(ig, `#/escala/${d.id}`),
        tag: `lembrete-${d.id}`,
        ttl: 12 * 3600
      };
    }, ig);
    total += result.sent;
    logger.info("Lembrete", { ig, sid: d.id, date: s.date, days, ...result });

    // E-mail para cada pessoa escalada (falha no e-mail não atrapalha o push)
    if (!comEmail && !DRY_RUN) continue;
    for (const p of await destinatariosEmail(s.participantIds, ig)) {
      const fns = fnsOf(p.uid);
      const pendente = exige && p.uid !== s.createdBy && !(s.confirmations && s.confirmations[p.uid]);
      const assunto = `${days === 1 ? "⏰ Amanhã" : `📅 Em ${days} dias`}: ${cut(s.title || "Escala", 60)} — ${fmtDay(s.date)}${hour}`;
      const texto = textoLembreteEscala({ s, sid: d.id, ig, days, nome: p.name, fns, pendente, ministerio });
      if (DRY_RUN) { logger.info("[DRY_RUN] e-mail", { para: p.email, assunto, texto }); emails++; continue; }
      try {
        await enviarEmail(p.email, "", assunto, texto, ministerio || "Escala Sim");
        emails++;
      } catch (err) {
        falhasEmail++;
        logger.warn("Falha no e-mail do lembrete", { ig, sid: d.id, uid: p.uid, erro: err.message });
      }
    }
  }
  logger.info(`Lembretes de ${today} (${ig || "formato antigo"}): ${snap.size} escala(s), ${total} notificação(ões), ${emails} e-mail(s)${falhasEmail ? `, ${falhasEmail} falha(s) de e-mail` : ""}${comEmail || DRY_RUN ? "" : " (e-mail não configurado)"}, ${whats} WhatsApp${falhasWhats ? `, ${falhasWhats} falha(s) de WhatsApp` : ""}${!planoWhats ? " (WhatsApp fora do plano grátis)" : comWhats || DRY_RUN ? "" : " (WhatsApp não configurado)"}.`);
  return { notificacoes: total, emails, falhasEmail, whats, falhasWhats };
}
exports.lembretesEscalas = onSchedule({
  schedule: "0 9 * * *", timeZone: TIME_ZONE, retryCount: 0, timeoutSeconds: 540,
  secrets: [GMAIL_USER, GMAIL_APP_PASSWORD, WHATSAPP_TOKEN, WHATSAPP_PHONE_ID]
}, async () => {
  const today = todayISO();
  if (await legadoAtivo()) await lembretesDe(null, today, "Ministério de Louvor");
  for (const m of await ministerios()) {
    try { await lembretesDe(m.id, today, m.nome || ""); } catch (err) { logger.error("Lembretes", m.id, err); }
  }
});

// ---------------------------------------------------------------------
// 5) Confirmação de presença: avisa quem criou a escala
//    Só reage quando a mudança foi APENAS nas confirmações (a pessoa
//    tocou em "Confirmar presença"). Edições da escala, que podem zerar
//    as confirmações, não geram aviso.
// ---------------------------------------------------------------------
async function avisarConfirmacao(event, ig) {
  const before = event.data && event.data.before.data();
  const after = event.data && event.data.after.data();
  if (!before || !after || !after.createdBy) return;
  if (after.date && after.date < todayISO()) return;
  // Mudou algo além das confirmações? Então é uma edição da escala: ignora.
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const k of keys) {
    if (k === "confirmations") continue;
    if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) return;
  }
  const b = before.confirmations || {}, a = after.confirmations || {};
  const inSchedule = new Set(after.participantIds || []);
  const changed = [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((uid) => !!a[uid] !== !!b[uid] && uid !== after.createdBy && inSchedule.has(uid));
  if (!changed.length) return;

  const nameOf = (uid) => ((after.participants || []).find((p) => p.uid === uid) || {}).name || "Alguém";
  const fnsOf = (uid) => [...new Set((after.participants || []).filter((p) => p.uid === uid).map((p) => p.function).filter(Boolean))];
  const total = new Set(after.participantIds || []).size;
  const confirmed = [...inSchedule].filter((u) => u === after.createdBy || a[u]).length;
  const sid = event.params.sid;
  for (const uid of changed) {
    const yes = !!a[uid];
    const fns = fnsOf(uid);
    const result = await sendToUsers([after.createdBy], () => ({
      title: yes ? `✅ ${cut(nameOf(uid), 40)} confirmou presença` : `↩️ ${cut(nameOf(uid), 40)} desfez a confirmação`,
      body: `${cut(after.title || "Escala", 60)} · ${fmtDay(after.date)}${after.time ? ` às ${after.time}` : ""}${fns.length ? ` · ${fns.join(", ")}` : ""} · ${confirmed}/${total} confirmados`,
      path: appPath(ig, `#/escala/${sid}`),
      tag: `confirmacao-${sid}-${uid}`,
      ttl: 12 * 3600
    }), ig);
    logger.info("Confirmação", { ig, sid, uid, yes, ...result });
  }
}
exports.notificarConfirmacao = onDocumentUpdated("schedules/{sid}", (event) => avisarConfirmacao(event, null));
exports.notificarConfirmacaoMinisterio = onDocumentUpdated("igrejas/{ig}/schedules/{sid}", (event) => avisarConfirmacao(event, event.params.ig));

// =====================================================================
// 3) e 4) MINISTÉRIO DE ÁUDIO: lembretes por e-mail, WhatsApp e celular
//    (antes eram enviados pelo GitHub Actions do site escala-audio)
//
//  - E-mail e celular: dias configurados na aba Áudio > Notificações
//    (padrão: 7 e 3 dias). WhatsApp: só 2 dias antes (cada mensagem é paga).
//  - Cada lembrete vai UMA vez por escala e por responsável; fica marcado
//    na escala (autoEmail7d, autoPush7d, autoWhats2d...).
//  - Se um dia não rodar, o lembrete sai no dia seguinte.
//  - Escalas VAGO e nomes sem cadastro no app são ignorados.
//
//  Senhas (Secret Manager), definidas uma vez no Cloud Shell:
//    npx firebase-tools functions:secrets:set GMAIL_USER
//    npx firebase-tools functions:secrets:set GMAIL_APP_PASSWORD
// =====================================================================

const AUDIO_CONFIG_PADRAO = {
  whatsappAtivo: true,
  emailAtivo: true,
  pushAtivo: true,
  automaticoAtivo: true,
  lembretesDias: [7, 3],
  emailsCopia: "",
  assunto: "Escala Áudio — {data} ({tipo})",
  link: "",
  mensagem: "Olá {nome}! 🎧\n\nLembrete da escala do Ministério de Áudio:\n📅 {diaSemana}, {data} — {tipo}\n{titulo}\n\nConfirme sua presença em: {link}\n\nDeus abençoe! 🙌"
};

function diasEntre(a, b) {
  return Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 86400000);
}
function montarTexto(modelo, e, nome, link) {
  const d = new Date(`${e.date}T12:00:00Z`);
  const vars = {
    nome: String(nome || "").trim().split(/\s+/)[0],
    data: d.toLocaleDateString("pt-BR", { timeZone: "UTC" }),
    diaSemana: d.toLocaleDateString("pt-BR", { weekday: "long", timeZone: "UTC" }),
    tipo: e.tipo || "",
    titulo: e.titulo || "",
    link: link || ""
  };
  return String(modelo || "").replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)).replace(/\n{3,}/g, "\n\n").trim();
}
const cabecalho = (faltam) => faltam === 0 ? "⏰ Sua escala é HOJE!" : faltam === 1 ? "⏰ Sua escala é AMANHÃ!" : `⏰ Faltam ${faltam} dias para a sua escala!`;

// Faz o envio do dia. simular = true: só descreve o que seria enviado.
async function lembretesAudioDoDia({ simular = false, ig = null } = {}) {
  const log = [];
  const say = (t) => { log.push(t); logger.info(ig ? `[${ig}] ${t}` : t); };
  const fake = simular || DRY_RUN;

  const [cfgSnap, igSnap] = await Promise.all([
    db.doc(`${base(ig)}audioConfig/notificacoes`).get(),
    ig ? db.doc(`igrejas/${ig}`).get() : Promise.resolve(null)
  ]);
  const nomeMinisterio = igSnap && igSnap.exists && igSnap.get("nome") ? String(igSnap.get("nome")) : "";
  const remetente = nomeMinisterio ? `Áudio · ${nomeMinisterio}` : "Ministério de Áudio";
  const config = { ...AUDIO_CONFIG_PADRAO, ...(cfgSnap.exists ? cfgSnap.data() : {}) };
  const dias = [...new Set((config.lembretesDias || []).map(Number).filter((n) => Number.isInteger(n) && n >= 0))].sort((a, b) => b - a);
  const link = config.link || `${APP_URL}${appPath(ig, "#/audio")}`;
  say(`${simular ? "🧪 SIMULAÇÃO (nada é enviado)" : "Envio"} · lembretes: ${dias.join(", ") || "nenhum"} dia(s) antes`);
  if (!config.automaticoAtivo) { say("Envio automático desativado em Notificações. Nada a fazer."); return log; }
  if (!dias.length) { say("Nenhum lembrete configurado."); return log; }

  const hoje = todayISO();
  const comWhats = whatsConfigurado();
  const planoWhats = await whatsDoPlano(ig);
  const snap = await db.collection(`${base(ig)}audioSchedules`).where("date", ">=", hoje).where("date", "<=", addDays(hoje, Math.max(dias[0], WHATS_DIAS))).get();
  const escalas = snap.docs.map((d) => ({ id: d.id, ref: d.ref, ...d.data() })).sort((a, b) => a.date.localeCompare(b.date));
  const cc = String(config.emailsCopia || "").split(",").map((x) => x.trim()).filter(Boolean).join(",");

  let enviados = 0, falhas = 0, pulados = 0;
  for (const e of escalas) {
    const faltam = diasEntre(hoje, e.date);
    // Lembrete "da vez": o menor N com faltam <= N (faltam 5 -> lembrete de 7; faltam 2 -> lembrete de 3)
    const n = [...dias].reverse().find((d) => faltam <= d);
    // WhatsApp: um lembrete só, 2 dias antes (se um dia não rodar, sai no dia seguinte, até a véspera)
    const vezWhats = faltam >= 1 && faltam <= WHATS_DIAS;
    if (n === undefined && !vezWhats) continue;
    const rotulo = `${e.date} ${e.tipo} — ${e.responsavel || "VAGO"} (${n === undefined ? "" : `lembrete ${n}d, `}faltam ${faltam})`;
    if (!e.responsavelId) {
      if (e.responsavel && String(e.responsavel).trim() !== "VAGO") say(`⚠️ ${rotulo}: nome sem cadastro no app, nada enviado`);
      continue;
    }
    const uSnap = await db.doc(`${membrosCol(ig)}/${e.responsavelId}`).get();
    const u = uSnap.exists ? uSnap.data() : {};
    if (!uSnap.exists || u.active === false) { say(`⚠️ ${rotulo}: cadastro inativo ou excluído`); continue; }
    const marca = e.responsavelId;
    const texto = `${cabecalho(faltam)}\n\n${montarTexto(config.mensagem, e, u.name, link)}`;
    const assunto = montarTexto(config.assunto, e, u.name, link);

    const canais = [
      { ativo: config.emailAtivo && n !== undefined, campo: `autoEmail${n}d`, nome: "✉️ E-mail", pronto: !!u.email, motivo: "sem e-mail no cadastro",
        enviar: () => enviarEmail(u.email, cc, assunto, texto, remetente) },
      { ativo: config.whatsappAtivo && vezWhats, campo: `autoWhats${WHATS_DIAS}d`, nome: "💬 WhatsApp",
        pronto: planoWhats && querWhats(u) && (comWhats || fake),
        motivo: !planoWhats ? MOTIVO_PLANO : !whatsValido(u.phone) ? "sem telefone no cadastro" : u.whatsLembretes !== true ? "a pessoa não ligou os lembretes no WhatsApp (Meu perfil)" : "WhatsApp do Escala Sim ainda não configurado",
        enviar: () => enviarWhats(u.phone, [String(u.name || "").trim().split(/\s+/)[0], nomeMinisterio || "Escala Sim", `Áudio · ${[e.tipo, e.titulo].filter(Boolean).join(" · ") || "escala"}`, fmtDay(e.date), "Áudio", link]) },
      { ativo: config.pushAtivo && n !== undefined, campo: `autoPush${n}d`, nome: "📱 Celular", pronto: true, motivo: "",
        enviar: async () => {
          const r = await sendToUsers([marca], () => ({
            title: faltam === 0 ? "🎧 Escala do áudio HOJE" : faltam === 1 ? "🎧 Escala do áudio amanhã" : `🎧 Escala do áudio em ${faltam} dias`,
            body: cut(`${fmtDay(e.date)} · ${e.tipo || ""}${e.titulo ? " · " + e.titulo : ""}${e.confirmado ? "" : " · toque para confirmar"}`, 180),
            path: appPath(ig, "#/audio"),
            tag: `audio-${e.id}`
          }), ig);
          if (!r.sent) throw Object.assign(new Error("nenhum celular com notificações ativadas"), { quiet: true });
        } }
    ];
    for (const c of canais) {
      if (!c.ativo) continue;
      if (e[c.campo] === marca) { pulados++; continue; }
      if (!c.pronto) { say(`⚠️ ${c.nome} não enviado: ${rotulo} — ${c.motivo}`); continue; }
      if (fake) { say(`🧪 ${c.nome} seria enviado: ${rotulo}`); continue; }
      try {
        await c.enviar();
        await e.ref.update({ [c.campo]: marca });
        enviados++;
        say(`✅ ${c.nome}: ${rotulo}`);
      } catch (err) {
        if (err.quiet) { say(`⚠️ ${c.nome} não enviado: ${rotulo} — ${err.message}`); continue; }
        falhas++;
        say(`❌ ${c.nome}: ${rotulo} — ${err.message}`);
      }
    }
  }
  say(`Resumo: ${enviados} enviado(s), ${falhas} falha(s), ${pulados} já enviado(s) antes.`);
  return log;
}

exports.lembretesAudio = onSchedule({
  schedule: "17 9 * * *", timeZone: TIME_ZONE, retryCount: 0, timeoutSeconds: 540,
  secrets: [GMAIL_USER, GMAIL_APP_PASSWORD, WHATSAPP_TOKEN, WHATSAPP_PHONE_ID]
}, async () => {
  if (await legadoAtivo()) await lembretesAudioDoDia();
  for (const m of await ministerios()) {
    try {
      // Versão 2.0: a igreja já tem ministérios -> lembretes genéricos (o Áudio virou um deles)
      if (await temMinisterios(m.id)) await lembretesMinisteriosDe(m.id, { igrejaNome: m.nome || "" });
      else if ((m.modulos || {}).audio !== false) await lembretesAudioDoDia({ ig: m.id });
    } catch (err) { logger.error("Lembretes dos ministérios", m.id, err); }
  }
});

// Botão da aba Áudio (só liderança do áudio: Admin, ou Ministro com a função Áudio)
exports.lembretesAudioAgora = onCall({ timeoutSeconds: 300, secrets: [GMAIL_USER, GMAIL_APP_PASSWORD, WHATSAPP_TOKEN, WHATSAPP_PHONE_ID] }, async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Faça login.");
  const ig = typeof req.data?.igrejaId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(req.data.igrejaId) ? req.data.igrejaId : null;
  const me = await db.doc(`${membrosCol(ig)}/${req.auth.uid}`).get();
  const p = me.exists ? me.data() : {};
  const ok = p.active !== false && (p.status || "approved") === "approved"
    && (p.role === "admin" || (p.role === "ministro" && (p.functions || []).includes("Áudio")));
  if (!ok) throw new HttpsError("permission-denied", "Só a liderança do áudio pode fazer isso.");
  const log = await lembretesAudioDoDia({ simular: req.data?.simular !== false, ig });
  return { log };
});

// =====================================================================
// 3b) MINISTÉRIOS (versão 2.0): Áudio, Recepção, Infantil... (tipo "simples")
//    igrejas/{ig}/ministerios/{mid}/escalas/{id}: várias pessoas por escala.
//  - E-mail e celular: nos dias de avisos.lembretesDias (padrão 7 e 3).
//  - WhatsApp: só 2 dias antes (cada mensagem é paga).
//  - Cada aviso vai UMA vez por pessoa: fica marcado em
//    escala.enviados["email7d"][uid] (só o servidor grava "enviados").
//  - Se um dia não rodar, o aviso sai no dia seguinte.
// =====================================================================
const MIN_AVISOS_PADRAO = { emailAtivo: true, pushAtivo: true, whatsappAtivo: true, lembretesDias: [7, 3] };

async function temMinisterios(ig) {
  return !(await db.collection(`igrejas/${ig}/ministerios`).limit(1).get()).empty;
}

function textoLembreteMin({ m, e, faltam, nome, funcao, pendente, igrejaNome, link }) {
  const primeiro = String(nome || "").trim().split(/\s+/)[0] || "";
  const colegas = (e.pessoas || []).filter((p) => p.nome && p.nome !== nome).map((p) => `  • ${p.nome}${p.funcao ? ` (${p.funcao})` : ""}`);
  const linhas = [
    `Olá${primeiro ? " " + primeiro : ""}! ${m.emoji || "⛪"}`,
    "",
    cabecalho(faltam),
    "",
    `🗓️ ${fmtDay(e.date)}${e.culto ? ` · ${e.culto}` : ""}`,
    `${m.emoji || "⛪"} ${m.nome || "Ministério"}${e.titulo ? ` · ${e.titulo}` : ""}`
  ];
  if (funcao) linhas.push(`👉 Você: ${funcao}`);
  if (colegas.length) linhas.push("", "Com você:", ...colegas);
  if (e.obs) linhas.push("", `📌 ${e.obs}`);
  linhas.push("", pendente ? `⏳ Confirme sua presença no app:\n${link}` : `✅ Presença confirmada. Veja a escala no app:\n${link}`);
  linhas.push("", "Deus abençoe! 🙌", igrejaNome || "Escala Sim", "", "—", "Lembrete automático do Escala Sim (escalasim.com.br).");
  return linhas.join("\n");
}

// Lembretes do dia de todos os ministérios simples da igreja.
// simular = true: só descreve o que seria enviado.
async function lembretesMinisteriosDe(ig, { simular = false, igrejaNome = "", hoje = todayISO() } = {}) {
  const log = [];
  const say = (t) => { log.push(t); logger.info(`[${ig}] ${t}`); };
  const fake = simular || DRY_RUN;
  const comEmail = emailConfigurado();
  const comWhats = whatsConfigurado();
  const planoWhats = await whatsDoPlano(ig);
  let enviados = 0, falhas = 0, pulados = 0;

  const mins = await db.collection(`igrejas/${ig}/ministerios`).get();
  for (const md of mins.docs) {
    const m = md.data();
    if (m.tipo !== "simples" || m.ativo === false) continue;
    const av = { ...MIN_AVISOS_PADRAO, ...(m.avisos || {}) };
    const dias = [...new Set((av.lembretesDias || []).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 60))].sort((a, b) => b - a);
    const ate = addDays(hoje, Math.max(dias[0] || 0, WHATS_DIAS));
    const snap = await md.ref.collection("escalas").where("date", ">=", hoje).where("date", "<=", ate).get();
    const link = `${APP_URL}${appPath(ig, `#/ministerio/${md.id}`)}`;
    const remetente = igrejaNome ? `${m.nome || "Ministério"} · ${igrejaNome}` : (m.nome || "Escala Sim");

    for (const d of snap.docs) {
      const e = d.data();
      const faltam = diasEntre(hoje, e.date);
      // Lembrete "da vez": o menor N com faltam <= N (faltam 5 -> lembrete de 7)
      const n = [...dias].reverse().find((x) => faltam <= x);
      const vezWhats = faltam >= 1 && faltam <= WHATS_DIAS;
      if (n === undefined && !vezWhats) continue;
      const ids = [...new Set(e.pessoaIds || [])];
      if (!ids.length) continue;
      const snaps = await db.getAll(...ids.map((u) => db.doc(`igrejas/${ig}/membros/${u}`)));
      for (const us of snaps) {
        const uid = us.id;
        const u = us.exists ? us.data() : null;
        const rotulo = `${m.nome} ${e.date} ${e.culto || ""} — ${u?.name || uid} (${n === undefined ? "" : `lembrete ${n}d, `}faltam ${faltam})`;
        if (!u || u.active === false || (u.status || "approved") !== "approved") { say(`⚠️ ${rotulo}: cadastro inativo ou excluído`); continue; }
        const funcao = ((e.pessoas || []).find((p) => p.uid === uid) || {}).funcao || "";
        const pendente = m.confirmacao !== false && !(e.confirmacoes || {})[uid];
        const enviado = (campo) => !!((e.enviados || {})[campo] || {})[uid];
        const canais = [
          { ativo: av.emailAtivo !== false && n !== undefined, campo: `email${n}d`, nome: "✉️ E-mail",
            pronto: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(u.email || "").trim()) && u.emailLembretes !== false && (comEmail || fake),
            motivo: u.emailLembretes === false ? "a pessoa desligou os e-mails" : !u.email ? "sem e-mail no cadastro" : "e-mail não configurado",
            enviar: () => enviarEmail(String(u.email).trim(), "", `${faltam <= 1 ? (faltam === 0 ? "⏰ Hoje" : "⏰ Amanhã") : `📅 Em ${faltam} dias`}: ${m.nome} — ${fmtDay(e.date)}${e.culto ? ` (${e.culto})` : ""}`,
              textoLembreteMin({ m, e, faltam, nome: u.name, funcao, pendente, igrejaNome, link }), remetente) },
          { ativo: av.whatsappAtivo !== false && vezWhats, campo: `whats${WHATS_DIAS}d`, nome: "💬 WhatsApp",
            pronto: planoWhats && querWhats(u) && (comWhats || fake),
            motivo: !planoWhats ? MOTIVO_PLANO : !whatsValido(u.phone) ? "sem telefone no cadastro" : u.whatsLembretes !== true ? "a pessoa não ligou os lembretes no WhatsApp" : "WhatsApp do Escala Sim ainda não configurado",
            enviar: () => enviarWhats(u.phone, [String(u.name || "").trim().split(/\s+/)[0], igrejaNome || "Escala Sim",
              cut(`${m.nome}${e.culto ? ` · ${e.culto}` : ""}${e.titulo ? ` · ${e.titulo}` : ""}`, 60), fmtDay(e.date), funcao || m.nome || "equipe", link]) },
          { ativo: av.pushAtivo !== false && n !== undefined, campo: `push${n}d`, nome: "📱 Celular", pronto: true, motivo: "",
            enviar: async () => {
              const r = await sendToUsers([uid], () => ({
                title: `${m.emoji || "⛪"} ${m.nome}: ${faltam === 0 ? "escala HOJE" : faltam === 1 ? "escala amanhã" : `escala em ${faltam} dias`}`,
                body: cut(`${fmtDay(e.date)}${e.culto ? ` · ${e.culto}` : ""}${funcao ? ` · ${funcao}` : ""}${pendente ? " · toque para confirmar" : ""}`, 180),
                path: appPath(ig, `#/ministerio/${md.id}`),
                tag: `min-${d.id}`
              }), ig);
              if (!r.sent) throw Object.assign(new Error("nenhum celular com notificações ativadas"), { quiet: true });
            } }
        ];
        for (const c of canais) {
          if (!c.ativo) continue;
          if (enviado(c.campo)) { pulados++; continue; }
          if (!c.pronto) { say(`⚠️ ${c.nome} não enviado: ${rotulo} — ${c.motivo}`); continue; }
          if (fake) { say(`🧪 ${c.nome} seria enviado: ${rotulo}`); continue; }
          try {
            await c.enviar();
            await d.ref.update({ [`enviados.${c.campo}.${uid}`]: true });
            enviados++;
            say(`✅ ${c.nome}: ${rotulo}`);
          } catch (err) {
            if (err.quiet) { say(`⚠️ ${c.nome} não enviado: ${rotulo} — ${err.message}`); continue; }
            falhas++;
            say(`❌ ${c.nome}: ${rotulo} — ${err.message}`);
          }
        }
      }
    }
  }
  say(`Ministérios: ${enviados} enviado(s), ${falhas} falha(s), ${pulados} já enviado(s) antes.`);
  return log;
}

// =====================================================================
// 6) Contagem de usuários ativos do ministério (limite do plano)
//    Conta membros aprovados e não desativados. As regras do Firestore
//    usam igrejas/{ig}.contagem.ativos para liberar (ou não) aprovações.
// =====================================================================
exports.contarMembros = onDocumentWritten("igrejas/{ig}/membros/{uid}", async (event) => {
  const { ig, uid } = event.params;
  const snap = await db.collection(`igrejas/${ig}/membros`).select("active", "status").get();
  const ativos = snap.docs.filter((d) => d.get("active") !== false && (d.get("status") || "approved") === "approved").length;
  const igRef = db.doc(`igrejas/${ig}`);
  if ((await igRef.get()).exists) {
    // .catch: o ministério pode estar sendo excluído neste instante
    await igRef.update({ "contagem.ativos": ativos, "contagem.atualizadoEm": admin.firestore.FieldValue.serverTimestamp() }).catch(() => {});
  }
  // Excluído do ministério: some de "meus ministérios" da pessoa
  if (event.data && !event.data.after.exists) await db.doc(`contas/${uid}/igrejas/${ig}`).delete().catch(() => {});
  logger.info("Contagem", { ig, ativos });
});

// =====================================================================
// 7) Assinatura por cartão de crédito (Asaas)
//    Secrets (Secret Manager):
//      ASAAS_API_KEY        chave da API ($aact_hmlg_... = Sandbox, $aact_prod_... = real)
//      ASAAS_WEBHOOK_TOKEN  senha que o Asaas manda no cabeçalho asaas-access-token
//    Fluxo: o Admin escolhe a faixa -> assinaturaCriar cria cliente e assinatura
//    mensal no Asaas e devolve o link da 1ª fatura (o cartão fica salvo lá para
//    as próximas). O Asaas avisa o asaasWebhook a cada pagamento, e ele mantém
//    igrejas/{ig}.plano = { status: "ativa", limite, ativaAte }.
//    ativaAte = próximo vencimento + folga: se o pagamento não vier, o plano
//    volta sozinho para o grátis (até 5) depois dessa data.
//    Dados do pagador (CPF/CNPJ, ids do Asaas) ficam em pagamentos/{ig},
//    que ninguém lê pelo app (só o servidor).
// =====================================================================
const ASAAS_API_KEY = defineSecret("ASAAS_API_KEY");
const ASAAS_WEBHOOK_TOKEN = defineSecret("ASAAS_WEBHOOK_TOKEN");
// Mesmas faixas do app (limite de usuários -> valor mensal). 0 = sem limite.
const FAIXAS_PAGAS = { 15: 9.9, 25: 19.9, 50: 29.9, 100: 39.9, 0: 49.9 }; // 0 = sem limite (101 ou mais)
const FOLGA_DIAS = 5; // depois do vencimento, antes de voltar para o grátis
const asaasBase = (key) => (/^\$?aact_prod_/.test(key) ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3");

async function asaas(method, path, body) {
  const key = String(ASAAS_API_KEY.value() || "").trim();
  if (!key) throw new HttpsError("failed-precondition", "Pagamento ainda não configurado.");
  const res = await fetch(asaasBase(key) + path, {
    method,
    headers: { "Content-Type": "application/json", "User-Agent": "EscalaSim/1.0", access_token: key },
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (json.errors || []).map((e) => e.description).join(" ") || `HTTP ${res.status}`;
    logger.warn("Asaas erro", { method, path, status: res.status, msg });
    throw new HttpsError(res.status === 400 ? "invalid-argument" : "unavailable", `Asaas: ${msg}`);
  }
  return json;
}

function cpfCnpjValido(v) {
  const d = String(v || "").replace(/\D/g, "");
  const dig = (s, pesos) => { const r = s.split("").reduce((a, c, i) => a + c * pesos[i], 0) % 11; return r < 2 ? 0 : 11 - r; };
  if (d.length === 11) {
    if (/^(\d)\1+$/.test(d)) return false;
    return dig(d.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]) === +d[9] && dig(d.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === +d[10];
  }
  if (d.length === 14) {
    if (/^(\d)\1+$/.test(d)) return false;
    return dig(d.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === +d[12] && dig(d.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === +d[13];
  }
  return false;
}
// Data (YYYY-MM-DD) + n meses, sem passar do fim do mês
function addMonths(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const alvo = new Date(Date.UTC(y, m - 1 + n, 1));
  const fimMes = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, fimMes));
  return alvo.toISOString().slice(0, 10);
}
const tsDoDia = (iso, extraDias = 0) => admin.firestore.Timestamp.fromDate(new Date(`${addDays(iso, extraDias)}T23:59:59-03:00`));

// Só o Admin (aprovado e ativo) do ministério mexe na assinatura
async function exigirAdmin(req) {
  const uid = req.auth?.uid;
  const ig = String(req.data?.igrejaId || "");
  if (!uid) throw new HttpsError("unauthenticated", "Entre no app primeiro.");
  if (!/^[\w-]{1,80}$/.test(ig)) throw new HttpsError("invalid-argument", "Ministério inválido.");
  const me = await db.doc(`igrejas/${ig}/membros/${uid}`).get();
  const p = me.exists ? me.data() : {};
  if (!(p.role === "admin" && p.active !== false && (p.status || "approved") === "approved")) {
    throw new HttpsError("permission-denied", "Só o Admin do ministério pode cuidar da assinatura.");
  }
  const igSnap = await db.doc(`igrejas/${ig}`).get();
  if (!igSnap.exists) throw new HttpsError("not-found", "Ministério não encontrado.");
  return { uid, ig, igreja: igSnap.data() };
}
function faixaEscolhida(v, ativos) {
  const limite = Number(v);
  if (!(String(limite) in FAIXAS_PAGAS)) throw new HttpsError("invalid-argument", "Faixa inválida.");
  if (limite && ativos > limite) throw new HttpsError("failed-precondition", `A igreja tem ${ativos} usuários ativos: escolha uma faixa maior.`);
  return { limite, valor: FAIXAS_PAGAS[limite] };
}
const faixaNome = (limite) => ({ 15: "6 a 15 usuários", 25: "16 a 25 usuários", 50: "26 a 50 usuários", 100: "51 a 100 usuários" })[limite] || "101 ou mais usuários";

// Cria a assinatura e devolve o link da primeira fatura (pagamento com cartão)
exports.assinaturaCriar = onCall({ secrets: [ASAAS_API_KEY] }, async (req) => {
  const { uid, ig, igreja } = await exigirAdmin(req);
  // Com a chave do Sandbox (teste), só o dono do Escala Sim assina: ninguém
  // ganha plano com pagamento de mentira.
  if (!/^\$?aact_prod_/.test(String(ASAAS_API_KEY.value() || "").trim())) {
    const cfg = await db.doc("plataforma/config").get();
    if (!(cfg.get("admins") || []).includes(uid)) throw new HttpsError("failed-precondition", "O pagamento com cartão chega em breve. Por enquanto, fale com a gente: contato@escalasim.com.br");
  }
  const ativos = igreja.contagem?.ativos || 0;
  const { limite, valor } = faixaEscolhida(req.data?.limite, ativos);
  const nome = cut(req.data?.nome, 100);
  const email = String(req.data?.email || "").trim().toLowerCase();
  const cpfCnpj = String(req.data?.cpfCnpj || "").replace(/\D/g, "");
  if (nome.length < 3) throw new HttpsError("invalid-argument", "Informe o nome de quem paga.");
  if (!cpfCnpjValido(cpfCnpj)) throw new HttpsError("invalid-argument", "CPF ou CNPJ inválido.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpsError("invalid-argument", "E-mail inválido.");

  const pagRef = db.doc(`pagamentos/${ig}`);
  const pag = (await pagRef.get()).data() || {};
  const st = igreja.assinatura?.status;
  if (pag.assinaturaId && (st === "ativa" || st === "atrasada")) {
    throw new HttpsError("already-exists", "O ministério já tem assinatura. Use Trocar faixa ou Cancelar.");
  }
  // Assinatura começada e não paga: troca por uma nova
  if (pag.assinaturaId) await asaas("DELETE", `/subscriptions/${pag.assinaturaId}`).catch(() => {});

  // Cliente no Asaas (reaproveita se o CPF/CNPJ for o mesmo)
  let clienteId = pag.clienteId && pag.cpfCnpj === cpfCnpj ? pag.clienteId : null;
  const dadosCliente = { name: nome, cpfCnpj, email, externalReference: ig, notificationDisabled: false };
  if (clienteId) await asaas("POST", `/customers/${clienteId}`, dadosCliente);
  else clienteId = (await asaas("POST", "/customers", dadosCliente)).id;

  const hoje = todayISO();
  const sub = await asaas("POST", "/subscriptions", {
    customer: clienteId, billingType: "CREDIT_CARD", cycle: "MONTHLY", value: valor, nextDueDate: hoje,
    description: `Escala Sim · ${cut(igreja.nome, 60)} · ${faixaNome(limite)}`, externalReference: ig
  });
  const pays = await asaas("GET", `/subscriptions/${sub.id}/payments`);
  const url = pays.data?.[0]?.invoiceUrl;
  if (!url) throw new HttpsError("unavailable", "O Asaas não devolveu o link de pagamento. Tente de novo.");

  const agora = admin.firestore.FieldValue.serverTimestamp();
  await pagRef.set({ igrejaId: ig, clienteId, cpfCnpj, nome, email, assinaturaId: sub.id, limite, valor, criadaPor: uid, criadaEm: agora }, { merge: true });
  await db.doc(`asaasAssinaturas/${sub.id}`).set({ igrejaId: ig, criadaEm: agora });
  await db.doc(`igrejas/${ig}`).update({ assinatura: { status: "pendente", limite, valor, faturaUrl: url, atualizadaEm: agora } });
  logger.info("Assinatura criada", { ig, sub: sub.id, limite });
  return { url };
});

// Troca de faixa: vale a partir da próxima cobrança; o limite muda na hora
exports.assinaturaAlterar = onCall({ secrets: [ASAAS_API_KEY] }, async (req) => {
  const { ig, igreja } = await exigirAdmin(req);
  const { limite, valor } = faixaEscolhida(req.data?.limite, igreja.contagem?.ativos || 0);
  const pag = (await db.doc(`pagamentos/${ig}`).get()).data() || {};
  if (!pag.assinaturaId || !["ativa", "atrasada"].includes(igreja.assinatura?.status)) {
    throw new HttpsError("failed-precondition", "O ministério não tem assinatura ativa.");
  }
  await asaas("POST", `/subscriptions/${pag.assinaturaId}`, {
    value: valor, updatePendingPayments: true, description: `Escala Sim · ${cut(igreja.nome, 60)} · ${faixaNome(limite)}`
  });
  await db.doc(`pagamentos/${ig}`).set({ limite, valor }, { merge: true });
  const upd = { "assinatura.limite": limite, "assinatura.valor": valor, "assinatura.atualizadaEm": admin.firestore.FieldValue.serverTimestamp() };
  if (igreja.plano?.status === "ativa") upd["plano.limite"] = limite || admin.firestore.FieldValue.delete();
  await db.doc(`igrejas/${ig}`).update(upd);
  logger.info("Faixa alterada", { ig, limite });
  return { ok: true };
});

// Cancelamento: não cobra mais; o mês já pago continua valendo
exports.assinaturaCancelar = onCall({ secrets: [ASAAS_API_KEY] }, async (req) => {
  const { ig } = await exigirAdmin(req);
  const pag = (await db.doc(`pagamentos/${ig}`).get()).data() || {};
  if (pag.assinaturaId) await asaas("DELETE", `/subscriptions/${pag.assinaturaId}`);
  await marcarCancelada(ig);
  logger.info("Assinatura cancelada pelo Admin", { ig });
  return { ok: true };
});

async function marcarCancelada(ig) {
  const ref = db.doc(`igrejas/${ig}`);
  const snap = await ref.get();
  if (!snap.exists) return;
  // O plano não muda: o período já pago vale até plano.ativaAte
  const upd = {
    "assinatura.status": "cancelada", "assinatura.faturaUrl": admin.firestore.FieldValue.delete(),
    "assinatura.atualizadaEm": admin.firestore.FieldValue.serverTimestamp()
  };
  await ref.update(upd);
}

// Avisos do Asaas (configurar em Integrações > Webhooks, com a senha ASAAS_WEBHOOK_TOKEN)
exports.asaasWebhook = onRequest({ secrets: [ASAAS_WEBHOOK_TOKEN], invoker: "public" }, async (req, res) => {
  const token = String(ASAAS_WEBHOOK_TOKEN.value() || "").trim();
  if (req.method !== "POST") { res.status(405).send("POST"); return; }
  if (!token || req.get("asaas-access-token") !== token) { res.status(401).send("token"); return; }
  try {
    await tratarAvisoAsaas(req.body || {});
  } catch (e) {
    logger.error("Webhook Asaas", { event: req.body?.event, erro: String(e?.message || e) });
    res.status(500).send("erro"); return; // o Asaas tenta de novo
  }
  res.status(200).json({ received: true });
});

async function igrejaDaAssinatura(subId) {
  if (!subId) return null;
  const m = await db.doc(`asaasAssinaturas/${subId}`).get();
  return m.exists ? m.get("igrejaId") : null;
}

async function tratarAvisoAsaas(body) {
  const ev = String(body.event || "");
  const p = body.payment || null;
  const subId = p?.subscription || body.subscription?.id || null;
  const ig = await igrejaDaAssinatura(subId);
  if (!ig) { logger.info("Aviso Asaas ignorado", { ev, subId }); return; }
  const ref = db.doc(`igrejas/${ig}`);
  const agora = admin.firestore.FieldValue.serverTimestamp();
  const pag = (await db.doc(`pagamentos/${ig}`).get()).data() || {};
  // Aviso de uma assinatura antiga (já trocada por outra): ignora
  if (pag.assinaturaId && pag.assinaturaId !== subId) { logger.info("Assinatura antiga", { ig, subId }); return; }

  if (ev === "PAYMENT_CONFIRMED" || ev === "PAYMENT_RECEIVED") {
    const venc = /^\d{4}-\d{2}-\d{2}$/.test(p?.dueDate || "") ? p.dueDate : todayISO();
    const ate = tsDoDia(addMonths(venc, 1), FOLGA_DIAS);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const atual = snap.get("plano") || {};
      // Avisos repetidos ou fora de ordem: fica a data mais distante
      const novoAte = atual.status === "ativa" && atual.ativaAte?.toMillis && atual.ativaAte.toMillis() > ate.toMillis() ? atual.ativaAte : ate;
      const limite = Number(pag.limite ?? snap.get("assinatura.limite") ?? 0);
      const plano = { status: "ativa", ativaAte: novoAte };
      if (limite) plano.limite = limite;
      tx.update(ref, {
        plano, planoAlteradoEm: agora,
        assinatura: { status: "ativa", limite, valor: Number(pag.valor ?? p?.value ?? 0), proximoVencimento: addMonths(venc, 1), ultimoPagamento: venc, atualizadaEm: agora }
      });
    });
    logger.info("Pagamento confirmado", { ig, venc });
  } else if (ev === "PAYMENT_OVERDUE" || ev === "PAYMENT_CREDIT_CARD_CAPTURE_REFUSED" || ev === "PAYMENT_REPROVED_BY_RISK_ANALYSIS") {
    const snap = await ref.get();
    if (snap.get("assinatura.status") === "cancelada") return;
    // Só avisa a falha: o plano segue até ativaAte (vencimento + folga)
    const st = snap.get("plano.status") === "ativa" ? "atrasada" : "pendente";
    await ref.update({ "assinatura.status": st, "assinatura.faturaUrl": p?.invoiceUrl || admin.firestore.FieldValue.delete(), "assinatura.atualizadaEm": agora });
    logger.info("Pagamento com problema", { ig, ev });
  } else if (ev === "PAYMENT_REFUNDED" || ev === "PAYMENT_CHARGEBACK_REQUESTED") {
    // Estorno: encerra o período pago na hora (volta para o grátis)
    await ref.update({ "plano.ativaAte": admin.firestore.Timestamp.now(), "assinatura.status": "cancelada", "assinatura.atualizadaEm": agora });
    logger.info("Estorno", { ig, ev });
  } else if (ev === "SUBSCRIPTION_DELETED" || ev === "SUBSCRIPTION_INACTIVATED") {
    await marcarCancelada(ig);
    logger.info("Assinatura encerrada no Asaas", { ig, ev });
  } else {
    logger.info("Aviso Asaas sem ação", { ig, ev });
  }
}

// =====================================================================
// 8) Exclusões
//    excluirMinisterio: dono do Escala Sim ou Admin do ministério (digita o nome)
//    excluirPessoa:     só o dono do Escala Sim
//    excluirMinhaConta: a própria pessoa
//    Escalas antigas guardam o nome de quem participou (participants[].name),
//    então o histórico continua legível depois que a pessoa sai.
// =====================================================================
async function ehDono(uid) {
  const cfg = await db.doc("plataforma/config").get();
  return !!uid && (cfg.get("admins") || []).includes(uid);
}
const nomeIgual = (a, b) => String(a || "").trim().toLowerCase().replace(/\s+/g, " ") === String(b || "").trim().toLowerCase().replace(/\s+/g, " ");

async function apagarConsulta(q) {
  const snap = await q.get();
  for (const part of chunk(snap.docs, 400)) {
    const b = db.batch();
    part.forEach((d) => b.delete(d.ref));
    await b.commit();
  }
  return snap.size;
}

// Apaga o ministério inteiro (tudo dentro de igrejas/{ig}) e o que aponta para ele
async function apagarMinisterio(ig) {
  const pag = (await db.doc(`pagamentos/${ig}`).get()).data() || {};
  if (pag.assinaturaId && String(ASAAS_API_KEY.value() || "").trim()) {
    await asaas("DELETE", `/subscriptions/${pag.assinaturaId}`).catch((e) => logger.warn("Asaas: não cancelou", { ig, erro: String(e?.message || e) }));
  }
  const membros = await db.collection(`igrejas/${ig}/membros`).select().get();
  for (const part of chunk(membros.docs, 400)) {
    const b = db.batch();
    part.forEach((d) => b.delete(db.doc(`contas/${d.id}/igrejas/${ig}`)));
    await b.commit();
  }
  await apagarConsulta(db.collection("codigos").where("igrejaId", "==", ig));
  await apagarConsulta(db.collection("convites").where("igrejaId", "==", ig));
  await apagarConsulta(db.collection("asaasAssinaturas").where("igrejaId", "==", ig));
  await db.doc(`pagamentos/${ig}`).delete();
  await db.recursiveDelete(db.doc(`igrejas/${ig}`));
  logger.info("Ministério excluído", { ig, membros: membros.size });
  return { membros: membros.size };
}

// Tira a pessoa das escalas FUTURAS dos ministérios (as passadas ficam no histórico)
async function tirarDasEscalasMin(ig, uid) {
  const hoje = todayISO();
  const docs = [];
  for (const m of (await db.collection(`igrejas/${ig}/ministerios`).select().get()).docs) {
    docs.push(...(await m.ref.collection("escalas").where("pessoaIds", "array-contains", uid).get()).docs);
  }
  let n = 0;
  for (const d of docs) {
    const e = d.data();
    if (!e.date || e.date < hoje) continue;
    const pessoas = (e.pessoas || []).filter((p) => p.uid !== uid);
    await d.ref.update({
      pessoas, pessoaIds: [...new Set(pessoas.map((p) => p.uid))],
      [`confirmacoes.${uid}`]: admin.firestore.FieldValue.delete()
    });
    n++;
  }
  return n;
}

// Tira a pessoa de todos os ministérios e apaga a conta (login incluído)
async function apagarPessoa(uid) {
  const igs = await db.collection("igrejas").select().get();
  const refs = igs.docs.map((d) => db.doc(`igrejas/${d.id}/membros/${uid}`));
  const docs = refs.length ? await db.getAll(...refs) : [];
  let email = null;
  const saiu = [];
  for (const d of docs.filter((x) => x.exists)) {
    const ig = d.ref.parent.parent.id;
    email = email || d.get("email") || null;
    await apagarConsulta(db.collection(`igrejas/${ig}/unavailability`).where("userId", "==", uid));
    await db.doc(`igrejas/${ig}/audioPrivate/${uid}`).delete();
    await tirarDasEscalasMin(ig, uid);
    await d.ref.delete();
    saiu.push(ig);
  }
  let authUser = null;
  try { authUser = await admin.auth().getUser(uid); } catch { /* já não existe */ }
  email = (authUser?.email || email || "").toLowerCase();
  if (email) await apagarConsulta(db.collection("convites").where("email", "==", email));
  await apagarConsulta(db.collection("pushTokens").where("uid", "==", uid));
  // Formato antigo (antes dos ministérios), se ainda existir
  await db.doc(`users/${uid}`).delete();
  await db.doc(`audioPrivate/${uid}`).delete();
  await db.recursiveDelete(db.doc(`contas/${uid}`));
  if (authUser) await admin.auth().deleteUser(uid);
  logger.info("Pessoa excluída", { uid, ministerios: saiu.length });
  return { ministerios: saiu.length };
}

exports.excluirMinisterio = onCall({ secrets: [ASAAS_API_KEY], timeoutSeconds: 540, memory: "512MiB" }, async (req) => {
  const uid = req.auth?.uid;
  const ig = String(req.data?.igrejaId || "");
  if (!uid) throw new HttpsError("unauthenticated", "Entre no app primeiro.");
  if (!/^[\w-]{1,80}$/.test(ig)) throw new HttpsError("invalid-argument", "Ministério inválido.");
  const igSnap = await db.doc(`igrejas/${ig}`).get();
  if (!igSnap.exists) throw new HttpsError("not-found", "Ministério não encontrado.");
  const dono = await ehDono(uid);
  if (!dono) {
    const me = await db.doc(`igrejas/${ig}/membros/${uid}`).get();
    const p = me.exists ? me.data() : {};
    if (!(p.role === "admin" && p.active !== false && (p.status || "approved") === "approved")) {
      throw new HttpsError("permission-denied", "Só o Admin do ministério pode excluí-lo.");
    }
  }
  if (!nomeIgual(req.data?.confirmacao, igSnap.get("nome"))) throw new HttpsError("invalid-argument", "O nome digitado não confere com o nome do ministério.");
  logger.info("Excluindo ministério", { ig, por: uid, dono });
  return await apagarMinisterio(ig);
});

exports.excluirPessoa = onCall({ timeoutSeconds: 300 }, async (req) => {
  const uid = req.auth?.uid;
  const alvo = String(req.data?.uid || "");
  if (!(await ehDono(uid))) throw new HttpsError("permission-denied", "Só o dono do Escala Sim pode fazer isso.");
  if (!/^[\w-]{1,128}$/.test(alvo)) throw new HttpsError("invalid-argument", "Pessoa inválida.");
  if (alvo === uid) throw new HttpsError("failed-precondition", "Você não pode excluir a sua própria conta por aqui.");
  if (await ehDono(alvo)) throw new HttpsError("failed-precondition", "Essa pessoa também é dona do Escala Sim. Tire-a de plataforma/config antes.");
  return await apagarPessoa(alvo);
});

exports.excluirMinhaConta = onCall({ secrets: [ASAAS_API_KEY], timeoutSeconds: 540, memory: "512MiB" }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Entre no app primeiro.");
  if (await ehDono(uid)) throw new HttpsError("failed-precondition", "A conta do dono do Escala Sim não pode ser excluída pelo app.");
  // Onde a pessoa é a única Admin ativa: com mais gente, precisa passar a liderança;
  // sozinha, o ministério é excluído junto.
  const igs = await db.collection("igrejas").select("nome").get();
  const minhas = (await Promise.all(igs.docs.map(async (d) => ((await db.doc(`igrejas/${d.id}/membros/${uid}`).get()).exists ? d : null)))).filter(Boolean);
  const bloqueiam = [], sozinho = [];
  for (const d of minhas) {
    const ms = (await db.collection(`igrejas/${d.id}/membros`).get()).docs
      .filter((m) => m.get("active") !== false && (m.get("status") || "approved") === "approved");
    const eu = ms.find((m) => m.id === uid);
    if (!eu || eu.get("role") !== "admin") continue;
    const outrosAdmins = ms.filter((m) => m.id !== uid && m.get("role") === "admin");
    const outros = ms.filter((m) => m.id !== uid);
    if (!outros.length) sozinho.push(d.id);
    else if (!outrosAdmins.length) bloqueiam.push(d.get("nome") || d.id);
  }
  if (bloqueiam.length) {
    throw new HttpsError("failed-precondition", `Você é a única pessoa Admin de: ${bloqueiam.join(", ")}. Torne outra pessoa Admin (em Membros) ou exclua o ministério antes de excluir sua conta.`);
  }
  for (const ig of sozinho) await apagarMinisterio(ig);
  const r = await apagarPessoa(uid);
  return { ...r, ministeriosExcluidos: sozinho.length };
});
