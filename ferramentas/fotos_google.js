#!/usr/bin/env node
// =====================================================================
//  Foto de perfil (2.7.0): copia a foto da conta Google de cada pessoa
//  para membros/{uid}.fotoGoogle, em todas as igrejas em que ela está.
//  Assim as fotos aparecem sem ninguém precisar abrir o app de novo.
//  (O app também faz isso sozinho quando a pessoa abre o app.)
//
//  Só grava o campo fotoGoogle, e só links lh*.googleusercontent.com.
//  Quem escolheu "Usar outra foto" (fotoGoogleOff) continua com a dela.
//  Pode rodar de novo quando quiser.
//
//  No Cloud Shell (a lista de contas vem do firebase-tools, que já está logado):
//    cd ~/ministerio_louvor/functions && npm install
//    npx firebase-tools auth:export /tmp/contas.json --format=json --project ministerio-louvor-11289
//    node ../ferramentas/fotos_google.js --arquivo=/tmp/contas.json              (simulação)
//    node ../ferramentas/fotos_google.js --arquivo=/tmp/contas.json --confirmar  (grava)
//    rm /tmp/contas.json        (o arquivo tem dados das contas: apague no fim)
//  Sem --arquivo, lê as contas pela API (precisa de credencial com projeto de cota).
// =====================================================================
const path = require("path");
const admin = require(path.join(__dirname, "../functions/node_modules/firebase-admin"));

const PROJETO = process.env.GCLOUD_PROJECT || "ministerio-louvor-11289";
const CONFIRMAR = process.argv.includes("--confirmar");
const ARQUIVO = (process.argv.find((a) => a.startsWith("--arquivo=")) || "").slice(10);
const FOTO_GOOGLE_RE = /^https:\/\/lh\d+\.googleusercontent\.com\/[^"'<>\s]+$/;

admin.initializeApp({ projectId: PROJETO });
const db = admin.firestore();

(async () => {
  // 1) Fotos das contas Google (Firebase Authentication)
  const fotos = new Map();
  let total = 0, token;
  const guardar = (uid, url) => { if (url && FOTO_GOOGLE_RE.test(url) && url.length <= 600) fotos.set(uid, url); };
  if (ARQUIVO) {
    for (const u of JSON.parse(require("fs").readFileSync(ARQUIVO, "utf8")).users || []) {
      total++;
      guardar(u.localId, (u.providerUserInfo || []).find((p) => p.providerId === "google.com")?.photoUrl);
    }
  } else do {
    const page = await admin.auth().listUsers(1000, token);
    for (const u of page.users) {
      total++;
      const g = u.providerData.find((p) => p.providerId === "google.com");
      guardar(u.uid, g?.photoURL || null);
    }
    token = page.pageToken;
  } while (token);
  console.log(`${total} conta(s) no login; ${fotos.size} com foto do Google.`);

  // 2) Cadastros nas igrejas
  let gravar = 0, iguais = 0;
  const igrejas = await db.collection("igrejas").get();
  for (const ig of igrejas.docs) {
    const membros = await ig.ref.collection("membros").get();
    const batch = db.batch(); let n = 0;
    for (const m of membros.docs) {
      const url = fotos.get(m.id);
      if (!url) continue;
      if (m.get("fotoGoogle") === url) { iguais++; continue; }
      console.log(`  ${ig.get("nome") || ig.id}: ${m.get("name") || m.id}`);
      batch.update(m.ref, { fotoGoogle: url }); n++;
    }
    gravar += n;
    if (CONFIRMAR && n) await batch.commit();
  }
  console.log(`\n${gravar} cadastro(s) ${CONFIRMAR ? "atualizado(s)" : "seriam atualizados"}; ${iguais} já estavam certos.`);
  if (!CONFIRMAR && gravar) console.log("Simulação: nada foi gravado. Para gravar, rode de novo com --confirmar.");
  process.exit(0);
})().catch((err) => { console.error("Erro:", err.message); process.exit(1); });
