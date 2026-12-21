#!/usr/bin/env node
// =====================================================================
//  Migração para a versão 2.0 (vários ministérios por igreja)
//
//  Para uma igreja já existente (padrão: bdn-sorocaba), cria:
//    - ministerios/louvor
//    - ministerios/audio, se a igreja usava a aba Áudio, com os avisos
//      de audioConfig/notificacoes (e-mail, celular, WhatsApp, dias)
//    - ministerios/audio/escalas/{id}: cópia de cada audioSchedules/{id}
//      (o responsável vira a pessoa da escala; "confirmado" vira a
//      confirmação; os lembretes já enviados ficam marcados em "enviados"
//      para ninguém receber de novo)
//  E ajusta cada membro:
//    - ministerios: ["louvor"] e/ou ["audio"] (quem tinha a função Áudio)
//    - a função "Áudio" sai da lista de funções do louvor
//    - Ministros com a função Áudio viram líderes do Áudio (lidera)
//  E guarda a lista de ministérios no código de convite.
//
//  NÃO apaga nada: audioSchedules e audioConfig continuam onde estão.
//  Pode rodar de novo: membros que já têm "ministerios" não são mexidos;
//  as escalas copiadas são sobrescritas com o que estiver no formato antigo.
//
//  No Cloud Shell:
//    cd ~/ministerio_louvor/functions && npm install
//    node ../ferramentas/migrar_ministerios.js              (simulação: só mostra)
//    node ../ferramentas/migrar_ministerios.js --confirmar  (grava)
//    node ../ferramentas/migrar_ministerios.js --igreja=OUTRA-ID [--confirmar]
// =====================================================================
const path = require("path");
const admin = require(path.join(__dirname, "../functions/node_modules/firebase-admin"));

const PROJETO = process.env.GCLOUD_PROJECT || "ministerio-louvor-11289";
const IG = (process.argv.find((a) => a.startsWith("--igreja=")) || "--igreja=bdn-sorocaba").slice(9);
const CONFIRMAR = process.argv.includes("--confirmar");
const CULTOS_PADRAO = ["Quinta", "Domingo Manhã", "Domingo Noite", "Extra"];

admin.initializeApp({ projectId: PROJETO });
const db = admin.firestore();
const { FieldValue, Timestamp } = admin.firestore;

(async () => {
  console.log(`Projeto: ${PROJETO}${process.env.FIRESTORE_EMULATOR_HOST ? " (EMULADOR)" : ""} · igreja: ${IG}`);
  console.log(CONFIRMAR ? "Modo: GRAVAÇÃO DE VERDADE\n" : "Modo: SIMULAÇÃO (nada é gravado; use --confirmar para gravar)\n");

  const igRef = db.doc(`igrejas/${IG}`);
  const ig = await igRef.get();
  if (!ig.exists) { console.error(`❌ igrejas/${IG} não existe.`); process.exit(1); }

  const writer = db.bulkWriter();
  const set = (ref, data, opts) => { if (CONFIRMAR) writer.set(ref, data, opts || {}); };
  const update = (ref, data) => { if (CONFIRMAR) writer.update(ref, data); };

  const [membrosSnap, audioSnap, cfgSnap, minsSnap] = await Promise.all([
    igRef.collection("membros").get(),
    igRef.collection("audioSchedules").get(),
    igRef.collection("audioConfig").doc("notificacoes").get(),
    igRef.collection("ministerios").get()
  ]);
  const membros = new Map(membrosSnap.docs.map((d) => [d.id, d.data()]));
  const temAudio = audioSnap.size > 0 || [...membros.values()].some((u) => (u.functions || []).includes("Áudio"));
  const existentes = new Set(minsSnap.docs.map((d) => d.id));

  // 1) Ministérios
  const agora = FieldValue.serverTimestamp();
  if (!existentes.has("louvor")) {
    set(igRef.collection("ministerios").doc("louvor"), { nome: "Louvor", emoji: "🎤", tipo: "louvor", ordem: 0, criadoEm: agora, criadoPor: "migracao" });
    console.log("➕ ministerios/louvor");
  } else console.log("✔︎ ministerios/louvor já existe");
  if (temAudio) {
    const c = cfgSnap.exists ? cfgSnap.data() : {};
    const dias = [...new Set((c.lembretesDias || [7, 3]).map(Number).filter((n) => Number.isInteger(n) && n >= 0))];
    const tipos = [...new Set(audioSnap.docs.map((d) => d.get("tipo")).filter(Boolean))];
    const cultos = [...new Set([...CULTOS_PADRAO, ...tipos])].slice(0, 20);
    const avisos = { emailAtivo: c.emailAtivo !== false, pushAtivo: c.pushAtivo !== false, whatsappAtivo: c.whatsappAtivo !== false, lembretesDias: dias };
    if (c.automaticoAtivo === false) Object.assign(avisos, { emailAtivo: false, pushAtivo: false, whatsappAtivo: false });
    set(igRef.collection("ministerios").doc("audio"), {
      nome: "Áudio", emoji: "🎚️", tipo: "simples", ordem: 1, ativo: true, cultos, funcoes: [], avisos,
      ...(existentes.has("audio") ? {} : { criadoEm: agora, criadoPor: "migracao" })
    }, { merge: true });
    console.log(`${existentes.has("audio") ? "↻" : "➕"} ministerios/audio · avisos: ${JSON.stringify(avisos)} · cultos: ${cultos.join(", ")}`);
  } else console.log("· sem Áudio nesta igreja");

  // 2) Escalas do áudio -> ministerios/audio/escalas
  let semCadastro = 0, vagas = 0;
  for (const d of audioSnap.docs) {
    const a = d.data();
    const uid = a.responsavelId && membros.has(a.responsavelId) ? a.responsavelId : null;
    const nomeLivre = !uid && a.responsavel && String(a.responsavel).trim().toUpperCase() !== "VAGO" ? String(a.responsavel).trim() : "";
    if (nomeLivre) semCadastro++;
    if (!uid && !nomeLivre) vagas++;
    const pessoas = uid ? [{ uid, nome: membros.get(uid).name || a.responsavel || "", funcao: "" }] : [];
    const enviados = {};
    for (const [k, v] of Object.entries(a)) {
      const m = /^auto(Email|Push|Whats)(\d+)d$/.exec(k);
      if (m && v && v === uid) {
        const campo = `${m[1].toLowerCase()}${m[2]}d`;
        (enviados[campo] = enviados[campo] || {})[uid] = true;
      }
    }
    set(igRef.collection("ministerios").doc("audio").collection("escalas").doc(d.id), {
      date: a.date, culto: a.tipo || "Extra", titulo: a.titulo || "",
      obs: nomeLivre ? `Responsável (sem cadastro no app): ${nomeLivre}` : "",
      pessoas, pessoaIds: pessoas.map((p) => p.uid),
      confirmacoes: uid && a.confirmado ? { [uid]: a.confirmadoEm || a.updatedAt || Timestamp.now() } : {},
      enviados,
      createdBy: a.createdBy || "migracao", createdByName: a.createdByName || "", createdAt: a.createdAt || agora,
      migradoDe: `audioSchedules/${d.id}`
    });
  }
  console.log(`📋 ${audioSnap.size} escala(s) do áudio copiada(s)${semCadastro ? ` · ${semCadastro} com nome sem cadastro (vai na observação)` : ""}${vagas ? ` · ${vagas} vaga(s)` : ""}`);

  // 3) Membros
  let mexidos = 0, ja = 0;
  const resumo = { louvor: 0, audio: 0, lideres: [] };
  for (const [uid, u] of membros) {
    if (Array.isArray(u.ministerios)) { ja++; continue; }
    const fns = u.functions || [];
    const doAudio = fns.includes("Áudio");
    const outras = fns.filter((f) => f !== "Áudio");
    const mins = [];
    if (outras.length || !doAudio || u.role === "admin") mins.push("louvor");
    if (doAudio) mins.push("audio");
    const lidera = doAudio && u.role === "ministro" ? ["audio"] : [];
    const upd = { ministerios: mins, functions: outras };
    if (lidera.length) upd.lidera = lidera;
    update(igRef.collection("membros").doc(uid), upd);
    mexidos++;
    if (mins.includes("louvor")) resumo.louvor++;
    if (doAudio) resumo.audio++;
    if (lidera.length) resumo.lideres.push(u.name || uid);
    if (doAudio) console.log(`   ${u.name || uid}: ${mins.join(" + ")}${lidera.length ? " · líder do Áudio" : ""}`);
  }
  console.log(`👥 ${mexidos} membro(s) ajustado(s) (${resumo.louvor} no Louvor, ${resumo.audio} no Áudio${resumo.lideres.length ? `, líderes do Áudio: ${resumo.lideres.join(", ")}` : ""})${ja ? ` · ${ja} já estavam no formato novo` : ""}`);

  // 4) Código de convite com a lista de ministérios
  const codigo = ig.get("codigo");
  if (codigo) {
    const lista = [{ id: "louvor", nome: "Louvor", emoji: "🎤" }, ...(temAudio ? [{ id: "audio", nome: "Áudio", emoji: "🎚️" }] : [])];
    for (const d of minsSnap.docs) if (!lista.some((x) => x.id === d.id)) lista.push({ id: d.id, nome: d.get("nome") || d.id, emoji: d.get("emoji") || "" });
    set(db.doc(`codigos/${codigo}`), { igrejaId: IG, nome: ig.get("nome") || "", ministerios: lista });
    console.log(`🔑 codigos/${codigo}: ${lista.map((x) => x.nome).join(", ")}`);
  }

  await writer.close();
  console.log(CONFIRMAR ? "\n✅ Migração gravada." : "\nNada foi gravado (simulação). Confira acima e rode com --confirmar.");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
