// Modo demonstração: substitui o firebase-functions do CDN.
// Nada é enviado de verdade: as funções devolvem um texto explicando.
export function getFunctions(app, region) { return { app, region }; }
export function httpsCallable(_functions, name) {
  return async (data = {}) => {
    await new Promise((r) => setTimeout(r, 400));
    if (name === "lembretesAudioAgora") {
      return { data: { log: [
        "🧪 Modo demonstração: nada foi enviado.",
        data.simular ? "No app de verdade, aqui aparece a lista do que seria enviado hoje" : "No app de verdade, os lembretes de hoje seriam enviados agora",
        "(e-mail, WhatsApp pelo CallMeBot e notificação no celular) para quem está escalado."
      ] } };
    }
    return { data: {} };
  };
}
