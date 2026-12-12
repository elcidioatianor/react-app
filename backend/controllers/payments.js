const { Op } = require('sequelize');
const { Payment, Order, User } = require('../database/models');
const payments = require('../services/payments');
const { publicPayment } = require('./order');
const { normalizePhone, isValidMzPhone } = require('../lib/phone');
const { audit } = require('../services/audit');

const PREFIXES = { mpesa: ['84', '85'], emola: ['86', '87'], mkesh: ['82', '83'] };

// GET /payments/methods — métodos disponíveis no checkout (público)
exports.methods = async (req, res) => {
    res.json({ mode: payments.mode(), methods: await payments.availableMethods() });
};

async function loadOwn(req) {
    const p = await Payment.findByPk(req.params.id, { include: [{ model: Order, as: 'orders', attributes: ['id', 'status', 'total', 'paymentStatus'] }] });
    if (!p || (p.buyerId !== req.user.id && req.user.role !== 'admin')) return null;
    return p;
}

// GET /payments/:id — o checkout consulta até o pagamento ser confirmado
exports.get = async (req, res) => {
    const p = await loadOwn(req);
    if (!p) return res.status(404).json({ message: 'Pagamento não encontrado.' });
    res.json({ ...publicPayment(p), orders: p.orders });
};

// POST /payments/:id/retry { paymentPhone? } — nova tentativa depois de falhar
exports.retry = async (req, res) => {
    const p = await loadOwn(req);
    if (!p) return res.status(404).json({ message: 'Pagamento não encontrado.' });
    if (!['failed', 'pending'].includes(p.status)) return res.status(409).json({ message: p.status === 'processing' ? 'Já há um pedido de pagamento à espera de aprovação no telemóvel.' : 'Este pagamento já não pode ser repetido.' });
    if (p.expiresAt && p.expiresAt < new Date()) return res.status(409).json({ message: 'O prazo de pagamento expirou e o pedido foi cancelado.' });
    if (!p.orders.some((o) => o.status === 'novo')) return res.status(409).json({ message: 'Os pedidos deste pagamento já não estão activos.' });
    if (req.body.paymentPhone && PREFIXES[p.method]) {
        const phone = normalizePhone(req.body.paymentPhone);
        if (!isValidMzPhone(phone) || !PREFIXES[p.method].includes(phone.slice(0, 2))) return res.status(400).json({ message: `Número ${payments.LABELS[p.method]} inválido.` });
        p.msisdn = phone;
    }
    p.reference = payments.newReference(); // as operadoras rejeitam referências repetidas
    p.failureReason = null;
    await p.save();
    const started = await payments.startCharge(p);
    res.json(publicPayment(started));
};

// POST /payments/webhook/:method — notificação da operadora/agregador (assinada com HMAC)
exports.webhook = async (req, res) => {
    const gw = payments.gateways[req.params.method];
    if (!gw) return res.status(404).json({ message: 'Método desconhecido.' });
    if (!gw.verifyWebhook(req.rawBody, req.get('X-Signature'))) return res.status(401).json({ message: 'Assinatura inválida.' });
    const data = gw.parseWebhook(req.body || {});
    const p = await Payment.findOne({ where: { [Op.or]: [{ reference: data.reference || '' }, { providerRef: data.providerRef || '' }] } });
    if (!p) return res.status(404).json({ message: 'Pagamento não encontrado.' });
    if (data.status === 'succeeded') await payments.markPaid(p.id, { providerRef: data.providerRef, raw: data.raw });
    else if (data.status === 'failed') await payments.markFailed(p.id, data.message, data.raw);
    res.json({ ok: true });
};

// ---------- Admin ----------

// GET /admin/finance/payments?status=awaiting_transfer
exports.adminList = async (req, res) => {
    const where = {};
    if (req.query.status) where.status = req.query.status;
    const rows = await Payment.findAll({
        where, order: [['createdAt', 'DESC']], limit: 100,
        include: [{ model: User, as: 'buyer', attributes: ['id', 'name', 'phone'] }, { model: Order, as: 'orders', attributes: ['id', 'status', 'total'] }],
    });
    res.json(rows.map((p) => ({ ...publicPayment(p), provider: p.provider, providerRef: p.providerRef, createdAt: p.createdAt, buyer: p.buyer, orders: p.orders })));
};

// POST /admin/finance/payments/:id/confirm { bankRef } — transferência encontrada no extracto
exports.adminConfirm = async (req, res) => {
    const p = await Payment.findByPk(req.params.id);
    if (!p) return res.status(404).json({ message: 'Pagamento não encontrado.' });
    if (!['awaiting_transfer', 'pending', 'failed', 'processing'].includes(p.status)) return res.status(409).json({ message: 'Este pagamento não está à espera de confirmação.' });
    const bankRef = String(req.body.bankRef || '').trim();
    if (bankRef.length < 3) return res.status(400).json({ message: 'Indique a referência do movimento no extracto.' });
    await payments.markPaid(p.id, { providerRef: bankRef.slice(0, 80), actorId: req.user.id });
    await audit(req, 'payment.confirm', 'payment', p.id, { reference: p.reference, amount: Number(p.amount), bankRef });
    res.json({ ok: true });
};

// POST /admin/finance/payments/:id/reject { note }
exports.adminReject = async (req, res) => {
    const p = await Payment.findByPk(req.params.id);
    if (!p || p.status === 'succeeded') return res.status(409).json({ message: 'Não é possível rejeitar este pagamento.' });
    await payments.markFailed(p.id, req.body.note || 'Transferência não encontrada.');
    await audit(req, 'payment.reject', 'payment', p.id, { note: req.body.note });
    res.json({ ok: true });
};
