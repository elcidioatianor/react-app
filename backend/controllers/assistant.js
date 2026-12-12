/**
 * Assistente (chat com bot + passagem para atendente humano).
 *  scope 'platform': público, gratuito, atendentes = admins DUBANING
 *  scope 'store':    pacote pago da loja, atendente = dono da loja
 */
const { Op } = require('sequelize');
const { AssistantConversation, Store, User, AiUsage, sequelize } = require('../database/models');
const { notify } = require('../services/orderEvents');
const { getSettings } = require('../services/settings');
const ledger = require('../services/ledger');
const { audit } = require('../services/audit');
const ai = require('../services/ai/assistant');
const drivers = require('../services/ai/drivers');

const MAX_MESSAGES = 200;
const fail = (res, code, message, extra) => res.status(code).json({ message, ...extra });
const GUEST = /^[A-Za-z0-9_-]{16,48}$/;
const clean = (v, n) => String(v ?? '').replace(/\s+$/g, '').trim().slice(0, n);
const daily = new Map(); // limite diário por visitante/utilizador (memória do processo)

function planActive(store) {
    return !!(store?.aiEnabled && store.aiPlanUntil && new Date(store.aiPlanUntil) > new Date());
}
async function botAvailable(store) {
    const s = await getSettings();
    return s.aiAssistantEnabled !== false && planActive(store);
}

function push(conv, msg) {
    conv.messages = [...(conv.messages || []), { at: new Date(), ...msg }].slice(-MAX_MESSAGES);
    conv.lastMessageAt = new Date();
}

/** Vista para o cliente (sem notas internas). */
function clientView(c, { after } = {}) {
    const msgs = (c.messages || []).map((m, i) => ({ ...m, i })).filter((m) => m.role !== 'note' && (after == null || m.i > after));
    return { id: c.id, scope: c.scope, storeId: c.storeId, status: c.status, messages: msgs, unread: c.unreadForUser };
}

function owns(c, req, guestKey) {
    if (req.user && c.userId === req.user.id) return true;
    return !c.userId && guestKey && c.guestKey === guestKey;
}

async function agentsFor(conv) {
    if (conv.scope === 'store') {
        const store = await Store.findByPk(conv.storeId, { attributes: ['ownerId'] });
        return store ? [store.ownerId] : [];
    }
    return (await User.findAll({ where: { role: 'admin' }, attributes: ['id'] })).map((u) => u.id);
}

function hitDaily(key, limit) {
    const day = new Date().toISOString().slice(0, 10);
    const k = `${day}:${key}`;
    const n = (daily.get(k) || 0) + 1;
    daily.set(k, n);
    if (daily.size > 50000) for (const kk of daily.keys()) if (!kk.startsWith(day)) daily.delete(kk);
    return n > limit;
}

// ---------- Cliente ----------

exports.storeInfo = async (req, res) => {
    const store = await Store.findByPk(req.params.id, { attributes: ['id', 'name', 'logoUrl', 'aiEnabled', 'aiPlanUntil', 'isActive'] });
    if (!store || !store.isActive) return fail(res, 404, 'Loja não encontrada.');
    res.json({ storeId: store.id, name: store.name, logoUrl: store.logoUrl, botAvailable: await botAvailable(store) });
};

exports.status = async (req, res) => {
    const s = await getSettings();
    res.json({ enabled: s.aiAssistantEnabled !== false, mode: drivers.provider() === 'simulated' ? 'simulated' : 'ai' });
};

exports.send = async (req, res) => {
    const s = await getSettings();
    const text = clean(req.body.text, 1500);
    if (!text) return fail(res, 400, 'Escreva uma mensagem.');
    const guestKey = req.user ? null : String(req.body.guestKey || '');
    if (!req.user && !GUEST.test(guestKey)) return fail(res, 400, 'Sessão do assistente inválida.');
    const scope = req.body.scope === 'store' ? 'store' : 'platform';
    let store = null;
    if (scope === 'store') {
        store = await Store.findByPk(req.body.storeId);
        if (!store || !store.isActive) return fail(res, 404, 'Loja não encontrada.');
    } else if (s.aiAssistantEnabled === false) return fail(res, 403, 'O assistente está desactivado.');
    if (hitDaily(req.user ? `u${req.user.id}` : `g${guestKey}:${req.ip}`, Number(s.aiPublicDailyLimit) || 40)) return fail(res, 429, 'Atingiu o limite diário de mensagens ao assistente. Use "Falar com atendente" ou tente amanhã.');

    let conv = null;
    if (req.body.conversationId) {
        conv = await AssistantConversation.findByPk(req.body.conversationId);
        if (conv && (!owns(conv, req, guestKey) || conv.scope !== scope || (scope === 'store' && conv.storeId !== store.id))) conv = null;
        if (conv?.status === 'closed') conv = null;
    }
    if (!conv) {
        if (scope === 'store' && !(await botAvailable(store))) return fail(res, 409, 'Esta loja não tem assistente activo. Use o chat da loja.', { code: 'BOT_UNAVAILABLE' });
        conv = AssistantConversation.build({ scope, storeId: store?.id || null, userId: req.user?.id || null, guestKey, status: 'bot', messages: [], context: req.body.context && typeof req.body.context === 'object' ? { productId: Number(req.body.context.productId) || null, page: clean(req.body.context.page, 120) } : null });
    }
    const before = (conv.messages || []).length;
    push(conv, { role: 'user', text });

    // Com um atendente: a mensagem vai só para a pessoa
    if (conv.status === 'waiting_human' || conv.status === 'human') {
        conv.unreadForAgent += 1;
        await conv.save();
        if (conv.status === 'human' && conv.assignedTo) await notify(conv.assignedTo, { type: 'info', title: 'Nova mensagem no atendimento', body: text.slice(0, 120), link: conv.scope === 'store' ? '/seller/assistant' : '/admin/support' });
        return res.json({ conversation: clientView(conv, { after: before - 1 }), conversationId: conv.id });
    }
    // Bot da loja: o pacote pode ter expirado entretanto → passa ao vendedor
    if (scope === 'store' && !(await botAvailable(store))) {
        conv.status = 'waiting_human';
        conv.handoffAt = new Date();
        conv.handoffReason = 'Assistente da loja indisponível';
        conv.unreadForAgent += 1;
        push(conv, { role: 'system', text: 'Passámos a conversa para a equipa da loja. Responderão aqui assim que possível.' });
        await conv.save();
        await notify(store.ownerId, { type: 'info', title: 'Cliente à espera no assistente', body: text.slice(0, 120), link: '/seller/assistant' });
        return res.json({ conversation: clientView(conv, { after: before - 1 }), conversationId: conv.id });
    }

    const user = req.user ? await User.findByPk(req.user.id, { attributes: ['id', 'name'] }) : null;
    const r = await ai.reply({ conversation: conv, store, user });
    push(conv, { role: 'assistant', text: r.text, products: r.products.length ? r.products : undefined, handoff: r.handoffSuggested || undefined, mode: r.mode });
    await conv.save();
    res.json({ conversation: clientView(conv, { after: before - 1 }), conversationId: conv.id, handoffSuggested: r.handoffSuggested });
};

exports.get = async (req, res) => {
    const conv = await AssistantConversation.findByPk(req.params.id);
    const guestKey = String(req.query.guestKey || '');
    if (!conv || !owns(conv, req, guestKey)) return fail(res, 404, 'Conversa não encontrada.');
    const after = req.query.after != null ? Number(req.query.after) : null;
    if (conv.unreadForUser) await conv.update({ unreadForUser: 0 });
    res.json({ conversation: clientView(conv, { after: Number.isFinite(after) ? after : null }) });
};

/** Conversa mais recente do utilizador (para retomar noutro dispositivo). */
exports.latest = async (req, res) => {
    const guestKey = String(req.query.guestKey || '');
    const where = { scope: req.query.scope === 'store' ? 'store' : 'platform', status: { [Op.ne]: 'closed' } };
    if (where.scope === 'store') where.storeId = Number(req.query.storeId) || 0;
    if (req.user) where.userId = req.user.id;
    else if (GUEST.test(guestKey)) Object.assign(where, { guestKey, userId: null });
    else return res.json({ conversation: null });
    const conv = await AssistantConversation.findOne({ where, order: [['lastMessageAt', 'DESC']] });
    res.json({ conversation: conv ? clientView(conv) : null });
};

exports.handoff = async (req, res) => {
    const conv = await AssistantConversation.findByPk(req.params.id);
    const guestKey = String(req.body.guestKey || '');
    if (!conv || !owns(conv, req, guestKey)) return fail(res, 404, 'Conversa não encontrada.');
    if (conv.status === 'closed') return fail(res, 409, 'A conversa foi encerrada.');
    if (conv.status === 'waiting_human' || conv.status === 'human') return res.json({ conversation: clientView(conv) });
    if (!req.user) {
        conv.guestName = clean(req.body.name, 80) || null;
        conv.guestPhone = clean(req.body.phone, 20) || null;
    }
    const before = conv.messages.length;
    conv.status = 'waiting_human';
    conv.handoffAt = new Date();
    conv.handoffReason = clean(req.body.reason, 300) || 'Cliente pediu atendente';
    conv.unreadForAgent += 1;
    push(conv, { role: 'system', text: conv.scope === 'store' ? 'Chamámos a equipa da loja. Responderão aqui assim que possível.' : 'Chamámos um atendente DUBANING. Responderemos aqui assim que possível (horário comercial).' });
    await conv.save();
    const who = req.user ? (await User.findByPk(req.user.id, { attributes: ['name'] }))?.name : conv.guestName || 'Visitante';
    for (const id of await agentsFor(conv)) await notify(id, { type: 'info', title: 'Cliente pede atendimento', body: `${who}: ${conv.handoffReason}`.slice(0, 160), link: conv.scope === 'store' ? '/seller/assistant' : '/admin/support' });
    res.json({ conversation: clientView(conv, { after: before - 1 }) });
};

// ---------- Atendentes (admin / vendedor) ----------

async function agentScope(req) {
    if (req.query.scope === 'store' || req.body?.scope === 'store' || req.user.role !== 'admin') {
        const store = await Store.findOne({ where: { ownerId: req.user.id }, attributes: ['id', 'name'] });
        return store ? { scope: 'store', storeId: store.id } : null;
    }
    return { scope: 'platform', storeId: null };
}

async function loadForAgent(req, res) {
    const conv = await AssistantConversation.findByPk(req.params.id);
    if (!conv) { fail(res, 404, 'Conversa não encontrada.'); return null; }
    if (conv.scope === 'platform' && req.user.role === 'admin') return conv;
    if (conv.scope === 'store') {
        const store = await Store.findByPk(conv.storeId, { attributes: ['ownerId'] });
        if (store?.ownerId === req.user.id || req.user.role === 'admin') return conv;
    }
    fail(res, 404, 'Conversa não encontrada.');
    return null;
}

function agentView(c, users = {}) {
    const u = c.userId ? users[c.userId] : null;
    return {
        id: c.id, scope: c.scope, storeId: c.storeId, status: c.status, handoffReason: c.handoffReason, handoffAt: c.handoffAt,
        assignedTo: c.assignedTo, lastMessageAt: c.lastMessageAt, unread: c.unreadForAgent, context: c.context,
        customer: u ? { id: u.id, name: u.name, phone: u.phone } : { name: c.guestName || 'Visitante', phone: c.guestPhone, guest: true },
        preview: (c.messages || []).filter((m) => m.role === 'user').slice(-1)[0]?.text?.slice(0, 120) || '',
        messages: c.messages,
    };
}

exports.inbox = async (req, res) => {
    const sc = await agentScope(req);
    if (!sc) return fail(res, 403, 'Sem acesso.');
    const where = { scope: sc.scope };
    if (sc.storeId) where.storeId = sc.storeId;
    const status = req.query.status || 'pending';
    if (status === 'pending') where.status = ['waiting_human', 'human'];
    else if (status === 'bot') where.status = 'bot';
    else if (status === 'closed') where.status = 'closed';
    const rows = await AssistantConversation.findAll({ where, order: [['lastMessageAt', 'DESC']], limit: 100 });
    const users = Object.fromEntries((await User.findAll({ where: { id: [...new Set(rows.map((r) => r.userId).filter(Boolean))] }, attributes: ['id', 'name', 'phone'] })).map((u) => [u.id, u]));
    const counts = Object.fromEntries((await AssistantConversation.findAll({ where: { scope: sc.scope, ...(sc.storeId ? { storeId: sc.storeId } : {}) }, attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'n']], group: ['status'], raw: true })).map((c) => [c.status, Number(c.n)]));
    res.json({ conversations: rows.map((r) => { const v = agentView(r, users); delete v.messages; return v; }), counts });
};

exports.agentGet = async (req, res) => {
    const conv = await loadForAgent(req, res);
    if (!conv) return;
    if (conv.unreadForAgent) await conv.update({ unreadForAgent: 0 });
    const users = conv.userId ? { [conv.userId]: await User.findByPk(conv.userId, { attributes: ['id', 'name', 'phone'] }) } : {};
    res.json({ conversation: agentView(conv, users) });
};

exports.agentReply = async (req, res) => {
    const conv = await loadForAgent(req, res);
    if (!conv) return;
    const text = clean(req.body.text, 2000);
    if (!text) return fail(res, 400, 'Escreva a resposta.');
    const note = !!req.body.internal;
    const me = await User.findByPk(req.user.id, { attributes: ['id', 'name'] });
    push(conv, { role: note ? 'note' : 'agent', text, by: me.id, byName: me.name?.split(' ')[0] });
    if (!note) {
        conv.status = 'human';
        conv.assignedTo = me.id;
        conv.unreadForUser += 1;
    }
    await conv.save();
    if (!note && conv.userId) await notify(conv.userId, { type: 'info', title: conv.scope === 'store' ? 'Resposta da loja' : 'Resposta do apoio DUBANING', body: text.slice(0, 140), link: conv.scope === 'store' ? `/store/${conv.storeId}` : '/' });
    res.json({ conversation: agentView(conv) });
};

exports.agentClose = async (req, res) => {
    const conv = await loadForAgent(req, res);
    if (!conv) return;
    push(conv, { role: 'system', text: 'Conversa encerrada. Se precisar de mais ajuda, escreva de novo.' });
    conv.status = 'closed';
    conv.unreadForAgent = 0;
    conv.unreadForUser += 1;
    await conv.save();
    res.json({ ok: true });
};

exports.agentToBot = async (req, res) => {
    const conv = await loadForAgent(req, res);
    if (!conv) return;
    push(conv, { role: 'system', text: 'O assistente virtual voltou a responder.' });
    conv.status = 'bot';
    conv.assignedTo = null;
    await conv.save();
    res.json({ ok: true });
};

// ---------- Pacote IA da loja ----------

async function planView(store) {
    const s = await getSettings();
    const usage = await AiUsage.findOne({ where: { storeId: store.id, month: ai.month() } });
    const bal = await ledger.balances('store', store.id);
    return {
        enabled: !!store.aiEnabled, active: planActive(store), until: store.aiPlanUntil, trialUsed: !!store.aiTrialUsed, instructions: store.aiInstructions || '',
        price: Number(s.aiPlanPrice), quota: Number(s.aiPlanQuota), trialDays: Number(s.aiTrialDays), used: usage?.replies || 0,
        available: bal.available, platformEnabled: s.aiAssistantEnabled !== false, mode: drivers.provider() === 'simulated' ? 'simulated' : 'ai',
    };
}

async function myStore(req, res) {
    const store = await Store.findOne({ where: { ownerId: req.user.id } });
    if (!store) fail(res, 404, 'Não tem loja.');
    return store;
}

exports.plan = async (req, res) => {
    const store = await myStore(req, res);
    if (!store) return;
    res.json({ plan: await planView(store) });
};

exports.updatePlan = async (req, res) => {
    const store = await myStore(req, res);
    if (!store) return;
    const data = {};
    if (req.body.instructions !== undefined) data.aiInstructions = clean(req.body.instructions, 4000) || null;
    if (req.body.enabled !== undefined) data.aiEnabled = !!req.body.enabled;
    await store.update(data);
    res.json({ plan: await planView(store) });
};

/** Activa o período experimental (uma vez) ou paga 1 mês com o saldo disponível da carteira. */
exports.subscribe = async (req, res) => {
    const s = await getSettings();
    if (s.aiAssistantEnabled === false) return fail(res, 403, 'O assistente IA está temporariamente indisponível.');
    let result;
    try {
        result = await sequelize.transaction(async (t) => {
            const store = await Store.findOne({ where: { ownerId: req.user.id }, transaction: t, lock: t.LOCK.UPDATE });
            if (!store) { const e = new Error('Não tem loja.'); e.status = 404; throw e; }
            const now = new Date();
            const base = store.aiPlanUntil && new Date(store.aiPlanUntil) > now ? new Date(store.aiPlanUntil) : now;
            if (req.body.trial) {
                if (store.aiTrialUsed) { const e = new Error('O período experimental já foi usado.'); e.status = 409; throw e; }
                await store.update({ aiTrialUsed: true, aiEnabled: true, aiPlanUntil: new Date(base.getTime() + Number(s.aiTrialDays) * 86400000) }, { transaction: t });
                return { store, kind: 'trial' };
            }
            const price = Number(s.aiPlanPrice) || 0;
            const bal = await ledger.balances('store', store.id, { transaction: t });
            if (bal.available < price) { const e = new Error(`Saldo disponível insuficiente (${bal.available.toLocaleString('pt-PT')} MT). O pacote custa ${price.toLocaleString('pt-PT')} MT/mês.`); e.status = 402; throw e; }
            const until = new Date(base.getTime() + 30 * 86400000);
            const note = `Assistente IA até ${until.toLocaleDateString('pt-PT')}`;
            await ledger.post({ accountType: 'store', accountId: store.id, kind: 'ai_plan', amount: -price, note, createdBy: req.user.id }, t);
            await ledger.post({ accountType: 'platform', accountId: 0, kind: 'ai_plan', amount: price, note: `${note} · loja #${store.id}`, createdBy: req.user.id }, t);
            await store.update({ aiEnabled: true, aiPlanUntil: until }, { transaction: t });
            return { store, kind: 'paid', price };
        });
    } catch (e) {
        return fail(res, e.status || 500, e.status ? e.message : 'Não foi possível activar o pacote.');
    }
    await audit(req, `ai_plan.${result.kind}`, 'store', result.store.id, { price: result.price || 0, until: result.store.aiPlanUntil });
    res.json({ plan: await planView(result.store) });
};

/** Admin: activa/prolonga o pacote manualmente (ex.: pago por transferência, cortesia). */
exports.adminSetPlan = async (req, res) => {
    const store = await Store.findByPk(req.params.id);
    if (!store) return fail(res, 404, 'Loja não encontrada.');
    const days = Math.min(366, Math.max(0, parseInt(req.body.days, 10) || 0));
    const now = new Date();
    const base = store.aiPlanUntil && new Date(store.aiPlanUntil) > now ? new Date(store.aiPlanUntil) : now;
    await store.update(days ? { aiEnabled: true, aiPlanUntil: new Date(base.getTime() + days * 86400000) } : { aiPlanUntil: now });
    await audit(req, 'ai_plan.admin', 'store', store.id, { days, note: clean(req.body.note, 200) });
    res.json({ storeId: store.id, aiPlanUntil: store.aiPlanUntil, active: planActive(store) });
};

exports.adminUsage = async (req, res) => {
    const m = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : ai.month();
    const rows = await AiUsage.findAll({ where: { month: m }, order: [['replies', 'DESC']] });
    const stores = Object.fromEntries((await Store.findAll({ where: { id: rows.map((r) => r.storeId).filter(Boolean) }, attributes: ['id', 'name', 'aiPlanUntil'] })).map((s) => [s.id, s]));
    const active = await Store.findAll({ where: { aiEnabled: true, aiPlanUntil: { [Op.gt]: new Date() } }, attributes: ['id', 'name', 'aiPlanUntil', 'aiTrialUsed'] });
    res.json({
        month: m, provider: drivers.provider(), model: drivers.model(),
        usage: rows.map((r) => ({ storeId: r.storeId, store: r.storeId ? stores[r.storeId]?.name : 'Assistente público', replies: r.replies, inputTokens: r.inputTokens, outputTokens: r.outputTokens, cachedTokens: r.cachedTokens })),
        activeStores: active,
    });
};
