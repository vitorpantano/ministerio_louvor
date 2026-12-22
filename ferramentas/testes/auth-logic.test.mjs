// Testes das regras do login social (dev/auth-logic.js).
// Rodar: node --test "ferramentas/testes/*.test.mjs"
// Sem dependências; o Firebase é simulado por parâmetro. Não são publicados
// (ferramentas/dev.py só copia o app).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ehEmailOculto, nomeDaApple, nomeParaSalvar, mensagemErroSocial,
  proximoPassoContaExistente, podeLigarPendente, MSG_APPLE_PENDENTE
} from "../../dev/auth-logic.js";

test("e-mail oculto da Apple", () => {
  assert.equal(ehEmailOculto("abc123@privaterelay.appleid.com"), true);
  assert.equal(ehEmailOculto("  ABC@PrivateRelay.AppleID.com "), true);
  assert.equal(ehEmailOculto("pessoa@icloud.com"), false);
  assert.equal(ehEmailOculto("x@privaterelay.appleid.com.br"), false);
  assert.equal(ehEmailOculto(""), false);
  assert.equal(ehEmailOculto(null), false);
});

test("sucesso: nome vem na primeira autorização (perfil do SDK simulado)", () => {
  const getInfo = () => ({ profile: { name: { firstName: "Ana", lastName: "Souza" } } });
  assert.equal(nomeDaApple({ user: { displayName: null } }, getInfo), "Ana Souza");
});

test("nome pelo displayName ou pela resposta do token", () => {
  assert.equal(nomeDaApple({ user: { displayName: "  Bia   Lima " } }, () => null), "Bia Lima");
  assert.equal(nomeDaApple({ user: {}, _tokenResponse: { firstName: "Caio", lastName: "Reis" } }, () => null), "Caio Reis");
  assert.equal(nomeDaApple({ user: {}, _tokenResponse: { fullName: "Duda Melo" } }, undefined), "Duda Melo");
});

test("nome ausente (login repetido): devolve vazio e não salva", () => {
  const r = { user: { displayName: null }, _tokenResponse: {} };
  assert.equal(nomeDaApple(r, () => ({ profile: {} })), "");
  assert.equal(nomeDaApple(r, () => { throw new Error("sdk"); }), "");
  assert.equal(nomeParaSalvar("", ""), null);
  assert.equal(nomeParaSalvar(null, "   "), null);
});

test("nunca sobrescreve um nome existente", () => {
  assert.equal(nomeParaSalvar("Maria Lima", "Outra Pessoa"), null);
  assert.equal(nomeParaSalvar("Maria Lima", ""), null);
  assert.equal(nomeParaSalvar("", "Nova Pessoa"), "Nova Pessoa");
  assert.equal(nomeParaSalvar("   ", " Nova  Pessoa "), "Nova Pessoa");
});

test("cancelamento: popup fechado ou cancelado não mostra mensagem", () => {
  for (const code of ["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"]) {
    assert.equal(mensagemErroSocial(code, "Apple"), "");
  }
});

test("erros com mensagem clara em português", () => {
  assert.match(mensagemErroSocial("auth/popup-blocked", "Apple"), /pop-ups/);
  assert.match(mensagemErroSocial("auth/network-request-failed", "Apple"), /conexão/);
  assert.match(mensagemErroSocial("auth/unauthorized-domain", "Apple"), /app\.escalasim\.com\.br/);
  assert.equal(mensagemErroSocial("auth/operation-not-allowed", "Apple"), "O login com a Apple ainda não está disponível. Use outra forma de entrar.");
  assert.equal(mensagemErroSocial("auth/qualquer-outro", "Apple"), "Não foi possível continuar com a Apple. Tente de novo em instantes.");
  assert.equal(mensagemErroSocial("auth/qualquer-outro", "Google"), "Não foi possível continuar com o Google. Tente de novo em instantes.");
});

test("conta existente: Google e Microsoft orientam e citam a Apple como forma original", () => {
  const msg = mensagemErroSocial("auth/account-exists-with-different-credential", "Google");
  assert.match(msg, /Apple/);
  assert.equal(proximoPassoContaExistente({ chave: "google", temCredencial: true }), "orientar");
  assert.equal(proximoPassoContaExistente({ chave: "microsoft", temCredencial: true }), "orientar");
});

test("conta existente: Apple guarda a credencial só quando ela foi recuperada", () => {
  assert.equal(proximoPassoContaExistente({ chave: "apple", temCredencial: true }), "guardar");
  assert.equal(proximoPassoContaExistente({ chave: "apple", temCredencial: false }), "orientar");
  assert.match(MSG_APPLE_PENDENTE, /forma que você usava antes/);
});

test("conta existente: liga a Apple só na mesma conta, depois de entrar pelo método original", () => {
  const cred = { providerId: "apple.com" }; // credencial simulada
  const pendente = { cred, email: "Pessoa@Gmail.com" };
  const user = (email, ...provs) => ({ email, providerData: provs.map((providerId) => ({ providerId })) });
  assert.equal(podeLigarPendente(pendente, user("pessoa@gmail.com", "google.com")), true);
  assert.equal(podeLigarPendente(pendente, user("outra@gmail.com", "password")), false, "outra conta: não liga");
  assert.equal(podeLigarPendente(pendente, user("pessoa@gmail.com", "google.com", "apple.com")), false, "já ligada");
  assert.equal(podeLigarPendente({ cred, email: "" }, user("", "password")), false, "sem e-mail: não liga");
  assert.equal(podeLigarPendente({ email: "pessoa@gmail.com" }, user("pessoa@gmail.com", "password")), false, "sem credencial");
  assert.equal(podeLigarPendente(pendente, null), false);
});
