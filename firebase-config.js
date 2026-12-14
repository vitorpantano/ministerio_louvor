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
  apiKey: "AIzaSyADqkrV-zKLZ_Y6CcOaa4mwaOsIn4Pt9Iw",
  authDomain: "ministerio-louvor-11289.firebaseapp.com",
  projectId: "ministerio-louvor-11289",
  storageBucket: "ministerio-louvor-11289.firebasestorage.app",
  messagingSenderId: "590133804400",
  appId: "1:590133804400:web:20450ff7556b9235cae3b5"
};

// Detecta se a configuração ainda é o modelo (para exibir a tela de setup)
export const isConfigured =
  !!firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("SUA_");

export const app = isConfigured ? initializeApp(firebaseConfig) : null;
export const auth = isConfigured ? getAuth(app) : null;
export const db = isConfigured ? getFirestore(app) : null;

// ---------------------------------------------------------------------
// Notificações push: chave pública "Web Push" (VAPID).
// Firebase Console > Configurações do projeto > Cloud Messaging >
// Certificados push da Web > "Gerar par de chaves". Cole a chave abaixo.
// ---------------------------------------------------------------------
export const vapidKey = "BE6eaMMXPfG5QjaPOCblkUNQfV9ogY1oz1cI6h3iPk7EWpa3AlBBdIzvddHxrjaG6_AARdemWhpU_BUeFjXTSQU";
