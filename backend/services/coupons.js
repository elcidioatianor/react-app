/**
 * Cupões. Calcula o desconto e reparte-o pelas lojas do carrinho (cada loja = um pedido).
 *  - Cupão DUBANING (storeId nulo): a plataforma paga o desconto; o vendedor recebe o valor cheio.
 *  - Cupão de loja: só se aplica aos produtos dessa loja e sai do valor do vendedor.
 */
const { Op } = require('sequelize');
const { Coupon, Order } = require('../database/models');
const { round2 } = require('./earnings');

const fail = (m) => { const e = new Error(m); e.status = 400; throw e; };

/**
 * @param code   código introduzido
 * @param lines  [{ storeId, category, amount }] — amount = preço × quantidade
 * @returns { coupon, total, byStore: { [storeId]: desconto }, platformFunded }
 */
async function evaluate(code, { userId, lines, transaction }) {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) fail('Indique o código do cupão.');
    const coupon = await Coupon.findOne({ where: { code: clean, isActive: true }, transaction });
    if (!coupon) fail('Cupão inválido.');
    const now = new Date();
    if (coupon.startsAt && coupon.startsAt > now) fail('Este cupão ainda não está activo.');
    if (coupon.endsAt && coupon.endsAt < now) fail('Este cupão expirou.');
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) fail('Este cupão já esgotou.');
    if (userId && coupon.perUserLimit) {
        const used = await Order.count({ where: { buyerId: userId, couponCode: coupon.code, status: { [Op.ne]: 'cancelado' } }, distinct: true, col: 'payment_id', transaction });
        if (used >= coupon.perUserLimit) fail('Já usou este cupão.');
    }

    const cats = coupon.categories || [];
    const eligible = lines.filter((l) => (!coupon.storeId || Number(l.storeId) === coupon.storeId) && (!cats.length || cats.includes(l.category)));
    const base = eligible.reduce((a, l) => a + Number(l.amount), 0);
    if (!eligible.length) fail(coupon.storeId ? 'Este cupão só é válido para produtos de outra loja.' : 'Nenhum produto do carrinho é abrangido por este cupão.');
    if (base < Number(coupon.minSubtotal || 0)) fail(`Compra mínima de ${Number(coupon.minSubtotal).toLocaleString('pt-PT')} MT para este cupão.`);

    let total = coupon.type === 'percent' ? base * Number(coupon.value) / 100 : Number(coupon.value);
    if (coupon.maxDiscount) total = Math.min(total, Number(coupon.maxDiscount));
    total = round2(Math.min(total, base));

    // Repartir proporcionalmente pelas lojas
    const perStore = {};
    for (const l of eligible) perStore[l.storeId] = (perStore[l.storeId] || 0) + Number(l.amount);
    const byStore = {};
    let left = total;
    const ids = Object.keys(perStore);
    ids.forEach((id, i) => {
        const v = i === ids.length - 1 ? left : round2(total * perStore[id] / base);
        byStore[id] = round2(v);
        left = round2(left - v);
    });
    return { coupon, total, byStore, platformFunded: !coupon.storeId };
}

module.exports = { evaluate };
