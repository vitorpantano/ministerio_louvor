// Modo demonstração: notificações push desligadas
export const getMessaging = () => ({});
export const isSupported = async () => false;
export const getToken = async () => { throw new Error("Indisponível no modo demonstração."); };
export const deleteToken = async () => true;
