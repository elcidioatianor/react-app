const { Op, fn, col, literal } = require('sequelize');
const { Store, User, Order, OrderItem, Product, Review } = require('../database/models');
const { attachStats } = require('./product');
const { getSettings } = require('../services/settings');
const { split, releaseDate, round2 } = require('../services/earnings');

const PUBLIC_STORE_ATTRS = ['id', 'name', 'category', 'type', 'description', 'logoUrl', 'city', 'province', 'address', 'lat', 'lng', 'verified', 'acceptsQuotes', 'aiEnabled', 'aiPlanUntil', 'createdAt'];

async function storeRatings(storeIds) {
    if (!storeIds.length) return {};
    const rows = await Review.findAll({
        attributes: ['storeId', [fn('AVG', col('rating')), 'avg'], [fn('COUNT', col('id')), 'count']],
        where: { storeId: storeIds },
        group: ['storeId'],
        raw: true,
    });
    return Object.fromEntries(rows.map(r => [r.storeId, { rating: Math.round(Number(r.avg) * 10) / 10, reviewCount: Number(r.count) }]));
}

async function storeProductCounts(storeIds) {
    if (!storeIds.length) return {};
    const rows = await Product.findAll({
        attributes: ['storeId', [fn('COUNT', col('id')), 'count']],
        where: { storeId: storeIds, isActive: true },
        group: ['storeId'],
        raw: true,
    });
    return Object.fromEntries(rows.map(r => [r.storeId, Number(r.count)]));
}

// GET /stores?featured=1&province=&q=&limit=
exports.getPublicStores = async (req, res) => {
    try {
        const { province, q, featured } = req.query;
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
        const where = { isActive: true };
        if (province) where.province = province;
        if (q) where.name = { [Op.like]: `%${q}%` };
        if (featured === '1') where.verified = true;

        const stores = await Store.findAll({
            where,
            attributes: PUBLIC_STORE_ATTRS,
            order: [['verified', 'DESC'], ['createdAt', 'ASC']],
            limit,
        });
        const ids = stores.map(s => s.id);
        const [ratings, counts] = await Promise.all([storeRatings(ids), storeProductCounts(ids)]);

        res.json(stores.map(s => ({
            ...s.toJSON(),
            rating: ratings[s.id]?.rating ?? null,
            reviewCount: ratings[s.id]?.reviewCount ?? 0,
            productCount: counts[s.id] || 0,
        })).filter(s => featured !== '1' || s.productCount > 0));
    } catch (error) {
        console.error('Erro ao listar lojas:', error);
        res.status(500).json({ message: 'Erro ao listar lojas.' });
    }
};

// GET /stores/:id — perfil público da loja
exports.getPublicStore = async (req, res) => {
    try {
        const store = await Store.findByPk(req.params.id, { attributes: [...PUBLIC_STORE_ATTRS, 'ownerId', 'isActive'] });
        if (!store || !store.isActive) return res.status(404).json({ message: 'Loja não encontrada.' });
        store.increment('views').catch(() => {});

        const [ratings, counts, sold] = await Promise.all([
            storeRatings([store.id]),
            storeProductCounts([store.id]),
            Order.count({ where: { storeId: store.id, status: { [Op.ne]: 'cancelado' } } }),
        ]);

        res.json({
            ...store.toJSON(),
            rating: ratings[store.id]?.rating ?? null,
            reviewCount: ratings[store.id]?.reviewCount ?? 0,
            productCount: counts[store.id] || 0,
            orderCount: sold,
        });
    } catch (error) {
        console.error('Erro ao buscar loja:', error);
        res.status(500).json({ message: 'Erro ao buscar loja.' });
    }
};

// POST /stores — desactivado: as lojas são criadas pela equipa ao aprovar a candidatura (KYC).
// Ver controllers/sellerApplication.js.
exports.createStore = async (req, res) => {
    res.status(403).json({ code: 'APPLICATION_REQUIRED', message: 'Para vender na DUBANING, envie a sua candidatura em Conta → Vender na DUBANING.' });
};

exports.getMyStore = async (req, res) => {
    try {
        const store = await Store.findOne({
            where: { ownerId: req.user.id },
            include: ['products']
        });

        if (!store) {
            return res.status(404).json({ message: 'Loja não encontrada.' });
        }

        res.json(store);
    } catch (error) {
        res.status(500).json({ message: 'Erro ao buscar loja.' });
    }
};

exports.updateStore = async (req, res) => {
    try {
        const { name, description, city, province, logoUrl, category, address, phone, lat, lng } = req.body;
        const store = await Store.findOne({ where: { ownerId: req.user.id } });

        if (!store) {
            return res.status(404).json({ message: 'Loja não encontrada.' });
        }

        const data = { name, description, city, province, logoUrl, category, address, phone, lat, lng };
        // Dados fiscais (faturas) e cotações
        const b = req.body;
        if (b.legalName !== undefined) data.legalName = String(b.legalName || '').trim().slice(0, 150) || null;
        if (b.nuit !== undefined) {
            const nuit = String(b.nuit || '').replace(/\D/g, '');
            if (nuit && nuit.length !== 9) return res.status(400).json({ message: 'O NUIT tem 9 dígitos.' });
            data.nuit = nuit || null;
        }
        if (b.vatRegime !== undefined) {
            if (!['normal', 'simplificado', 'isento'].includes(b.vatRegime)) return res.status(400).json({ message: 'Regime de IVA inválido.' });
            data.vatRegime = b.vatRegime;
        }
        if (b.vatExemptionReason !== undefined) data.vatExemptionReason = String(b.vatExemptionReason || '').trim().slice(0, 200) || null;
        if (b.invoiceFooter !== undefined) data.invoiceFooter = String(b.invoiceFooter || '').trim().slice(0, 500) || null;
        if (b.acceptsQuotes !== undefined) data.acceptsQuotes = !!b.acceptsQuotes;
        if (data.vatRegime === 'normal' && !(data.nuit ?? store.nuit)) return res.status(400).json({ message: 'Para liquidar IVA indique o NUIT da empresa.' });
        Object.keys(data).forEach(k => data[k] === undefined && delete data[k]);
        await store.update(data);
        res.json(store);
    } catch (error) {
        console.error('Erro ao atualizar loja:', error);
        res.status(500).json({ message: 'Erro ao atualizar loja.' });
    }
};

exports.getDashboardStats = async (req, res) => {
    try {
        const store = await Store.findOne({ where: { ownerId: req.user.id } });
        if (!store) return res.status(404).json({ message: 'Loja não encontrada.' });

        const now = new Date();
        const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 13));
        const where = { storeId: store.id };

        const [byStatus, daily, products, topRows, ratings, recent] = await Promise.all([
            Order.findAll({ attributes: ['status', [fn('COUNT', col('id')), 'n'], [fn('SUM', col('total')), 'v']], where, group: ['status'], raw: true }),
            Order.findAll({
                attributes: [[fn('DATE_FORMAT', col('created_at'), '%Y-%m-%d'), 'day'], [fn('COUNT', col('id')), 'orders'], [fn('SUM', col('total')), 'value']],
                where: { ...where, createdAt: { [Op.gte]: since }, status: { [Op.ne]: 'cancelado' } },
                group: [fn('DATE_FORMAT', col('created_at'), '%Y-%m-%d')], raw: true,
            }),
            Product.findAll({ where, attributes: ['id', 'name', 'stock', 'images', 'isActive', 'price', 'discount', 'views'] }),
            OrderItem.findAll({
                attributes: ['productId', [fn('SUM', col('quantity')), 'qty'], [fn('SUM', literal('quantity * price')), 'value']],
                include: [{ model: Order, as: 'order', attributes: [], where: { ...where, status: { [Op.ne]: 'cancelado' } } }],
                group: ['productId'], order: [[literal('qty'), 'DESC']], limit: 5, raw: true,
            }),
            storeRatings([store.id]),
            Order.findAll({
                where, order: [['createdAt', 'DESC']], limit: 6,
                attributes: ['id', 'status', 'total', 'customerName', 'deliveryCity', 'createdAt'],
                include: [{ model: OrderItem, as: 'items', attributes: ['productName', 'quantity'] }],
            }),
        ]);

        const st = Object.fromEntries(byStatus.map(r => [r.status, { count: Number(r.n), value: Number(r.v) || 0 }]));
        const sum = (keys, f) => keys.reduce((a, k) => a + (st[k]?.[f] || 0), 0);
        const series = [];
        for (let i = 0; i < 14; i++) {
            const key = new Date(since.getTime() + i * 86400000).toISOString().slice(0, 10);
            const row = daily.find(r => r.day === key);
            series.push({ day: key, orders: Number(row?.orders || 0), value: Number(row?.value || 0) });
        }
        const byId = Object.fromEntries(products.map(p => [p.id, p]));
        const totalOrders = sum(Object.keys(st), 'count');
        const views = store.views || 0;

        res.json({
            store: { id: store.id, name: store.name, verified: store.verified, isActive: store.isActive },
            revenue: st.entregue?.value || 0,
            pendingRevenue: sum(['novo', 'confirmado', 'preparacao', 'enviado', 'em_rota'], 'value'),
            orders: totalOrders,
            ordersByStatus: Object.fromEntries(Object.entries(st).map(([k, v]) => [k, v.count])),
            products: products.filter(p => p.isActive).length,
            productsTotal: products.length,
            views,
            rating: ratings[store.id]?.rating ?? null,
            reviewCount: ratings[store.id]?.reviewCount ?? 0,
            series,
            todo: {
                toConfirm: st.novo?.count || 0,
                toShip: (st.confirmado?.count || 0) + (st.preparacao?.count || 0),
                lowStock: products.filter(p => p.isActive && p.stock > 0 && p.stock <= 5).length,
                outOfStock: products.filter(p => p.isActive && p.stock <= 0).length,
                noPhoto: products.filter(p => !p.images?.length).length,
            },
            topProducts: topRows.filter(r => byId[r.productId]).map(r => ({
                id: r.productId, name: byId[r.productId].name, image: byId[r.productId].images?.[0] || null,
                stock: byId[r.productId].stock, sold: Number(r.qty), value: Number(r.value),
            })),
            lowStock: products.filter(p => p.isActive && p.stock <= 5).sort((a, b) => a.stock - b.stock).slice(0, 5)
                .map(p => ({ id: p.id, name: p.name, stock: p.stock, image: p.images?.[0] || null })),
            recentOrders: recent,
        });
    } catch (error) {
        console.error('Erro ao buscar estatísticas do dashboard:', error);
        res.status(500).json({ message: 'Erro ao buscar estatísticas.' });
    }
};

exports.getStoreWallet = async (req, res) => {
    try {
        const store = await Store.findOne({ where: { ownerId: req.user.id } });
        if (!store) {
            return res.status(404).json({ message: 'Loja não encontrada.' });
        }
        const { commissionPct = 0, payoutDays = 0 } = await getSettings();
        const now = Date.now();

        const orders = await Order.findAll({
            where: { storeId: store.id, status: { [Op.ne]: 'cancelado' } },
            attributes: ['id', 'status', 'total', 'subtotal', 'shippingFee', 'paymentMethod', 'deliveredAt', 'updatedAt', 'createdAt'],
            order: [['createdAt', 'DESC']],
        });

        // available: entregue e já passou o prazo de retenção · releasing: entregue, ainda retido
        // inProgress: pedido ainda não entregue (valor esperado, pode ser cancelado)
        let available = 0, releasing = 0, inProgress = 0, commissionTotal = 0;
        const transactions = orders.map((order) => {
            const parts = split(order, commissionPct);
            const release = releaseDate(order, payoutDays);
            let status;
            if (order.status === 'entregue') {
                commissionTotal += parts.commission;
                if (release && release.getTime() <= now) { available += parts.net; status = 'completed'; }
                else { releasing += parts.net; status = 'releasing'; }
            } else {
                inProgress += parts.net;
                status = 'processing';
            }
            return {
                id: order.id,
                date: order.createdAt.toISOString().split('T')[0],
                type: `Venda #${order.id}`,
                gross: parts.products,
                commission: parts.commission,
                amount: parts.net,
                paymentMethod: order.paymentMethod,
                releaseDate: release ? release.toISOString().split('T')[0] : null,
                status,
            };
        });

        // Ainda não existe sistema de levantamentos: nada foi levantado
        const totalWithdrawn = 0;

        res.json({
            balance: {
                available: round2(available - totalWithdrawn),
                pending: round2(releasing + inProgress),
                releasing: round2(releasing),
                in_progress: round2(inProgress),
                total_withdrawn: totalWithdrawn,
                commission_paid: round2(commissionTotal),
            },
            commissionPct,
            payoutDays,
            transactions: transactions.slice(0, 20),
        });
    } catch (error) {
        console.error('Erro ao buscar carteira da loja:', error);
        res.status(500).json({ message: 'Erro ao buscar dados da carteira.' });
    }
};
