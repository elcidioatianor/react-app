// Documentos legais públicos (páginas /legal/:slug)
export const LEGAL_NAV = [
    ["terms", "Termos e Condições"],
    ["privacy", "Política de Privacidade"],
    ["seller_agreement", "Contrato de Vendedor"],
    ["carrier_agreement", "Contrato de Transportadora"],
];

export const legalAnchor = (title) => title.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-");

/** Índice (títulos ##) de um documento. */
export const legalToc = (body) => String(body || "").split("\n").filter((l) => /^## /.test(l)).map((l) => ({ title: l.slice(3), id: legalAnchor(l.slice(3)) }));
