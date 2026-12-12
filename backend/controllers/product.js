const { Op, fn, col } = require('sequelize');
const { Product, Store, Review, OrderItem } = require('../database/models');
const { CATEGORIES, resolveCategory } = require('../config/catalog');

const STORE_PUBLIC_ATTRS = ['id', 'name', 'logoUrl', 'city', 'province', 'verified', 'type', 'category', 'acceptsQuotes'];

// Agrega avaliação média, nº de avaliações e unidades vendidas para uma lista de produtos
async function attachStats(products) {
    const list = Array.isArray(products) ? products : [products];
    const ids = list.map(p => p.id);
    if (ids.length === 0) return [];

    const [ratings, sales] = await Promise.all([
        Review.findAll({
            attributes: ['productId', [fn('AVG', col('rating')), 'avg'], [fn('COUNT', col('id')), 'count']],
            where: { productId: ids },
            group: ['productId'],
            raw: true,
        }),
        OrderItem.findAll({
            attributes: ['productId', [fn('SUM', col('quantity')), 'sold']],
            where: { productId: ids },
            group: ['productId'],
            raw: true,
        }),
    ]);

    const ratingMap = Object.fromEntries(ratings.map(r => [r.productId, r]));
    const soldMap = Object.fromEntries(sales.map(s => [s.productId, Number(s.sold) || 0]));

    return list.map(p => {
        const json = p.toJSON ? p.toJSON() : p;
        const r = ratingMap[json.id];
        return {
            ...json,
            finalPrice: Math.max(0, json.price - (json.discount || 0)),
            rating: r ? Math.round(Number(r.avg) * 10) / 10 : null,
            reviewCount: r ? Number(r.count) : 0,
            sold: soldMap[json.id] || 0,
        };
    });
}

exports.attachStats = attachStats;

async function getOwnStore(req, res) {
    const store = await Store.findOne({ where: { ownerId: req.user.id } });
    if (!store) {
        res.status(403).json({ message: 'Você precisa ter uma loja para gerir produtos.' });
        return null;
    }
    return store;
}

function pickProductFields(body) {
    const { name, description, price, stock, category, images, variations, discount, isActive } = body;
    const data = { name, description, price, stock, images, variations, discount, isActive };
    if (category !== undefined) data.category = resolveCategory(category);
    // Só fotos carregadas na plataforma (/uploads/...) ou URLs http(s); máximo 8
    if (Array.isArray(images)) {
        data.images = images
            .filter((u) => typeof u === 'string' && (/^\/uploads\/[\w/.-]+$/.test(u) || /^https?:\/\//i.test(u)))
            .slice(0, 8);
    }
    Object.keys(data).forEach(k => data[k] === undefined && delete data[k]);
    return data;
}

exports.createProduct = async (req, res) => {
    try {
        const store = await getOwnStore(req, res);
        if (!store) return;

        const data = pickProductFields(req.body);
        if (!data.name || !(Number(data.price) > 0)) {
            return res.status(400).json({ message: 'Nome e preço válido são obrigatórios.' });
        }
        if (data.discount && Number(data.discount) >= Number(data.price)) {
            return res.status(400).json({ message: 'O desconto deve ser inferior ao preço.' });
        }
        if (!data.images?.length) {
            return res.status(400).json({ message: 'Adicione pelo menos uma foto do produto.' });
        }

        const product = await Product.create({ ...data, storeId: store.id });
        res.status(201).json(product);
    } catch (error) {
        console.error('Erro ao criar produto:', error);
        res.status(500).json({ message: 'Erro ao criar produto.' });
    }
};

exports.getStoreProducts = async (req, res) => {
    try {
        const store = await Store.findOne({ where: { ownerId: req.user.id } });
        if (!store) {
            return res.status(404).json({ message: 'Loja não encontrada.' });
        }

        const products = await Product.findAll({ where: { storeId: store.id }, order: [['createdAt', 'DESC']] });
        res.json(await attachStats(products));
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erro ao buscar produtos.' });
    }
};

exports.updateProduct = async (req, res) => {
    try {
        const store = await getOwnStore(req, res);
        if (!store) return;

        const product = await Product.findOne({ where: { id: req.params.id, storeId: store.id } });
        if (!product) {
            return res.status(404).json({ message: 'Produto não encontrado ou proprietário incorreto.' });
        }

        const data = pickProductFields(req.body);
        if (data.images && !data.images.length) {
            return res.status(400).json({ message: 'O produto precisa de pelo menos uma foto.' });
        }
        await product.update(data);
        res.json(product);
    } catch (error) {
        console.error('Erro ao atualizar produto:', error);
        res.status(500).json({ message: 'Erro ao atualizar produto.' });
    }
};

exports.deleteProduct = async (req, res) => {
    try {
        const store = await getOwnStore(req, res);
        if (!store) return;

        const product = await Product.findOne({ where: { id: req.params.id, storeId: store.id } });
        if (!product) {
            return res.status(404).json({ message: 'Produto não encontrado.' });
        }

        await product.destroy();
        res.json({ message: 'Produto removido com sucesso.' });
    } catch (error) {
        console.error('Erro ao remover produto:', error);
        res.status(500).json({ message: 'Erro ao remover produto.' });
    }
};

/**
 * GET /products
 * Query: q, category (slug|nome), province, city, storeId, minPrice, maxPrice,
 *        deals=1 (só com desconto), inStock=1, sort (relevance|newest|price_asc|price_desc|discount|best_selling|rating),
 *        page (1..), limit (1..60)
 * Resposta: { items, total, page, pages, limit }
 */
exports.getAllProducts = async (req, res) => {
    try {
        const {
            q, category, province, city, storeId, minPrice, maxPrice,
            deals, inStock, sort = 'relevance', verified,
        } = req.query;
        const limit = Math.min(60, Math.max(1, parseInt(req.query.limit, 10) || 24));
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);

        const where = { isActive: true };
        const storeWhere = { isActive: true }; // lojas suspensas não aparecem

        if (q && q.trim()) {
            const term = `%${q.trim()}%`;
            where[Op.or] = [
                { name: { [Op.like]: term } },
                { description: { [Op.like]: term } },
                { category: { [Op.like]: term } },
            ];
        }
        if (category) where.category = resolveCategory(category);
        if (storeId) where.storeId = storeId;
        if (deals === '1' || deals === 'true') where.discount = { [Op.gt]: 0 };
        if (inStock === '1' || inStock === 'true') where.stock = { [Op.gt]: 0 };

        // Filtro de preço sobre o preço final (price - discount)
        const priceConds = [];
        const finalPriceExpr = Product.sequelize.literal('(`Product`.`price` - COALESCE(`Product`.`discount`, 0))');
        if (minPrice && !isNaN(minPrice)) priceConds.push(Product.sequelize.where(finalPriceExpr, Op.gte, Number(minPrice)));
        if (maxPrice && !isNaN(maxPrice)) priceConds.push(Product.sequelize.where(finalPriceExpr, Op.lte, Number(maxPrice)));
        if (priceConds.length) where[Op.and] = priceConds;

        if (province) storeWhere.province = province;
        if (city) storeWhere.city = city;
        if (verified === '1' || verified === 'true') storeWhere.verified = true;

        const orderMap = {
            newest: [['createdAt', 'DESC']],
            price_asc: [[finalPriceExpr, 'ASC']],
            price_desc: [[finalPriceExpr, 'DESC']],
            discount: [[Product.sequelize.literal('(COALESCE(`Product`.`discount`, 0) / `Product`.`price`)'), 'DESC']],
            best_selling: [[Product.sequelize.literal('(SELECT COALESCE(SUM(oi.quantity),0) FROM order_items oi WHERE oi.product_id = `Product`.`id`)'), 'DESC']],
            rating: [[Product.sequelize.literal('(SELECT COALESCE(AVG(r.rating),0) FROM reviews r WHERE r.product_id = `Product`.`id`)'), 'DESC']],
            relevance: [['createdAt', 'DESC']],
        };

        const { rows, count } = await Product.findAndCountAll({
            where,
            include: [{
                model: Store,
                as: 'store',
                attributes: STORE_PUBLIC_ATTRS,
                where: Object.keys(storeWhere).length ? storeWhere : undefined,
                required: Object.keys(storeWhere).length > 0,
            }],
            order: orderMap[sort] || orderMap.relevance,
            limit,
            offset: (page - 1) * limit,
            distinct: true,
        });

        res.json({
            items: await attachStats(rows),
            total: count,
            page,
            pages: Math.max(1, Math.ceil(count / limit)),
            limit,
        });
    } catch (error) {
        console.error('Erro ao buscar produtos:', error);
        res.status(500).json({ message: 'Erro ao buscar produtos.' });
    }
};

exports.getProductById = async (req, res) => {
    try {
        const product = await Product.findByPk(req.params.id, {
            include: [{ model: Store, as: 'store', attributes: [...STORE_PUBLIC_ATTRS, 'ownerId', 'description', 'createdAt', 'isActive', 'lat', 'lng'] }],
        });
        if (!product || !product.isActive || product.store?.isActive === false) {
            return res.status(404).json({ message: 'Produto não encontrado.' });
        }

        product.increment('views').catch(() => {});
        Store.increment('views', { where: { id: product.storeId } }).catch(() => {});

        const [withStats] = await attachStats([product]);

        const [storeRating, storeProductCount, related] = await Promise.all([
            Review.findOne({
                attributes: [[fn('AVG', col('rating')), 'avg'], [fn('COUNT', col('id')), 'count']],
                where: { storeId: product.storeId },
                raw: true,
            }),
            Product.count({ where: { storeId: product.storeId, isActive: true } }),
            Product.findAll({
                where: { category: product.category, id: { [Op.ne]: product.id }, isActive: true },
                include: [{ model: Store, as: 'store', attributes: STORE_PUBLIC_ATTRS }],
                limit: 10,
                order: [['createdAt', 'DESC']],
            }),
        ]);

        withStats.store = {
            ...withStats.store,
            rating: storeRating?.avg ? Math.round(Number(storeRating.avg) * 10) / 10 : null,
            reviewCount: Number(storeRating?.count || 0),
            productCount: storeProductCount,
        };

        res.json({ ...withStats, related: await attachStats(related) });
    } catch (error) {
        console.error('Erro ao buscar produto:', error);
        res.status(500).json({ message: 'Erro ao buscar produto.' });
    }
};

exports.getCategories = async (req, res) => {
    try {
        const counts = await Product.findAll({
            attributes: ['category', [fn('COUNT', col('id')), 'count']],
            where: { isActive: true },
            group: ['category'],
            raw: true,
        });
        const map = Object.fromEntries(counts.map(c => [c.category, Number(c.count)]));
        res.json(CATEGORIES.map(c => ({ ...c, count: map[c.name] || 0 })));
    } catch (error) {
        console.error('Erro ao buscar categorias:', error);
        res.status(500).json({ message: 'Erro ao buscar categorias.' });
    }
};

// POST /products/:id/duplicate — cria uma cópia (escondida) para o vendedor editar
exports.duplicateProduct = async (req, res) => {
    try {
        const store = await getOwnStore(req, res);
        if (!store) return;
        const original = await Product.findOne({ where: { id: req.params.id, storeId: store.id } });
        if (!original) return res.status(404).json({ message: 'Produto não encontrado.' });
        const { id, createdAt, updatedAt, ...data } = original.toJSON();
        for (const k of ['rating', 'reviewCount', 'soldCount', 'views', 'sales']) delete data[k];
        const copy = await Product.create({ ...data, name: `${original.name} (cópia)`.slice(0, 255), isActive: false, storeId: store.id });
        res.status(201).json(copy);
    } catch (error) {
        console.error('Erro ao duplicar produto:', error);
        res.status(500).json({ message: 'Erro ao duplicar produto.' });
    }
};
