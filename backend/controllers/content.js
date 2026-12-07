const { Op, literal } = require('sequelize');
const { Banner, Campaign, Product, Store } = require('../database/models');
const { attachStats } = require('./product');
const { getSettings, updateSettings } = require('../services/settings');
const { resolveCategory } = require('../config/catalog');

const live = () => {
    const now = new Date();
    return {
        isActive: true,
        [Op.and]: [
            { [Op.or]: [{ startsAt: null }, { startsAt: { [Op.lte]: now } }] },
            { [Op.or]: [{ endsAt: null }, { endsAt: { [Op.gte]: now } }] },
        ],
    };
};

const campaignState = (c) => {
    const now = Date.now();
    if (!c.isActive) return 'inactive';
    if (new Date(c.startsAt) > now) return 'scheduled';
    if (new Date(c.endsAt) < now) return 'ended';
    return 'live';
};

/** Produtos de uma campanha (escolhidos manualmente ou por regra de desconto/categoria). */
async function campaignProducts(c, { limit = 60, offset = 0 } = {}) {
    const rule = { isActive: true };
    const or = [];
    if (c.productIds?.length) or.push({ id: c.productIds });
    const byRule = { [Op.and]: [literal(`discount IS NOT NULL AND price > 0 AND (discount / price) * 100 >= ${Number(c.minDiscountPct) || 0}`)] };
    if (c.categories?.length) byRule.category = c.categories;
    or.push(byRule);
    rule[Op.or] = or;
    const { rows, count } = await Product.findAndCountAll({
        where: rule,
        include: [{ model: Store, as: 'store', attributes: ['id', 'name', 'city', 'province', 'verified'], where: { isActive: true } }],
        order: [[literal('(discount / price)'), 'DESC']],
        limit, offset, distinct: true,
    });
    return { items: await attachStats(rows), total: count };
}

const publicCampaign = (c) => ({
    id: c.id, name: c.name, slug: c.slug, tagline: c.tagline, description: c.description, bannerUrl: c.bannerUrl,
    color: c.color, accent: c.accent, startsAt: c.startsAt, endsAt: c.endsAt, minDiscountPct: c.minDiscountPct, state: campaignState(c),
});

// ---------- Público ----------
exports.home = async (req, res) => {
    try {
        const now = new Date();
        const [banners, campaign, settings] = await Promise.all([
            Banner.findAll({ where: live(), order: [['position', 'ASC'], ['createdAt', 'DESC']], limit: 8 }),
            Campaign.findOne({ where: { isActive: true, featured: true, endsAt: { [Op.gte]: now } }, order: [['startsAt', 'ASC']] }),
            getSettings(),
        ]);
        res.json({ banners, campaign: campaign ? publicCampaign(campaign) : null, settings: publicSettings(settings) });
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: 'Erro ao carregar conteúdos.' });
    }
};

const publicSettings = (s) => ({ ...s });
exports.settings = async (req, res) => res.json(publicSettings(await getSettings()));

exports.campaign = async (req, res) => {
    const c = await Campaign.findOne({ where: { slug: req.params.slug } });
    if (!c || !c.isActive) return res.status(404).json({ message: 'Campanha não encontrada.' });
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const products = campaignState(c) === 'live' ? await campaignProducts(c, { limit: 40, offset: (page - 1) * 40 }) : { items: [], total: 0 };
    res.json({ ...publicCampaign(c), products: products.items, total: products.total, page, pages: Math.max(1, Math.ceil(products.total / 40)) });
};

exports.bannerClick = async (req, res) => {
    Banner.increment('clicks', { where: { id: req.params.id } }).catch(() => {});
    res.status(204).end();
};

// ---------- Administração ----------
const BANNER_FIELDS = ['kicker', 'title', 'text', 'imageUrl', 'ctaLabel', 'link', 'position', 'startsAt', 'endsAt', 'isActive'];
const CAMPAIGN_FIELDS = ['name', 'slug', 'tagline', 'description', 'bannerUrl', 'color', 'accent', 'startsAt', 'endsAt', 'minDiscountPct', 'categories', 'productIds', 'featured', 'isActive'];
const pick = (body, fields) => Object.fromEntries(fields.filter((f) => body[f] !== undefined).map((f) => [f, body[f] === '' ? null : body[f]]));
const safeLink = (l) => !l || /^\/[^/]/.test(l) || l === '/' || /^https?:\/\//i.test(l);

exports.listBanners = async (req, res) => res.json(await Banner.findAll({ order: [['position', 'ASC'], ['createdAt', 'DESC']] }));

exports.saveBanner = async (req, res) => {
    const data = pick(req.body, BANNER_FIELDS);
    const existing = req.params.id ? await Banner.findByPk(req.params.id) : null;
    if (req.params.id && !existing) return res.status(404).json({ message: 'Banner não encontrado.' });
    const merged = { ...(existing?.toJSON() || {}), ...data };
    if (!merged.title || !merged.imageUrl) return res.status(400).json({ message: 'Título e imagem são obrigatórios.' });
    if (!safeLink(merged.link)) return res.status(400).json({ message: 'Link inválido (use /caminho ou https://).' });
    if (merged.startsAt && merged.endsAt && new Date(merged.endsAt) < new Date(merged.startsAt)) return res.status(400).json({ message: 'A data de fim é anterior à de início.' });
    const banner = existing ? await existing.update(data) : await Banner.create(data);
    res.status(existing ? 200 : 201).json(banner);
};

exports.deleteBanner = async (req, res) => {
    await Banner.destroy({ where: { id: req.params.id } });
    res.status(204).end();
};

const slugify = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90);

exports.listCampaigns = async (req, res) => {
    const list = await Campaign.findAll({ order: [['startsAt', 'DESC']] });
    const withCounts = await Promise.all(list.map(async (c) => ({ ...c.toJSON(), state: campaignState(c), productCount: (await campaignProducts(c, { limit: 1 })).total })));
    res.json(withCounts);
};

exports.saveCampaign = async (req, res) => {
    try {
        const data = pick(req.body, CAMPAIGN_FIELDS);
        const existing = req.params.id ? await Campaign.findByPk(req.params.id) : null;
        if (req.params.id && !existing) return res.status(404).json({ message: 'Campanha não encontrada.' });
        const merged = { ...(existing?.toJSON() || {}), ...data };
        if (!merged.name || merged.name.trim().length < 3) return res.status(400).json({ message: 'Indique o nome da campanha.' });
        if (!merged.startsAt || !merged.endsAt || new Date(merged.endsAt) <= new Date(merged.startsAt)) return res.status(400).json({ message: 'Defina datas de início e fim válidas.' });
        data.slug = slugify(data.slug || merged.slug || merged.name);
        if (await Campaign.findOne({ where: { slug: data.slug, ...(existing ? { id: { [Op.ne]: existing.id } } : {}) } })) return res.status(409).json({ message: 'Já existe uma campanha com este endereço (slug).' });
        if (data.categories) data.categories = data.categories.map(resolveCategory).filter(Boolean);
        if (data.productIds) data.productIds = data.productIds.map(Number).filter(Boolean).slice(0, 200);
        if (data.minDiscountPct != null) data.minDiscountPct = Math.max(0, Math.min(90, Number(data.minDiscountPct) || 0));
        const c = existing ? await existing.update(data) : await Campaign.create(data);
        res.status(existing ? 200 : 201).json(c);
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: 'Erro ao guardar campanha.' });
    }
};

exports.deleteCampaign = async (req, res) => {
    await Campaign.destroy({ where: { id: req.params.id } });
    res.status(204).end();
};

exports.adminSettings = async (req, res) => res.json(await getSettings());
exports.saveSettings = async (req, res) => {
    try {
        res.json(await updateSettings(req.body));
    } catch (e) {
        res.status(e.status || 500).json({ message: e.status ? e.message : 'Erro ao guardar definições.' });
    }
};
