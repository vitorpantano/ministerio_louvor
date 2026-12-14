// Modo demonstração: substitui o firebase-app do CDN (sem conexão com o Firebase real)
export function initializeApp(options = {}, name = "[DEFAULT]") { return { name, options }; }
export async function deleteApp() {}
