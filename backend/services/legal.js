/**
 * Documentos legais versionados e prova de aceitação/assinatura electrónica.
 *
 * - terms e privacy: todos os utilizadores aceitam (registo e sempre que uma versão nova exija).
 * - seller_agreement: o dono da loja assina (candidatura a vendedor e versões novas).
 * - carrier_agreement: os gestores de transportadora assinam.
 * Cada aceitação guarda versão, hash do texto, IP, navegador e, nos contratos, o signatário,
 * a parte contratante e as condições comerciais em vigor (Anexo I).
 */
const crypto = require('crypto');
const { Op } = require('sequelize');
const { LegalDocument, LegalAcceptance, Store, Carrier, sequelize } = require('../database/models');
const { getSettings } = require('./settings');
const DEFAULTS = require('./legal/defaults');

const SLUGS = DEFAULTS.map((d) => d.slug);
const META = Object.fromEntries(DEFAULTS.map((d) => [d.slug, { title: d.title, audience: d.audience }]));
const CONTRACTS = ['seller_agreement', 'carrier_agreement'];

const hashOf = (d) => crypto.createHash('sha256').update([d.slug, d.version, d.title, d.body].join('|')).digest('hex');

/** Carrega os textos base (v1.0) se a base de dados ainda não tiver o documento. */
async function seed() {
    for (const d of DEFAULTS) {
        if (await LegalDocument.count({ where: { slug: d.slug } })) continue;
        const doc = { slug: d.slug, version: '1.0', title: d.title, body: d.body, status: 'published', effectiveAt: new Date(), publishedAt: new Date(), summary: 'Versão inicial.' };
        await LegalDocument.create({ ...doc, contentHash: hashOf(doc) });
    }
}

let seeded = null;
const ready = () => (seeded ||= seed().catch((e) => { seeded = null; throw e; }));

async function current(slug) {
    await ready();
    return LegalDocument.findOne({ where: { slug, status: 'published' }, order: [['publishedAt', 'DESC'], ['id', 'DESC']] });
}

/** Substitui as variáveis da empresa no texto. */
async function fill(body) {
    const s = await getSettings();
    const vars = {
        empresa: s.companyLegalName || 'DUBANING', nuit: s.companyNuit || '(a indicar)', morada: s.address || 'Maputo',
        email: s.supportEmail, telefone: s.supportPhone, site: (process.env.PUBLIC_URL || 'dubaning.co.mz').replace(/^https?:\/\//, ''),
    };
    return String(body).replace(/\{\{(\w+)\}\}/g, (m, k) => (vars[k] ?? m));
}

async function publicView(doc, { withBody = true } = {}) {
    if (!doc) return null;
    return {
        id: doc.id, slug: doc.slug, version: doc.version, title: doc.title, summary: doc.summary, status: doc.status,
        effectiveAt: doc.effectiveAt, publishedAt: doc.publishedAt, requiresReaccept: doc.requiresReaccept,
        hashShort: doc.contentHash ? doc.contentHash.slice(0, 12).toUpperCase() : null, audience: META[doc.slug]?.audience,
        ...(withBody ? { body: await fill(doc.body) } : {}),
    };
}

/** Documentos que o utilizador tem de aceitar (ou voltar a aceitar) agora. */
async function requiredSlugs(user) {
    const slugs = ['terms', 'privacy'];
    if (user.role === 'seller' && await Store.count({ where: { ownerId: user.id } })) slugs.push('seller_agreement');
    if (user.role === 'carrier' && user.carrierId) slugs.push('carrier_agreement');
    return slugs;
}

async function pendingFor(user) {
    const out = [];
    for (const slug of await requiredSlugs(user)) {
        const doc = await current(slug);
        if (!doc) continue;
        if (await LegalAcceptance.count({ where: { userId: user.id, documentId: doc.id } })) continue;
        const accepted = await LegalAcceptance.findOne({ where: { userId: user.id, slug }, order: [['acceptedAt', 'DESC'], ['id', 'DESC']] });
        // Versão nova sem exigência de nova aceitação: basta ter aceite uma versão anterior
        if (accepted && !doc.requiresReaccept) continue;
        out.push({ ...(await publicView(doc, { withBody: false })), previousVersion: accepted?.version || null, contract: CONTRACTS.includes(slug) });
    }
    return out;
}

/** Condições comerciais em vigor (Anexo I dos contratos). */
async function commercialTerms() {
    const s = await getSettings();
    return {
        commissionPct: Number(s.commissionPct), categoryCommissions: s.categoryCommissions || {},
        payoutDays: Number(s.payoutDays), disputeDays: Number(s.disputeDays),
        payoutMin: Number(s.payoutMin), payoutFee: Number(s.payoutFee),
        earlyReleaseFeePct: Number(s.earlyReleaseFeePct), earlyReleaseFeeMin: Number(s.earlyReleaseFeeMin),
        aiPlanPrice: Number(s.aiPlanPrice), codLimit: Number(s.codLimit),
        company: { name: s.companyLegalName, nuit: s.companyNuit || null, address: s.address },
    };
}

const maskId = (v) => (v ? `${String(v).slice(0, 4)}${'•'.repeat(Math.max(0, String(v).length - 6))}${String(v).slice(-2)}` : null);
const clientInfo = (req) => ({ ip: String(req?.ip || '').replace(/^::ffff:/, '').slice(0, 64) || null, userAgent: String(req?.get?.('user-agent') || '').slice(0, 255) || null });

/**
 * Regista a aceitação das versões em vigor.
 * opts: { context, req, signerName, signerCapacity, application, transaction }
 */
async function accept(user, slugs, opts = {}) {
    const list = [...new Set((slugs || []).filter((s) => SLUGS.includes(s)))];
    if (!list.length) throw Object.assign(new Error('Nada para aceitar.'), { status: 400 });
    const created = [];
    for (const slug of list) {
        const doc = await current(slug);
        if (!doc) continue;
        const exists = await LegalAcceptance.findOne({ where: { userId: user.id, documentId: doc.id }, transaction: opts.transaction });
        if (exists) { created.push(exists); continue; }
        const row = { userId: user.id, documentId: doc.id, slug, version: doc.version, contentHash: doc.contentHash, context: opts.context || 'reaccept', acceptedAt: new Date(), verifyCode: crypto.randomBytes(9).toString('base64url'), ...clientInfo(opts.req) };
        if (CONTRACTS.includes(slug)) {
            const name = String(opts.signerName || '').trim().replace(/\s+/g, ' ');
            if (name.length < 5 || !name.includes(' ')) throw Object.assign(new Error('Escreva o seu nome completo para assinar o contrato.'), { status: 400 });
            Object.assign(row, await contractParty(user, slug, opts), { signerName: name.slice(0, 150), terms: await commercialTerms() });
        }
        created.push(await LegalAcceptance.create(row, { transaction: opts.transaction }));
    }
    return created;
}

/** Parte contratante e qualidade do signatário. */
async function contractParty(user, slug, { application, signerCapacity } = {}) {
    if (slug === 'seller_agreement') {
        const store = await Store.findOne({ where: { ownerId: user.id } });
        const a = application;
        const company = a ? a.type === 'pme' : !!store?.nuit && !!store?.legalName && store.legalName !== store.name;
        return {
            accountType: 'store', accountId: store?.id || null, applicationId: a?.id || null,
            signerCapacity: String(signerCapacity || (company ? 'Representante legal' : 'Titular (empresário em nome individual)')).slice(0, 120),
            signerDocument: a?.idNumber ? `${(a.idType || 'bi').toUpperCase()} ${maskId(a.idNumber)}` : null,
            party: {
                name: (a ? (a.type === 'pme' ? a.companyName : a.legalName) : (store?.legalName || store?.name)) || user.name,
                tradeName: a?.storeName || store?.name || null, nuit: a?.nuit || store?.nuit || null,
                registration: a?.companyRegistration || null,
                address: [a?.address || store?.address, a?.city || store?.city, a?.province || store?.province].filter(Boolean).join(', ') || null,
                phone: user.phone,
            },
        };
    }
    const carrier = user.carrierId ? await Carrier.findByPk(user.carrierId) : null;
    return {
        accountType: 'carrier', accountId: carrier?.id || null, signerCapacity: String(signerCapacity || 'Gestor da transportadora').slice(0, 120),
        party: { name: carrier?.name || user.name, nuit: carrier?.nuit || null, address: [carrier?.city, carrier?.province].filter(Boolean).join(', ') || null, phone: user.phone },
    };
}

/** Garante que o utilizador aceitou a versão em vigor (para acções sensíveis). */
async function hasAccepted(userId, slug) {
    const doc = await current(slug);
    if (!doc) return true;
    if (await LegalAcceptance.count({ where: { userId, documentId: doc.id } })) return true;
    return !doc.requiresReaccept && (await LegalAcceptance.count({ where: { userId, slug } })) > 0;
}

/** Liga ao contrato a loja criada depois da assinatura (aprovação da candidatura). */
async function attachStore(applicationId, storeId, { transaction } = {}) {
    await LegalAcceptance.update({ accountId: storeId }, { where: { applicationId, slug: 'seller_agreement', accountId: null }, transaction });
}

// ---------- Administração ----------

function nextVersion(v, major) {
    const [a, b] = String(v || '1.0').split('.').map((n) => parseInt(n, 10) || 0);
    return major ? `${a + 1}.0` : `${a}.${b + 1}`;
}

async function createDraft(slug, { title, body, summary, major, userId }) {
    if (!SLUGS.includes(slug)) throw Object.assign(new Error('Documento desconhecido.'), { status: 400 });
    if (await LegalDocument.findOne({ where: { slug, status: 'draft' } })) throw Object.assign(new Error('Já existe um rascunho deste documento.'), { status: 409 });
    const last = await LegalDocument.findOne({ where: { slug }, order: [['id', 'DESC']] });
    const base = await current(slug);
    return LegalDocument.create({ slug, version: nextVersion(last?.version, major), title: title || base?.title || META[slug].title, body: body || base?.body || '', summary: summary || null, status: 'draft', createdBy: userId });
}

async function publish(id, { requiresReaccept, effectiveAt, userId }) {
    return sequelize.transaction(async (t) => {
        const doc = await LegalDocument.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
        if (!doc || doc.status !== 'draft') throw Object.assign(new Error('Só um rascunho pode ser publicado.'), { status: 409 });
        if (String(doc.body).trim().length < 200) throw Object.assign(new Error('O texto está demasiado curto.'), { status: 400 });
        if (!doc.summary) throw Object.assign(new Error('Indique o resumo das alterações (os utilizadores vêem-no).'), { status: 400 });
        await LegalDocument.update({ status: 'archived' }, { where: { slug: doc.slug, status: 'published' }, transaction: t });
        Object.assign(doc, { status: 'published', publishedAt: new Date(), publishedBy: userId, effectiveAt: effectiveAt ? new Date(effectiveAt) : new Date(), requiresReaccept: !!requiresReaccept });
        doc.contentHash = hashOf(doc);
        await doc.save({ transaction: t });
        return doc;
    });
}

async function stats() {
    await ready();
    const docs = await LegalDocument.findAll({ order: [['slug', 'ASC'], ['id', 'DESC']] });
    const counts = await LegalAcceptance.findAll({ attributes: ['documentId', [sequelize.fn('COUNT', sequelize.col('id')), 'n']], group: ['documentId'], raw: true });
    const by = Object.fromEntries(counts.map((c) => [c.documentId, Number(c.n)]));
    return SLUGS.map((slug) => ({
        slug, title: META[slug].title, audience: META[slug].audience,
        versions: docs.filter((d) => d.slug === slug).map((d) => ({ id: d.id, version: d.version, title: d.title, status: d.status, summary: d.summary, publishedAt: d.publishedAt, effectiveAt: d.effectiveAt, requiresReaccept: d.requiresReaccept, acceptances: by[d.id] || 0, hashShort: d.contentHash?.slice(0, 12).toUpperCase() || null })),
    }));
}

/** Utilizadores a avisar quando sai uma versão nova. */
async function audienceUserIds(slug) {
    const { User } = require('../database/models');
    if (slug === 'seller_agreement') return (await Store.findAll({ attributes: ['ownerId'], raw: true })).map((s) => s.ownerId);
    if (slug === 'carrier_agreement') return (await User.findAll({ where: { role: 'carrier', carrierId: { [Op.ne]: null } }, attributes: ['id'], raw: true })).map((u) => u.id);
    return (await User.findAll({ where: { isActive: true }, attributes: ['id'], raw: true })).map((u) => u.id);
}

module.exports = { SLUGS, META, CONTRACTS, ready, current, fill, publicView, pendingFor, accept, hasAccepted, attachStore, commercialTerms, createDraft, publish, stats, audienceUserIds, hashOf };
