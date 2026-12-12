/**
 * Antecipação de saldo.
 *
 * O dinheiro de uma venda entregue fica "a libertar" durante o prazo de retenção (payoutDays ou a
 * excepção da conta). O titular pode pedir para o receber já: paga uma taxa (% com mínimo) e os
 * movimentos passam a disponíveis. Regras:
 *  - só vendas/portes entregues há pelo menos `earlyReleaseMinHours` (tempo para o cliente reclamar);
 *  - nunca dinheiro retido por pagamento na entrega ainda não depositado;
 *  - um pedido de antecipação de cada vez; a aprovação revalida tudo dentro de uma transacção.
 */
const crypto = require('crypto');
const { Op } = require('sequelize');
const { LedgerEntry, ReleaseRequest, Store, Carrier, sequelize } = require('../database/models');
const { getSettings } = require('./settings');
const { round2 } = require('./earnings');

const KINDS = ['sale', 'shipping'];
const newRef = () => `AN${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

function feeFor(amount, settings) {
    if (!(amount > 0)) return 0;
    const pct = Number(settings.earlyReleaseFeePct) || 0;
    const fee = Math.max(Number(settings.earlyReleaseFeeMin) || 0, round2(amount * pct / 100));
    return round2(Math.min(fee, amount / 2)); // nunca mais de metade do valor
}

/** Movimentos ainda a libertar e se cada um pode ser antecipado. */
async function schedule(ownerType, ownerId, { transaction, lock } = {}) {
    const settings = await getSettings();
    const now = new Date();
    const minAge = new Date(now.getTime() - (Number(settings.earlyReleaseMinHours) || 0) * 3600000);
    const rows = await LedgerEntry.findAll({
        where: { accountType: ownerType, accountId: ownerId, kind: KINDS, holdReason: null, availableAt: { [Op.gt]: now } },
        order: [['availableAt', 'ASC'], ['id', 'ASC']], transaction, ...(lock ? { lock: transaction.LOCK.UPDATE } : {}),
    });
    // Vendas com reembolso já lançado não contam
    const refunded = new Set((await LedgerEntry.findAll({ where: { accountType: ownerType, accountId: ownerId, kind: 'refund_sale', orderId: rows.map((r) => r.orderId).filter(Boolean) }, attributes: ['orderId'], transaction })).map((r) => r.orderId));
    return rows.map((e) => {
        const amount = Number(e.amount);
        let reason = null;
        if (amount <= 0) reason = 'Sem valor';
        else if (refunded.has(e.orderId)) reason = 'Pedido reembolsado';
        else if (new Date(e.createdAt) > minAge) reason = `Disponível para antecipar ${Number(settings.earlyReleaseMinHours)} h após a entrega`;
        return { id: e.id, orderId: e.orderId, kind: e.kind, amount, availableAt: e.availableAt, deliveredAt: e.createdAt, eligible: !reason, reason };
    });
}

/** Resumo para a carteira: o que se pode antecipar agora, taxa e pedido em curso. */
async function quote(ownerType, ownerId) {
    const settings = await getSettings();
    const items = await schedule(ownerType, ownerId);
    const eligible = items.filter((i) => i.eligible);
    const amount = round2(eligible.reduce((a, i) => a + i.amount, 0));
    const fee = feeFor(amount, settings);
    const pending = await ReleaseRequest.findOne({ where: { ownerType, ownerId, status: 'requested' } });
    return {
        enabled: settings.earlyReleaseEnabled !== false,
        feePct: Number(settings.earlyReleaseFeePct) || 0, feeMin: Number(settings.earlyReleaseFeeMin) || 0, minHours: Number(settings.earlyReleaseMinHours) || 0,
        eligibleAmount: amount, fee, net: round2(amount - fee),
        items,
        pending: pending && view(pending),
    };
}

function view(r) {
    return { id: r.id, reference: r.reference, amount: r.amount, fee: r.fee, feePct: r.feePct, net: round2(r.amount - r.fee), entries: r.entries, status: r.status, autoApproved: r.autoApproved, note: r.note, createdAt: r.createdAt, reviewedAt: r.reviewedAt, ownerType: r.ownerType, ownerId: r.ownerId };
}

/** Cria o pedido (entryIds opcional: por omissão todos os elegíveis). */
async function request(ownerType, ownerId, { entryIds, userId } = {}) {
    const settings = await getSettings();
    if (settings.earlyReleaseEnabled === false) throw Object.assign(new Error('A antecipação de saldo está desactivada.'), { status: 403 });
    return sequelize.transaction(async (t) => {
        await (ownerType === 'store' ? Store : Carrier).findByPk(ownerId, { transaction: t, lock: t.LOCK.UPDATE });
        if (await ReleaseRequest.findOne({ where: { ownerType, ownerId, status: 'requested' }, transaction: t })) throw Object.assign(new Error('Já tem um pedido de antecipação em análise.'), { status: 409 });
        const wanted = Array.isArray(entryIds) && entryIds.length ? new Set(entryIds.map(Number)) : null;
        const items = (await schedule(ownerType, ownerId, { transaction: t })).filter((i) => i.eligible && (!wanted || wanted.has(i.id)));
        const amount = round2(items.reduce((a, i) => a + i.amount, 0));
        if (!(amount > 0)) throw Object.assign(new Error('Não há saldo que possa ser antecipado agora.'), { status: 400 });
        const fee = feeFor(amount, settings);
        return ReleaseRequest.create({
            ownerType, ownerId, reference: newRef(), amount, fee, feePct: Number(settings.earlyReleaseFeePct) || 0,
            entries: items.map((i) => ({ id: i.id, orderId: i.orderId, amount: i.amount, availableAt: i.availableAt })), requestedBy: userId,
        }, { transaction: t });
    });
}

/**
 * Aprova: liberta os movimentos que continuam elegíveis e lança a taxa. Se algum deixou de o ser
 * (reembolso, já libertado), o valor e a taxa são recalculados.
 */
async function approve(requestId, { actorId, auto = false } = {}) {
    const settings = await getSettings();
    return sequelize.transaction(async (t) => {
        const r = await ReleaseRequest.findByPk(requestId, { transaction: t, lock: t.LOCK.UPDATE });
        if (!r || r.status !== 'requested') throw Object.assign(new Error('O pedido já não está em análise.'), { status: 409 });
        const ids = new Set(r.entries.map((e) => e.id));
        const still = (await schedule(r.ownerType, r.ownerId, { transaction: t, lock: true })).filter((i) => i.eligible && ids.has(i.id));
        const amount = round2(still.reduce((a, i) => a + i.amount, 0));
        if (!(amount > 0)) {
            r.status = 'rejected';
            r.note = 'O saldo já não está a libertar (libertado ou reembolsado).';
            r.reviewedAt = new Date();
            await r.save({ transaction: t });
            return r;
        }
        const fee = round2(amount === r.amount ? r.fee : feeFor(amount, settings));
        const now = new Date();
        await LedgerEntry.update({ availableAt: now }, { where: { id: still.map((i) => i.id) }, transaction: t });
        if (fee > 0) {
            const note = `Antecipação ${r.reference}`;
            await LedgerEntry.create({ accountType: r.ownerType, accountId: r.ownerId, kind: 'early_release_fee', amount: -fee, note, createdBy: actorId || null }, { transaction: t });
            await LedgerEntry.create({ accountType: 'platform', accountId: 0, kind: 'early_release_fee', amount: fee, note: `${note} · ${r.ownerType} #${r.ownerId}`, createdBy: actorId || null }, { transaction: t });
        }
        Object.assign(r, { status: 'approved', amount, fee, entries: still.map((i) => ({ id: i.id, orderId: i.orderId, amount: i.amount, availableAt: i.availableAt })), reviewedBy: actorId || null, reviewedAt: now, autoApproved: auto });
        await r.save({ transaction: t });
        return r;
    });
}

/** Admin: liberta já todo o saldo a libertar de uma conta, sem taxa (ex.: conta de confiança, testes). */
async function releaseNow(ownerType, ownerId) {
    return sequelize.transaction(async (t) => {
        const items = (await schedule(ownerType, ownerId, { transaction: t, lock: true })).filter((i) => i.amount > 0);
        if (!items.length) return { count: 0, amount: 0 };
        await LedgerEntry.update({ availableAt: new Date() }, { where: { id: items.map((i) => i.id) }, transaction: t });
        await ReleaseRequest.update({ status: 'cancelled', note: 'Saldo libertado pela DUBANING sem taxa.' }, { where: { ownerType, ownerId, status: 'requested' }, transaction: t });
        return { count: items.length, amount: round2(items.reduce((a, i) => a + i.amount, 0)) };
    });
}

/**
 * Admin mudou a retenção de uma conta: recalcula a data dos movimentos ainda a libertar
 * (data da entrega + novos dias). Movimentos que ficam no passado passam a disponíveis.
 */
async function reschedule(ownerType, ownerId, days) {
    return sequelize.transaction(async (t) => {
        const rows = await LedgerEntry.findAll({ where: { accountType: ownerType, accountId: ownerId, kind: KINDS, holdReason: null, availableAt: { [Op.gt]: new Date() } }, transaction: t, lock: t.LOCK.UPDATE });
        for (const e of rows) await e.update({ availableAt: new Date(new Date(e.createdAt).getTime() + days * 86400000) }, { transaction: t });
        return rows.length;
    });
}

module.exports = { feeFor, schedule, quote, request, approve, releaseNow, reschedule, view };
