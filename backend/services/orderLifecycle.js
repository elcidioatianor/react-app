/**
 * Efeitos de dinheiro das mudanças de estado de um pedido, num só sítio:
 *  - entregue  → lançamentos no livro-razão
 *  - cancelado → devolução ao cliente (se já tinha pago) e, se já estava entregue, estorno no livro-razão
 */
const { Order, OrderItem, Product, sequelize } = require('../database/models');
const ledger = require('./ledger');
const { recordEvent, notify } = require('./orderEvents');

/** SMS de crédito na carteira (venda para a loja, portes para a transportadora). */
async function smsDelivered(orderId) {
    const alerts = require('./alerts');
    const { LedgerEntry } = require('../database/models');
    const rows = await LedgerEntry.findAll({ where: { orderId, kind: ['sale', 'shipping'] } });
    for (const e of rows) {
        if (e.kind === 'sale') alerts.toAccount('store', e.accountId, e.holdReason === 'cod' ? 'sale_cod_credited' : 'sale_credited', { orderId, net: e.amount, availableAt: e.availableAt || new Date() });
        else alerts.toAccount('carrier', e.accountId, 'shipping_credited', { orderId, amount: e.amount, availableAt: e.availableAt || new Date() });
    }
}

/** Chamar dentro da transacção que marca o pedido como entregue. */
async function onDelivered(order, { transaction } = {}) {
    if (order.paymentMethod === 'cash') order.paymentStatus = 'pago';
    await ledger.postDelivery(order, { transaction });
    // Alerta SMS ao vendedor e à transportadora depois do commit
    const smsAfter = () => smsDelivered(order.id).catch(() => {});
    if (transaction) transaction.afterCommit(smsAfter); else smsAfter();
    if (order.paymentMethod === 'cash') {
        // Pagamento na entrega: o recibo/fatura-recibo é emitido quando o dinheiro é recebido
        const invoicing = require('./invoicing');
        if (transaction) transaction.afterCommit(() => invoicing.issueForPaidOrder(order.id).catch((e) => console.error(`[fatura #${order.id}]`, e.message)));
        else await invoicing.issueForPaidOrder(order.id).catch((e) => console.error(`[fatura #${order.id}]`, e.message));
    }
}

/**
 * Chamar DEPOIS do commit de um cancelamento. Faz o estorno do livro-razão (se o pedido já tinha
 * sido entregue) e devolve o dinheiro ao cliente pela mesma via. Nunca lança excepção.
 */
async function afterCancelled(order, { wasDelivered = false, actorId, reason } = {}) {
    const payments = require('./payments');
    await require('./invoicing').creditNoteForOrder(order.id, reason).catch((e) => console.error(`[nota de crédito #${order.id}]`, e.message));
    try {
        if (wasDelivered) {
            await sequelize.transaction((t) => ledger.postRefund(order, { transaction: t, actorId, note: reason }));
        }
        if (order.paymentMethod !== 'cash' && order.paymentId) {
            const r = await payments.refund(order, undefined, { reason });
            if (r.status === 'refunded') {
                await Order.update({ paymentStatus: 'reembolsado' }, { where: { id: order.id } });
                await recordEvent(order, { title: 'Valor devolvido', note: `${Number(r.amount).toLocaleString('pt-PT')} MT devolvidos ao cliente.` });
                await notify(order.buyerId, { type: 'order', title: `Reembolso do pedido #${order.id}`, body: `Devolvemos ${Number(r.amount).toLocaleString('pt-PT')} MT.`, link: `/account/orders/${order.id}` });
                require('./alerts').sms(order.buyerId, 'refund_issued', { orderId: order.id, amount: r.amount });
            } else if (r.status === 'manual' || r.status === 'failed') {
                await recordEvent(order, { title: 'Reembolso em processamento', note: 'A equipa DUBANING vai devolver o valor.' });
            }
        }
    } catch (e) {
        console.error(`[cancelamento #${order.id}]`, e.message);
    }
}

/** Cancelamento automático (pagamento expirado). */
async function cancelOrderSystem(orderId, reason) {
    const t = await sequelize.transaction();
    try {
        const order = await Order.findByPk(orderId, { include: [{ model: OrderItem, as: 'items' }], transaction: t, lock: t.LOCK.UPDATE });
        if (!order || order.status !== 'novo') { await t.rollback(); return null; }
        await Promise.all(order.items.map((i) => Product.increment('stock', { by: i.quantity, where: { id: i.productId }, transaction: t })));
        order.status = 'cancelado';
        order.cancelReason = reason;
        await order.save({ transaction: t });
        await recordEvent(order, { status: 'cancelado', note: reason, actorRole: 'system' }, { transaction: t });
        await notify(order.buyerId, { type: 'order', title: `Pedido #${order.id} cancelado`, body: reason, link: `/account/orders/${order.id}` }, { transaction: t });
        await t.commit();
        return order;
    } catch (e) {
        await t.rollback().catch(() => {});
        console.error(e);
        return null;
    }
}

module.exports = { onDelivered, afterCancelled, cancelOrderSystem };
