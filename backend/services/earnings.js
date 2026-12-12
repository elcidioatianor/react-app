/**
 * Repartição do dinheiro de um pedido entre vendedor, DUBANING e transportadora.
 *
 * Regras (as mesmas da página pública "Taxas & Comissões"):
 *  - A comissão incide só sobre o valor dos produtos (subtotal), nunca sobre os portes.
 *  - Os portes pertencem à transportadora.
 *  - Pedidos cancelados não geram comissão nem saldo.
 *  - O saldo do vendedor só fica disponível `payoutDays` dias depois da entrega.
 */

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Valor dos produtos de um pedido (pedidos antigos podem não ter `subtotal`). */
function productsValue(order) {
    if (order.subtotal != null) return Number(order.subtotal) || 0;
    return Math.max(0, (Number(order.total) || 0) - (Number(order.shippingFee) || 0));
}

/** { products, shipping, commission, net } de um pedido, com a comissão em percentagem. */
function split(order, commissionPct) {
    const products = round2(productsValue(order));
    const commission = round2(products * (Number(commissionPct) || 0) / 100);
    return {
        products,
        shipping: round2(order.shippingFee),
        commission,
        net: round2(products - commission),
    };
}

/** Data em que o saldo de um pedido entregue fica disponível (null se ainda não foi entregue). */
function releaseDate(order, payoutDays) {
    if (order.status !== 'entregue') return null;
    const base = order.deliveredAt || order.updatedAt;
    if (!base) return null;
    return new Date(new Date(base).getTime() + (Number(payoutDays) || 0) * 86400000);
}

module.exports = { round2, productsValue, split, releaseDate };
