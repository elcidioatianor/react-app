/**
 * Pagamentos: escolhe o driver de cada método e trata o ciclo de vida das cobranças,
 * estornos e levantamentos.
 *
 * Modo (PAYMENTS_MODE):
 *   simulated  nenhum dinheiro real (omissão em desenvolvimento e no servidor de testes)
 *   live       usa os drivers reais configurados (omissão em produção)
 *
 * Driver por método em modo live:
 *   mpesa  → API M-Pesa directa (MPESA_API_KEY…) ou agregador (MPESA_GATEWAY_URL…)
 *   emola  → agregador (EMOLA_GATEWAY_URL…)
 *   mkesh  → agregador (MKESH_GATEWAY_URL…)
 *   bank   → transferência confirmada pelo admin
 * Um método sem driver configurado não aparece no checkout.
 */
const crypto = require('crypto');
const { Op } = require('sequelize');
const { Payment, Order, Store, sequelize } = require('../../database/models');
const { getSettings } = require('../settings');
const { notify, recordEvent } = require('../orderEvents');
const mpesa = require('./mpesa');
const bank = require('./bank');
const simulated = require('./simulated');
const { make } = require('./gateway');

const MOBILE = ['mpesa', 'emola', 'mkesh'];
const LABELS = { mpesa: 'M-Pesa', emola: 'e-Mola', mkesh: 'mKesh', bank: 'Transferência bancária', cash: 'Pagamento na entrega' };
const gateways = { mpesa: make('mpesa', 'MPESA'), emola: make('emola', 'EMOLA'), mkesh: make('mkesh', 'MKESH') };

function mode() {
    if (process.env.PAYMENTS_MODE) return process.env.PAYMENTS_MODE === 'live' ? 'live' : 'simulated';
    return process.env.NODE_ENV === 'production' && process.env.APP_STAGE !== 'staging' ? 'live' : 'simulated';
}

/** Driver para um método, ou null se não estiver disponível. */
function driverFor(method) {
    if (method === 'bank') return bank;
    if (!MOBILE.includes(method)) return null;
    if (mode() === 'simulated') return simulated;
    if (method === 'mpesa' && mpesa.isConfigured()) return mpesa;
    return gateways[method].isConfigured() ? gateways[method] : null;
}

/** Métodos disponíveis no checkout. */
async function availableMethods() {
    const settings = await getSettings();
    return ['mpesa', 'emola', 'mkesh', 'bank', 'cash'].map((m) => ({
        method: m,
        label: LABELS[m],
        available: m === 'cash' ? true : m === 'bank' ? !!settings.bankNib : !!driverFor(m),
        simulated: MOBILE.includes(m) && mode() === 'simulated',
    }));
}

const newReference = (prefix = 'DB') => `${prefix}${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`.slice(0, 20);

/** Marca o pagamento como pago e liberta os pedidos para o vendedor preparar. */
async function markPaid(paymentId, { providerRef, raw, actorId } = {}) {
    const t = await sequelize.transaction();
    try {
        const payment = await Payment.findByPk(paymentId, { transaction: t, lock: t.LOCK.UPDATE });
        if (!payment || payment.status === 'succeeded') { await t.commit(); return payment; }
        if (['cancelled', 'refunded'].includes(payment.status)) {
            // Pagamento chegou depois de o pedido ser cancelado: tem de ser devolvido
            await t.commit();
            await notifyAdmins(`Pagamento ${payment.reference} recebido depois do cancelamento`, 'Devolver o valor ao cliente.');
            return payment;
        }
        payment.status = 'succeeded';
        payment.paidAt = new Date();
        if (providerRef) payment.providerRef = providerRef;
        if (raw) payment.raw = raw;
        await payment.save({ transaction: t });
        const orders = await Order.findAll({ where: { paymentId: payment.id }, include: [{ model: Store, as: 'store', attributes: ['ownerId', 'name'] }], transaction: t });
        for (const order of orders) {
            if (order.status === 'cancelado') continue;
            order.paymentStatus = 'pago';
            await order.save({ transaction: t });
            await recordEvent(order, { title: 'Pagamento confirmado', note: `${LABELS[payment.method]} · ref. ${payment.reference}`, actorRole: actorId ? 'admin' : 'system' }, { transaction: t });
            await notify(order.store?.ownerId, { type: 'order', title: `Pedido #${order.id} pago`, body: 'O pagamento foi confirmado. Pode preparar o pedido.', link: '/seller/orders' }, { transaction: t });
        }
        await notify(payment.buyerId, { type: 'order', title: 'Pagamento confirmado', body: `Recebemos ${Number(payment.amount).toLocaleString('pt-PT')} MT (ref. ${payment.reference}).`, link: '/account/orders' }, { transaction: t });
        await t.commit();
        require('../alerts').sms(payment.buyerId, 'payment_received', { amount: payment.amount, reference: payment.reference });
        // Fatura-recibo / recibo de cada pedido (fora da transacção: uma falha não pode anular o pagamento)
        const invoicing = require('../invoicing');
        for (const order of orders) {
            if (order.status === 'cancelado') continue;
            await invoicing.issueForPaidOrder(order.id).catch((e) => console.error(`[fatura #${order.id}]`, e.message));
        }
        return payment;
    } catch (e) {
        await t.rollback().catch(() => {});
        throw e;
    }
}

async function markFailed(paymentId, message, raw) {
    const payment = await Payment.findByPk(paymentId);
    if (!payment || ['succeeded', 'refunded', 'cancelled'].includes(payment.status)) return payment;
    payment.status = 'failed';
    payment.failureReason = String(message || 'Pagamento recusado').slice(0, 255);
    if (raw) payment.raw = raw;
    await payment.save();
    await notify(payment.buyerId, { type: 'order', title: 'Pagamento não concluído', body: `${payment.failureReason} Pode tentar de novo nos seus pedidos.`, link: '/account/orders' });
    return payment;
}

/**
 * Inicia a cobrança. Para carteiras móveis corre em segundo plano (o cliente aprova no telemóvel);
 * o cliente acompanha em GET /payments/:id.
 */
async function startCharge(payment) {
    const settings = await getSettings();
    const driver = driverFor(payment.method);
    if (!driver) return markFailed(payment.id, `${LABELS[payment.method]} ainda não está disponível.`);
    if (payment.method === 'bank') {
        const r = await driver.charge({ amount: payment.amount, reference: payment.reference, settings });
        payment.status = r.status === 'awaiting_transfer' ? 'awaiting_transfer' : 'failed';
        payment.failureReason = r.status === 'failed' ? r.message : null;
        payment.raw = r.instructions || null;
        await payment.save();
        return payment;
    }
    payment.status = 'processing';
    payment.provider = driver.name;
    await payment.save();
    // Segundo plano: não bloquear o pedido HTTP do cliente
    setImmediate(async () => {
        try {
            const r = await driver.charge({ amount: payment.amount, phone: payment.msisdn, reference: payment.reference, description: `DUBANING ${payment.reference}` });
            if (r.status === 'succeeded') await markPaid(payment.id, { providerRef: r.providerRef, raw: r.raw });
            else if (r.status === 'failed') await markFailed(payment.id, r.message, r.raw);
            else await Payment.update({ providerRef: r.providerRef || null }, { where: { id: payment.id } }); // pendente: aguarda webhook
        } catch (e) {
            console.error(`[pagamento ${payment.reference}]`, e.message);
            await markFailed(payment.id, 'Não foi possível contactar a operadora. Tente de novo.');
        }
    });
    return payment;
}

/** Cria o pagamento de um conjunto de pedidos (mesmo checkout). */
async function createForOrders(orders, { buyerId, method, msisdn, transaction }) {
    const settings = await getSettings();
    const amount = orders.reduce((a, o) => a + Number(o.total), 0);
    const payment = await Payment.create({
        reference: newReference(),
        buyerId,
        amount: Math.round(amount * 100) / 100,
        method,
        provider: method === 'bank' ? 'bank' : (driverFor(method)?.name || 'none'),
        msisdn: MOBILE.includes(method) ? msisdn : null,
        status: 'pending',
        expiresAt: new Date(Date.now() + (Number(settings.paymentExpiryHours) || 24) * 3600000),
    }, { transaction });
    await Order.update({ paymentId: payment.id }, { where: { id: orders.map((o) => o.id) }, transaction });
    return payment;
}

/**
 * Devolve dinheiro ao cliente (pedido cancelado depois de pago, ou reembolso após reclamação).
 * Devolve { status: 'refunded' | 'manual' | 'failed', message }.
 */
async function refund(order, amount, { reason } = {}) {
    if (!order.paymentId || order.paymentMethod === 'cash') return { status: 'none' };
    const payment = await Payment.findByPk(order.paymentId);
    if (!payment || !['succeeded', 'partially_refunded'].includes(payment.status)) return { status: 'none' };
    const value = Math.min(Number(amount ?? order.total), Number(payment.amount) - Number(payment.refundedAmount || 0));
    if (value <= 0) return { status: 'none' };
    const driver = payment.method === 'bank' ? bank : driverFor(payment.method);
    let r;
    try {
        r = driver ? await driver.refund({ providerRef: payment.providerRef, amount: value, reference: newReference('RF') }) : { status: 'manual', message: 'Driver indisponível' };
    } catch (e) {
        r = { status: 'failed', message: e.message };
    }
    if (r.status === 'refunded') {
        payment.refundedAmount = Number(payment.refundedAmount || 0) + value;
        payment.status = payment.refundedAmount >= Number(payment.amount) ? 'refunded' : 'partially_refunded';
        await payment.save();
    } else {
        await notifyAdmins(`Reembolso manual: pedido #${order.id}`, `${value.toLocaleString('pt-PT')} MT para ${payment.msisdn || 'o cliente'} (${payment.method}). ${r.message || ''} Motivo: ${reason || '-'}`);
    }
    return { ...r, amount: value };
}

/** Executa um levantamento já aprovado. Devolve { status: 'paid' | 'manual' | 'failed', providerRef, message }. */
async function sendPayout(payout, account) {
    // Modo simulado: também as transferências bancárias são "pagas" na hora (nenhum dinheiro real se move)
    if (payout.method === 'bank') return mode() === 'simulated' ? simulated.payout({ phone: account?.accountNumber || payout.destination }) : bank.payout();
    const driver = driverFor(payout.method);
    if (!driver) return { status: 'failed', message: `${LABELS[payout.method]} indisponível para levantamentos.` };
    try {
        return await driver.payout({ amount: payout.amount, phone: account?.msisdn || payout.destination, reference: payout.reference });
    } catch (e) {
        return { status: 'failed', message: e.message };
    }
}

async function notifyAdmins(title, body) {
    const { User } = require('../../database/models');
    const admins = await User.findAll({ where: { role: 'admin' }, attributes: ['id'] });
    await Promise.all(admins.map((a) => notify(a.id, { type: 'info', title, body, link: '/admin/finance' })));
}

/** Cancela pedidos cujo pagamento expirou (chamado periodicamente). */
async function expireUnpaid() {
    const { cancelOrderSystem } = require('../orderLifecycle');
    const expired = await Payment.findAll({ where: { status: { [Op.in]: ['pending', 'processing', 'failed', 'awaiting_transfer'] }, expiresAt: { [Op.lt]: new Date() } } });
    let n = 0;
    for (const p of expired) {
        const orders = await Order.findAll({ where: { paymentId: p.id, status: 'novo', paymentStatus: 'pendente' } });
        for (const o of orders) { await cancelOrderSystem(o.id, 'Pagamento não recebido dentro do prazo'); n++; }
        p.status = 'cancelled';
        await p.save();
    }
    return n;
}

module.exports = { mode, driverFor, availableMethods, createForOrders, startCharge, markPaid, markFailed, refund, sendPayout, expireUnpaid, newReference, notifyAdmins, gateways, LABELS, MOBILE };
