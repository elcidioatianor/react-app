/** Abre o assistente (da plataforma ou de uma loja) a partir de qualquer página. */
export const openAssistant = (detail = {}) => window.dispatchEvent(new CustomEvent("assistant:open", { detail }));
