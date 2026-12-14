// =====================================================================
//  firebase-config.js
//  1) Crie um projeto em https://console.firebase.google.com
//  2) Adicione um app Web e cole abaixo o objeto firebaseConfig gerado.
//  Obs.: essas chaves são públicas por natureza (ficam no navegador).
//  A segurança real dos dados é feita pelas Firestore Security Rules.
// =====================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "SUA_API_KEY",
  authDomain: "SEU_PROJETO.firebaseapp.com",
  projectId: "SEU_PROJETO",
  storageBucket: "SEU_PROJETO.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:0000000000000000"
};

// Detecta se a configuração ainda é o modelo (para exibir a tela de setup)
export const isConfigured =
  !!firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("SUA_");

export const app = isConfigured ? initializeApp(firebaseConfig) : null;
export const auth = isConfigured ? getAuth(app) : null;
export const db = isConfigured ? getFirestore(app) : null;
