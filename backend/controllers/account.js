const { Op } = require('sequelize');
const { Address, Notification, Wishlist, Product, Store, Order, SellerApplication, QuoteRequest } = require('../database/models');
const { attachStats } = require('./product');
const { PROVINCES } = require('../config/catalog');
const { isValidMzPhone, normalizePhone } = require('../lib/phone');

// ---------- Resumo da conta ----------
exports.summary = async (req, res) => {
    try {
        const uid = req.user.id;
        const store = await Store.findOne({ where: { ownerId: uid }, attributes: ['id', 'name', 'logoUrl', 'verified', 'isActive'] });
        const [orders, wishlist, unread, addresses, newOrders, products, application, openQuotes] = await Promise.all([
            Order.findAll({ where: { buyerId: uid }, attributes: ['status', 'total'], raw: true }),
            Wishlist.count({ where: { userId: uid } }),
            Notification.count({ where: { userId: uid, readAt: null } }),
            Address.count({ where: { userId: uid } }),
            store ? Order.count({ where: { storeId: store.id, status: 'novo' } }) : 0,
            store ? Product.count({ where: { storeId: store.id } }) : 0,
            store ? null : SellerApplication.findOne({ where: { userId: uid }, order: [['createdAt', 'DESC']], attributes: ['id', 'status'] }),
            store ? QuoteRequest.count({ where: { storeId: store.id, status: ['open', 'revision'] } }) : 0,
        ]);
        const by = (s) => orders.filter(o => s.includes(o.status)).length;
        res.json({
            orders: {
                total: orders.length,
                toPay: 0,
                processing: by(['novo', 'confirmado', 'preparacao']),
                shipped: by(['enviado', 'em_rota']),
                delivered: by(['entregue']),
                cancelled: by(['cancelado']),
            },
            totalSpent: orders.filter(o => o.status === 'entregue').reduce((a, o) => a + o.total, 0),
            wishlist, unread, addresses,
            store: store ? { ...store.toJSON(), newOrders, products, openQuotes } : null,
            sellerApplication: application ? { id: application.id, status: application.status } : null,
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: 'Erro ao carregar resumo.' });
    }
};

// ---------- Endereços ----------
const ADDRESS_FIELDS = ['label', 'recipientName', 'phone', 'province', 'city', 'neighborhood', 'street', 'reference', 'lat', 'lng', 'isDefault'];

function validateAddress(body) {
    if (!body.recipientName || String(body.recipientName).trim().length < 2) return 'Indique o nome de quem recebe.';
    if (!isValidMzPhone(body.phone)) return 'Telemóvel inválido.';
    if (!PROVINCES.includes(body.province)) return 'Província inválida.';
    if (!body.city) return 'Indique a cidade.';
    if (!body.street && !body.neighborhood) return 'Indique o bairro ou rua.';
    return null;
}

const pick = (body) => {
    const data = {};
    for (const f of ADDRESS_FIELDS) if (body[f] !== undefined) data[f] = body[f];
    if (data.phone) data.phone = normalizePhone(data.phone);
    if (data.lat === '' || data.lat == null) data.lat = null;
    if (data.lng === '' || data.lng == null) data.lng = null;
    return data;
};

exports.listAddresses = async (req, res) => {
    const list = await Address.findAll({ where: { userId: req.user.id }, order: [['isDefault', 'DESC'], ['updatedAt', 'DESC']] });
    res.json(list);
};

exports.createAddress = async (req, res) => {
    try {
        const problem = validateAddress(req.body);
        if (problem) return res.status(400).json({ message: problem });
        const count = await Address.count({ where: { userId: req.user.id } });
        if (count >= 10) return res.status(400).json({ message: 'Máximo de 10 endereços.' });
        const data = pick(req.body);
        if (count === 0) data.isDefault = true;
        if (data.isDefault) await Address.update({ isDefault: false }, { where: { userId: req.user.id } });
        const address = await Address.create({ ...data, userId: req.user.id });
        res.status(201).json(address);
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: 'Erro ao guardar endereço.' });
    }
};

exports.updateAddress = async (req, res) => {
    try {
        const address = await Address.findOne({ where: { id: req.params.id, userId: req.user.id } });
        if (!address) return res.status(404).json({ message: 'Endereço não encontrado.' });
        const merged = { ...address.toJSON(), ...req.body };
        const problem = validateAddress(merged);
        if (problem) return res.status(400).json({ message: problem });
        const data = pick(req.body);
        if (data.isDefault) await Address.update({ isDefault: false }, { where: { userId: req.user.id } });
        await address.update(data);
        res.json(address);
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: 'Erro ao actualizar endereço.' });
    }
};

exports.deleteAddress = async (req, res) => {
    const address = await Address.findOne({ where: { id: req.params.id, userId: req.user.id } });
    if (!address) return res.status(404).json({ message: 'Endereço não encontrado.' });
    await address.destroy();
    if (address.isDefault) {
        const next = await Address.findOne({ where: { userId: req.user.id }, order: [['updatedAt', 'DESC']] });
        if (next) await next.update({ isDefault: true });
    }
    res.status(204).end();
};

// ---------- Notificações ----------
exports.listNotifications = async (req, res) => {
    const limit = Math.min(100, parseInt(req.query.limit, 10) || 30);
    const where = { userId: req.user.id };
    if (req.query.unread === '1') where.readAt = null;
    const [items, unread] = await Promise.all([
        Notification.findAll({ where, order: [['createdAt', 'DESC']], limit }),
        Notification.count({ where: { userId: req.user.id, readAt: null } }),
    ]);
    res.json({ items, unread });
};

exports.unreadCount = async (req, res) => {
    res.json({ unread: await Notification.count({ where: { userId: req.user.id, readAt: null } }) });
};

// POST /account/notifications/read { ids?: number[] } — sem ids marca todas
exports.markRead = async (req, res) => {
    const where = { userId: req.user.id, readAt: null };
    if (Array.isArray(req.body.ids) && req.body.ids.length) where.id = { [Op.in]: req.body.ids };
    await Notification.update({ readAt: new Date() }, { where });
    res.json({ unread: await Notification.count({ where: { userId: req.user.id, readAt: null } }) });
};

// ---------- Lista de desejos ----------
exports.wishlistIds = async (req, res) => {
    const rows = await Wishlist.findAll({ where: { userId: req.user.id }, attributes: ['productId'], raw: true });
    res.json(rows.map(r => r.productId));
};

exports.listWishlist = async (req, res) => {
    try {
        const rows = await Wishlist.findAll({ where: { userId: req.user.id }, attributes: ['productId'], order: [['createdAt', 'DESC']], raw: true });
        const products = await Product.findAll({
            where: { id: rows.map(r => r.productId) },
            include: [{ model: Store, as: 'store', attributes: ['id', 'name', 'city', 'province', 'verified'] }],
        });
        const order = rows.map(r => r.productId);
        const withStats = await attachStats(products);
        res.json(withStats.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)));
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: 'Erro ao carregar favoritos.' });
    }
};

// POST /account/wishlist/:productId — alterna (adiciona/remove)
exports.toggleWishlist = async (req, res) => {
    const productId = Number(req.params.productId);
    if (!(await Product.findByPk(productId))) return res.status(404).json({ message: 'Produto não encontrado.' });
    const existing = await Wishlist.findOne({ where: { userId: req.user.id, productId } });
    if (existing) {
        await existing.destroy();
        return res.json({ saved: false });
    }
    await Wishlist.create({ userId: req.user.id, productId });
    res.json({ saved: true });
};

// ---------- Carrinho guardado na conta ----------
const { Cart } = require('../database/models');
const CART_FIELDS = ['id', 'name', 'variation', 'price', 'originalPrice', 'image', 'category', 'stock', 'storeId', 'storeName', 'quantity'];

function sanitizeCart(items) {
    if (!Array.isArray(items)) return [];
    return items.slice(0, 100).map((i) => {
        const line = {};
        for (const f of CART_FIELDS) if (i?.[f] !== undefined) line[f] = typeof i[f] === 'string' ? i[f].slice(0, 300) : i[f];
        line.id = Number(line.id);
        line.quantity = Math.max(1, Math.min(999, parseInt(line.quantity, 10) || 1));
        return line;
    }).filter((l) => l.id > 0);
}

exports.getCart = async (req, res) => {
    const cart = await Cart.findOne({ where: { userId: req.user.id } });
    res.json({ items: cart?.items || [], updatedAt: cart?.updatedAt || null });
};

exports.saveCart = async (req, res) => {
    const items = sanitizeCart(req.body.items);
    const [cart] = await Cart.findOrCreate({ where: { userId: req.user.id }, defaults: { items } });
    cart.items = items;
    await cart.save();
    res.json({ items, updatedAt: cart.updatedAt });
};
