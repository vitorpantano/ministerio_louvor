#!/usr/bin/env node
// =====================================================================
//  Importa músicas para o repertório de um ministério
//
//  Lê um arquivo JSON com [{ title, artist, key, cifraUrl }, ...] e cria
//  as músicas em igrejas/{ministério}/songs. Músicas que já existem no
//  repertório (mesmo nome e artista, sem diferenciar acentos e
//  maiúsculas) são puladas, então pode rodar de novo sem duplicar.
//
//  No Cloud Shell:
//    cd ~/ministerio_louvor/functions && npm install
//    node ../ferramentas/importar_musicas.js              (simulação: só mostra)
//    node ../ferramentas/importar_musicas.js --confirmar  (importa)
//
//  Opções: --arquivo=outro.json  --ministerio=outro-id
// =====================================================================
const path = require("path");
const fs = require("fs");
const admin = require(path.join(__dirname, "../functions/node_modules/firebase-admin"));

const arg = (nome, padrao) => {
  const a = process.argv.find((x) => x.startsWith(`--${nome}=`));
  return a ? a.slice(nome.length + 3) : padrao;
};
const PROJETO = process.env.GCLOUD_PROJECT || "ministerio-louvor-11289";
const IG = arg("ministerio", "bdn-sorocaba");
const ARQUIVO = path.resolve(__dirname, arg("arquivo", "setlist_bdn.json"));
const CONFIRMAR = process.argv.includes("--confirmar");

admin.initializeApp({ projectId: PROJETO });
const db = admin.firestore();
const { FieldValue } = admin.firestore;

const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const chave = (m) => `${norm(m.title)}|${norm(m.artist)}`;

(async () => {
  const igSnap = await db.doc(`igrejas/${IG}`).get();
  if (!igSnap.exists) throw new Error(`Ministério "${IG}" não encontrado.`);
  console.log(`Ministério: ${igSnap.get("nome")} (${IG})`);
  console.log(CONFIRMAR ? "Modo: IMPORTAÇÃO" : "Modo: SIMULAÇÃO (nada é gravado; use --confirmar para importar)");

  const lista = JSON.parse(fs.readFileSync(ARQUIVO, "utf8"));
  const existentes = new Set((await db.collection(`igrejas/${IG}/songs`).get()).docs.map((d) => chave(d.data())));
  console.log(`Repertório atual: ${existentes.size} música(s). No arquivo: ${lista.length}.`);

  const novas = [], repetidas = [];
  for (const m of lista) {
    const title = String(m.title || "").trim();
    if (!title) continue;
    const item = { title, artist: String(m.artist || "").trim(), key: String(m.key || "").trim(), cifraUrl: String(m.cifraUrl || "").trim() };
    if (item.cifraUrl && !/^https?:\/\//i.test(item.cifraUrl)) item.cifraUrl = "";
    if (existentes.has(chave(item))) { repetidas.push(item); continue; }
    existentes.add(chave(item));
    novas.push(item);
  }
  repetidas.forEach((m) => console.log(`  = já existe: ${m.title}${m.artist ? " — " + m.artist : ""}`));
  novas.forEach((m) => console.log(`  + ${m.title}${m.artist ? " — " + m.artist : ""}${m.key ? ` (tom ${m.key})` : ""}`));

  if (CONFIRMAR && novas.length) {
    for (let i = 0; i < novas.length; i += 400) {
      const batch = db.batch();
      for (const m of novas.slice(i, i + 400)) {
        batch.set(db.collection(`igrejas/${IG}/songs`).doc(), {
          ...m, bpm: null, youtubeUrl: "", extraUrl: "", extraLabel: "", tags: [],
          createdBy: "importacao", createdByName: "Importação da planilha",
          createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
        });
      }
      await batch.commit();
    }
  }
  console.log(`\n${CONFIRMAR ? "Importadas" : "Seriam importadas"}: ${novas.length} · já existiam: ${repetidas.length}.`);
  if (!CONFIRMAR && novas.length) console.log("Para importar de verdade: node ../ferramentas/importar_musicas.js --confirmar");
  process.exit(0);
})().catch((e) => { console.error("Erro:", e.message); process.exit(1); });
