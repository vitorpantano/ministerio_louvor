#!/usr/bin/env node
// =====================================================================
//  Migração da BDN Sorocaba para o formato multi-ministério (Escala Sim)
//
//  COPIA (não apaga nada) os dados da raiz do banco para
//  igrejas/bdn-sorocaba/... e cria:
//    - igrejas/bdn-sorocaba (plano "ativa", sem limite, logo da BDN)
//    - contas/{uid} e contas/{uid}/igrejas/bdn-sorocaba de cada membro
//    - codigos/{CODIGO} para convidar gente nova
//    - meta/migracao (a partir daí as Cloud Functions ignoram o formato antigo)
//
//  Pode rodar de novo quantas vezes quiser: sobrescreve a cópia com o que
//  estiver na raiz naquele momento (o código de convite é mantido).
//  Rode logo antes de publicar a versão nova do app.
//
//  No Cloud Shell:
//    cd ~/ministerio_louvor/functions && npm install
//    node ../ferramentas/migrar_bdn.js              (simulação: só conta)
//    node ../ferramentas/migrar_bdn.js --confirmar  (faz a cópia)
// =====================================================================
const path = require("path");
const fs = require("fs");
const admin = require(path.join(__dirname, "../functions/node_modules/firebase-admin"));

const PROJETO = process.env.GCLOUD_PROJECT || "ministerio-louvor-11289";
const IG = "bdn-sorocaba";
const NOME = "Louvor BDN Sorocaba";
const CIDADE = "Sorocaba", UF = "SP";
const CONFIRMAR = process.argv.includes("--confirmar");

admin.initializeApp({ projectId: PROJETO });
const db = admin.firestore();
const { FieldValue } = admin.firestore;

const COLECOES = ["songs", "schedules", "unavailability", "events", "audioSchedules", "audioConfig", "audioPrivate"];
const SUBCOLECOES = { schedules: ["messages"] };
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const novoCodigo = () => Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");

(async () => {
  console.log(`Projeto: ${PROJETO}${process.env.FIRESTORE_EMULATOR_HOST ? " (EMULADOR)" : ""}`);
  console.log(CONFIRMAR ? "Modo: CÓPIA DE VERDADE\n" : "Modo: SIMULAÇÃO (nada é gravado; use --confirmar para copiar)\n");

  const writer = db.bulkWriter();
  const set = (ref, data, opts) => { if (CONFIRMAR) writer.set(ref, data, opts || {}); };
  const igRef = db.doc(`igrejas/${IG}`);
  const contagem = {};

  // 1) Membros: users -> igrejas/IG/membros (+ conta e "meus ministérios")
  const users = await db.collection("users").get();
  let ativos = 0;
  for (const d of users.docs) {
    const u = d.data();
    const status = u.status || "approved";
    if (u.active !== false && status === "approved") ativos++;
    set(igRef.collection("membros").doc(d.id), { ...u, status });
    set(db.doc(`contas/${d.id}`), {
      email: u.email || "", nome: u.name || "",
      perfil: { name: u.name || "", phone: u.phone || "", birthday: u.birthday || "" },
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    set(db.doc(`contas/${d.id}/igrejas/${IG}`), { nome: NOME, cidade: CIDADE, entrouEm: u.createdAt || FieldValue.serverTimestamp() });
  }
  contagem.membros = users.size;

  // 2) Coleções do ministério (e o chat de cada escala)
  for (const col of COLECOES) {
    const snap = await db.collection(col).get();
    contagem[col] = snap.size;
    for (const d of snap.docs) {
      set(igRef.collection(col).doc(d.id), d.data());
      for (const sub of SUBCOLECOES[col] || []) {
        const ss = await d.ref.collection(sub).get();
        contagem[`${col}/${sub}`] = (contagem[`${col}/${sub}`] || 0) + ss.size;
        for (const m of ss.docs) set(igRef.collection(col).doc(d.id).collection(sub).doc(m.id), m.data());
      }
    }
  }

  // 3) Convites pendentes (e-mail que já tinha login)
  const invites = await db.collection("invites").get();
  contagem.convites = invites.size;
  for (const d of invites.docs) {
    const email = String(d.data().email || d.id).toLowerCase();
    set(db.doc(`convites/${IG}_${email}`), { ...d.data(), email, igrejaId: IG, igrejaNome: NOME });
  }

  // 4) O ministério (mantém o código se já existir)
  const atual = await igRef.get();
  let codigo = atual.exists ? atual.get("codigo") : "";
  if (!codigo) {
    codigo = novoCodigo();
    for (let i = 0; i < 10 && (await db.doc(`codigos/${codigo}`).get()).exists; i++) codigo = novoCodigo();
  }
  const boot = await db.doc("meta/bootstrap").get();
  const iconPath = path.join(__dirname, "../assets/icon-192.png");
  const logo = fs.existsSync(iconPath) ? "data:image/png;base64," + fs.readFileSync(iconPath).toString("base64") : null;
  set(igRef, {
    nome: NOME, cidade: CIDADE, uf: UF, codigo,
    criadoPor: boot.exists ? boot.get("adminUid") : null,
    criadoEm: atual.exists && atual.get("criadoEm") ? atual.get("criadoEm") : FieldValue.serverTimestamp(),
    plano: { status: "ativa" },
    modulos: { audio: true },
    contagem: { ativos, atualizadoEm: FieldValue.serverTimestamp() },
    ...(logo ? { logo } : {})
  }, { merge: true });
  set(db.doc(`codigos/${codigo}`), { igrejaId: IG, nome: NOME });
  set(db.doc("meta/migracao"), { igrejaId: IG, em: FieldValue.serverTimestamp(), contagem });

  if (CONFIRMAR) await writer.close();
  console.log("Documentos encontrados:");
  for (const [k, v] of Object.entries(contagem)) console.log(`  ${k.padEnd(22)} ${v}`);
  console.log(`  usuários ativos         ${ativos}`);
  console.log(`\nMinistério: igrejas/${IG} · "${NOME}" · código de convite ${codigo}`);
  console.log(CONFIRMAR ? "\n✅ Cópia concluída. Os dados antigos continuam na raiz do banco (backup)." : "\nNada foi gravado. Para copiar: node ../ferramentas/migrar_bdn.js --confirmar");
  process.exit(0);
})().catch((err) => { console.error("❌ Erro:", err.message || err); process.exit(1); });
