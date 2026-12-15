// =====================================================================
//  firebase-config.js da VERSÃO DE TESTE (pasta dev/)
//  Configuração falsa de propósito: a versão de teste roda sempre em
//  modo demonstração e nunca pode acessar o banco de dados real.
// =====================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "VERSAO-DE-TESTE",
  authDomain: "versao-de-teste.invalid",
  projectId: "versao-de-teste",
  appId: "versao-de-teste"
};
export const isConfigured = true;
export const vapidKey = "COLE_NADA_AQUI";
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
