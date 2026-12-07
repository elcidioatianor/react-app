import { ORDER_STATUS } from "../constants/orders";

export function etaText(order) {
    if (order.status === "entregue") return order.deliveredAt ? `Entregue a ${new Date(order.deliveredAt).toLocaleDateString("pt-PT", { day: "numeric", month: "long" })}` : "Entregue";
    if (order.status === "cancelado") return ORDER_STATUS.cancelado.label;
    if (!order.estimatedDelivery) return null;
    return `Entrega prevista até ${new Date(order.estimatedDelivery).toLocaleDateString("pt-PT", { weekday: "short", day: "numeric", month: "short" })}`;
}

export const formatDate = (d, opts = { day: "2-digit", month: "short", year: "numeric" }) => (d ? new Date(d).toLocaleDateString("pt-PT", opts) : "—");
export const formatDateTime = (d) => (d ? new Date(d).toLocaleString("pt-PT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");

/** Link de navegação (Google Maps) para coordenadas ou endereço. */
export function directionsUrl({ lat, lng, address }) {
    if (lat && lng) return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || "")}`;
}
