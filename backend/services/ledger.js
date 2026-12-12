/**
 * Livro-razão da DUBANING: regista quanto cabe a cada parte e calcula saldos.
 *
 * Momento dos lançamentos:
 *  - Antes da entrega nada é lançado: o dinheiro do cliente está retido (tabela payments).
 *  - Na entrega (postDelivery):
 *      loja         + produtos − desconto da loja − comissão   (disponível após payoutDays)
 *      DUBANING     + comissão  − desconto pago pela DUBANING (cupão)
 *      transportad. + portes                                   (disponível após payoutDays)
 *      transportad. − total do pedido, se pago em dinheiro     (dinheiro em mão, a depositar)
 *    Num pedido pago em dinheiro, o lançamento da loja fica retido (holdReason 'cod') até o
 *    depósito da transportadora ser confirmado.
 *  - Estorno depois da entrega (postRefund): anula a venda e a comissão.
 *  - Levantamento (postPayout): débito imediato; se falhar ou for rejeitado, é devolvido.
 */
const { Op, fn, col, literal } = require('sequelize');
const { LedgerEntry, Order, OrderItem, Product } = require('../database/models');
const { getSettings, commissionFor } = require('./settings');
const { round2 } = require('./earnings');

const DAY = 86400000;

/** Comissão de um pedido: a fixada na compra, ou calculada com as definições actuais (pedidos antigos). */
async function orderCommission(order, settings, transaction) {
    if (order.commissionAmount != null) return round2(order.commissionAmount);
    const items = order.items || await OrderItem.findAll({ where: { orderId: order.id }, include: [{ model: Product, as: 'product', attributes: ['category'] }], transaction });
    const storeDiscount = Math.max(0, (Number(order.discount) || 0) - (Number(order.platformDiscount) || 0));
    const subtotal = Number(order.subtotal) || items.reduce((a, i) => a + i.price * i.quantity, 0);
    const factor = subtotal > 0 ? Math.max(0, subtotal - storeDiscount) / subtotal : 0;
    const gross = items.reduce((a, i) => a + i.price * i.quantity * commissionFor(settings, i.product?.category) / 100, 0);
    return round2(gross * factor);
}

/** Repartição de um pedido (sem gravar). */
async function splitOrder(order, { settings, transaction } = {}) {
    settings = settings || await getSettings();
    const subtotal = round2(order.subtotal ?? (Number(order.total) - Number(order.shippingFee || 0) + Number(order.discount || 0)));
    const discount = round2(order.discount);
    const platformDiscount = round2(order.platformDiscount);
    const storeDiscount = round2(discount - platformDiscount);
    const commission = await orderCommission(order, settings, transaction);
    return {
        subtotal,
        discount,
        platformDiscount,
        storeDiscount,
        commission,
        sellerNet: round2(subtotal - storeDiscount - commission),
        shipping: round2(order.shippingFee),
        total: round2(order.total),
    };
}

async function post(entry, transaction) {
    // Idempotente: o índice único (order_id, kind, account) impede lançar a mesma venda duas vezes
    if (entry.orderId) {
        const exists = await LedgerEntry.findOne({ where: { orderId: entry.orderId, kind: entry.kind, accountType: entry.accountType, accountId: entry.accountId }, transaction });
        if (exists) return exists;
    }
    if (!Number(entry.amount)) return null;
    return LedgerEntry.create({ ...entry, amount: round2(entry.amount) }, { transaction });
}

/** Dias de retenção de uma conta: excepção definida pelo admin ou a regra geral. */
async function holdDays(accountType, accountId, { settings, transaction } = {}) {
    const { Store, Carrier } = require('../database/models');
    const Model = accountType === 'carrier' ? Carrier : accountType === 'store' ? Store : null;
    const row = Model && accountId ? await Model.findByPk(accountId, { attributes: ['id', 'payoutDaysOverride'], transaction }) : null;
    if (row?.payoutDaysOverride != null) return Math.max(0, Number(row.payoutDaysOverride));
    return Math.max(0, Number((settings || await getSettings()).payoutDays) || 0);
}

/** Lança a repartição de um pedido entregue. Chamar dentro da transacção que marca a entrega. */
async function postDelivery(order, { transaction } = {}) {
    const settings = await getSettings();
    const s = await splitOrder(order, { settings, transaction });
    const deliveredAt = order.deliveredAt ? new Date(order.deliveredAt) : new Date();
    // Retenção: regra geral ou a definida pelo admin para esta loja / transportadora
    const storeDays = await holdDays('store', order.storeId, { settings, transaction });
    const availableAt = new Date(deliveredAt.getTime() + storeDays * DAY);
    const carrierAvailableAt = order.carrierId ? new Date(deliveredAt.getTime() + (await holdDays('carrier', order.carrierId, { settings, transaction })) * DAY) : availableAt;
    const isCash = order.paymentMethod === 'cash';

    // Fixar a comissão no pedido, se ainda não estava
    if (order.commissionAmount == null) {
        order.commissionAmount = s.commission;
        await order.save({ transaction, fields: ['commissionAmount'] });
    }

    await post({ accountType: 'store', accountId: order.storeId, kind: 'sale', amount: s.sellerNet, orderId: order.id, availableAt, holdReason: isCash && !order.codRemittanceId ? 'cod' : null, note: `Venda #${order.id}` }, transaction);
    await post({ accountType: 'platform', accountId: 0, kind: 'commission', amount: s.commission, orderId: order.id, note: `Comissão #${order.id}` }, transaction);
    if (s.platformDiscount > 0) await post({ accountType: 'platform', accountId: 0, kind: 'coupon', amount: -s.platformDiscount, orderId: order.id, note: `Cupão ${order.couponCode || ''} #${order.id}` }, transaction);
    if (order.carrierId && s.shipping > 0) await post({ accountType: 'carrier', accountId: order.carrierId, kind: 'shipping', amount: s.shipping, orderId: order.id, availableAt: carrierAvailableAt, note: `Portes #${order.id}` }, transaction);
    if (isCash && order.carrierId) await post({ accountType: 'carrier', accountId: order.carrierId, kind: 'cod_collected', amount: -s.total, orderId: order.id, note: `Dinheiro recebido na entrega #${order.id}` }, transaction);
    return s;
}

/** Anula a venda de um pedido já entregue (reembolso ao cliente). Os portes ficam com a transportadora. */
async function postRefund(order, { transaction, actorId, note } = {}) {
    const entries = await LedgerEntry.findAll({ where: { orderId: order.id, kind: ['sale', 'commission', 'coupon'] }, transaction });
    for (const e of entries) {
        await post({ accountType: e.accountType, accountId: e.accountId, kind: `refund_${e.kind}`.slice(0, 20), amount: -Number(e.amount), orderId: order.id, availableAt: null, createdBy: actorId, note: note || `Reembolso #${order.id}` }, transaction);
    }
    return entries.length;
}

/** Liberta a retenção 'cod' das vendas cujos pedidos foram depositados pela transportadora. */
async function releaseCod(orderIds, { transaction } = {}) {
    if (!orderIds?.length) return 0;
    const [n] = await LedgerEntry.update({ holdReason: null }, { where: { orderId: orderIds, kind: 'sale', holdReason: 'cod' }, transaction });
    return n;
}

/**
 * Saldos de uma conta.
 *  available: pode ser levantado agora
 *  releasing: já ganho mas ainda no prazo de retenção (payoutDays)
 *  held:      retido à espera do depósito do dinheiro recebido na entrega
 *  balance:   soma de tudo (inclui negativos, ex.: dinheiro em dívida da transportadora)
 */
async function balances(accountType, accountId, { transaction } = {}) {
    const now = new Date();
    const rows = await LedgerEntry.findAll({
        attributes: [
            [fn('SUM', col('amount')), 'balance'],
            [fn('SUM', literal(`CASE WHEN hold_reason IS NULL AND (available_at IS NULL OR available_at <= ${LedgerEntry.sequelize.escape(now)}) THEN amount ELSE 0 END`)), 'available'],
            [fn('SUM', literal(`CASE WHEN hold_reason IS NULL AND available_at > ${LedgerEntry.sequelize.escape(now)} THEN amount ELSE 0 END`)), 'releasing'],
            [fn('SUM', literal(`CASE WHEN hold_reason IS NOT NULL THEN amount ELSE 0 END`)), 'held'],
            [fn('SUM', literal(`CASE WHEN kind = 'payout' THEN -amount WHEN kind = 'payout_reversal' THEN -amount ELSE 0 END`)), 'withdrawn'],
        ],
        where: { accountType, accountId },
        raw: true,
        transaction,
    });
    const r = rows[0] || {};
    return {
        balance: round2(r.balance),
        available: round2(r.available),
        releasing: round2(r.releasing),
        held: round2(r.held),
        withdrawn: round2(r.withdrawn),
    };
}

/** Dinheiro recebido na entrega ainda não depositado por uma transportadora (valor positivo). */
async function codOutstanding(carrierId, { transaction } = {}) {
    const total = await LedgerEntry.sum('amount', { where: { accountType: 'carrier', accountId: carrierId, kind: ['cod_collected', 'cod_remittance'] }, transaction });
    return round2(Math.max(0, -(Number(total) || 0)));
}

module.exports = { holdDays, splitOrder, postDelivery, postRefund, releaseCod, balances, codOutstanding, post, orderCommission };
