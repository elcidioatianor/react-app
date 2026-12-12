const { Report, Product, Store, User } = require('../database/models');
const { audit } = require('../services/audit');
const { notify } = require('../services/orderEvents');

const REASONS = {
    fraud: 'Fraude ou burla',
    counterfeit: 'Produto falsificado',
    prohibited: 'Produto proibido',
    wrong_info: 'Informação enganosa',
    offensive: 'Conteúdo ofensivo',
    other: 'Outro',
};

// POST /reports { targetType, targetId, reason, details }
exports.create = async (req, res) => {
    const { targetType, reason } = req.body;
    const targetId = Number(req.body.targetId);
    if (!['product', 'store'].includes(targetType) || !targetId) return res.status(400).json({ message: 'Denúncia inválida.' });
    if (!REASONS[reason]) return res.status(400).json({ message: 'Escolha o motivo.' });
    const target = await (targetType === 'product' ? Product : Store).findByPk(targetId);
    if (!target) return res.status(404).json({ message: 'Não encontrado.' });
    const dup = await Report.findOne({ where: { reporterId: req.user.id, targetType, targetId, status: 'open' } });
    if (dup) return res.json({ ok: true, message: 'Já recebemos a sua denúncia. Obrigado.' });
    const r = await Report.create({ reporterId: req.user.id, targetType, targetId, reason, details: String(req.body.details || '').slice(0, 500) });
    const admins = await User.findAll({ where: { role: 'admin' }, attributes: ['id'] });
    await Promise.all(admins.map((a) => notify(a.id, { type: 'info', title: 'Nova denúncia', body: `${REASONS[reason]} · ${targetType === 'product' ? 'produto' : 'loja'} #${targetId}`, link: '/admin/reports' })));
    res.status(201).json({ ok: true, id: r.id, message: 'Obrigado. A equipa DUBANING vai analisar.' });
};

exports.reasons = (req, res) => res.json(Object.entries(REASONS).map(([id, label]) => ({ id, label })));

// GET /admin/reports?status=open
exports.adminList = async (req, res) => {
    const rows = await Report.findAll({
        where: req.query.status ? { status: req.query.status } : {},
        include: [{ model: User, as: 'reporter', attributes: ['id', 'name'] }],
        order: [['createdAt', 'DESC']], limit: 200,
    });
    const pIds = rows.filter((r) => r.targetType === 'product').map((r) => r.targetId);
    const sIds = rows.filter((r) => r.targetType === 'store').map((r) => r.targetId);
    const [products, stores] = await Promise.all([Product.findAll({ where: { id: pIds }, attributes: ['id', 'name', 'isActive'] }), Store.findAll({ where: { id: sIds }, attributes: ['id', 'name', 'isActive'] })]);
    res.json(rows.map((r) => {
        const t = (r.targetType === 'product' ? products : stores).find((x) => x.id === r.targetId);
        return { ...r.toJSON(), reasonLabel: REASONS[r.reason], targetName: t?.name, targetActive: t?.isActive };
    }));
};

// POST /admin/reports/:id/resolve { status: resolved|dismissed, resolution, suspend: bool }
exports.adminResolve = async (req, res) => {
    const r = await Report.findByPk(req.params.id);
    if (!r) return res.status(404).json({ message: 'Denúncia não encontrada.' });
    const status = req.body.status === 'dismissed' ? 'dismissed' : 'resolved';
    if (req.body.suspend) {
        await (r.targetType === 'product' ? Product : Store).update({ isActive: false }, { where: { id: r.targetId } });
    }
    await r.update({ status, resolution: String(req.body.resolution || '').slice(0, 255), resolvedBy: req.user.id });
    // Fecha as outras denúncias abertas do mesmo alvo
    await Report.update({ status, resolution: r.resolution, resolvedBy: req.user.id }, { where: { targetType: r.targetType, targetId: r.targetId, status: 'open' } });
    await audit(req, 'report.resolve', r.targetType, r.targetId, { reportId: r.id, status, suspend: !!req.body.suspend });
    req._audited = true;
    res.json(r);
};
