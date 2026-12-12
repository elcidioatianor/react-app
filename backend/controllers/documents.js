/** Documentos comerciais/fiscais: listagem, PDF, verificação pública, pró-forma e exportação. */
const { Op } = require('sequelize');
const { FiscalDocument, Order, Store, User } = require('../database/models');
const invoicing = require('../services/invoicing');
const { render } = require('../services/documentPdf');

const baseUrl = (req) => process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
const myStore = (userId) => Store.findOne({ where: { ownerId: userId } });

/** O utilizador pode ver este documento? (cliente, loja emissora ou admin) */
async function canSee(doc, user) {
    if (user.role === 'admin') return true;
    if (doc.customerUserId === user.id) return true;
    if (doc.issuerType === 'store') {
        const store = await myStore(user.id);
        if (store?.id === doc.issuerId) return true;
    }
    // Faturas da DUBANING a uma loja/transportadora: qualquer gestor da conta
    if (doc.accountType === 'store') return (await myStore(user.id))?.id === doc.accountId;
    if (doc.accountType === 'carrier') return user.role === 'carrier' && Number(user.carrierId) === Number(doc.accountId);
    return false;
}

/** Pedidos pagos antes desta funcionalidade: emite o documento em falta quando alguém o procura. */
async function ensureForOrder(order) {
    const paid = order.paymentStatus === 'pago' || (order.paymentMethod === 'cash' && order.status === 'entregue');
    if (paid) await invoicing.issueForPaidOrder(order.id).catch((e) => console.error(`[fatura #${order.id}]`, e.message));
    if (order.status === 'cancelado' && order.paymentStatus === 'reembolsado') await invoicing.creditNoteForOrder(order.id, order.cancelReason).catch(() => {});
}

async function scopeWhere(req) {
    const scope = req.query.scope || 'buyer';
    if (scope === 'admin') {
        if (req.user.role !== 'admin') return null;
        return {};
    }
    if (scope === 'store') {
        const store = await myStore(req.user.id);
        if (!store) return null;
        return { issuerType: 'store', issuerId: store.id };
    }
    return { customerUserId: req.user.id };
}

function filters(req, where) {
    const w = { ...where };
    if (req.query.type) w.type = String(req.query.type).split(',').filter((t) => invoicing.TYPE_LABEL[t]);
    if (req.query.from || req.query.to) {
        w.issuedAt = {};
        if (req.query.from) w.issuedAt[Op.gte] = new Date(`${req.query.from}T00:00:00`);
        if (req.query.to) w.issuedAt[Op.lte] = new Date(`${req.query.to}T23:59:59`);
    }
    if (req.query.q) w.fullNumber = { [Op.like]: `%${String(req.query.q).slice(0, 30)}%` };
    if (req.query.storeId && req.query.scope === 'admin') { w.issuerType = 'store'; w.issuerId = Number(req.query.storeId); }
    return w;
}

exports.list = async (req, res) => {
    const where = await scopeWhere(req);
    if (!where) return res.status(403).json({ message: 'Sem acesso.' });
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = 25;
    const { rows, count } = await FiscalDocument.findAndCountAll({ where: filters(req, where), order: [['issuedAt', 'DESC'], ['id', 'DESC']], limit, offset: (page - 1) * limit });
    const totals = await FiscalDocument.findAll({
        where: { ...filters(req, where), status: 'issued', type: ['FR', 'RC', 'FT'] },
        attributes: [[FiscalDocument.sequelize.fn('SUM', FiscalDocument.sequelize.col('total')), 'total'], [FiscalDocument.sequelize.fn('SUM', FiscalDocument.sequelize.col('tax_total')), 'tax']], raw: true,
    });
    res.json({ documents: rows.map(invoicing.publicView), total: count, page, pages: Math.ceil(count / limit), sums: { sales: Number(totals[0]?.total || 0), tax: Number(totals[0]?.tax || 0) } });
};

exports.exportCsv = async (req, res) => {
    const where = await scopeWhere(req);
    if (!where || req.query.scope === 'buyer') return res.status(403).json({ message: 'Sem acesso.' });
    const docs = await FiscalDocument.findAll({ where: filters(req, where), order: [['issuedAt', 'ASC'], ['id', 'ASC']], limit: 20000 });
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['Data', 'Tipo', 'Número', 'Emissor', 'NUIT emissor', 'Cliente', 'NUIT cliente', 'Base', 'IVA', 'Total', 'Estado', 'Pedido', 'Documento relacionado', 'Hash'];
    const lines = docs.map((d) => [new Date(d.issuedAt).toISOString().slice(0, 10), d.type, d.fullNumber, d.issuer?.name, d.issuer?.nuit, d.customer?.name, d.customer?.nuit, d.netTotal.toFixed(2), d.taxTotal.toFixed(2), d.total.toFixed(2), d.status, d.orderId, d.relatedId, d.hash].map(esc).join(';'));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="documentos-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(`﻿${head.map(esc).join(';')}\n${lines.join('\n')}\n`);
};

exports.pdf = async (req, res) => {
    const doc = await FiscalDocument.findByPk(req.params.id);
    if (!doc || !(await canSee(doc, req.user))) return res.status(404).json({ message: 'Documento não encontrado.' });
    try {
        const buf = await render(doc, { baseUrl: baseUrl(req) });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${doc.fullNumber.replace(/[ /]/g, '_')}.pdf"`);
        res.setHeader('Cache-Control', 'private, no-store');
        res.send(buf);
    } catch (e) {
        console.error('[pdf]', e);
        res.status(500).json({ message: 'Não foi possível gerar o PDF.' });
    }
};

exports.get = async (req, res) => {
    const doc = await FiscalDocument.findByPk(req.params.id);
    if (!doc || !(await canSee(doc, req.user))) return res.status(404).json({ message: 'Documento não encontrado.' });
    res.json({ document: invoicing.publicView(doc) });
};

/** Verificação pública (QR): mostra só o essencial, nunca dados pessoais do cliente. */
exports.verify = async (req, res) => {
    const code = String(req.params.code).slice(0, 24);
    const doc = await FiscalDocument.findOne({ where: { verifyCode: code } });
    if (!doc) return verifyOther(code, res);
    const intact = invoicing.verify(doc);
    const cancelled = doc.status === 'cancelled' || !!(await FiscalDocument.findOne({ where: { relatedId: doc.id, type: 'NC' }, attributes: ['id'] }));
    res.json({
        valid: intact,
        document: {
            type: doc.type, typeLabel: invoicing.TYPE_LABEL[doc.type], fullNumber: doc.fullNumber, issuedAt: doc.issuedAt,
            issuer: { name: doc.issuer?.name, nuit: doc.issuer?.nuit }, customerHasNuit: !!doc.customer?.nuit,
            total: doc.total, taxTotal: doc.taxTotal, cancelled, hashShort: doc.hash.slice(0, 4).toUpperCase(),
        },
    });
};

/** Comprovativos de levantamento e contratos/termos assinados também têm QR de verificação. */
async function verifyOther(code, res) {
    const { Payout, LegalAcceptance, LegalDocument, Carrier } = require('../database/models');
    const legal = require('../services/legal');
    const p = await Payout.findOne({ where: { receiptCode: code } });
    if (p && p.status === 'paid') {
        const owner = p.ownerType === 'store' ? await Store.findByPk(p.ownerId, { attributes: ['name', 'legalName'] }) : await Carrier.findByPk(p.ownerId, { attributes: ['name'] });
        return res.json({ valid: true, kind: 'payout', document: { typeLabel: 'Comprovativo de levantamento', fullNumber: p.reference, issuedAt: p.paidAt, total: Number(p.amount) },
            rows: [['Beneficiário', owner?.legalName || owner?.name], ['Destino', `${{ mpesa: 'M-Pesa', emola: 'e-Mola', mkesh: 'mKesh', bank: 'Banco' }[p.method] || p.method} ${p.destination}`], ['Estado', 'Pago']] });
    }
    const a = await LegalAcceptance.findOne({ where: { verifyCode: code }, include: [{ model: LegalDocument, as: 'document', attributes: ['title', 'contentHash', 'body', 'slug', 'version'] }] });
    if (a) {
        const intact = a.document && legal.hashOf({ slug: a.document.slug, version: a.document.version, title: a.document.title, body: a.document.body }) === a.contentHash;
        return res.json({ valid: !!intact, kind: 'legal', document: { typeLabel: legal.CONTRACTS.includes(a.slug) ? 'Contrato assinado electronicamente' : 'Aceitação de documento legal', fullNumber: `${a.document?.title} · versão ${a.version}`, issuedAt: a.acceptedAt },
            rows: [['Parte', a.party?.name || null], ['NUIT', a.party?.nuit || null], ['Signatário', a.signerName ? `${a.signerName}${a.signerCapacity ? ` (${a.signerCapacity})` : ''}` : 'Titular da conta'], ['Impressão digital', `${a.contentHash.slice(0, 16).toUpperCase()}…`]].filter((r) => r[1]) });
    }
    return res.status(404).json({ valid: false, message: 'Documento não encontrado.' });
}

/** Documentos de um pedido (comprador, loja ou admin). */
exports.forOrder = async (req, res) => {
    const order = await Order.findByPk(req.params.orderId, { include: [{ model: Store, as: 'store', attributes: ['id', 'ownerId', 'nuit'] }] });
    if (!order) return res.status(404).json({ message: 'Pedido não encontrado.' });
    const allowed = req.user.role === 'admin' || order.buyerId === req.user.id || order.store?.ownerId === req.user.id;
    if (!allowed) return res.status(404).json({ message: 'Pedido não encontrado.' });
    await ensureForOrder(order);
    const docs = await FiscalDocument.findAll({ where: { [Op.or]: [{ orderId: order.id }, ...(order.quotationId ? [{ quotationId: order.quotationId }] : [])] }, order: [['issuedAt', 'ASC'], ['id', 'ASC']] });
    res.json({
        documents: docs.map(invoicing.publicView),
        canProforma: order.buyerId === req.user.id && order.paymentStatus === 'pendente' && order.status !== 'cancelado',
        storeCanInvoice: invoicing.canInvoice(order.store),
    });
};

exports.proforma = async (req, res) => {
    const order = await Order.findByPk(req.params.orderId);
    if (!order || order.buyerId !== req.user.id) return res.status(404).json({ message: 'Pedido não encontrado.' });
    if (order.paymentStatus !== 'pendente' || order.status === 'cancelado') return res.status(409).json({ message: 'A pró-forma só se emite para pedidos por pagar.' });
    // Dados de faturação actualizados antes de emitir (empresa)
    const billing = invoicing.sanitizeBilling(req.body?.billing);
    if (billing) await order.update({ billing });
    const doc = await invoicing.proformaForOrder(order.id, { createdBy: req.user.id });
    res.status(201).json({ document: invoicing.publicView(doc) });
};

/** Dados de faturação guardados na conta (para preencher o checkout e as cotações). */
exports.getBilling = async (req, res) => {
    const user = await User.findByPk(req.user.id, { attributes: ['id', 'billing'] });
    res.json({ billing: user.billing || null });
};

exports.saveBilling = async (req, res) => {
    if (!req.body || (!req.body.name && !req.body.nuit)) {
        await User.update({ billing: null }, { where: { id: req.user.id } });
        return res.json({ billing: null });
    }
    const billing = invoicing.sanitizeBilling(req.body);
    if (!billing) return res.status(400).json({ message: 'Indique o nome da empresa e um NUIT com 9 dígitos.' });
    await User.update({ billing }, { where: { id: req.user.id } });
    res.json({ billing });
};
