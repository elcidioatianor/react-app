const { onDelivered } = require('../services/orderLifecycle');
const { Op } = require('sequelize');
const { Order, OrderItem, Store, Carrier, sequelize } = require('../database/models');
const { recordEvent, notify } = require('../services/orderEvents');

const ACTIVE = ['confirmado', 'preparacao', 'enviado', 'em_rota'];

// GET /courier/orders?scope=active|done
exports.myDeliveries = async (req, res) => {
    try {
        const done = req.query.scope === 'done';
        const orders = await Order.findAll({
            where: { courierId: req.user.id, status: done ? { [Op.in]: ['entregue', 'cancelado'] } : { [Op.in]: ACTIVE } },
            attributes: { exclude: ['deliveryCode'] },
            include: [
                { model: Store, as: 'store', attributes: ['id', 'name', 'phone', 'address', 'city', 'province', 'lat', 'lng'] },
                { model: Carrier, as: 'carrier', attributes: ['id', 'name', 'type'] },
                { model: OrderItem, as: 'items', attributes: ['productName', 'quantity'] },
            ],
            order: [['updatedAt', 'DESC']],
            limit: done ? 50 : 100,
        });
        res.json(orders);
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: 'Erro ao carregar entregas.' });
    }
};

// GET /courier/summary
exports.summary = async (req, res) => {
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    const [active, today, total] = await Promise.all([
        Order.count({ where: { courierId: req.user.id, status: { [Op.in]: ACTIVE } } }),
        Order.count({ where: { courierId: req.user.id, status: 'entregue', deliveredAt: { [Op.gte]: startOfDay } } }),
        Order.count({ where: { courierId: req.user.id, status: 'entregue' } }),
    ]);
    res.json({ active, today, total });
};

async function loadAssigned(req, t) {
    return Order.findOne({ where: { id: req.params.id, courierId: req.user.id }, transaction: t, lock: t ? t.LOCK.UPDATE : undefined });
}

// POST /courier/orders/:id/pickup { lat?, lng? } — recolheu na loja e saiu para entrega
exports.pickup = async (req, res) => {
    const order = await loadAssigned(req);
    if (!order) return res.status(404).json({ message: 'Entrega não encontrada.' });
    if (!['preparacao', 'enviado'].includes(order.status)) {
        return res.status(409).json({ message: order.status === 'em_rota' ? 'Já está em rota.' : 'O vendedor ainda não preparou este pedido.' });
    }
    order.status = 'em_rota';
    await order.save();
    await recordEvent(order, { status: 'em_rota', note: 'Recolhido na loja pelo estafeta.', lat: req.body.lat, lng: req.body.lng, actorRole: 'courier' });
    res.json(order);
};

// POST /courier/orders/:id/location { lat, lng } — partilha a posição actual
exports.updateLocation = async (req, res) => {
    const { lat, lng } = req.body;
    if (typeof lat !== 'number' || typeof lng !== 'number') return res.status(400).json({ message: 'Coordenadas inválidas.' });
    const order = await loadAssigned(req);
    if (!order || order.status !== 'em_rota') return res.status(404).json({ message: 'Entrega não está em rota.' });
    await recordEvent(order, { title: 'Posição do estafeta actualizada', lat, lng, actorRole: 'courier' });
    res.json({ ok: true });
};

// POST /courier/orders/:id/fail { reason } — tentativa falhada
exports.failAttempt = async (req, res) => {
    const order = await loadAssigned(req);
    if (!order || !['enviado', 'em_rota'].includes(order.status)) return res.status(404).json({ message: 'Entrega não encontrada.' });
    const reason = String(req.body.reason || 'Cliente ausente').slice(0, 200);
    await recordEvent(order, { title: 'Tentativa de entrega sem sucesso', note: reason, lat: req.body.lat, lng: req.body.lng, actorRole: 'courier' });
    await notify(order.buyerId, { type: 'shipping', title: `Pedido #${order.id}: não conseguimos entregar`, body: `${reason}. O estafeta vai contactá-lo para reagendar.`, link: `/account/orders/${order.id}` });
    res.json({ ok: true });
};

// POST /courier/orders/:id/deliver { code, lat?, lng? } — exige o código de entrega do cliente
exports.deliver = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const order = await loadAssigned(req, t);
        if (!order || !['enviado', 'em_rota'].includes(order.status)) {
            await t.rollback();
            return res.status(404).json({ message: 'Entrega não encontrada ou já concluída.' });
        }
        if (String(req.body.code || '').trim() !== order.deliveryCode) {
            await t.rollback();
            return res.status(400).json({ message: 'Código de entrega incorrecto. Peça ao cliente o código de 4 dígitos.' });
        }
        order.status = 'entregue';
        order.deliveredAt = new Date();
        await onDelivered(order, { transaction: t });
        await order.save({ transaction: t });
        await recordEvent(order, { status: 'entregue', note: 'Confirmado com código de entrega.', lat: req.body.lat, lng: req.body.lng, actorRole: 'courier' }, { transaction: t });
        const store = await Store.findByPk(order.storeId, { transaction: t });
        await notify(store?.ownerId, { type: 'order', title: `Pedido #${order.id} entregue`, body: 'Entrega confirmada pelo estafeta.', link: '/seller/orders' }, { transaction: t });
        await t.commit();
        res.json(order);
    } catch (e) {
        await t.rollback().catch(() => {});
        console.error(e);
        res.status(500).json({ message: 'Erro ao confirmar entrega.' });
    }
};
