// Estados de pedido, rótulos e cores (sincronizado com backend/controllers/order.js)
export const ORDER_STATUS = {
    novo: { label: "Aguarda confirmação", short: "Novo", color: "#2563EB", bg: "#EFF6FF", icon: "bi-receipt" },
    confirmado: { label: "Confirmado", short: "Confirmado", color: "#0891B2", bg: "#ECFEFF", icon: "bi-check2-circle" },
    preparacao: { label: "Em preparação", short: "Preparação", color: "#B45309", bg: "#FFFBEB", icon: "bi-box-seam" },
    enviado: { label: "Enviado", short: "Enviado", color: "#7C3AED", bg: "#F5F3FF", icon: "bi-truck" },
    em_rota: { label: "Saiu para entrega", short: "Em rota", color: "#C2410C", bg: "#FFF7ED", icon: "bi-bicycle" },
    entregue: { label: "Entregue", short: "Entregue", color: "#15803D", bg: "#F0FDF4", icon: "bi-house-check" },
    cancelado: { label: "Cancelado", short: "Cancelado", color: "#DC2626", bg: "#FEF2F2", icon: "bi-x-circle" },
};

// Passos visíveis no stepper de tracking
export const TRACK_STEPS = [
    { key: "novo", label: "Encomendado", icon: "bi-receipt" },
    { key: "confirmado", label: "Confirmado", icon: "bi-check2" },
    { key: "preparacao", label: "Preparação", icon: "bi-box-seam" },
    { key: "enviado", label: "Enviado", icon: "bi-truck" },
    { key: "em_rota", label: "Em rota", icon: "bi-bicycle" },
    { key: "entregue", label: "Entregue", icon: "bi-house-check" },
];

export const PAYMENT_LABELS = {
    mpesa: "M-Pesa",
    emola: "e-Mola",
    mkesh: "mKesh",
    cash: "Pagamento na entrega",
};

export const PAYMENT_STATUS = {
    pendente: { label: "Pagamento pendente", color: "#B45309" },
    pago: { label: "Pago", color: "#15803D" },
    reembolsado: { label: "Reembolsado", color: "#64748B" },
};

export const CARRIER_TYPES = {
    motoboy: { label: "Motoboy", icon: "bi-bicycle", tone: "dz-tone-orange" },
    transportadora: { label: "Transportadora", icon: "bi-truck", tone: "dz-tone-blue" },
    pickup: { label: "Ponto de recolha", icon: "bi-shop-window", tone: "dz-tone-purple" },
};

export const SELLER_ACTIONS = {
    confirmado: { label: "Confirmar pedido", icon: "bi-check2-circle", variant: "btn-dz" },
    preparacao: { label: "Iniciar preparação", icon: "bi-box-seam", variant: "btn-dz" },
    enviado: { label: "Marcar como enviado", icon: "bi-truck", variant: "btn-dz" },
    em_rota: { label: "Saiu para entrega", icon: "bi-bicycle", variant: "btn-outline-secondary" },
    entregue: { label: "Marcar como entregue", icon: "bi-house-check", variant: "btn-success" },
    cancelado: { label: "Cancelar", icon: "bi-x-circle", variant: "btn-outline-danger" },
};

export const NOTIF_TYPES = {
    order: { icon: "bi-bag-check", tone: "dz-tone-orange" },
    shipping: { icon: "bi-truck", tone: "dz-tone-blue" },
    security: { icon: "bi-shield-lock", tone: "dz-tone-red" },
    system: { icon: "bi-megaphone", tone: "dz-tone-purple" },
    review: { icon: "bi-star", tone: "dz-tone-green" },
    info: { icon: "bi-info-circle", tone: "dz-tone-slate" },
};
