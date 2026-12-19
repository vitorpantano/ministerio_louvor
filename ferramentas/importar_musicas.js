#!/usr/bin/env node
// =====================================================================
//  Importa músicas para o repertório de um ministério
//
//  Lê um arquivo JSON com [{ title, artist, key, bpm, youtubeUrl, cifraUrl }]
//  e grava em igrejas/{ministério}/songs:
//    - música nova: cadastra;
//    - música que já existe (mesmo nome e artista, sem diferenciar acentos
//      e maiúsculas): só COMPLETA os campos vazios (tom, BPM, YouTube,
//      cifra). O que já foi preenchido no app nunca é trocado.
//  Pode rodar de novo quantas vezes quiser: não duplica nada.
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
  const docs = (await db.collection(`igrejas/${IG}/songs`).get()).docs;
  const existentes = new Map(docs.map((d) => [chave(d.data()), d]));
  console.log(`Repertório atual: ${docs.length} música(s). No arquivo: ${lista.length}.`);

  const url = (u) => { const t = String(u || "").trim(); return /^https?:\/\//i.test(t) ? t : ""; };
  const vazio = (v) => v === undefined || v === null || String(v).trim() === "";
  const novas = [], completar = [], iguais = [];
  for (const m of lista) {
    const title = String(m.title || "").trim();
    if (!title) continue;
    const bpm = Number(m.bpm);
    const item = {
      title, artist: String(m.artist || "").trim(), key: String(m.key || "").trim(),
      bpm: Number.isFinite(bpm) && bpm >= 30 && bpm <= 260 ? Math.round(bpm) : null,
      youtubeUrl: url(m.youtubeUrl), cifraUrl: url(m.cifraUrl)
    };
    const doc = existentes.get(chave(item));
    if (!doc) { existentes.set(chave(item), true); novas.push(item); continue; }
    if (doc === true) continue; // repetida dentro do próprio arquivo
    const atual = doc.data(), mudar = {};
    for (const campo of ["key", "bpm", "youtubeUrl", "cifraUrl"]) {
      if (!vazio(item[campo]) && vazio(atual[campo])) mudar[campo] = item[campo];
    }
    if (Object.keys(mudar).length) completar.push({ doc, item, mudar }); else iguais.push(item);
  }
  const nome = (m) => `${m.title}${m.artist ? " — " + m.artist : ""}`;
  novas.forEach((m) => console.log(`  + nova: ${nome(m)}${m.key ? ` (tom ${m.key})` : ""}${m.bpm ? ` ${m.bpm} BPM` : ""}`));
  completar.forEach(({ item, mudar }) => console.log(`  ~ completa: ${nome(item)} → ${Object.entries(mudar).map(([k, v]) => k === "key" ? `tom ${v}` : k === "bpm" ? `${v} BPM` : k === "youtubeUrl" ? "YouTube" : "cifra").join(", ")}`));

  if (CONFIRMAR) {
    const ops = [
      ...novas.map((m) => (b) => b.set(db.collection(`igrejas/${IG}/songs`).doc(), {
        ...m, extraUrl: "", extraLabel: "", tags: [],
        createdBy: "importacao", createdByName: "Importação da planilha",
        createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
      })),
      ...completar.map(({ doc, mudar }) => (b) => b.update(doc.ref, { ...mudar, updatedAt: FieldValue.serverTimestamp() }))
    ];
    for (let i = 0; i < ops.length; i += 400) {
      const batch = db.batch();
      ops.slice(i, i + 400).forEach((op) => op(batch));
      await batch.commit();
    }
  }
  const v = CONFIRMAR ? ["Cadastradas", "Completadas"] : ["Seriam cadastradas", "Seriam completadas"];
  console.log(`\n${v[0]}: ${novas.length} · ${v[1]}: ${completar.length} · sem nada a mudar: ${iguais.length}.`);
  if (!CONFIRMAR && (novas.length || completar.length)) console.log("Para gravar de verdade: node ../ferramentas/importar_musicas.js --confirmar");
  process.exit(0);
})().catch((e) => { console.error("Erro:", e.message); process.exit(1); });
