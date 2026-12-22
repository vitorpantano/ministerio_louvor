// =====================================================================
//  auth-logic.js - Escala Sim
//  Regras de decisão do login social (Google, Microsoft, Apple), sem tela
//  e sem Firebase: o que precisa do SDK chega por parâmetro. Assim dá para
//  testar com `node --test "ferramentas/testes/*.test.mjs"`.
//  Publicado junto com o app.js (ferramentas/dev.py): sem ele, o login quebra.
// =====================================================================

/** Domínio do "Ocultar meu e-mail" da Apple. */
export const RELAY_APPLE = "privaterelay.appleid.com";

/** E-mail oculto da Apple (endereço de retransmissão), que não identifica a pessoa. */
export function ehEmailOculto(email) {
  return String(email || "").trim().toLowerCase().endsWith("@" + RELAY_APPLE);
}

const limpo = (s) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");

/**
 * Nome enviado pela Apple. Ela só manda o nome na PRIMEIRA autorização, e o
 * SDK pode entregá-lo em lugares diferentes; devolve "" se não veio.
 * `getAdditionalUserInfo` é a função do SDK (recebida por parâmetro).
 */
export function nomeDaApple(result, getAdditionalUserInfo) {
  let info = null;
  try { info = getAdditionalUserInfo ? getAdditionalUserInfo(result) : null; } catch { info = null; }
  const perfil = info?.profile?.name;
  const tr = result?._tokenResponse || {};
  const candidatos = [
    result?.user?.displayName,
    typeof perfil === "string" ? perfil : [perfil?.firstName, perfil?.lastName].filter(Boolean).join(" "),
    tr.displayName,
    tr.fullName,
    [tr.firstName, tr.lastName].filter(Boolean).join(" ")
  ];
  return candidatos.map(limpo).find(Boolean) || "";
}

/**
 * Nome a salvar no perfil: só quando ainda não há nome e chegou um novo.
 * Nunca sobrescreve um nome existente, nem grava vazio. Devolve null se não há o que salvar.
 */
export function nomeParaSalvar(atual, novo) {
  if (limpo(atual)) return null;
  return limpo(novo) || null;
}

const artigo = (nome) => (nome === "Google" ? "o" : "a");

/**
 * Mensagem amigável para um erro do login social; "" quando a pessoa só
 * fechou ou cancelou o popup (volta ao normal, sem mensagem).
 */
export function mensagemErroSocial(code, nome = "o provedor") {
  if (["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"].includes(code)) return "";
  const map = {
    "auth/popup-blocked": "O navegador bloqueou a janela de login. Libere os pop-ups deste site e toque no botão de novo.",
    "auth/account-exists-with-different-credential": "Este e-mail já tem conta no Escala Sim com outra forma de entrar. Entre como você já entrava (e-mail e senha, Google, Microsoft ou Apple); depois, em Meu perfil, você pode ligar esta conta.",
    "auth/credential-already-in-use": `Essa conta ${nome} já está ligada a outro login do Escala Sim. Escolha outra conta ou entre com ela.`,
    "auth/email-already-in-use": `Essa conta ${nome} já está ligada a outro login do Escala Sim. Escolha outra conta ou entre com ela.`,
    "auth/provider-already-linked": `Sua conta ${nome} já está ligada a este login.`,
    "auth/user-mismatch": `A conta ${nome} escolhida não é a desta conta do Escala Sim. Use a mesma conta ${nome}.`,
    "auth/operation-not-allowed": `O login com ${artigo(nome)} ${nome} ainda não está disponível. Use outra forma de entrar.`,
    "auth/unauthorized-domain": "Este login não funciona neste endereço. Abra o app em app.escalasim.com.br.",
    "auth/network-request-failed": "Falha de conexão. Verifique sua internet e tente de novo.",
    "auth/user-disabled": "Esta conta foi desativada. Fale com a liderança da sua igreja."
  };
  return map[code] || `Não foi possível continuar com ${artigo(nome)} ${nome}. Tente de novo em instantes.`;
}

/** Orientação quando a Apple encontra uma conta que já existe (a credencial fica guardada para ligar depois). */
export const MSG_APPLE_PENDENTE = "Este e-mail já tem conta no Escala Sim. Entre da forma que você usava antes (e-mail e senha, Google ou Microsoft): assim que entrar, ligamos sua Apple a essa conta.";

/**
 * Próximo passo quando o login social encontra uma conta existente
 * (auth/account-exists-with-different-credential):
 *  - "guardar": só para a Apple com credencial recuperada: guarda na memória
 *    da aba e pede para entrar pelo método original; depois liga.
 *  - "orientar": Google e Microsoft (como já era): só orienta.
 */
export function proximoPassoContaExistente({ chave, temCredencial }) {
  return chave === "apple" && temCredencial ? "guardar" : "orientar";
}

/**
 * Depois de entrar pelo método original: liga a Apple guardada? Só se for a
 * mesma pessoa (mesmo e-mail da conta que a Apple apontou) e a Apple ainda
 * não estiver ligada. Nunca liga a outra conta.
 */
export function podeLigarPendente(pendente, user) {
  if (!pendente?.cred || !user) return false;
  const ids = (user.providerData || []).map((p) => p.providerId);
  if (ids.includes("apple.com")) return false;
  const a = String(pendente.email || "").trim().toLowerCase();
  const b = String(user.email || "").trim().toLowerCase();
  return !!a && a === b;
}
