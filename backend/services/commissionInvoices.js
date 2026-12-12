/**
 * Fatura-recibo mensal da DUBANING a cada loja/transportadora: comissões e taxas do mês.
 *
 * As comissões e taxas são cobradas por retenção no saldo da carteira (já estão pagas), por isso o
 * documento é uma fatura-recibo (FR) emitida pela DUBANING, com IVA incluído conforme o regime da
 * empresa (Admin → Definições → Empresa). Uma por conta e por mês; numeração própria da DUBANING.
 */
const { Op } = require('sequelize');
const { LedgerEntry, Order, Store, Carrier, User, FiscalDocument, sequelize } = require('../database/models');
const invoicing = require('./invoicing');
const { getSettings } = require('./settings');
const { round2 } = require('./earnings');

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const periodLabel = (p) => { const [y, m] = p.split('-').map(Number); return `${MONTHS[m - 1]} de ${y}`; };

/** Limites do mês (hora de Maputo, UTC+2). */
function bounds(period) {
    const [y, m] = period.split('-').map(Number);
    return { from: new Date(Date.UTC(y, m - 1, 1, -2)), to: new Date(Date.UTC(y, m, 1, -2)) };
}
function previousPeriod(d = new Date()) {
    const local = new Date(d.getTime() + 2 * 3600000);
    const y = local.getUTCFullYear(), m = local.getUTCMonth(); // m = mês actual (0-based) → anterior
    return m === 0 ? `${y - 1}-12` : `${y}-${String(m).padStart(2, '0')}`;
}

async function platformIssuer() {
    const s = await getSettings();
    const regime = s.companyVatRegime || 'normal';
    const vat = regime === 'normal' && /^\d{9}$/.test(String(s.companyNuit || ''));
    return {
        vat,
        issuer: {
            name: s.companyLegalName || 'DUBANING', tradeName: 'DUBANING', nuit: s.companyNuit || null, address: s.address || null,
            phone: s.supportPhone || null, vatRegime: regime, vatRegimeLabel: invoicing.VAT_REGIME_LABEL[regime],
            exemptionReason: vat ? null : (regime === 'normal' ? 'NUIT da DUBANING por configurar' : invoicing.VAT_REGIME_LABEL[regime]),
            footer: 'Comissões e taxas cobradas por retenção no saldo da carteira, nos termos do contrato de intermediação.',
        },
    };
}

/** Valores a faturar a uma conta num período. */
async function charges(accountType, accountId, period) {
    const { from, to } = bounds(period);
    const when = { createdAt: { [Op.gte]: from, [Op.lt]: to } };
    const lines = [];
    if (accountType === 'store') {
        const orderIds = (await Order.findAll({ where: { storeId: accountId }, attributes: ['id'], raw: true })).map((o) => o.id);
        if (orderIds.length) {
            const rows = await LedgerEntry.findAll({ where: { accountType: 'platform', kind: ['commission', 'refund_commission'], orderId: orderIds, ...when }, raw: true });
            const net = round2(rows.reduce((a, r) => a + Number(r.amount), 0));
            const orders = [...new Set(rows.filter((r) => r.kind === 'commission').map((r) => r.orderId))];
            const refunds = rows.filter((r) => r.kind === 'refund_commission').length;
            if (net > 0) lines.push({ description: `Comissão de intermediação — ${orders.length} venda(s) entregue(s)${refunds ? `, deduzidos ${refunds} estorno(s)` : ''}: ${orders.slice(0, 25).map((id) => `#${id}`).join(', ')}${orders.length > 25 ? '…' : ''}`, quantity: 1, unitPrice: net });
        }
    }
    const own = await LedgerEntry.findAll({ where: { accountType, accountId, kind: ['payout_fee', 'payout_fee_back', 'early_release_fee', 'ai_plan'], ...when }, raw: true });
    const sum = (kinds) => round2(-own.filter((r) => kinds.includes(r.kind)).reduce((a, r) => a + Number(r.amount), 0));
    const count = (kind) => own.filter((r) => r.kind === kind).length;
    const payoutFees = sum(['payout_fee', 'payout_fee_back']);
    if (payoutFees > 0) lines.push({ description: `Taxas de levantamento (${count('payout_fee') - count('payout_fee_back')})`, quantity: 1, unitPrice: payoutFees });
    const early = sum(['early_release_fee']);
    if (early > 0) lines.push({ description: `Taxas de antecipação de saldo (${count('early_release_fee')})`, quantity: 1, unitPrice: early });
    const ai = sum(['ai_plan']);
    if (ai > 0) lines.push({ description: 'Assistente IA da loja — subscrição', quantity: 1, unitPrice: ai });
    return lines;
}

async function customerFor(accountType, accountId) {
    if (accountType === 'store') {
        const s = await Store.findByPk(accountId);
        if (!s) return null;
        return { userId: s.ownerId, customer: { name: s.legalName || s.name, tradeName: s.name, nuit: s.nuit || null, address: [s.address, s.city, s.province].filter(Boolean).join(', '), phone: s.phone, company: !!s.nuit } };
    }
    const c = await Carrier.findByPk(accountId);
    if (!c) return null;
    const manager = await User.findOne({ where: { role: 'carrier', carrierId: accountId }, order: [['id', 'ASC']] });
    return { userId: manager?.id || null, customer: { name: c.name, nuit: c.nuit || null, address: [c.city, c.province].filter(Boolean).join(', '), phone: c.phone || null, company: !!c.nuit } };
}

/** Emite (se ainda não existir) a fatura-recibo do período. Devolve o documento ou null. */
async function issueFor(accountType, accountId, period) {
    const existing = await FiscalDocument.findOne({ where: { issuerType: 'platform', type: 'FR', accountType, accountId, periodKey: period } });
    if (existing) return existing;
    const lines = await charges(accountType, accountId, period);
    if (!lines.length) return null;
    const who = await customerFor(accountType, accountId);
    if (!who) return null;
    const { vat, issuer } = await platformIssuer();
    return invoicing.issue({
        type: 'FR', issuer, customer: who.customer, customerUserId: who.userId, accountType, accountId, periodKey: period,
        lines: invoicing.computeLines(lines, { vat }), paymentMethod: 'Retenção no saldo',
        notes: `Comissões e taxas de ${periodLabel(period)}. Valores já cobrados por retenção no saldo da conta; esta fatura-recibo não implica novo pagamento.`,
    });
}

/** Emite as faturas de um período para todas as contas com movimentos. */
async function runPeriod(period = previousPeriod()) {
    const settings = await getSettings();
    if (settings.commissionInvoices === false) return { period, issued: 0 };
    const { from, to } = bounds(period);
    const when = { createdAt: { [Op.gte]: from, [Op.lt]: to } };
    const fees = await LedgerEntry.findAll({ where: { accountType: ['store', 'carrier'], kind: ['payout_fee', 'early_release_fee', 'ai_plan'], ...when }, attributes: ['accountType', 'accountId'], group: ['accountType', 'accountId'], raw: true });
    const commissionOrders = (await LedgerEntry.findAll({ where: { accountType: 'platform', kind: 'commission', ...when }, attributes: ['orderId'], raw: true })).map((r) => r.orderId).filter(Boolean);
    const stores = commissionOrders.length ? (await Order.findAll({ where: { id: commissionOrders }, attributes: [[sequelize.fn('DISTINCT', sequelize.col('store_id')), 'storeId']], raw: true })).map((r) => r.storeId) : [];
    const targets = new Map();
    for (const id of stores) targets.set(`store:${id}`, ['store', id]);
    for (const f of fees) targets.set(`${f.accountType}:${f.accountId}`, [f.accountType, f.accountId]);
    let issued = 0;
    for (const [type, id] of targets.values()) {
        try { if (await issueFor(type, id, period)) issued++; } catch (e) { console.error(`[fatura comissões ${type}#${id} ${period}]`, e.message); }
    }
    return { period, issued };
}

module.exports = { runPeriod, issueFor, charges, previousPeriod, bounds, periodLabel };
