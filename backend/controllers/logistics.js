/**
 * Portal das transportadoras parceiras (perfil "carrier" = gestor da empresa).
 * Cada gestor só vê os envios, estafetas e dados da sua própria empresa.
 */
const bcrypt = require('bcryptjs');
const { Op, fn, col } = require('sequelize');
const { Carrier, Order, OrderItem, OrderEvent, Store, User } = require('../database/models');
const { recordEvent, notify } = require('../services/orderEvents');
const { isValidMzPhone, normalizePhone, phoneVariants } = require('../lib/phone');
const { passwordProblem } = require('./auth');

const ACTIVE = ['confirmado', 'preparacao', 'enviado', 'em_rota'];

/** Indicadores de desempenho de uma transportadora (também usado no painel admin). */
async function carrierStats(carrierId) {
    const since = new Date(Date.now() - 30 * 86400000);
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    const where = { carrierId };
    const [active, deliveredToday, delivered30, cancelled30, onTimeRows, failed30, revenue30, couriers, byStatus] = await Promise.all([
        Order.count({ where: { ...where, status: { [Op.in]: ACTIVE } } }),
        Order.count({ where: { ...where, status: 'entregue', deliveredAt: { [Op.gte]: startOfDay } } }),
        Order.count({ where: { ...where, status: 'entregue', deliveredAt: { [Op.gte]: since } } }),
        Order.count({ where: { ...where, status: 'cancelado', updatedAt: { [Op.gte]: since } } }),
        Order.findAll({ where: { ...where, status: 'entregue', deliveredAt: { [Op.gte]: since } }, attributes: ['deliveredAt', 'estimatedDelivery'], raw: true }),
        OrderEvent.count({ where: { title: 'Tentativa de entrega sem sucesso', createdAt: { [Op.gte]: since } }, include: [{ model: Order, as: 'order', attributes: [], where }] }),
        Order.sum('shippingFee', { where: { ...where, status: 'entregue', deliveredAt: { [Op.gte]: since } } }),
        User.count({ where: { role: 'courier', carrierId, isSuspended: false } }),
        Order.findAll({ where, attributes: ['status', [fn('COUNT', col('id')), 'n']], group: ['status'], raw: true }),
    ]);
    const onTime = onTimeRows.filter((o) => !o.estimatedDelivery || new Date(o.deliveredAt) <= new Date(o.estimatedDelivery)).length;
    return {
        active, deliveredToday, delivered30, cancelled30, failed30,
        onTimeRate: onTimeRows.length ? Math.round((onTime / onTimeRows.length) * 100) : null,
        revenue30: revenue30 || 0,
        couriers,
        byStatus: Object.fromEntries(byStatus.map((r) => [r.status, Number(r.n)])),
    };
}
exports.carrierStats = carrierStats;

async function myCarrier(req, res) {
    if (!req.user.carrierId) { res.status(403).json({ message: 'Conta sem transportadora associada.' }); return null; }
    const carrier = await Carrier.findByPk(req.user.carrierId);
    if (!carrier) { res.status(404).json({ message: 'Transportadora não encontrada.' }); return null; }
    return carrier;
}

exports.summary = async (req, res) => {
    const carrier = await myCarrier(req, res);
    if (!carrier) return;
    res.json({ carrier, stats: await carrierStats(carrier.id) });
};

exports.shipments = async (req, res) => {
    const carrier = await myCarrier(req, res);
    if (!carrier) return;
    const scope = req.query.scope || 'active';
    const where = { carrierId: carrier.id };
    if (scope === 'active') where.status = { [Op.in]: ['novo', ...ACTIVE] };
    if (scope === 'unassigned') { where.status = { [Op.in]: ACTIVE }; where.courierId = null; }
    if (scope === 'done') where.status = { [Op.in]: ['entregue', 'cancelado'] };
    if (req.query.q) where[Op.or] = [{ trackingCode: { [Op.like]: `%${String(req.query.q).toUpperCase()}%` } }, { id: Number(req.query.q) || 0 }, { deliveryCity: { [Op.like]: `%${req.query.q}%` } }];
    const orders = await Order.findAll({
        where,
        attributes: { exclude: ['deliveryCode'] },
        include: [
            { model: Store, as: 'store', attributes: ['id', 'name', 'city', 'province', 'address', 'phone'] },
            { model: User, as: 'courier', attributes: ['id', 'name', 'phone'] },
            { model: OrderItem, as: 'items', attributes: ['quantity'] },
        ],
        order: [['createdAt', 'DESC']],
        limit: 200,
    });
    res.json(orders);
};

exports.assignCourier = async (req, res) => {
    const carrier = await myCarrier(req, res);
    if (!carrier) return;
    const order = await Order.findOne({ where: { id: req.params.id, carrierId: carrier.id } });
    if (!order) return res.status(404).json({ message: 'Envio não encontrado.' });
    if (['entregue', 'cancelado'].includes(order.status)) return res.status(409).json({ message: 'Envio já encerrado.' });
    const courier = await User.findOne({ where: { id: req.body.courierId, role: 'courier', carrierId: carrier.id, isSuspended: false } });
    if (!courier) return res.status(400).json({ message: 'Estafeta inválido.' });
    order.courierId = courier.id;
    await order.save();
    await recordEvent(order, { title: `Estafeta atribuído: ${courier.name.split(' ')[0]}`, note: carrier.name, actorRole: 'carrier' });
    await notify(courier.id, { type: 'shipping', title: `Nova entrega #${order.id}`, body: `${order.deliveryCity}`, link: '/courier' });
    res.json({ ok: true, courier: { id: courier.id, name: courier.name, phone: courier.phone } });
};

exports.couriers = async (req, res) => {
    const carrier = await myCarrier(req, res);
    if (!carrier) return;
    const list = await User.findAll({ where: { role: 'courier', carrierId: carrier.id }, attributes: ['id', 'name', 'phone', 'isSuspended', 'lastLoginAt', 'createdAt'], order: [['name', 'ASC']] });
    const ids = list.map((u) => u.id);
    const counts = ids.length ? await Order.findAll({ where: { courierId: ids }, attributes: ['courierId', 'status', [fn('COUNT', col('id')), 'n']], group: ['courierId', 'status'], raw: true }) : [];
    res.json(list.map((u) => {
        const mine = counts.filter((c) => c.courierId === u.id);
        return { ...u.toJSON(), active: mine.filter((c) => ACTIVE.includes(c.status)).reduce((a, c) => a + Number(c.n), 0), delivered: mine.filter((c) => c.status === 'entregue').reduce((a, c) => a + Number(c.n), 0) };
    }));
};

exports.createCourier = async (req, res) => {
    const carrier = await myCarrier(req, res);
    if (!carrier) return;
    const { name, phone, password } = req.body;
    if (!name || !isValidMzPhone(phone)) return res.status(400).json({ message: 'Nome e telemóvel válidos são obrigatórios.' });
    const weak = passwordProblem(password);
    if (weak) return res.status(400).json({ message: weak });
    if (await User.findOne({ where: { phone: { [Op.in]: phoneVariants(phone) } } })) return res.status(409).json({ message: 'Já existe uma conta com este telemóvel.' });
    const user = await User.create({ name, phone: normalizePhone(phone), password: await bcrypt.hash(password, 10), role: 'courier', carrierId: carrier.id });
    res.status(201).json(user.toSafeJSON());
};

exports.updateCourier = async (req, res) => {
    const carrier = await myCarrier(req, res);
    if (!carrier) return;
    const user = await User.findOne({ where: { id: req.params.id, role: 'courier', carrierId: carrier.id } });
    if (!user) return res.status(404).json({ message: 'Estafeta não encontrado.' });
    if (req.body.isSuspended !== undefined) {
        user.isSuspended = !!req.body.isSuspended;
        if (user.isSuspended) user.refreshTokenHash = null;
    }
    await user.save();
    res.json(user.toSafeJSON());
};

const PROFILE_FIELDS = ['phone', 'contactName', 'contactEmail', 'website', 'description', 'logoUrl', 'fleetSize', 'openingHours'];
exports.updateProfile = async (req, res) => {
    const carrier = await myCarrier(req, res);
    if (!carrier) return;
    const data = Object.fromEntries(PROFILE_FIELDS.filter((f) => req.body[f] !== undefined).map((f) => [f, req.body[f] === '' ? null : req.body[f]]));
    await carrier.update(data);
    res.json(carrier);
};
