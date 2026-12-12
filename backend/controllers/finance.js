const { Op, fn, col } = require('sequelize');
const { Store, Carrier, Order, User, Payment, Payout, PayoutAccount, CodRemittance, LedgerEntry, ReleaseRequest, sequelize } = require('../database/models');
const early = require('../services/earlyRelease');
const alerts = require('../services/alerts');
const legal = require('../services/legal');
const pdfs = require('../services/accountPdf');
const commissionInvoices = require('../services/commissionInvoices');
const crypto = require('crypto');
const { FiscalDocument } = require('../database/models');
const publicBase = (req) => process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;

/** O titular aceitou o contrato em vigor? (exigido para movimentar dinheiro) */
async function contractOk(req, res, owner) {
    const slug = owner.type === 'store' ? 'seller_agreement' : 'carrier_agreement';
    if (await legal.hasAccepted(req.user.id, slug)) return true;
    fail(res, 428, owner.type === 'store' ? 'Assine o contrato de vendedor em vigor para movimentar o saldo.' : 'Assine o contrato de parceria logística em vigor para movimentar o saldo.');
    return false;
}
const ledger = require('../services/ledger');
const payments = require('../services/payments');
const { getSettings } = require('../services/settings');
const { sendCode, checkCode } = require('../services/verification');
const { notify } = require('../services/orderEvents');
const { audit } = require('../services/audit');
const { round2 } = require('../services/earnings');
const { normalizePhone, isValidMzPhone, maskPhone } = require('../lib/phone');

const PREFIXES = { mpesa: ['84', '85'], emola: ['86', '87'], mkesh: ['82', '83'] };
const fail = (res, status, message) => res.status(status).json({ message });

/** Conta financeira do utilizador: a loja (vendedor) ou a transportadora (gestor). */
async function resolveOwner(req) {
    const type = req.query.owner || req.body?.owner || (req.user.role === 'carrier' ? 'carrier' : 'store');
    if (type === 'store') {
        const store = await Store.findOne({ where: { ownerId: req.user.id } });
        return store && { type, id: store.id, name: store.name, verified: !!store.verified, record: store };
    }
    if (type === 'carrier' && req.user.role === 'carrier' && req.user.carrierId) {
        const carrier = await Carrier.findByPk(req.user.carrierId);
        return carrier && { type, id: carrier.id, name: carrier.name, verified: carrier.status === 'active', record: carrier };
    }
    return null;
}

const accountView = (a) => ({
    id: a.id, method: a.method, holderName: a.holderName,
    destination: a.method === 'bank' ? `${a.bankName || 'Banco'} · …${String(a.accountNumber || '').slice(-4)}` : maskPhone(a.msisdn),
    activeFrom: a.activeFrom, active: payments.mode() === 'simulated' || new Date(a.activeFrom) <= new Date(), isDefault: a.isDefault,
});
const payoutView = (p) => ({ id: p.id, amount: Number(p.amount), method: p.method, destination: p.destination, status: p.status, reference: p.reference, note: p.note, createdAt: p.createdAt, paidAt: p.paidAt });
const entryView = (e) => ({ id: e.id, kind: e.kind, amount: Number(e.amount), orderId: e.orderId, payoutId: e.payoutId, note: e.note, availableAt: e.availableAt, holdReason: e.holdReason, createdAt: e.createdAt });

// GET /finance/wallet?owner=store|carrier
exports.wallet = async (req, res) => {
    const owner = await resolveOwner(req);
    if (!owner) return fail(res, 404, 'Sem loja ou transportadora associada a esta conta.');
    const settings = await getSettings();
    const [balances, accounts, payouts, entries, holdDays, earlyRelease, releases] = await Promise.all([
        ledger.balances(owner.type, owner.id),
        PayoutAccount.findAll({ where: { ownerType: owner.type, ownerId: owner.id, removedAt: null }, order: [['createdAt', 'DESC']] }),
        Payout.findAll({ where: { ownerType: owner.type, ownerId: owner.id }, order: [['createdAt', 'DESC']], limit: 20 }),
        LedgerEntry.findAll({ where: { accountType: owner.type, accountId: owner.id }, order: [['createdAt', 'DESC'], ['id', 'DESC']], limit: 40 }),
        ledger.holdDays(owner.type, owner.id, { settings }),
        early.quote(owner.type, owner.id),
        ReleaseRequest.findAll({ where: { ownerType: owner.type, ownerId: owner.id }, order: [['createdAt', 'DESC']], limit: 10 }),
    ]);

    let inProgress = 0;
    if (owner.type === 'store') {
        // Vendas ainda não entregues: valor esperado (pode ser cancelado)
        const open = await Order.findAll({ where: { storeId: owner.id, status: { [Op.notIn]: ['entregue', 'cancelado'] } } });
        for (const o of open) inProgress += (await ledger.splitOrder(o, { settings })).sellerNet;
    }
    res.json({
        owner: { type: owner.type, id: owner.id, name: owner.name, verified: owner.verified },
        simulated: payments.mode() === 'simulated',
        balance: { ...balances, in_progress: round2(inProgress), cod_outstanding: owner.type === 'carrier' ? await ledger.codOutstanding(owner.id) : 0 },
        rules: {
            payoutMin: settings.payoutMin, payoutFee: settings.payoutFee, payoutDays: holdDays, defaultPayoutDays: settings.payoutDays,
            customHold: owner.record.payoutDaysOverride != null,
            holdHours: settings.payoutAccountHoldHours, commissionPct: settings.commissionPct, categoryCommissions: settings.categoryCommissions,
        },
        methods: (await payments.availableMethods()).filter((m) => m.method !== 'cash'),
        accounts: accounts.map(accountView),
        payouts: payouts.map(payoutView),
        entries: entries.map(entryView),
        earlyRelease,
        releases: releases.map(early.view),
    });
};

/** Utilizadores a notificar sobre o dinheiro de uma loja ou transportadora. */
async function ownerUserIds(type, id) {
    return type === 'store'
        ? [(await Store.findByPk(id, { attributes: ['ownerId'] }))?.ownerId].filter(Boolean)
        : (await User.findAll({ where: { role: 'carrier', carrierId: id }, attributes: ['id'] })).map((u) => u.id);
}
const walletLink = (type) => (type === 'store' ? '/seller/wallet' : '/logistics/finance');
const mt = (n) => `${Number(n || 0).toLocaleString('pt-PT')} MT`;

async function tellOwner(r, title, body) {
    for (const uid of await ownerUserIds(r.ownerType, r.ownerId)) await notify(uid, { type: 'info', title, body, link: walletLink(r.ownerType) });
}

// POST /finance/early-release { owner, entryIds? } — pedir antecipação do saldo a libertar
exports.requestEarlyRelease = async (req, res) => {
    const owner = await resolveOwner(req);
    if (!owner) return fail(res, 404, 'Sem loja ou transportadora associada a esta conta.');
    if (!owner.verified) return fail(res, 403, 'A conta tem de estar verificada para antecipar saldo.');
    if (!(await contractOk(req, res, owner))) return;
    let r;
    try {
        r = await early.request(owner.type, owner.id, { entryIds: req.body.entryIds, userId: req.user.id });
    } catch (e) {
        return fail(res, e.status || 500, e.status ? e.message : 'Erro ao pedir a antecipação.');
    }
    await audit(req, 'early_release.request', owner.type, owner.id, { requestId: r.id, amount: r.amount, fee: r.fee });
    const settings = await getSettings();
    const autoMax = Number(settings.earlyReleaseAutoMax) || 0;
    if (autoMax > 0 && r.amount <= autoMax) {
        r = await early.approve(r.id, { auto: true });
        await tellOwner(r, `Antecipação ${r.reference} aprovada`, `${mt(r.amount - r.fee)} já estão disponíveis para levantar (taxa ${mt(r.fee)}).`);
        alerts.toAccount(r.ownerType, r.ownerId, 'early_release_approved', { reference: r.reference, net: r.amount - r.fee, fee: r.fee });
    } else {
        await payments.notifyAdmins(`Pedido de antecipação ${r.reference}`, `${owner.name}: ${mt(r.amount)} (taxa ${mt(r.fee)}).`);
    }
    res.status(201).json(early.view(r));
};

// POST /finance/early-release/:id/cancel
exports.cancelEarlyRelease = async (req, res) => {
    const owner = await resolveOwner(req);
    const r = owner && await ReleaseRequest.findOne({ where: { id: req.params.id, ownerType: owner.type, ownerId: owner.id } });
    if (!r) return fail(res, 404, 'Pedido não encontrado.');
    if (r.status !== 'requested') return fail(res, 409, 'O pedido já foi tratado.');
    await r.update({ status: 'cancelled', note: 'Cancelado pelo titular.' });
    res.json(early.view(r));
};

function validateAccount(body) {
    const method = body.method;
    if (!['mpesa', 'emola', 'mkesh', 'bank'].includes(method)) return { error: 'Escolha o método de recebimento.' };
    const holderName = String(body.holderName || '').trim();
    if (holderName.length < 3) return { error: 'Indique o nome do titular.' };
    if (method === 'bank') {
        const accountNumber = String(body.accountNumber || '').replace(/\s/g, '');
        if (!/^\d{11,25}$/.test(accountNumber)) return { error: 'Indique o NIB (21 dígitos) ou o número de conta.' };
        const bankName = String(body.bankName || '').trim();
        if (bankName.length < 2) return { error: 'Indique o banco.' };
        return { method, holderName, bankName, accountNumber, target: accountNumber };
    }
    const msisdn = normalizePhone(body.msisdn);
    if (!isValidMzPhone(msisdn) || !PREFIXES[method].includes(msisdn.slice(0, 2))) return { error: `Número ${payments.LABELS[method]} inválido (${PREFIXES[method].join(' ou ')}).` };
    return { method, holderName, msisdn, target: msisdn };
}

// POST /finance/accounts/code { owner, method, msisdn | accountNumber } — SMS para o telemóvel da conta DUBANING
exports.sendAccountCode = async (req, res) => {
    const owner = await resolveOwner(req);
    if (!owner) return fail(res, 404, 'Sem loja ou transportadora associada a esta conta.');
    const v = validateAccount({ holderName: 'xxx', bankName: 'xx', ...req.body });
    if (v.error) return fail(res, 400, v.error);
    try {
        res.json({ ...(await sendCode(req.user, 'payout_account', v.target)), to: maskPhone(req.user.phone) });
    } catch (e) {
        fail(res, e.status || 500, e.message);
    }
};

// POST /finance/accounts { owner, method, holderName, msisdn | bankName+accountNumber, code }
exports.addAccount = async (req, res) => {
    const owner = await resolveOwner(req);
    if (!owner) return fail(res, 404, 'Sem loja ou transportadora associada a esta conta.');
    const v = validateAccount(req.body);
    if (v.error) return fail(res, 400, v.error);
    try {
        await checkCode(req.user, 'payout_account', req.body.code, v.target);
    } catch (e) {
        return fail(res, e.status || 400, e.message);
    }
    const settings = await getSettings();
    const { target, ...data } = v;
    const account = await sequelize.transaction(async (t) => {
        await PayoutAccount.update({ isDefault: false }, { where: { ownerType: owner.type, ownerId: owner.id }, transaction: t });
        return PayoutAccount.create({
            ...data, ownerType: owner.type, ownerId: owner.id, isDefault: true, createdBy: req.user.id,
            // Em modo simulado a conta fica activa de imediato, para se poder testar o levantamento
            activeFrom: new Date(Date.now() + (payments.mode() === 'simulated' ? 0 : (Number(settings.payoutAccountHoldHours) || 0) * 3600000)),
        }, { transaction: t });
    });
    await audit(req, 'payout_account.add', owner.type, owner.id, { accountId: account.id, method: account.method });
    alerts.toAccount(owner.type, owner.id, 'payout_account_added', { destination: `${{ mpesa: 'M-Pesa', emola: 'e-Mola', mkesh: 'mKesh', bank: 'Banco' }[account.method] || ''} ${accountView(account).destination}` });
    await notify(req.user.id, { type: 'info', title: 'Nova conta de levantamentos', body: `Activa a partir de ${account.activeFrom.toLocaleString('pt-PT')}. Se não foi você, contacte o apoio.`, link: owner.type === 'store' ? '/seller/wallet' : '/logistics' });
    res.status(201).json(accountView(account));
};

// DELETE /finance/accounts/:id
exports.removeAccount = async (req, res) => {
    const owner = await resolveOwner(req);
    const acc = owner && await PayoutAccount.findOne({ where: { id: req.params.id, ownerType: owner.type, ownerId: owner.id, removedAt: null } });
    if (!acc) return fail(res, 404, 'Conta não encontrada.');
    acc.removedAt = new Date();
    acc.isDefault = false;
    await acc.save();
    await audit(req, 'payout_account.remove', owner.type, owner.id, { accountId: acc.id });
    res.json({ ok: true });
};

/** Envia um levantamento aprovado e actualiza o estado. */
async function execute(payout, req) {
    const account = payout.accountId ? await PayoutAccount.findByPk(payout.accountId) : null;
    const r = await payments.sendPayout(payout, account);
    if (r.status === 'paid') {
        payout.status = 'paid';
        payout.paidAt = new Date();
        payout.providerRef = r.providerRef || null;
        payout.receiptCode ||= crypto.randomBytes(9).toString('base64url');
    } else if (r.status === 'manual') {
        payout.status = 'processing';
        payout.note = r.message;
    } else {
        payout.status = 'failed';
        payout.note = String(r.message || 'Falhou').slice(0, 255);
        await reverse(payout, req, 'Levantamento falhou');
    }
    await payout.save();
    await notifyOwner(payout);
    return payout;
}

/** Devolve ao saldo um levantamento rejeitado ou falhado. */
async function reverse(payout, req, note) {
    await sequelize.transaction(async (t) => {
        const debits = await LedgerEntry.findAll({ where: { payoutId: payout.id, kind: ['payout', 'payout_fee'] }, transaction: t });
        for (const d of debits) {
            await LedgerEntry.create({ accountType: d.accountType, accountId: d.accountId, kind: d.kind === 'payout' ? 'payout_reversal' : 'payout_fee_back', amount: -Number(d.amount), payoutId: payout.id, note, createdBy: req?.user?.id }, { transaction: t });
        }
    });
}

async function notifyOwner(payout) {
    const userIds = payout.ownerType === 'store'
        ? [(await Store.findByPk(payout.ownerId))?.ownerId]
        : (await User.findAll({ where: { role: 'carrier', carrierId: payout.ownerId }, attributes: ['id'] })).map((u) => u.id);
    const text = {
        paid: `Enviámos ${Number(payout.amount).toLocaleString('pt-PT')} MT para ${payout.destination}.`,
        processing: 'O levantamento foi aprovado e está a ser transferido.',
        failed: `O levantamento falhou: ${payout.note || ''} O valor voltou ao seu saldo.`,
        rejected: `O levantamento foi recusado: ${payout.note || ''} O valor voltou ao seu saldo.`,
    }[payout.status];
    if (!text) return;
    await Promise.all(userIds.filter(Boolean).map((id) => notify(id, { type: 'info', title: `Levantamento ${payout.reference}`, body: text, link: payout.ownerType === 'store' ? '/seller/wallet' : '/logistics' })));
    const key = { paid: 'payout_paid', failed: 'payout_failed', rejected: 'payout_rejected' }[payout.status];
    if (key) {
        const { available } = await ledger.balances(payout.ownerType, payout.ownerId);
        alerts.sms(userIds, key, { reference: payout.reference, amount: payout.amount, destination: `${{ mpesa: 'M-Pesa', emola: 'e-Mola', mkesh: 'mKesh', bank: 'Banco' }[payout.method] || ''} ${payout.destination}`, available });
    }
}

// POST /finance/payouts { owner, amount }
exports.requestPayout = async (req, res) => {
    const owner = await resolveOwner(req);
    if (!owner) return fail(res, 404, 'Sem loja ou transportadora associada a esta conta.');
    if (!owner.verified) return fail(res, 403, owner.type === 'store' ? 'A sua loja tem de ser verificada (BI/NUIT) antes do primeiro levantamento. Contacte o apoio.' : 'A transportadora tem de estar activa para levantar.');
    if (!(await contractOk(req, res, owner))) return;
    const settings = await getSettings();
    const amount = round2(req.body.amount);
    const fee = round2(settings.payoutFee);
    if (!(amount > 0)) return fail(res, 400, 'Indique o valor.');
    if (amount < Number(settings.payoutMin)) return fail(res, 400, `O levantamento mínimo é ${Number(settings.payoutMin).toLocaleString('pt-PT')} MT.`);
    const account = await PayoutAccount.findOne({ where: { ownerType: owner.type, ownerId: owner.id, isDefault: true, removedAt: null } });
    if (!account) return fail(res, 400, 'Adicione primeiro uma conta de recebimento.');
    if (payments.mode() !== 'simulated' && new Date(account.activeFrom) > new Date()) return fail(res, 409, `A conta de recebimento fica activa a ${new Date(account.activeFrom).toLocaleString('pt-PT')} (protecção contra fraude).`);
    const pendingCount = await Payout.count({ where: { ownerType: owner.type, ownerId: owner.id, status: ['requested', 'approved', 'processing'] } });
    if (pendingCount) return fail(res, 409, 'Já tem um levantamento em curso. Aguarde que termine.');

    let payout;
    try {
        payout = await sequelize.transaction(async (t) => {
            // Bloqueio por conta: evita dois levantamentos em simultâneo a gastar o mesmo saldo
            await (owner.type === 'store' ? Store : Carrier).findByPk(owner.id, { transaction: t, lock: t.LOCK.UPDATE });
            const { available } = await ledger.balances(owner.type, owner.id, { transaction: t });
            if (amount + fee > available) { const e = new Error(`Saldo disponível insuficiente (${available.toLocaleString('pt-PT')} MT${fee ? `, taxa ${fee} MT` : ''}).`); e.status = 400; throw e; }
            const p = await Payout.create({
                ownerType: owner.type, ownerId: owner.id, amount, method: account.method, accountId: account.id,
                destination: accountView(account).destination, holderName: account.holderName,
                reference: payments.newReference('LV'), requestedBy: req.user.id, status: 'requested',
            }, { transaction: t });
            await LedgerEntry.create({ accountType: owner.type, accountId: owner.id, kind: 'payout', amount: -amount, payoutId: p.id, note: `Levantamento ${p.reference}`, createdBy: req.user.id }, { transaction: t });
            if (fee > 0) {
                await LedgerEntry.create({ accountType: owner.type, accountId: owner.id, kind: 'payout_fee', amount: -fee, payoutId: p.id, note: `Taxa de levantamento ${p.reference}`, createdBy: req.user.id }, { transaction: t });
                await LedgerEntry.create({ accountType: 'platform', accountId: 0, kind: 'payout_fee', amount: fee, payoutId: p.id, note: `Taxa de levantamento ${p.reference}` }, { transaction: t });
            }
            return p;
        });
    } catch (e) {
        return fail(res, e.status || 500, e.status ? e.message : 'Erro ao pedir o levantamento.');
    }
    await audit(req, 'payout.request', owner.type, owner.id, { payoutId: payout.id, amount });
    alerts.toAccount(owner.type, owner.id, 'payout_requested', { reference: payout.reference, amount, destination: `${{ mpesa: 'M-Pesa', emola: 'e-Mola', mkesh: 'mKesh', bank: 'Banco' }[payout.method] || ''} ${payout.destination}` });

    // Aprovação automática até ao limite definido pelo admin (só carteiras móveis)
    const autoMax = Number(settings.payoutAutoApproveMax) || 0;
    if (autoMax > 0 && amount <= autoMax && payout.method !== 'bank') {
        payout.status = 'approved';
        payout.reviewedAt = new Date();
        await payout.save();
        await execute(payout, null);
    } else {
        await payments.notifyAdmins(`Pedido de levantamento ${payout.reference}`, `${owner.name}: ${amount.toLocaleString('pt-PT')} MT para ${payout.destination}.`);
    }
    res.status(201).json(payoutView(payout));
};

// ---------- Pagamento na entrega: prestação de contas da transportadora ----------

// GET /finance/cod — dinheiro recebido na entrega ainda por depositar
exports.codSummary = async (req, res) => {
    if (req.user.role !== 'carrier' || !req.user.carrierId) return fail(res, 403, 'Só para gestores de transportadora.');
    const carrierId = req.user.carrierId;
    const settings = await getSettings();
    const orders = await Order.findAll({
        where: { carrierId, paymentMethod: 'cash', status: 'entregue', codRemittanceId: null },
        include: [{ model: User, as: 'courier', attributes: ['id', 'name'] }],
        order: [['deliveredAt', 'ASC']],
    });
    const rows = orders.map((o) => ({ id: o.id, deliveredAt: o.deliveredAt, total: Number(o.total), shippingFee: Number(o.shippingFee), toDeposit: round2(Number(o.total) - Number(o.shippingFee)), courier: o.courier?.name || '—' }));
    const byCourier = {};
    for (const r of rows) {
        byCourier[r.courier] ||= { courier: r.courier, orders: 0, cash: 0 };
        byCourier[r.courier].orders += 1;
        byCourier[r.courier].cash = round2(byCourier[r.courier].cash + r.total);
    }
    const remittances = await CodRemittance.findAll({ where: { carrierId }, order: [['createdAt', 'DESC']], limit: 20 });
    res.json({
        outstanding: await ledger.codOutstanding(carrierId),
        limit: Number(settings.codLimit) || 0,
        toDeposit: round2(rows.reduce((a, r) => a + r.toDeposit, 0)),
        bank: { name: settings.bankName, holder: settings.bankAccountHolder, nib: settings.bankNib },
        orders: rows,
        byCourier: Object.values(byCourier),
        remittances: remittances.map((r) => ({ id: r.id, amount: Number(r.amount), method: r.method, reference: r.reference, status: r.status, orders: r.orderIds.length, note: r.note, createdAt: r.createdAt })),
    });
};

// POST /finance/cod/remittances { orderIds, method, reference }
exports.submitRemittance = async (req, res) => {
    if (req.user.role !== 'carrier' || !req.user.carrierId) return fail(res, 403, 'Só para gestores de transportadora.');
    const ids = [...new Set((req.body.orderIds || []).map(Number).filter(Boolean))];
    const method = String(req.body.method || '');
    const reference = String(req.body.reference || '').trim();
    if (!ids.length) return fail(res, 400, 'Escolha os pedidos a depositar.');
    if (!['mpesa', 'emola', 'mkesh', 'bank', 'cash'].includes(method)) return fail(res, 400, 'Indique como depositou.');
    if (reference.length < 3) return fail(res, 400, 'Indique a referência da transferência ou do talão.');
    try {
        const remittance = await sequelize.transaction(async (t) => {
            const orders = await Order.findAll({ where: { id: ids, carrierId: req.user.carrierId, paymentMethod: 'cash', status: 'entregue', codRemittanceId: null }, transaction: t, lock: t.LOCK.UPDATE });
            if (orders.length !== ids.length) { const e = new Error('Alguns pedidos já foram depositados ou não pertencem a esta transportadora.'); e.status = 409; throw e; }
            const amount = round2(orders.reduce((a, o) => a + Number(o.total) - Number(o.shippingFee), 0));
            const r = await CodRemittance.create({ carrierId: req.user.carrierId, amount, method, reference: reference.slice(0, 80), orderIds: ids, submittedBy: req.user.id }, { transaction: t });
            await Order.update({ codRemittanceId: r.id }, { where: { id: ids }, transaction: t });
            return r;
        });
        await payments.notifyAdmins('Depósito de pagamentos na entrega', `${remittance.amount.toLocaleString('pt-PT')} MT · ${ids.length} pedido(s) · ref. ${reference}`);
        await audit(req, 'cod.submit', 'carrier', req.user.carrierId, { remittanceId: remittance.id, amount: Number(remittance.amount) });
        res.status(201).json({ id: remittance.id, amount: Number(remittance.amount), status: remittance.status });
    } catch (e) {
        fail(res, e.status || 500, e.status ? e.message : 'Erro ao registar o depósito.');
    }
};

// ---------- Admin ----------

// GET /admin/finance/summary
exports.adminSummary = async (req, res) => {
    const sum = async (where) => round2(await LedgerEntry.sum('amount', { where }) || 0);
    const [commission, coupons, payoutFees, earlyFees, sellersBalance, carriersBalance, escrow, pendingPayouts, pendingRemittances, awaitingTransfers] = await Promise.all([
        sum({ accountType: 'platform', kind: ['commission', 'refund_commission'] }),
        sum({ accountType: 'platform', kind: ['coupon', 'refund_coupon'] }),
        sum({ accountType: 'platform', kind: ['payout_fee', 'payout_fee_back'] }),
        sum({ accountType: 'platform', kind: 'early_release_fee' }),
        sum({ accountType: 'store' }),
        sum({ accountType: 'carrier' }),
        // Dinheiro de clientes recebido para pedidos ainda não entregues
        Order.sum('total', { where: { paymentStatus: 'pago', paymentMethod: { [Op.ne]: 'cash' }, status: { [Op.notIn]: ['entregue', 'cancelado'] } } }),
        Payout.findAll({ attributes: ['status', [fn('COUNT', col('id')), 'n'], [fn('SUM', col('amount')), 'v']], where: { status: ['requested', 'approved', 'processing'] }, group: ['status'], raw: true }),
        CodRemittance.count({ where: { status: 'submitted' } }),
        Payment.count({ where: { status: 'awaiting_transfer' } }),
    ]);
    const codOwed = round2(-(await LedgerEntry.sum('amount', { where: { accountType: 'carrier', kind: ['cod_collected', 'cod_remittance'] } }) || 0));
    res.json({
        mode: payments.mode(),
        revenue: { commission, coupons, payoutFees, earlyFees, net: round2(commission + coupons + payoutFees + earlyFees) },
        owed: { sellers: sellersBalance, carriers: carriersBalance },
        escrow: round2(escrow || 0),
        codOwedByCarriers: Math.max(0, codOwed),
        queues: {
            earlyReleases: await ReleaseRequest.count({ where: { status: 'requested' } }),
            payouts: pendingPayouts.map((r) => ({ status: r.status, count: Number(r.n), amount: round2(r.v) })),
            remittances: pendingRemittances,
            transfers: awaitingTransfers,
        },
    });
};

// GET /admin/finance/payouts?status=
exports.adminPayouts = async (req, res) => {
    const where = req.query.status ? { status: req.query.status } : {};
    const rows = await Payout.findAll({ where, order: [['createdAt', 'DESC']], limit: 100 });
    const storeIds = rows.filter((r) => r.ownerType === 'store').map((r) => r.ownerId);
    const carrierIds = rows.filter((r) => r.ownerType === 'carrier').map((r) => r.ownerId);
    const [stores, carriers] = await Promise.all([Store.findAll({ where: { id: storeIds }, attributes: ['id', 'name', 'verified'] }), Carrier.findAll({ where: { id: carrierIds }, attributes: ['id', 'name'] })]);
    const name = (r) => (r.ownerType === 'store' ? stores : carriers).find((x) => x.id === r.ownerId)?.name;
    res.json(rows.map((r) => ({ ...payoutView(r), ownerType: r.ownerType, ownerId: r.ownerId, ownerName: name(r), holderName: r.holderName, providerRef: r.providerRef })));
};

async function loadPayout(req, res, statuses) {
    const p = await Payout.findByPk(req.params.id);
    if (!p) { fail(res, 404, 'Levantamento não encontrado.'); return null; }
    if (!statuses.includes(p.status)) { fail(res, 409, `Levantamento já está "${p.status}".`); return null; }
    return p;
}

// POST /admin/finance/payouts/:id/approve
exports.adminApprovePayout = async (req, res) => {
    const p = await loadPayout(req, res, ['requested']);
    if (!p) return;
    p.status = 'approved';
    p.reviewedBy = req.user.id;
    p.reviewedAt = new Date();
    await p.save();
    await audit(req, 'payout.approve', 'payout', p.id, { amount: Number(p.amount) });
    res.json(payoutView(await execute(p, req)));
};

// POST /admin/finance/payouts/:id/reject { note }
exports.adminRejectPayout = async (req, res) => {
    const p = await loadPayout(req, res, ['requested', 'approved', 'processing']);
    if (!p) return;
    p.status = 'rejected';
    p.note = String(req.body.note || 'Recusado pela DUBANING').slice(0, 255);
    p.reviewedBy = req.user.id;
    p.reviewedAt = new Date();
    await reverse(p, req, `Recusado: ${p.note}`);
    await p.save();
    await notifyOwner(p);
    await audit(req, 'payout.reject', 'payout', p.id, { note: p.note });
    res.json(payoutView(p));
};

// POST /admin/finance/payouts/:id/mark-paid { providerRef } — transferências bancárias feitas à mão
exports.adminMarkPaid = async (req, res) => {
    const p = await loadPayout(req, res, ['approved', 'processing']);
    if (!p) return;
    const ref = String(req.body.providerRef || '').trim();
    if (ref.length < 3) return fail(res, 400, 'Indique a referência da transferência.');
    p.status = 'paid';
    p.paidAt = new Date();
    p.providerRef = ref.slice(0, 80);
    p.receiptCode ||= crypto.randomBytes(9).toString('base64url');
    await p.save();
    await notifyOwner(p);
    await audit(req, 'payout.mark_paid', 'payout', p.id, { providerRef: ref });
    res.json(payoutView(p));
};

// POST /admin/finance/payouts/:id/mark-failed { note }
exports.adminMarkFailed = async (req, res) => {
    const p = await loadPayout(req, res, ['approved', 'processing']);
    if (!p) return;
    p.status = 'failed';
    p.note = String(req.body.note || 'Transferência falhou').slice(0, 255);
    await reverse(p, req, `Falhou: ${p.note}`);
    await p.save();
    await notifyOwner(p);
    await audit(req, 'payout.mark_failed', 'payout', p.id, { note: p.note });
    res.json(payoutView(p));
};

// GET /admin/finance/remittances?status=
exports.adminRemittances = async (req, res) => {
    const where = req.query.status ? { status: req.query.status } : {};
    const rows = await CodRemittance.findAll({ where, include: [{ model: Carrier, as: 'carrier', attributes: ['id', 'name'] }], order: [['createdAt', 'DESC']], limit: 100 });
    res.json(rows.map((r) => ({ id: r.id, carrier: r.carrier?.name, carrierId: r.carrierId, amount: Number(r.amount), method: r.method, reference: r.reference, orderIds: r.orderIds, status: r.status, note: r.note, createdAt: r.createdAt })));
};

// POST /admin/finance/remittances/:id/confirm — o dinheiro entrou na conta DUBANING
exports.adminConfirmRemittance = async (req, res) => {
    const r = await CodRemittance.findByPk(req.params.id);
    if (!r || r.status !== 'submitted') return fail(res, 409, 'Depósito não está à espera de confirmação.');
    await sequelize.transaction(async (t) => {
        const orders = await Order.findAll({ where: { id: r.orderIds, codRemittanceId: r.id }, transaction: t });
        for (const o of orders) {
            // A transportadora deposita o total menos os seus portes: fecha a dívida do pedido
            await ledger.post({ accountType: 'carrier', accountId: r.carrierId, kind: 'cod_remittance', amount: Number(o.total), orderId: o.id, remittanceId: r.id, note: `Depósito ${r.reference}`, createdBy: req.user.id }, t);
            if (Number(o.shippingFee) > 0) await ledger.post({ accountType: 'carrier', accountId: r.carrierId, kind: 'fee_retained', amount: -Number(o.shippingFee), orderId: o.id, remittanceId: r.id, note: `Portes retidos no depósito #${o.id}`, createdBy: req.user.id }, t);
        }
        await ledger.releaseCod(orders.map((o) => o.id), { transaction: t });
        r.status = 'confirmed';
        r.reviewedBy = req.user.id;
        r.reviewedAt = new Date();
        await r.save({ transaction: t });
    });
    await audit(req, 'cod.confirm', 'cod_remittance', r.id, { amount: Number(r.amount) });
    alerts.toAccount('carrier', r.carrierId, 'remittance_confirmed', { reference: r.reference, amount: r.amount });
    res.json({ ok: true });
};

// POST /admin/finance/remittances/:id/reject { note }
exports.adminRejectRemittance = async (req, res) => {
    const r = await CodRemittance.findByPk(req.params.id);
    if (!r || r.status !== 'submitted') return fail(res, 409, 'Depósito não está à espera de confirmação.');
    await sequelize.transaction(async (t) => {
        await Order.update({ codRemittanceId: null }, { where: { codRemittanceId: r.id }, transaction: t });
        r.status = 'rejected';
        r.note = String(req.body.note || 'Depósito não encontrado').slice(0, 255);
        r.reviewedBy = req.user.id;
        r.reviewedAt = new Date();
        await r.save({ transaction: t });
    });
    const managers = await User.findAll({ where: { role: 'carrier', carrierId: r.carrierId }, attributes: ['id'] });
    await Promise.all(managers.map((m) => notify(m.id, { type: 'info', title: 'Depósito recusado', body: r.note, link: '/logistics' })));
    await audit(req, 'cod.reject', 'cod_remittance', r.id, { note: r.note });
    res.json({ ok: true });
};

// POST /admin/finance/adjust { accountType, accountId, amount, note } — correcção manual
exports.adminAdjust = async (req, res) => {
    const { accountType, accountId } = req.body;
    const amount = round2(req.body.amount);
    const note = String(req.body.note || '').trim();
    if (!['store', 'carrier', 'platform'].includes(accountType) || !amount || note.length < 5) return fail(res, 400, 'Indique a conta, o valor e o motivo (mín. 5 caracteres).');
    const e = await LedgerEntry.create({ accountType, accountId: Number(accountId) || 0, kind: 'adjustment', amount, note: note.slice(0, 255), createdBy: req.user.id });
    await audit(req, 'ledger.adjust', accountType, Number(accountId) || 0, { amount, note });
    if (accountType !== 'platform') alerts.toAccount(accountType, Number(accountId), 'adjustment', { amount, note: note.slice(0, 60) });
    res.status(201).json(entryView(e));
};

// GET /admin/finance/ledger?accountType=&accountId=
exports.adminLedger = async (req, res) => {
    const where = {};
    if (req.query.accountType) where.accountType = req.query.accountType;
    if (req.query.accountId) where.accountId = Number(req.query.accountId);
    const rows = await LedgerEntry.findAll({ where, order: [['createdAt', 'DESC'], ['id', 'DESC']], limit: 200 });
    res.json(rows.map((e) => ({ ...entryView(e), accountType: e.accountType, accountId: e.accountId })));
};

// ---------- Admin: antecipações e política de retenção ----------

async function ownerNames(rows, typeKey = 'ownerType', idKey = 'ownerId') {
    const storeIds = rows.filter((r) => r[typeKey] === 'store').map((r) => r[idKey]);
    const carrierIds = rows.filter((r) => r[typeKey] === 'carrier').map((r) => r[idKey]);
    const [stores, carriers] = await Promise.all([Store.findAll({ where: { id: storeIds }, attributes: ['id', 'name'] }), Carrier.findAll({ where: { id: carrierIds }, attributes: ['id', 'name'] })]);
    return (r) => (r[typeKey] === 'store' ? stores : carriers).find((x) => x.id === r[idKey])?.name;
}

// GET /admin/finance/releases?status=
exports.adminReleases = async (req, res) => {
    const where = req.query.status ? { status: req.query.status } : {};
    const rows = await ReleaseRequest.findAll({ where, order: [['createdAt', 'DESC']], limit: 100 });
    const name = await ownerNames(rows);
    res.json(rows.map((r) => ({ ...early.view(r), ownerName: name(r) })));
};

// POST /admin/finance/releases/:id/approve
exports.adminApproveRelease = async (req, res) => {
    let r;
    try {
        r = await early.approve(req.params.id, { actorId: req.user.id });
    } catch (e) {
        return fail(res, e.status || 500, e.status ? e.message : 'Erro ao aprovar.');
    }
    await audit(req, 'early_release.approve', 'release_request', r.id, { amount: r.amount, fee: r.fee, status: r.status });
    if (r.status === 'approved') {
        await tellOwner(r, `Antecipação ${r.reference} aprovada`, `${mt(r.amount - r.fee)} já estão disponíveis para levantar (taxa ${mt(r.fee)}).`);
        alerts.toAccount(r.ownerType, r.ownerId, 'early_release_approved', { reference: r.reference, net: r.amount - r.fee, fee: r.fee });
    } else await tellOwner(r, `Antecipação ${r.reference} sem efeito`, r.note);
    res.json(early.view(r));
};

// POST /admin/finance/releases/:id/reject { note }
exports.adminRejectRelease = async (req, res) => {
    const r = await ReleaseRequest.findByPk(req.params.id);
    if (!r || r.status !== 'requested') return fail(res, 409, 'O pedido já não está em análise.');
    const note = String(req.body.note || 'Recusado pela DUBANING').slice(0, 255);
    await r.update({ status: 'rejected', note, reviewedBy: req.user.id, reviewedAt: new Date() });
    await audit(req, 'early_release.reject', 'release_request', r.id, { note });
    await tellOwner(r, `Antecipação ${r.reference} recusada`, `${note} O saldo continua a libertar na data prevista.`);
    alerts.toAccount(r.ownerType, r.ownerId, 'early_release_rejected', { reference: r.reference });
    res.json(early.view(r));
};

// GET /admin/finance/accounts?type=store|carrier&q= — saldos e retenção de cada conta
exports.adminAccounts = async (req, res) => {
    const type = req.query.type === 'carrier' ? 'carrier' : 'store';
    const Model = type === 'store' ? Store : Carrier;
    const where = req.query.q ? { name: { [Op.like]: `%${String(req.query.q).slice(0, 60)}%` } } : {};
    const rows = await Model.findAll({ where, attributes: ['id', 'name', 'payoutDaysOverride', ...(type === 'store' ? ['verified'] : ['status'])], order: [['name', 'ASC']], limit: 200 });
    const now = LedgerEntry.sequelize.escape(new Date());
    const sums = await LedgerEntry.findAll({
        attributes: ['accountId',
            [fn('SUM', col('amount')), 'balance'],
            [fn('SUM', LedgerEntry.sequelize.literal(`CASE WHEN hold_reason IS NULL AND (available_at IS NULL OR available_at <= ${now}) THEN amount ELSE 0 END`)), 'available'],
            [fn('SUM', LedgerEntry.sequelize.literal(`CASE WHEN hold_reason IS NULL AND available_at > ${now} THEN amount ELSE 0 END`)), 'releasing'],
            [fn('SUM', LedgerEntry.sequelize.literal(`CASE WHEN hold_reason IS NOT NULL THEN amount ELSE 0 END`)), 'held']],
        where: { accountType: type, accountId: rows.map((r) => r.id) }, group: ['accountId'], raw: true,
    });
    const by = Object.fromEntries(sums.map((x) => [x.accountId, x]));
    const pending = await ReleaseRequest.findAll({ where: { ownerType: type, status: 'requested' }, attributes: ['ownerId'], raw: true });
    const pendingSet = new Set(pending.map((p) => p.ownerId));
    const settings = await getSettings();
    res.json({
        defaultDays: Number(settings.payoutDays) || 0,
        accounts: rows.map((r) => ({
            id: r.id, name: r.name, type, verified: type === 'store' ? !!r.verified : r.status === 'active',
            payoutDaysOverride: r.payoutDaysOverride, effectiveDays: r.payoutDaysOverride ?? (Number(settings.payoutDays) || 0),
            balance: round2(by[r.id]?.balance), available: round2(by[r.id]?.available), releasing: round2(by[r.id]?.releasing), held: round2(by[r.id]?.held),
            pendingRelease: pendingSet.has(r.id),
        })),
    });
};

// PUT /admin/finance/accounts/:type/:id/policy { payoutDaysOverride: number|null, applyToPending }
exports.adminSetHoldPolicy = async (req, res) => {
    const type = req.params.type === 'carrier' ? 'carrier' : 'store';
    const row = await (type === 'store' ? Store : Carrier).findByPk(req.params.id);
    if (!row) return fail(res, 404, 'Conta não encontrada.');
    const raw = req.body.payoutDaysOverride;
    const value = raw === null || raw === '' || raw === undefined ? null : parseInt(raw, 10);
    if (value !== null && !(value >= 0 && value <= 60)) return fail(res, 400, 'A retenção tem de estar entre 0 e 60 dias (vazio = regra geral).');
    const before = row.payoutDaysOverride;
    await row.update({ payoutDaysOverride: value });
    let rescheduled = 0;
    if (req.body.applyToPending) rescheduled = await early.reschedule(type, row.id, await ledger.holdDays(type, row.id));
    await audit(req, 'hold_policy.set', type, row.id, { before, after: value, rescheduled });
    const days = await ledger.holdDays(type, row.id);
    for (const uid of await ownerUserIds(type, row.id)) {
        await notify(uid, { type: 'info', title: 'Prazo de libertação do saldo actualizado', body: `As suas vendas ficam disponíveis ${days === 0 ? 'logo após a entrega' : `${days} dia(s) após a entrega`}.${rescheduled ? ' Aplicado também ao saldo a libertar.' : ''}`, link: walletLink(type) });
    }
    res.json({ id: row.id, payoutDaysOverride: value, effectiveDays: days, rescheduled });
};

// POST /admin/finance/accounts/:type/:id/release-now { note }
exports.adminReleaseNow = async (req, res) => {
    const type = req.params.type === 'carrier' ? 'carrier' : 'store';
    const row = await (type === 'store' ? Store : Carrier).findByPk(req.params.id);
    if (!row) return fail(res, 404, 'Conta não encontrada.');
    const r = await early.releaseNow(type, row.id);
    await audit(req, 'hold.release_now', type, row.id, { ...r, note: String(req.body.note || '').slice(0, 200) });
    if (r.amount > 0) {
        for (const uid of await ownerUserIds(type, row.id)) await notify(uid, { type: 'info', title: 'Saldo libertado', body: `A DUBANING libertou ${mt(r.amount)} do seu saldo. Já pode levantar.`, link: walletLink(type) });
        alerts.toAccount(type, row.id, 'balance_released', { amount: r.amount });
    }
    res.json(r);
};

// ---------- Documentos financeiros: comprovativos, extractos e faturas de comissões ----------

async function ownerRecord(type, id) {
    if (type === 'store') {
        const s = await Store.findByPk(id);
        return s && { type, id: s.id, name: s.name, legalName: s.legalName || null, nuit: s.nuit || null };
    }
    const c = await Carrier.findByPk(id);
    return c && { type, id: c.id, name: c.name, legalName: null, nuit: c.nuit || null };
}
const companyOf = (s) => ({ name: s.companyLegalName || 'DUBANING', nuit: s.companyNuit || null, address: s.address });
const pdfOut = (res, buf, name) => { res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `inline; filename="${name}"`); res.send(buf); };

/** O utilizador pode ver os documentos desta conta? */
async function canSeeAccount(req, type, id) {
    if (req.user.role === 'admin') return true;
    if (type === 'store') return (await Store.count({ where: { id, ownerId: req.user.id } })) > 0;
    return req.user.role === 'carrier' && Number(req.user.carrierId) === Number(id);
}

// GET /finance/payouts/:id/receipt — comprovativo de levantamento (PDF)
exports.payoutReceipt = async (req, res) => {
    const p = await Payout.findByPk(req.params.id);
    if (!p || !(await canSeeAccount(req, p.ownerType, p.ownerId))) return fail(res, 404, 'Levantamento não encontrado.');
    if (p.status !== 'paid') return fail(res, 409, 'O comprovativo fica disponível quando o levantamento estiver pago.');
    if (!p.receiptCode) { p.receiptCode = crypto.randomBytes(9).toString('base64url'); await p.save(); }
    const feeRow = await LedgerEntry.findAll({ where: { payoutId: p.id, accountType: p.ownerType, kind: ['payout_fee', 'payout_fee_back'] }, raw: true });
    const fee = round2(-feeRow.reduce((a, r) => a + Number(r.amount), 0));
    const settings = await getSettings();
    const buf = await pdfs.payoutReceipt({ payout: p, fee, owner: await ownerRecord(p.ownerType, p.ownerId), company: companyOf(settings), baseUrl: publicBase(req), simulated: payments.mode() === 'simulated' });
    pdfOut(res, buf, `comprovativo-${p.reference}.pdf`);
};

// GET /finance/statement?owner=&month=YYYY-MM — extracto mensal (PDF)
exports.statement = async (req, res) => {
    let type, id;
    if (req.user.role === 'admin' && req.query.accountType) { type = req.query.accountType === 'carrier' ? 'carrier' : 'store'; id = Number(req.query.accountId); } else {
        const owner = await resolveOwner(req);
        if (!owner) return fail(res, 404, 'Sem loja ou transportadora associada a esta conta.');
        type = owner.type; id = owner.id;
    }
    const period = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(req.query.month || '')) ? String(req.query.month) : commissionInvoices.previousPeriod();
    const { from, to } = commissionInvoices.bounds(period);
    if (from > new Date()) return fail(res, 400, 'Mês no futuro.');
    const owner = await ownerRecord(type, id);
    if (!owner) return fail(res, 404, 'Conta não encontrada.');
    const opening = round2(await LedgerEntry.sum('amount', { where: { accountType: type, accountId: id, createdAt: { [Op.lt]: from } } }) || 0);
    const rows = await LedgerEntry.findAll({ where: { accountType: type, accountId: id, createdAt: { [Op.gte]: from, [Op.lt]: to } }, order: [['createdAt', 'ASC'], ['id', 'ASC']], raw: true });
    let bal = opening;
    const entries = rows.map((e) => { bal = round2(bal + Number(e.amount)); return { ...e, amount: Number(e.amount), balance: bal }; });
    const byKind = {};
    for (const e of entries) byKind[e.kind] = round2((byKind[e.kind] || 0) + e.amount);
    const totals = {
        in: round2(entries.filter((e) => e.amount > 0).reduce((a, e) => a + e.amount, 0)),
        out: round2(entries.filter((e) => e.amount < 0).reduce((a, e) => a + e.amount, 0)),
        byKind: Object.entries(byKind),
    };
    const settings = await getSettings();
    const label = commissionInvoices.periodLabel(period).replace(/^./, (c) => c.toUpperCase());
    const buf = await pdfs.statement({ owner, company: companyOf(settings), period, label, opening, closing: bal, entries, totals, generatedAt: new Date() });
    pdfOut(res, buf, `extracto-${type}-${id}-${period}.pdf`);
};

// GET /finance/documents?owner= — faturas de comissões, meses com extracto e contrato assinado
exports.documents = async (req, res) => {
    const owner = await resolveOwner(req);
    if (!owner) return fail(res, 404, 'Sem loja ou transportadora associada a esta conta.');
    const [invoices, first, contract] = await Promise.all([
        FiscalDocument.findAll({ where: { issuerType: 'platform', accountType: owner.type, accountId: owner.id }, order: [['issuedAt', 'DESC']], limit: 36 }),
        LedgerEntry.min('createdAt', { where: { accountType: owner.type, accountId: owner.id } }),
        require('../database/models').LegalAcceptance.findOne({ where: { userId: req.user.id, slug: owner.type === 'store' ? 'seller_agreement' : 'carrier_agreement' }, order: [['acceptedAt', 'DESC'], ['id', 'DESC']] }),
    ]);
    const months = [];
    if (first) {
        const d = new Date(new Date(first).getTime() + 2 * 3600000);
        let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
        const nowL = new Date(Date.now() + 2 * 3600000);
        const end = nowL.getUTCFullYear() * 12 + nowL.getUTCMonth() + 1;
        while (y * 12 + m <= end && months.length < 36) { months.unshift(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } }
    }
    res.json({
        invoices: invoices.map((d) => ({ id: d.id, fullNumber: d.fullNumber, period: d.periodKey, periodLabel: d.periodKey ? commissionInvoices.periodLabel(d.periodKey) : null, total: d.total, taxTotal: d.taxTotal, issuedAt: d.issuedAt, verifyCode: d.verifyCode })),
        months: months.map((p) => ({ period: p, label: commissionInvoices.periodLabel(p) })),
        contract: contract && { id: contract.id, version: contract.version, acceptedAt: contract.acceptedAt, signerName: contract.signerName, verifyCode: contract.verifyCode },
        contractOk: await legal.hasAccepted(req.user.id, owner.type === 'store' ? 'seller_agreement' : 'carrier_agreement'),
    });
};

// POST /admin/finance/invoices/run { period } — emitir as faturas de comissões de um mês
exports.adminRunInvoices = async (req, res) => {
    const period = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(req.body.period || '')) ? String(req.body.period) : commissionInvoices.previousPeriod();
    if (commissionInvoices.bounds(period).to > new Date()) return fail(res, 400, 'Só pode faturar meses já terminados.');
    const r = await commissionInvoices.runPeriod(period);
    await audit(req, 'finance.invoices_run', 'platform', 0, r);
    res.json(r);
};
