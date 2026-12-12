/** Documentos legais: consulta pública, aceitação/assinatura e administração de versões. */
const { LegalDocument, LegalAcceptance, User } = require('../database/models');
const legal = require('../services/legal');
const pdfs = require('../services/accountPdf');
const { getSettings } = require('../services/settings');
const { notify } = require('../services/orderEvents');
const { audit } = require('../services/audit');

const fail = (res, status, message, extra) => res.status(status).json({ message, ...extra });
const baseUrl = (req) => process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;

// GET /legal — documentos em vigor (sem texto)
exports.list = async (req, res) => {
    await legal.ready();
    const out = [];
    for (const slug of legal.SLUGS) out.push(await legal.publicView(await legal.current(slug), { withBody: false }));
    res.json(out.filter(Boolean));
};

// GET /legal/:slug?version= — texto em vigor (ou de uma versão anterior) e histórico
exports.get = async (req, res) => {
    const slug = String(req.params.slug);
    if (!legal.SLUGS.includes(slug)) return fail(res, 404, 'Documento não encontrado.');
    await legal.ready();
    const doc = req.query.version
        ? await LegalDocument.findOne({ where: { slug, version: String(req.query.version).slice(0, 12), status: ['published', 'archived'] } })
        : await legal.current(slug);
    if (!doc) return fail(res, 404, 'Documento não encontrado.');
    const versions = await LegalDocument.findAll({ where: { slug, status: ['published', 'archived'] }, attributes: ['version', 'publishedAt', 'effectiveAt', 'summary', 'status'], order: [['publishedAt', 'DESC'], ['id', 'DESC']] });
    res.json({ ...(await legal.publicView(doc)), current: doc.status === 'published', versions });
};

// GET /legal/me/pending
exports.pending = async (req, res) => {
    const user = await User.findByPk(req.user.id);
    res.json(await legal.pendingFor(user));
};

// POST /legal/accept { slugs, signerName, signerCapacity }
exports.accept = async (req, res) => {
    const user = await User.findByPk(req.user.id);
    const slugs = Array.isArray(req.body.slugs) ? req.body.slugs.map(String) : [];
    // Só os documentos que se aplicam a este utilizador
    const pending = await legal.pendingFor(user);
    const allowed = new Set(pending.map((p) => p.slug));
    const wanted = slugs.filter((s) => allowed.has(s));
    if (!wanted.length) return res.json({ accepted: [], pending });
    try {
        const before = new Set((await LegalAcceptance.findAll({ where: { userId: user.id, slug: wanted }, attributes: ['slug'], raw: true })).map((r) => r.slug));
        const rows = await legal.accept(user, wanted, { context: wanted.some((w) => before.has(w)) ? 'reaccept' : 'platform', req, signerName: req.body.signerName, signerCapacity: req.body.signerCapacity });
        await audit(req, 'legal.accept', 'user', user.id, { documents: rows.map((r) => `${r.slug}@${r.version}`) });
        res.json({ accepted: rows.map(view), pending: await legal.pendingFor(user) });
    } catch (e) {
        fail(res, e.status || 500, e.status ? e.message : 'Erro ao registar a aceitação.');
    }
};

function view(a) {
    return {
        id: a.id, slug: a.slug, title: a.document?.title || legal.META[a.slug]?.title, version: a.version, context: a.context, acceptedAt: a.acceptedAt,
        signerName: a.signerName, signerCapacity: a.signerCapacity, party: a.party, verifyCode: a.verifyCode, contract: legal.CONTRACTS.includes(a.slug),
        hashShort: a.contentHash.slice(0, 12).toUpperCase(),
    };
}

// GET /legal/me/acceptances
exports.mine = async (req, res) => {
    const rows = await LegalAcceptance.findAll({ where: { userId: req.user.id }, include: [{ model: LegalDocument, as: 'document', attributes: ['title'] }], order: [['acceptedAt', 'DESC'], ['id', 'DESC']] });
    res.json(rows.map(view));
};

// GET /legal/acceptances/:id/pdf — contrato/termos assinados (titular ou admin)
exports.pdf = async (req, res) => {
    const acc = await LegalAcceptance.findByPk(req.params.id, { include: [{ model: LegalDocument, as: 'document' }, { model: User, as: 'user', attributes: ['id', 'name', 'phone'] }] });
    if (!acc || (req.user.role !== 'admin' && acc.userId !== req.user.id)) return fail(res, 404, 'Documento não encontrado.');
    const s = await getSettings();
    const buf = await pdfs.contract({
        acc, user: acc.user, baseUrl: baseUrl(req),
        doc: { title: acc.document.title, version: acc.version, body: await legal.fill(acc.document.body) },
        company: { name: s.companyLegalName, nuit: s.companyNuit || null, address: s.address },
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${acc.slug}-v${acc.version}-${acc.verifyCode}.pdf"`);
    res.send(buf);
};

// ---------- Admin ----------

// GET /admin/legal
exports.adminList = async (req, res) => res.json(await legal.stats());

// GET /admin/legal/doc/:id — texto em bruto (com variáveis) para editar
exports.adminGet = async (req, res) => {
    const d = await LegalDocument.findByPk(req.params.id);
    if (!d) return fail(res, 404, 'Não encontrado.');
    res.json({ id: d.id, slug: d.slug, version: d.version, title: d.title, summary: d.summary, body: d.body, status: d.status, requiresReaccept: d.requiresReaccept, publishedAt: d.publishedAt, effectiveAt: d.effectiveAt });
};

// POST /admin/legal/:slug/draft { major }
exports.adminDraft = async (req, res) => {
    try {
        const d = await legal.createDraft(req.params.slug, { major: !!req.body.major, userId: req.user.id });
        await audit(req, 'legal.draft', 'legal_document', d.id, { slug: d.slug, version: d.version });
        res.status(201).json({ id: d.id, version: d.version });
    } catch (e) { fail(res, e.status || 500, e.status ? e.message : 'Erro ao criar o rascunho.'); }
};

// PUT /admin/legal/doc/:id { title, body, summary }
exports.adminUpdate = async (req, res) => {
    const d = await LegalDocument.findByPk(req.params.id);
    if (!d || d.status !== 'draft') return fail(res, 409, 'Só os rascunhos podem ser editados. Uma versão publicada é imutável.');
    const patch = {};
    if (req.body.title !== undefined) patch.title = String(req.body.title).trim().slice(0, 150);
    if (req.body.body !== undefined) patch.body = String(req.body.body).slice(0, 200000);
    if (req.body.summary !== undefined) patch.summary = String(req.body.summary).trim().slice(0, 500) || null;
    await d.update(patch);
    res.json({ ok: true });
};

// DELETE /admin/legal/doc/:id (rascunho)
exports.adminDelete = async (req, res) => {
    const d = await LegalDocument.findByPk(req.params.id);
    if (!d || d.status !== 'draft') return fail(res, 409, 'Só os rascunhos podem ser apagados.');
    await d.destroy();
    res.json({ ok: true });
};

// POST /admin/legal/doc/:id/publish { requiresReaccept }
exports.adminPublish = async (req, res) => {
    let d;
    try {
        d = await legal.publish(req.params.id, { requiresReaccept: !!req.body.requiresReaccept, userId: req.user.id });
    } catch (e) { return fail(res, e.status || 500, e.status ? e.message : 'Erro ao publicar.'); }
    await audit(req, 'legal.publish', 'legal_document', d.id, { slug: d.slug, version: d.version, requiresReaccept: d.requiresReaccept, hash: d.contentHash });
    // Aviso a quem é abrangido (em segundo plano)
    legal.audienceUserIds(d.slug).then(async (ids) => {
        for (const uid of ids) {
            await notify(uid, { type: 'system', title: `${d.title}: nova versão ${d.version}`, body: `${d.summary}${d.requiresReaccept ? ' É necessária a sua aceitação no próximo acesso.' : ''}`, link: `/legal/${d.slug}` }).catch(() => {});
        }
    }).catch((e) => console.error('[legal.publish]', e.message));
    res.json({ id: d.id, version: d.version, status: d.status });
};

// GET /admin/legal/doc/:id/acceptances
exports.adminAcceptances = async (req, res) => {
    const rows = await LegalAcceptance.findAll({ where: { documentId: req.params.id }, include: [{ model: User, as: 'user', attributes: ['id', 'name', 'phone', 'role'] }], order: [['acceptedAt', 'DESC'], ['id', 'DESC']], limit: 200 });
    res.json(rows.map((a) => ({ ...view(a), user: a.user && { id: a.user.id, name: a.user.name, role: a.user.role }, ip: a.ip })));
};

// GET /admin/legal/user/:userId — aceitações de um utilizador (ex.: ficha da candidatura)
exports.adminForUser = async (req, res) => {
    const rows = await LegalAcceptance.findAll({ where: { userId: req.params.userId }, include: [{ model: LegalDocument, as: 'document', attributes: ['title'] }], order: [['acceptedAt', 'DESC'], ['id', 'DESC']] });
    res.json(rows.map((a) => ({ ...view(a), ip: a.ip })));
};

