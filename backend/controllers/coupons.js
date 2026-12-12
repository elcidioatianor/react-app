const { Coupon, Product, Store } = require('../database/models');
const coupons = require('../services/coupons');
const { audit } = require('../services/audit');

// POST /coupons/validate { code, items: [{ id, quantity }] } — pré-visualização no carrinho/checkout
exports.validate = async (req, res) => {
    try {
        const items = Array.isArray(req.body.items) ? req.body.items : [];
        const products = await Product.findAll({ where: { id: items.map((i) => Number(i.id)), isActive: true }, attributes: ['id', 'storeId', 'category', 'price', 'discount'] });
        const lines = items.map((i) => {
            const p = products.find((x) => x.id === Number(i.id));
            return p && { storeId: p.storeId, category: p.category, amount: Math.max(0, p.price - (p.discount || 0)) * Math.max(1, parseInt(i.quantity, 10) || 1) };
        }).filter(Boolean);
        const r = await coupons.evaluate(req.body.code, { userId: req.user.id, lines });
        res.json({ code: r.coupon.code, description: r.coupon.description, discount: r.total, byStore: r.byStore });
    } catch (e) {
        res.status(e.status || 500).json({ message: e.status ? e.message : 'Erro ao validar o cupão.' });
    }
};

const FIELDS = ['code', 'description', 'type', 'value', 'minSubtotal', 'maxDiscount', 'categories', 'startsAt', 'endsAt', 'usageLimit', 'perUserLimit', 'isActive'];

function clean(body) {
    const d = {};
    for (const f of FIELDS) if (body[f] !== undefined) d[f] = body[f] === '' ? null : body[f];
    if (d.code != null) d.code = String(d.code).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 30);
    if (d.code !== undefined && (!d.code || d.code.length < 3)) return { error: 'O código precisa de pelo menos 3 letras ou números.' };
    if (d.type !== undefined && !['percent', 'fixed'].includes(d.type)) return { error: 'Tipo inválido.' };
    if (d.value !== undefined && !(Number(d.value) > 0)) return { error: 'Indique o valor do desconto.' };
    if (d.type === 'percent' && Number(d.value) > 90) return { error: 'Desconto máximo de 90%.' };
    if (d.categories && !Array.isArray(d.categories)) d.categories = String(d.categories).split(',').map((s) => s.trim()).filter(Boolean);
    return { data: d };
}

async function save(req, res, storeId) {
    const { data, error } = clean(req.body);
    if (error) return res.status(400).json({ message: error });
    try {
        let coupon;
        if (req.params.id) {
            coupon = await Coupon.findOne({ where: { id: req.params.id, ...(storeId ? { storeId } : {}) } });
            if (!coupon) return res.status(404).json({ message: 'Cupão não encontrado.' });
            await coupon.update(data);
        } else {
            if (!data.code || !data.type || !data.value) return res.status(400).json({ message: 'Indique código, tipo e valor.' });
            coupon = await Coupon.create({ ...data, storeId: storeId || null, createdBy: req.user.id });
        }
        await audit(req, req.params.id ? 'coupon.update' : 'coupon.create', 'coupon', coupon.id, { code: coupon.code, storeId: coupon.storeId });
        req._audited = true;
        res.status(req.params.id ? 200 : 201).json(coupon);
    } catch (e) {
        if (e.name === 'SequelizeUniqueConstraintError') return res.status(409).json({ message: 'Já existe um cupão com este código.' });
        console.error(e);
        res.status(500).json({ message: 'Erro ao guardar o cupão.' });
    }
}

// Admin: cupões DUBANING (pagos pela plataforma) e consulta dos cupões das lojas
exports.adminList = async (req, res) => res.json(await Coupon.findAll({ order: [['createdAt', 'DESC']], limit: 200 }));
exports.adminSave = (req, res) => save(req, res, null);

// Vendedor: cupões da própria loja (o desconto sai do seu valor)
async function myStore(req, res) {
    const store = await Store.findOne({ where: { ownerId: req.user.id } });
    if (!store) res.status(404).json({ message: 'Loja não encontrada.' });
    return store;
}
exports.storeList = async (req, res) => {
    const store = await myStore(req, res);
    if (store) res.json(await Coupon.findAll({ where: { storeId: store.id }, order: [['createdAt', 'DESC']] }));
};
exports.storeSave = async (req, res) => {
    const store = await myStore(req, res);
    if (store) return save(req, res, store.id);
};
