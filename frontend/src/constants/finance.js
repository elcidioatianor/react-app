// Nomes dos movimentos do livro-razão e estados dos levantamentos
export const ENTRY_LABELS = {
    sale: "Venda", commission: "Comissão", shipping: "Portes", coupon: "Cupão DUBANING",
    cod_collected: "Dinheiro recebido na entrega", cod_remittance: "Depósito confirmado", fee_retained: "Portes retidos no depósito",
    payout: "Levantamento", payout_fee: "Taxa de levantamento", payout_reversal: "Levantamento devolvido", payout_fee_back: "Taxa devolvida",
    refund_sale: "Reembolso ao cliente", refund_commission: "Comissão estornada", refund_coupon: "Cupão estornado", adjustment: "Ajuste DUBANING",
    early_release_fee: "Taxa de antecipação", ai_plan: "Assistente IA",
};
export const PAYOUT_STATUS = {
    requested: { label: "Pedido", tone: "orange" }, approved: { label: "Aprovado", tone: "blue" }, processing: { label: "Em transferência", tone: "blue" },
    paid: { label: "Pago", tone: "green" }, failed: { label: "Falhou", tone: "red" }, rejected: { label: "Recusado", tone: "red" },
};
export const RELEASE_STATUS = {
    requested: { label: "Em análise", tone: "orange" }, approved: { label: "Aprovada", tone: "green" },
    rejected: { label: "Recusada", tone: "red" }, cancelled: { label: "Cancelada", tone: "slate" },
};
