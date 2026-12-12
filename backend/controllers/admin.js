const bcrypt = require('bcryptjs');
const { Op, fn, col, literal } = require('sequelize');
const { User, Store, Product, Order, OrderItem, Carrier, Review, LedgerEntry, AuditLog, sequelize } = require('../database/models');
const { onDelivered, afterCancelled } = require('../services/orderLifecycle');
const { audit } = require('../services/audit');
const { recordEvent, notify } = require('../services/orderEvents');
const { isValidMzPhone, normalizePhone, phoneVariants } = require('../lib/phone');
const { passwordProblem } = require('./auth');
const { PROVINCES } = require('../config/catalog');

const { getSettings } = require('../services/settings');

function paging(req, def = 20) {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || def));
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    return { limit, page, offset: (page - 1) * limit };
}
const pageResult = (rows, count, { page, limit }) => ({ items: rows, total: count, page, pages: Math.max(1, Math.ceil(count / limit)) });

// GET /admin/stats
exports.stats = async (req, res) => {
    try {
        const COMMISSION = ((await getSettings()).commissionPct || 0) / 100;
        // Dias em UTC (a base de dados guarda datas em UTC)
        const now = new Date();
        const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 13));
        const [usersByRole, storeCount, verifiedStores, productCount, ordersByStatus, gmv, productsDelivered, recent, topStores] = await Promise.all([
            User.findAll({ attributes: ['role', [fn('COUNT', col('id')), 'n']], group: ['role'], raw: true }),
            Store.count(),
            Store.count({ where: { verified: true } }),
            Product.count({ where: { isActive: true } }),
            Order.findAll({ attributes: ['status', [fn('COUNT', col('id')), 'n'], [fn('SUM', col('total')), 'sum']], group: ['status'], raw: true }),
            Order.sum('total', { where: { status: 'entregue' } }),
            // Comissão efectiva: livro-razão (por categoria, menos estornos)
            LedgerEntry.sum('amount', { where: { accountType: 'platform', kind: ['commission', 'refund_commission'] } }).then(v => Number(v) || 0),
            Order.findAll({
                attributes: [[fn('DATE_FORMAT', col('created_at'), '%Y-%m-%d'), 'day'], [fn('COUNT', col('id')), 'orders'], [fn('SUM', col('total')), 'value']],
                where: { createdAt: { [Op.gte]: since }, status: { [Op.ne]: 'cancelado' } },
                group: [fn('DATE_FORMAT', col('created_at'), '%Y-%m-%d')], raw: true,
            }),
            Order.findAll({
                attributes: ['storeId', [fn('SUM', col('total')), 'value'], [fn('COUNT', col('Order.id')), 'orders']],
                where: { status: { [Op.ne]: 'cancelado' } },
                include: [{ model: Store, as: 'store', attributes: ['name', 'city'] }],
                group: ['storeId', 'store.id'], order: [[literal('value'), 'DESC']], limit: 5,
            }),
        ]);

        const series = [];
        for (let i = 0; i < 14; i++) {
            const key = new Date(since.getTime() + i * 86400000).toISOString().slice(0, 10);
            const row = recent.find(r => String(r.day).slice(0, 10) === key);
            series.push({ day: key, orders: Number(row?.orders || 0), value: Number(row?.value || 0) });
        }
        const statusMap = Object.fromEntries(ordersByStatus.map(r => [r.status, { count: Number(r.n), value: Number(r.sum) }]));
        res.json({
            users: Object.fromEntries(usersByRole.map(r => [r.role, Number(r.n)])),
            stores: { total: storeCount, verified: verifiedStores },
            products: productCount,
            orders: statusMap,
            gmv: gmv || 0,
            commission: Math.round(productsDelivered),
            commissionRate: COMMISSION,
            series,
            topStores: topStores.map(s => ({ storeId: s.storeId, name: s.store?.name, city: s.store?.city, value: Number(s.get('value')), orders: Number(s.get('orders')) })),
            pending: {
                unverifiedStores: storeCount - verifiedStores,
                newOrders: statusMap.novo?.count || 0,
            },
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: 'Erro ao carregar estatísticas.' });
    }
};

// ---------- Utilizadores ----------
exports.listUsers = async (req, res) => {
    const p = paging(req);
    const where = {};
    if (req.query.role) where.role = req.query.role;
    if (req.query.q) where[Op.or] = [{ name: { [Op.like]: `%${req.query.q}%` } }, { email: { [Op.like]: `%${req.query.q}%` } }, { phone: { [Op.in]: phoneVariants(req.query.q) } }, { phone: { [Op.like]: `%${req.query.q}%` } }];
    if (req.query.suspended === '1') where.isSuspended = true;
    const { rows, count } = await User.findAndCountAll({
        where, limit: p.limit, offset: p.offset, order: [['createdAt', 'DESC']],
        attributes: ['id', 'name', 'phone', 'email', 'role', 'isSuspended', 'carrierId', 'lastLoginAt', 'createdAt'],
        include: [{ model: Carrier, as: 'carrier', attributes: ['id', 'name'] }],
    });
    res.json(pageResult(rows, count, p));
};

exports.updateUser = async (req, res) => {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ message: 'Utilizador não encontrado.' });
    if (user.id === req.user.id) return res.status(400).json({ message: 'Não pode alterar a sua própria conta aqui.' });
    const { role, isSuspended, carrierId } = req.body;
    if (role !== undefined) {
        if (!['client', 'seller', 'admin', 'courier'].includes(role)) return res.status(400).json({ message: 'Perfil inválido.' });
        user.role = role;
    }
    if (carrierId !== undefined) user.carrierId = carrierId || null;
    if (isSuspended !== undefined) {
        user.isSuspended = !!isSuspended;
        if (user.isSuspended) user.refreshTokenHash = null; // termina sessões
    }
    await user.save();
    res.json(user.toSafeJSON());
};

// POST /admin/couriers { name, phone, password, carrierId }
exports.createCourier = async (req, res) => {
    const { name, phone, password, carrierId } = req.body;
    if (!name || !isValidMzPhone(phone)) return res.status(400).json({ message: 'Nome e telemóvel válidos são obrigatórios.' });
    const weak = passwordProblem(password);
    if (weak) return res.status(400).json({ message: weak });
    if (!(await Carrier.findByPk(carrierId))) return res.status(400).json({ message: 'Transportadora inválida.' });
    if (await User.findOne({ where: { phone: { [Op.in]: phoneVariants(phone) } } })) return res.status(409).json({ message: 'Já existe uma conta com este telefone.' });
    const user = await User.create({ name, phone: normalizePhone(phone), password: await bcrypt.hash(password, 10), role: 'courier', carrierId });
    res.status(201).json(user.toSafeJSON());
};

// ---------- Lojas ----------
exports.listStores = async (req, res) => {
    const p = paging(req);
    const where = {};
    if (req.query.q) where.name = { [Op.like]: `%${req.query.q}%` };
    if (req.query.verified === '0') where.verified = false;
    if (req.query.verified === '1') where.verified = true;
    const { rows, count } = await Store.findAndCountAll({
        where, limit: p.limit, offset: p.offset, order: [['verified', 'ASC'], ['createdAt', 'DESC']],
        include: [{ model: User, as: 'owner', attributes: ['id', 'name', 'phone', 'email'] }],
    });
    const ids = rows.map(s => s.id);
    const [products, sales] = await Promise.all([
        Product.findAll({ attributes: ['storeId', [fn('COUNT', col('id')), 'n']], where: { storeId: ids }, group: ['storeId'], raw: true }),
        Order.findAll({ attributes: ['storeId', [fn('SUM', col('total')), 'v']], where: { storeId: ids, status: 'entregue' }, group: ['storeId'], raw: true }),
    ]);
    const pc = Object.fromEntries(products.map(r => [r.storeId, Number(r.n)]));
    const sv = Object.fromEntries(sales.map(r => [r.storeId, Number(r.v)]));
    res.json(pageResult(rows.map(s => ({ ...s.toJSON(), productCount: pc[s.id] || 0, sales: sv[s.id] || 0 })), count, p));
};

exports.updateStore = async (req, res) => {
    const store = await Store.findByPk(req.params.id);
    if (!store) return res.status(404).json({ message: 'Loja não encontrada.' });
    const { verified, isActive } = req.body;
    if (verified !== undefined && verified !== store.verified) {
        store.verified = !!verified;
        await notify(store.ownerId, store.verified
            ? { type: 'system', title: 'A sua loja foi verificada', body: 'Os seus produtos passam a mostrar o selo "Verificado".', link: `/store/${store.id}` }
            : { type: 'system', title: 'Verificação da loja removida', body: 'Contacte o apoio para mais informações.' });
    }
    if (isActive !== undefined && isActive !== store.isActive) {
        store.isActive = !!isActive;
        await notify(store.ownerId, { type: 'system', title: store.isActive ? 'Loja reactivada' : 'Loja suspensa', body: store.isActive ? 'Os seus produtos voltaram a estar visíveis.' : 'Os seus produtos foram ocultados. Contacte o apoio.' });
    }
    await store.save();
    res.json(store);
};

// ---------- Produtos ----------
exports.listProducts = async (req, res) => {
    const p = paging(req);
    const where = {};
    if (req.query.q) where.name = { [Op.like]: `%${req.query.q}%` };
    if (req.query.active === '0') where.isActive = false;
    const { rows, count } = await Product.findAndCountAll({
        where, limit: p.limit, offset: p.offset, order: [['createdAt', 'DESC']],
        attributes: ['id', 'name', 'price', 'discount', 'stock', 'category', 'images', 'isActive', 'views', 'createdAt'],
        include: [{ model: Store, as: 'store', attributes: ['id', 'name'] }],
    });
    res.json(pageResult(rows, count, p));
};

exports.updateProduct = async (req, res) => {
    const product = await Product.findByPk(req.params.id, { include: [{ model: Store, as: 'store' }] });
    if (!product) return res.status(404).json({ message: 'Produto não encontrado.' });
    product.isActive = !!req.body.isActive;
    await product.save();
    if (!product.isActive && product.store) {
        await notify(product.store.ownerId, { type: 'system', title: `Produto ocultado: ${product.name}`, body: req.body.reason || 'O produto foi ocultado pela moderação por não cumprir as regras da plataforma.', link: '/seller/products' });
    }
    res.json({ id: product.id, isActive: product.isActive });
};

// ---------- Pedidos ----------
exports.listOrders = async (req, res) => {
    const p = paging(req);
    const where = {};
    if (req.query.status) where.status = req.query.status;
    if (req.query.q) where[Op.or] = [{ trackingCode: { [Op.like]: `%${req.query.q.toUpperCase()}%` } }, { id: Number(req.query.q) || 0 }, { customerName: { [Op.like]: `%${req.query.q}%` } }];
    const { rows, count } = await Order.findAndCountAll({
        where, limit: p.limit, offset: p.offset, order: [['createdAt', 'DESC']], distinct: true,
        attributes: { exclude: ['deliveryCode'] },
        include: [
            { model: Store, as: 'store', attributes: ['id', 'name'] },
            { model: Carrier, as: 'carrier', attributes: ['id', 'name', 'type'] },
            { model: User, as: 'courier', attributes: ['id', 'name'] },
            { model: OrderItem, as: 'items', attributes: ['id', 'quantity'] },
        ],
    });
    res.json(pageResult(rows, count, p));
};

// ---------- Transportadoras ----------
const CARRIER_FIELDS = ['name', 'type', 'description', 'phone', 'logoUrl', 'provinces', 'rates', 'address', 'city', 'province', 'lat', 'lng', 'openingHours', 'cashOnDelivery', 'isActive', 'legalName', 'nuit', 'contactName', 'contactEmail', 'website', 'fleetSize', 'status', 'contractStart'];

function validateCarrier(d) {
    if (!d.name || String(d.name).trim().length < 2) return 'Indique o nome.';
    if (!['motoboy', 'transportadora', 'pickup'].includes(d.type)) return 'Tipo inválido.';
    if (d.status && !['pending', 'active', 'suspended'].includes(d.status)) return 'Estado inválido.';
    if (d.nuit && !/^\d{9}$/.test(String(d.nuit))) return 'O NUIT deve ter 9 dígitos.';
    // Só um parceiro activo precisa de tarifas (candidaturas pendentes/rejeitadas podem não ter)
    if (d.status === 'pending' || d.status === 'suspended') return null;
    if (d.provinces && (!Array.isArray(d.provinces) || d.provinces.some(p => !PROVINCES.includes(p)))) return 'Províncias inválidas.';
    const rates = d.rates || {};
    if (!['city', 'province', 'national'].some(t => rates[t] && rates[t].fee != null)) return 'Defina pelo menos uma tarifa.';
    for (const t of Object.keys(rates)) {
        const r = rates[t];
        if (!r) continue;
        if (Number(r.fee) < 0 || Number(r.minDays) < 0 || Number(r.maxDays) < Number(r.minDays)) return `Tarifa "${t}" inválida.`;
    }
    if (d.type === 'pickup' && (!d.address || !d.city || !PROVINCES.includes(d.province))) return 'Pontos de recolha precisam de endereço, cidade e província.';
    return null;
}

exports.listCarriers = async (req, res) => {
    const carriers = await Carrier.findAll({ order: [['type', 'ASC'], ['name', 'ASC']] });
    const couriers = await User.findAll({ where: { role: 'courier' }, attributes: ['carrierId', [fn('COUNT', col('id')), 'n']], group: ['carrierId'], raw: true });
    const active = await Order.findAll({ where: { status: { [Op.in]: ['confirmado', 'preparacao', 'enviado', 'em_rota'] } }, attributes: ['carrierId', [fn('COUNT', col('id')), 'n']], group: ['carrierId'], raw: true });
    const ac = Object.fromEntries(active.map((r) => [r.carrierId, Number(r.n)]));
    const cc = Object.fromEntries(couriers.map(r => [r.carrierId, Number(r.n)]));
    res.json(carriers.map(c => ({ ...c.toJSON(), courierCount: cc[c.id] || 0, activeShipments: ac[c.id] || 0 })));
};

exports.saveCarrier = async (req, res) => {
    const data = {};
    for (const f of CARRIER_FIELDS) if (req.body[f] !== undefined) data[f] = req.body[f];
    const existing = req.params.id ? await Carrier.findByPk(req.params.id) : null;
    if (req.params.id && !existing) return res.status(404).json({ message: 'Transportadora não encontrada.' });
    const problem = validateCarrier({ ...(existing ? existing.toJSON() : {}), ...data });
    if (problem) return res.status(400).json({ message: problem });
    const wasPending = existing?.status === 'pending';
    if (data.status === 'suspended') data.isActive = false;
    const carrier = existing ? await existing.update(data) : await Carrier.create(data);
    // Ao aprovar uma candidatura, notificar os gestores da empresa
    if (wasPending && carrier.status === 'active') {
        const managers = await User.findAll({ where: { role: 'carrier', carrierId: carrier.id } });
        await Promise.all(managers.map((m) => notify(m.id, { type: 'system', title: 'Parceria aprovada', body: `${carrier.name} já pode receber envios na DUBANING.`, link: '/logistics' })));
    }
    res.status(existing ? 200 : 201).json(carrier);
};

// Público: GET /shipping/carriers
exports.publicCarriers = async (req, res) => {
    const carriers = await Carrier.findAll({
        where: { isActive: true, status: 'active' },
        attributes: ['id', 'name', 'type', 'description', 'phone', 'provinces', 'rates', 'address', 'city', 'province', 'lat', 'lng', 'openingHours', 'cashOnDelivery'],
        order: [['type', 'ASC'], ['name', 'ASC']],
    });
    res.json(carriers);
};

exports.forceStatus = async (req, res) => {
    // Intervenção administrativa num pedido (disputas). Os efeitos de dinheiro (livro-razão,
    // reembolso pela operadora) são tratados em services/orderLifecycle.
    const { status, note } = req.body;
    if (!['novo', 'confirmado', 'preparacao', 'enviado', 'em_rota', 'entregue', 'cancelado'].includes(status)) return res.status(400).json({ message: 'Estado inválido.' });
    const t = await sequelize.transaction();
    try {
        const order = await Order.findByPk(req.params.id, { include: [{ model: OrderItem, as: 'items' }], transaction: t, lock: t.LOCK.UPDATE });
        if (!order) { await t.rollback(); return res.status(404).json({ message: 'Pedido não encontrado.' }); }
        const wasDelivered = order.status === 'entregue';
        const cancelling = status === 'cancelado' && order.status !== 'cancelado';
        if (cancelling) {
            if (!wasDelivered) await Promise.all(order.items.map(i => Product.increment('stock', { by: i.quantity, where: { id: i.productId }, transaction: t })));
            order.cancelReason = note || 'Cancelado pela administração';
        }
        if (status === 'entregue' && !wasDelivered) {
            order.deliveredAt = new Date();
            order.status = status;
            await onDelivered(order, { transaction: t });
        }
        order.status = status;
        await order.save({ transaction: t });
        await recordEvent(order, { status, note: note || 'Actualizado pela equipa DUBANING', actorRole: 'admin' }, { transaction: t });
        await t.commit();
        await audit(req, 'order.force_status', 'order', order.id, { status, note, wasDelivered });
        if (cancelling) afterCancelled(order, { wasDelivered, actorId: req.user.id, reason: order.cancelReason });
        res.json(order);
    } catch (e) {
        await t.rollback().catch(() => {});
        console.error(e);
        res.status(500).json({ message: 'Erro ao actualizar pedido.' });
    }
};

// GET /admin/audit?entity=&limit=
exports.auditLog = async (req, res) => {
    const where = {};
    if (req.query.entity) where.entity = req.query.entity;
    if (req.query.action) where.action = { [Op.like]: `${String(req.query.action).replace(/[%_]/g, '')}%` };
    const rows = await AuditLog.findAll({ where, include: [{ model: User, as: 'actor', attributes: ['id', 'name'] }], order: [['createdAt', 'DESC']], limit: Math.min(500, Number(req.query.limit) || 200) });
    res.json(rows);
};

exports.reviewsCount = () => Review.count();

// GET /admin/carriers/:id — ficha completa da transportadora
exports.carrierDetail = async (req, res) => {
    const carrier = await Carrier.findByPk(req.params.id);
    if (!carrier) return res.status(404).json({ message: 'Transportadora não encontrada.' });
    const { carrierStats } = require('./logistics');
    const [stats, couriers, managers, recent] = await Promise.all([
        carrierStats(carrier.id),
        User.findAll({ where: { role: 'courier', carrierId: carrier.id }, attributes: ['id', 'name', 'phone', 'isSuspended', 'lastLoginAt'] }),
        User.findAll({ where: { role: 'carrier', carrierId: carrier.id }, attributes: ['id', 'name', 'phone', 'email', 'isSuspended', 'lastLoginAt'] }),
        Order.findAll({ where: { carrierId: carrier.id }, attributes: ['id', 'status', 'trackingCode', 'deliveryCity', 'shippingFee', 'createdAt', 'estimatedDelivery', 'deliveredAt'], include: [{ model: Store, as: 'store', attributes: ['id', 'name', 'city'] }, { model: User, as: 'courier', attributes: ['id', 'name'] }], order: [['createdAt', 'DESC']], limit: 15 }),
    ]);
    res.json({ carrier, stats, couriers, managers, recent });
};

// POST /admin/carriers/:id/managers { name, phone, email?, password } — conta de gestor da transportadora
exports.createCarrierManager = async (req, res) => {
    const carrier = await Carrier.findByPk(req.params.id);
    if (!carrier) return res.status(404).json({ message: 'Transportadora não encontrada.' });
    const { name, phone, email, password } = req.body;
    if (!name || !isValidMzPhone(phone)) return res.status(400).json({ message: 'Nome e telemóvel válidos são obrigatórios.' });
    const weak = passwordProblem(password);
    if (weak) return res.status(400).json({ message: weak });
    if (await User.findOne({ where: { phone: { [Op.in]: phoneVariants(phone) } } })) return res.status(409).json({ message: 'Já existe uma conta com este telemóvel.' });
    if (email && await User.findOne({ where: { email: String(email).toLowerCase() } })) return res.status(409).json({ message: 'Já existe uma conta com este e-mail.' });
    const user = await User.create({ name, phone: normalizePhone(phone), email: email ? String(email).toLowerCase() : null, password: await bcrypt.hash(password, 10), role: 'carrier', carrierId: carrier.id });
    res.status(201).json(user.toSafeJSON());
};

// ---------- Público: parceiros de entrega ----------
exports.publicPartners = async (req, res) => {
    const carriers = await Carrier.findAll({
        where: { isActive: true, status: 'active' },
        attributes: ['id', 'name', 'type', 'description', 'logoUrl', 'provinces', 'rates', 'address', 'city', 'province', 'lat', 'lng', 'openingHours', 'cashOnDelivery', 'website'],
        order: [['type', 'ASC'], ['name', 'ASC']],
    });
    res.json(carriers);
};

// POST /shipping/partners/apply — candidatura de uma empresa de transporte
exports.applyPartner = async (req, res) => {
    try {
        const b = req.body || {};
        const name = String(b.companyName || '').trim();
        if (name.length < 2) return res.status(400).json({ message: 'Indique o nome da empresa.' });
        if (!String(b.contactName || '').trim()) return res.status(400).json({ message: 'Indique a pessoa de contacto.' });
        if (!isValidMzPhone(b.phone)) return res.status(400).json({ message: 'Telemóvel moçambicano inválido.' });
        if (b.email && !/^\S+@\S+\.\S+$/.test(b.email)) return res.status(400).json({ message: 'E-mail inválido.' });
        if (b.nuit && !/^\d{9}$/.test(String(b.nuit))) return res.status(400).json({ message: 'O NUIT deve ter 9 dígitos.' });
        const type = ['motoboy', 'transportadora', 'pickup'].includes(b.type) ? b.type : 'transportadora';
        const provinces = Array.isArray(b.provinces) ? b.provinces.filter((p) => PROVINCES.includes(p)) : [];
        if (await Carrier.findOne({ where: { name } })) return res.status(409).json({ message: 'Já existe um parceiro com este nome. Contacte-nos se é a sua empresa.' });
        const carrier = await Carrier.create({
            name, type, status: 'pending', isActive: false,
            legalName: b.legalName || null, nuit: b.nuit || null, contactName: String(b.contactName).trim(),
            contactEmail: b.email || null, phone: normalizePhone(b.phone), website: b.website || null,
            fleetSize: Number(b.fleetSize) || null, provinces: provinces.length ? provinces : null, rates: {},
            applicationNote: String(b.message || '').slice(0, 1000),
        });
        const admins = await User.findAll({ where: { role: 'admin' }, attributes: ['id'] });
        await Promise.all(admins.map((a) => notify(a.id, { type: 'system', title: `Nova candidatura de transportadora: ${name}`, body: `${b.contactName} · ${provinces.join(', ') || 'Todo o país'}`, link: `/admin/carriers/${carrier.id}` })));
        res.status(201).json({ message: 'Candidatura recebida. A equipa DUBANING vai contactá-lo em até 3 dias úteis.', id: carrier.id });
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: 'Erro ao enviar candidatura.' });
    }
};
