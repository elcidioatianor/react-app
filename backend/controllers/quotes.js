/**
 * Pedidos de cotação (RFQ) e cotações formais.
 *  comprador: pede → recebe cotação (documento QT) → aceita (checkout ao preço cotado) | pede revisão | cancela
 *  loja: responde com linhas/preços/portes/validade (nova versão a cada revisão) | recusa
 */
const crypto = require('crypto');
const { Op } = require('sequelize');
const { QuoteRequest, Quotation, Product, Store, User, sequelize } = require('../database/models');
const { notify } = require('../services/orderEvents');
const { getSettings } = require('../services/settings');
const { round2 } = require('../services/earnings');
const invoicing = require('../services/invoicing');
const { sendSMS } = require('../services/notifier');

const OPEN = ['open', 'quoted', 'revision'];
const STATUS_LABEL = { open: 'Aguarda resposta', quoted: 'Cotação recebida', revision: 'Revisão pedida', accepted: 'Aceite', declined: 'Recusado pela loja', cancelled: 'Cancelado', expired: 'Expirado' };
const fail = (res, code, message) => res.status(code).json({ message });
const today = () => new Date().toISOString().slice(0, 10);
const newRef = () => `RFQ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
const pushEvent = (r, type, by, note) => { r.events = [...(r.events || []), { type, at: new Date(), by, note: note || null }]; };
const clean = (v, n) => String(v ?? '').trim().slice(0, n) || null;

async function sms(userId, text) {
    const u = await User.findByPk(userId, { attributes: ['phone', 'phoneVerifiedAt'] });
    if (u?.phone && u.phoneVerifiedAt) sendSMS(u.phone, `DUBANING: ${text}`).catch(() => {});
}

function view(r, { as } = {}) {
    const j = r.toJSON();
    const quotations = (r.quotations || []).sort((a, b) => b.version - a.version).map((q) => ({
        id: q.id, version: q.version, lines: q.lines, shippingFee: q.shippingFee, subtotal: q.subtotal, discount: q.discount, total: q.total,
        validUntil: q.validUntil, deliveryDays: q.deliveryDays, paymentTerms: q.paymentTerms, notes: q.notes, status: q.status,
        expired: q.status === 'sent' && q.validUntil < today(), documentId: q.documentId, createdAt: q.createdAt,
    }));
    return {
        id: j.id, reference: j.reference, status: j.status, statusLabel: STATUS_LABEL[j.status], items: j.items,
        deliveryProvince: j.deliveryProvince, deliveryCity: j.deliveryCity, neededBy: j.neededBy, message: j.message,
        billing: j.billing, declineReason: j.declineReason, orderId: j.orderId, events: j.events, createdAt: j.createdAt, updatedAt: j.updatedAt,
        store: r.store ? { id: r.store.id, name: r.store.name, logoUrl: r.store.logoUrl, city: r.store.city } : undefined,
        buyer: as === 'seller' && r.buyer ? { id: r.buyer.id, name: r.buyer.name } : undefined,
        quotations, current: quotations.find((q) => q.status === 'sent') || null,
    };
}

const INCLUDE = [
    { model: Store, as: 'store', attributes: ['id', 'name', 'logoUrl', 'city', 'ownerId'] },
    { model: User, as: 'buyer', attributes: ['id', 'name'] },
    { model: Quotation, as: 'quotations' },
];

/** Carrega o pedido e confirma o papel de quem pede (buyer|seller). */
async function load(req, res, role) {
    const r = await QuoteRequest.findByPk(req.params.id, { include: INCLUDE });
    const isBuyer = r && r.buyerId === req.user.id;
    const isSeller = r && r.store?.ownerId === req.user.id;
    if (!r || (role === 'buyer' && !isBuyer) || (role === 'seller' && !isSeller) || (!role && !isBuyer && !isSeller && req.user.role !== 'admin')) {
        fail(res, 404, 'Pedido de cotação não encontrado.');
        return null;
    }
    r.viewerRole = isSeller ? 'seller' : 'buyer';
    return r;
}

exports.create = async (req, res) => {
    const settings = await getSettings();
    if (settings.quotesEnabled === false) return fail(res, 403, 'Os pedidos de cotação estão desactivados.');
    if (settings.requirePhoneVerification && !req.user.phoneVerifiedAt) return res.status(403).json({ code: 'PHONE_UNVERIFIED', message: 'Confirme o seu número de telemóvel antes de pedir cotações.' });
    const store = await Store.findByPk(req.body.storeId);
    if (!store || !store.isActive) return fail(res, 404, 'Loja não encontrada.');
    if (store.ownerId === req.user.id) return fail(res, 400, 'Não pode pedir cotação à sua própria loja.');
    if (store.acceptsQuotes === false) return fail(res, 400, 'Esta loja não aceita pedidos de cotação.');
    const items = Array.isArray(req.body.items) ? req.body.items.slice(0, 30) : [];
    if (!items.length) return fail(res, 400, 'Indique pelo menos um produto.');
    const ids = [...new Set(items.map((i) => Number(i.productId)))];
    const products = await Product.findAll({ where: { id: ids, storeId: store.id, isActive: true }, attributes: ['id', 'name', 'price', 'discount', 'stock'] });
    if (products.length !== ids.length) return fail(res, 400, 'Há produtos que não pertencem a esta loja ou estão indisponíveis.');
    const byId = Object.fromEntries(products.map((p) => [p.id, p]));
    const lines = items.map((i) => {
        const p = byId[Number(i.productId)];
        return { productId: p.id, name: p.name, quantity: Math.min(100000, Math.max(1, parseInt(i.quantity, 10) || 1)), listPrice: Math.max(0, p.price - (p.discount || 0)), notes: clean(i.notes, 200) };
    });
    const open = await QuoteRequest.count({ where: { buyerId: req.user.id, status: OPEN } });
    if (open >= (Number(settings.quotesMaxOpen) || 10)) return fail(res, 429, 'Tem demasiados pedidos de cotação em aberto. Aguarde as respostas ou cancele algum.');
    const dup = await QuoteRequest.findOne({ where: { buyerId: req.user.id, storeId: store.id, status: 'open', createdAt: { [Op.gte]: new Date(Date.now() - 10 * 60000) } } });
    if (dup) return fail(res, 409, 'Já enviou um pedido a esta loja há poucos minutos. Aguarde a resposta.');
    const neededBy = /^\d{4}-\d{2}-\d{2}$/.test(req.body.neededBy || '') && req.body.neededBy >= today() ? req.body.neededBy : null;
    const r = await QuoteRequest.create({
        reference: newRef(), buyerId: req.user.id, storeId: store.id, items: lines,
        deliveryProvince: clean(req.body.deliveryProvince, 40), deliveryCity: clean(req.body.deliveryCity, 80), neededBy,
        message: clean(req.body.message, 2000), billing: invoicing.sanitizeBilling(req.body.billing) || req.user.billing || null,
        events: [{ type: 'open', at: new Date(), by: req.user.id }],
    });
    await notify(store.ownerId, { type: 'order', title: `Novo pedido de cotação ${r.reference}`, body: `${lines.length} produto(s) · ${lines.reduce((a, l) => a + l.quantity, 0)} unidade(s). Responda dentro de 48 horas.`, link: `/seller/quotes/${r.id}` });
    sms(store.ownerId, `recebeu um pedido de cotação (${r.reference}). Responda no painel da loja.`);
    res.status(201).json({ quote: view(await QuoteRequest.findByPk(r.id, { include: INCLUDE })) });
};

exports.list = async (req, res) => {
    const as = req.query.as === 'seller' ? 'seller' : 'buyer';
    const where = {};
    if (as === 'seller') {
        const store = await Store.findOne({ where: { ownerId: req.user.id }, attributes: ['id'] });
        if (!store) return res.json({ quotes: [], counts: {} });
        where.storeId = store.id;
    } else where.buyerId = req.user.id;
    const counts = Object.fromEntries((await QuoteRequest.findAll({ where, attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'n']], group: ['status'], raw: true })).map((c) => [c.status, Number(c.n)]));
    if (req.query.status === 'open') where.status = OPEN;
    else if (req.query.status) where.status = String(req.query.status).split(',');
    const rows = await QuoteRequest.findAll({ where, include: INCLUDE, order: [['updatedAt', 'DESC']], limit: 100 });
    res.json({ quotes: rows.map((r) => view(r, { as })), counts });
};

exports.get = async (req, res) => {
    const r = await load(req, res);
    if (!r) return;
    res.json({ quote: view(r, { as: r.viewerRole }), role: r.viewerRole });
};

exports.cancel = async (req, res) => {
    const r = await load(req, res, 'buyer');
    if (!r) return;
    if (!OPEN.includes(r.status)) return fail(res, 409, `O pedido está "${STATUS_LABEL[r.status]}".`);
    r.status = 'cancelled';
    pushEvent(r, 'cancelled', req.user.id, clean(req.body.reason, 300));
    await r.save();
    await Quotation.update({ status: 'declined' }, { where: { quoteRequestId: r.id, status: 'sent' } });
    await notify(r.store.ownerId, { type: 'order', title: `Cotação ${r.reference} cancelada`, body: 'O cliente cancelou o pedido de cotação.', link: `/seller/quotes/${r.id}` });
    res.json({ ok: true });
};

exports.revision = async (req, res) => {
    const r = await load(req, res, 'buyer');
    if (!r) return;
    if (!['quoted', 'expired'].includes(r.status) || !r.quotations?.length) return fail(res, 409, 'Só pode pedir revisão de uma cotação recebida.');
    const note = clean(req.body.message, 1000);
    if (!note) return fail(res, 400, 'Explique o que pretende alterar (quantidades, preço, prazo…).');
    r.status = 'revision';
    pushEvent(r, 'revision', req.user.id, note);
    await r.save();
    await notify(r.store.ownerId, { type: 'order', title: `Revisão pedida: ${r.reference}`, body: note.slice(0, 140), link: `/seller/quotes/${r.id}` });
    res.json({ quote: view(await QuoteRequest.findByPk(r.id, { include: INCLUDE })) });
};

/** Loja responde com uma cotação formal (nova versão; a anterior fica substituída). */
exports.respond = async (req, res) => {
    const r = await load(req, res, 'seller');
    if (!r) return;
    if (!['open', 'revision', 'quoted'].includes(r.status)) return fail(res, 409, `O pedido está "${STATUS_LABEL[r.status]}".`);
    const store = await Store.findByPk(r.storeId);
    const input = Array.isArray(req.body.lines) ? req.body.lines.slice(0, 30) : [];
    if (!input.length) return fail(res, 400, 'Indique as linhas da cotação.');
    const ids = [...new Set(input.map((l) => Number(l.productId)))];
    const products = await Product.findAll({ where: { id: ids, storeId: store.id }, attributes: ['id', 'name'] });
    if (products.length !== ids.length) return fail(res, 400, 'Só pode cotar produtos da sua loja.');
    const byId = Object.fromEntries(products.map((p) => [p.id, p]));
    const lines = [];
    for (const l of input) {
        const quantity = parseInt(l.quantity, 10);
        const unitPrice = round2(l.unitPrice);
        const discountPct = round2(l.discountPct || 0);
        if (!(quantity >= 1) || !(unitPrice > 0) || discountPct < 0 || discountPct > 90) return fail(res, 400, 'Quantidades, preços e descontos (0–90%) têm de ser válidos.');
        lines.push({ productId: byId[l.productId].id, name: clean(l.name, 200) || byId[l.productId].name, quantity, unitPrice, discountPct });
    }
    const shippingFee = req.body.shippingFee === null || req.body.shippingFee === '' || req.body.shippingFee === undefined ? null : round2(req.body.shippingFee);
    if (shippingFee != null && shippingFee < 0) return fail(res, 400, 'Portes inválidos.');
    const validDays = Math.min(60, Math.max(1, parseInt(req.body.validDays, 10) || 7));
    const validUntil = new Date(Date.now() + validDays * 86400000).toISOString().slice(0, 10);
    const subtotal = round2(lines.reduce((a, l) => a + l.unitPrice * l.quantity, 0));
    const discount = round2(lines.reduce((a, l) => a + l.unitPrice * l.quantity * l.discountPct / 100, 0));
    const total = round2(subtotal - discount + (shippingFee || 0));

    const q = await sequelize.transaction(async (t) => {
        await QuoteRequest.findByPk(r.id, { transaction: t, lock: t.LOCK.UPDATE });
        await Quotation.update({ status: 'superseded' }, { where: { quoteRequestId: r.id, status: 'sent' }, transaction: t });
        const version = (await Quotation.max('version', { where: { quoteRequestId: r.id }, transaction: t }) || 0) + 1;
        const quotation = await Quotation.create({
            quoteRequestId: r.id, storeId: store.id, version, lines, shippingFee, subtotal, discount, total, validUntil,
            deliveryDays: parseInt(req.body.deliveryDays, 10) || null, paymentTerms: clean(req.body.paymentTerms, 200), notes: clean(req.body.notes, 1000),
        }, { transaction: t });
        const buyer = await User.findByPk(r.buyerId, { attributes: ['id', 'name', 'phone'], transaction: t });
        const doc = await invoicing.issueQuotation({ quotation, request: r, store, buyer }, { transaction: t });
        await quotation.update({ documentId: doc.id }, { transaction: t });
        r.status = 'quoted';
        pushEvent(r, 'quoted', req.user.id, `Versão ${version} · ${total.toLocaleString('pt-PT')} MT`);
        await r.save({ transaction: t });
        return quotation;
    });
    await notify(r.buyerId, { type: 'order', title: `Cotação recebida de ${store.name}`, body: `${r.reference}: ${q.total.toLocaleString('pt-PT')} MT, válida até ${new Date(q.validUntil).toLocaleDateString('pt-PT')}.`, link: `/account/quotes/${r.id}` });
    sms(r.buyerId, `${store.name} respondeu ao seu pedido de cotação ${r.reference}: ${q.total.toLocaleString('pt-PT')} MT.`);
    res.status(201).json({ quote: view(await QuoteRequest.findByPk(r.id, { include: INCLUDE }), { as: 'seller' }) });
};

exports.decline = async (req, res) => {
    const r = await load(req, res, 'seller');
    if (!r) return;
    if (!OPEN.includes(r.status)) return fail(res, 409, `O pedido está "${STATUS_LABEL[r.status]}".`);
    r.status = 'declined';
    r.declineReason = clean(req.body.reason, 300) || 'Sem disponibilidade.';
    pushEvent(r, 'declined', req.user.id, r.declineReason);
    await r.save();
    await Quotation.update({ status: 'declined' }, { where: { quoteRequestId: r.id, status: 'sent' } });
    await notify(r.buyerId, { type: 'order', title: `Pedido de cotação ${r.reference} recusado`, body: r.declineReason, link: `/account/quotes/${r.id}` });
    res.json({ ok: true });
};

/** Dados para o checkout de uma cotação aceite: itens ao preço cotado. */
exports.checkout = async (req, res) => {
    const q = await Quotation.findByPk(req.params.quotationId, { include: [{ model: QuoteRequest, as: 'request' }, { model: Store, as: 'store', attributes: ['id', 'name', 'logoUrl', 'city', 'province'] }] });
    if (!q || q.request.buyerId !== req.user.id) return fail(res, 404, 'Cotação não encontrada.');
    if (q.status !== 'sent' || q.request.status !== 'quoted') return fail(res, 409, 'Esta cotação já não está disponível.');
    if (q.validUntil < today()) return fail(res, 409, 'A cotação expirou. Peça uma revisão à loja.');
    const products = await Product.findAll({ where: { id: q.lines.map((l) => l.productId) }, attributes: ['id', 'name', 'images', 'stock', 'storeId'] });
    const byId = Object.fromEntries(products.map((p) => [p.id, p]));
    res.json({
        quotation: { id: q.id, version: q.version, reference: q.request.reference, requestId: q.request.id, shippingFee: q.shippingFee, total: q.total, validUntil: q.validUntil, billing: q.request.billing },
        store: q.store,
        items: q.lines.map((l) => {
            const p = byId[l.productId];
            return { id: l.productId, name: l.name, quantity: l.quantity, price: round2(l.unitPrice * (1 - (l.discountPct || 0) / 100)), image: p?.images?.[0] || null, stock: p?.stock ?? 0, storeId: q.storeId, storeName: q.store?.name };
        }),
    });
};

/** Tarefa periódica: cotações fora de validade passam a expiradas. */
exports.expireJob = async () => {
    const stale = await Quotation.findAll({ where: { status: 'sent', validUntil: { [Op.lt]: today() } }, include: [{ model: QuoteRequest, as: 'request' }] });
    for (const q of stale) {
        await q.update({ status: 'expired' });
        if (q.request?.status === 'quoted') {
            pushEvent(q.request, 'expired', null, `Versão ${q.version} expirou.`);
            q.request.status = 'expired';
            await q.request.save();
            await notify(q.request.buyerId, { type: 'order', title: `Cotação ${q.request.reference} expirou`, body: 'Pode pedir uma nova cotação à loja.', link: `/account/quotes/${q.request.id}` });
        }
    }
    // Pedidos sem resposta há 14 dias
    const old = await QuoteRequest.findAll({ where: { status: ['open', 'revision'], updatedAt: { [Op.lt]: new Date(Date.now() - 14 * 86400000) } } });
    for (const r of old) { pushEvent(r, 'expired', null, 'Sem resposta da loja.'); r.status = 'expired'; await r.save(); }
    return stale.length + old.length;
};

exports.STATUS_LABEL = STATUS_LABEL;
