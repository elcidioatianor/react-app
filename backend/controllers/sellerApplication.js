/**
 * Candidatura a vendedor: o cliente preenche os dados da loja e o KYC, anexa os documentos e
 * submete; a equipa DUBANING analisa e aprova (cria a loja), pede correcções ou recusa.
 */
const multer = require('multer');
const { Op } = require('sequelize');
const { SellerApplication, User, Store, sequelize } = require('../database/models');
const kyc = require('../services/kyc');
const { notify } = require('../services/orderEvents');
const { sendSMS } = require('../services/notifier');
const { audit } = require('../services/audit');
const { getSettings } = require('../services/settings');
const { cityCoords } = require('../config/catalog');

const fail = (res, status, message, extra) => res.status(status).json({ message, ...extra });
const EDITABLE = ['draft', 'changes_requested'];
const OPEN = ['draft', 'submitted', 'changes_requested'];
const STATUS_LABEL = { draft: 'Rascunho', submitted: 'Em análise', changes_requested: 'Correcções pedidas', approved: 'Aprovada', rejected: 'Recusada' };

const FIELDS = {
    type: (v) => (['individual', 'pme'].includes(v) ? v : undefined),
    storeName: (v) => String(v || '').trim().slice(0, 100),
    category: (v) => String(v || '').trim().slice(0, 50),
    description: (v) => String(v || '').trim().slice(0, 2000),
    city: (v) => String(v || '').trim().slice(0, 80),
    province: (v) => String(v || '').trim().slice(0, 40),
    address: (v) => String(v || '').trim().slice(0, 255),
    phone: (v) => String(v || '').replace(/[^\d+]/g, '').slice(0, 20),
    logoUrl: (v) => (/^\/uploads\/stores\/[\w.-]+$/.test(String(v || '')) ? v : null),
    legalName: (v) => String(v || '').trim().slice(0, 150),
    idType: (v) => (['bi', 'passaporte', 'dire'].includes(v) ? v : undefined),
    idNumber: (v) => String(v || '').toUpperCase().replace(/\s/g, '').slice(0, 30),
    idExpiry: (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? v : null),
    nuit: (v) => String(v || '').replace(/\D/g, '').slice(0, 9) || null,
    companyName: (v) => String(v || '').trim().slice(0, 150),
    companyRegistration: (v) => String(v || '').trim().slice(0, 40),
};

function view(app, { admin = false } = {}) {
    if (!app) return null;
    const j = app.toJSON();
    const docs = app.documents || {};
    return {
        id: j.id, status: j.status, statusLabel: STATUS_LABEL[j.status], type: j.type,
        ...Object.fromEntries(Object.keys(FIELDS).map((k) => [k, j[k] ?? null])),
        documents: Object.fromEntries(Object.entries(docs).map(([k, d]) => [k, { name: d.name, mime: d.mime, size: d.size, uploadedAt: d.uploadedAt }])),
        requirements: kyc.requirements(j),
        requestedDocs: app.requestedDocs || [],
        reviewNote: j.reviewNote, reviewedAt: j.reviewedAt, submittedAt: j.submittedAt, termsAcceptedAt: j.termsAcceptedAt,
        storeId: j.storeId, createdAt: j.createdAt, updatedAt: j.updatedAt,
        events: (app.events || []).map((e) => (admin ? e : { at: e.at, status: e.status, note: e.public ? e.note : undefined })),
        ...(admin ? { checks: app.checks || [], checkedAt: j.checkedAt, userId: j.userId } : {}),
    };
}

function pushEvent(app, status, by, note, isPublic = false) {
    app.events = [...(app.events || []), { at: new Date().toISOString(), status, by: by || null, note: note || undefined, public: isPublic || undefined }];
}

async function current(userId) {
    return SellerApplication.findOne({ where: { userId }, order: [['createdAt', 'DESC']] });
}

async function notifyAdmins(title, body, link) {
    const admins = await User.findAll({ where: { role: 'admin' }, attributes: ['id'] });
    await Promise.all(admins.map((a) => notify(a.id, { type: 'info', title, body, link })));
}

async function tell(userId, { title, body, sms }) {
    await notify(userId, { type: 'system', title, body, link: '/account/sell' });
    const user = await User.findByPk(userId, { attributes: ['phone'] });
    if (sms && user?.phone) await sendSMS(user.phone, `DUBANING: ${sms}`);
}

// ---------- Candidato ----------

// GET /seller-application
exports.mine = async (req, res) => {
    const settings = await getSettings();
    const [app, store] = await Promise.all([current(req.user.id), Store.findOne({ where: { ownerId: req.user.id }, attributes: ['id', 'name'] })]);
    let canReapplyAt = null;
    if (app?.status === 'rejected') {
        const days = Number(settings.kycReapplyDays) || 0;
        canReapplyAt = new Date(new Date(app.reviewedAt || app.updatedAt).getTime() + days * 86400000);
    }
    res.json({
        application: view(app), store,
        open: settings.sellerApplicationsOpen !== false,
        canReapplyAt, storageReady: kyc.storageReady(), kycMode: kyc.mode(),
        phoneVerified: !!req.user.phoneVerifiedAt || !!(await User.findByPk(req.user.id, { attributes: ['phoneVerifiedAt'] }))?.phoneVerifiedAt,
        idTypes: kyc.ID_TYPES,
    });
};

/** Devolve a candidatura editável do utilizador, criando-a se for preciso. */
async function editable(req, res) {
    const settings = await getSettings();
    if (await Store.findOne({ where: { ownerId: req.user.id } })) { fail(res, 409, 'Já tem uma loja.'); return null; }
    let app = await current(req.user.id);
    if (app?.status === 'rejected') {
        const until = new Date(new Date(app.reviewedAt || app.updatedAt).getTime() + (Number(settings.kycReapplyDays) || 0) * 86400000);
        if (until > new Date()) { fail(res, 409, `Pode candidatar-se de novo a partir de ${until.toLocaleDateString('pt-PT')}.`); return null; }
        app = null;
    }
    if (!app) {
        if (settings.sellerApplicationsOpen === false) { fail(res, 403, 'As candidaturas a vendedor estão fechadas de momento.'); return null; }
        app = await SellerApplication.create({ userId: req.user.id, status: 'draft', legalName: req.user.name, events: [{ at: new Date().toISOString(), status: 'draft' }] });
    }
    if (!EDITABLE.includes(app.status)) { fail(res, 409, app.status === 'submitted' ? 'A candidatura está em análise e não pode ser alterada.' : 'Esta candidatura já foi decidida.'); return null; }
    return app;
}

// PUT /seller-application
exports.save = async (req, res) => {
    const app = await editable(req, res);
    if (!app) return;
    for (const [k, clean] of Object.entries(FIELDS)) {
        if (req.body[k] === undefined) continue;
        const v = clean(req.body[k]);
        if (v !== undefined) app[k] = v;
    }
    await app.save();
    res.json(view(app));
};

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: kyc.MAX_SIZE, files: 1 } }).single('file');

// POST /seller-application/documents/:key (multipart "file")
exports.uploadDocument = async (req, res) => {
    if (!kyc.DOCS[req.params.key]) return fail(res, 400, 'Tipo de documento inválido.');
    if (!kyc.storageReady()) return fail(res, 503, 'O armazenamento seguro de documentos não está configurado. Contacte o apoio.');
    const app = await editable(req, res);
    if (!app) return;
    upload(req, res, async (err) => {
        if (err) return fail(res, 400, err.code === 'LIMIT_FILE_SIZE' ? 'O ficheiro pode ter no máximo 8 MB.' : 'Erro ao receber o ficheiro.');
        if (!req.file) return fail(res, 400, 'Escolha um ficheiro.');
        const type = kyc.sniff(req.file.buffer);
        if (!type) return fail(res, 400, 'Envie uma fotografia (JPG, PNG, WebP) ou um PDF.');
        try {
            const ref = await kyc.saveFile(req.user.id, req.file.buffer);
            const docs = { ...(app.documents || {}) };
            const old = docs[req.params.key]?.file;
            docs[req.params.key] = { file: ref, name: String(req.file.originalname || '').slice(0, 120), mime: type.mime, size: req.file.size, uploadedAt: new Date().toISOString() };
            app.documents = docs;
            if ((app.requestedDocs || []).includes(req.params.key)) app.requestedDocs = app.requestedDocs.filter((k) => k !== req.params.key);
            await app.save();
            if (old) await kyc.removeFile(old);
            res.status(201).json(view(app));
        } catch (e) {
            console.error('[kyc] upload', e.message);
            fail(res, 500, 'Não foi possível guardar o documento.');
        }
    });
};

// DELETE /seller-application/documents/:key
exports.removeDocument = async (req, res) => {
    const app = await editable(req, res);
    if (!app) return;
    const docs = { ...(app.documents || {}) };
    const old = docs[req.params.key]?.file;
    delete docs[req.params.key];
    app.documents = docs;
    await app.save();
    if (old) await kyc.removeFile(old);
    res.json(view(app));
};

async function streamDocument(res, app, key) {
    const doc = (app?.documents || {})[key];
    if (!doc) return fail(res, 404, 'Documento não encontrado.');
    try {
        const buf = await kyc.readFile(doc.file);
        res.set({ 'Content-Type': doc.mime, 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff' });
        res.send(buf);
    } catch (e) {
        console.error('[kyc] leitura', e.message);
        fail(res, 500, 'Não foi possível abrir o documento.');
    }
}

// GET /seller-application/documents/:key
exports.myDocument = async (req, res) => streamDocument(res, await current(req.user.id), req.params.key);

function validateForSubmit(app) {
    const p = [];
    if (!app.storeName || app.storeName.length < 3) p.push('nome da loja');
    if (!app.category) p.push('categoria');
    if (!app.city || !app.province) p.push('cidade e província');
    if (!app.address) p.push('morada');
    if (!app.legalName || app.legalName.length < 5) p.push('nome completo (como no documento)');
    if (!app.idNumber) p.push('número do documento');
    if (!app.idExpiry) p.push('validade do documento');
    if (app.nuit && !/^\d{9}$/.test(app.nuit)) p.push('NUIT com 9 algarismos');
    if (app.type === 'pme') {
        if (!app.nuit) p.push('NUIT da empresa');
        if (!app.companyName) p.push('denominação da empresa');
        if (!app.companyRegistration) p.push('número de registo comercial (NUEL)');
    }
    const docs = app.documents || {};
    for (const r of kyc.requirements(app)) if (r.required && !docs[r.key]) p.push(r.label.toLowerCase());
    return p;
}

// POST /seller-application/submit { acceptTerms }
exports.submit = async (req, res) => {
    const app = await editable(req, res);
    if (!app) return;
    if (!req.body.acceptTerms) return fail(res, 400, 'Aceite o contrato de vendedor.');
    const signerName = String(req.body.signerName || '').trim().replace(/\s+/g, ' ');
    if (signerName.length < 5 || !signerName.includes(' ')) return fail(res, 400, 'Escreva o seu nome completo para assinar o contrato.');
    const user = await User.findByPk(req.user.id);
    if (!user.phoneVerifiedAt) return fail(res, 403, 'Confirme primeiro o seu telemóvel.', { code: 'PHONE_UNVERIFIED' });
    const missing = validateForSubmit(app);
    if (missing.length) return fail(res, 400, `Falta: ${missing.join(', ')}.`, { missing });
    if (await Store.findOne({ where: { name: app.storeName } })) return fail(res, 409, 'Já existe uma loja com este nome. Escolha outro.');

    const resubmission = app.status === 'changes_requested';
    app.status = 'submitted';
    app.submittedAt = new Date();
    app.termsAcceptedAt = new Date();
    app.requestedDocs = [];
    app.checks = await kyc.runChecks(app, { User, SellerApplication, Store });
    app.checkedAt = new Date();
    pushEvent(app, 'submitted', req.user.id, resubmission ? 'Reenviada com correcções' : undefined);
    await app.save();
    // Assinatura electrónica do contrato de vendedor (versão em vigor, com as condições comerciais actuais)
    const legal = require('../services/legal');
    await legal.accept(user, ['seller_agreement'], { context: 'seller_application', req, signerName, signerCapacity: req.body.signerCapacity, application: app });
    if (!(await legal.hasAccepted(user.id, 'terms'))) await legal.accept(user, ['terms', 'privacy'], { context: 'seller_application', req });
    await audit(req, 'seller_application.submit', 'seller_application', app.id, { resubmission });
    const failed = app.checks.filter((c) => c.status === 'fail').length;
    await notifyAdmins(`Candidatura a vendedor #${app.id}`, `${app.storeName} (${app.type === 'pme' ? 'PME' : 'individual'})${resubmission ? ' — reenviada' : ''}${failed ? ` · ${failed} verificação(ões) falhada(s)` : ''}`, `/admin/applications?id=${app.id}`);
    await notify(req.user.id, { type: 'system', title: 'Candidatura recebida', body: 'A equipa DUBANING vai analisar os seus dados. Normalmente respondemos em 1 a 2 dias úteis.', link: '/account/sell' });
    res.json(view(app));
};

// ---------- Administração ----------

// GET /admin/seller-applications?status=&q=
exports.adminList = async (req, res) => {
    const where = {};
    if (req.query.status) where.status = req.query.status;
    else where.status = { [Op.ne]: 'draft' };
    if (req.query.q) where.storeName = { [Op.like]: `%${String(req.query.q).slice(0, 60)}%` };
    const rows = await SellerApplication.findAll({
        where, order: [['submittedAt', 'DESC'], ['createdAt', 'DESC']], limit: 200,
        include: [{ model: User, as: 'user', attributes: ['id', 'name', 'phone', 'email'] }],
    });
    const counts = await SellerApplication.findAll({ attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'n']], group: ['status'], raw: true });
    res.json({
        counts: Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])),
        items: rows.map((a) => ({
            id: a.id, status: a.status, statusLabel: STATUS_LABEL[a.status], type: a.type, storeName: a.storeName, category: a.category,
            city: a.city, province: a.province, submittedAt: a.submittedAt, reviewedAt: a.reviewedAt, user: a.user,
            failedChecks: (a.checks || []).filter((c) => c.status === 'fail').length,
            warnChecks: (a.checks || []).filter((c) => c.status === 'warn').length,
        })),
    });
};

async function load(req, res) {
    const app = await SellerApplication.findByPk(req.params.id, {
        include: [{ model: User, as: 'user', attributes: ['id', 'name', 'phone', 'email', 'createdAt', 'phoneVerifiedAt', 'role'] }, { model: User, as: 'reviewer', attributes: ['id', 'name'] }],
    });
    if (!app) { fail(res, 404, 'Candidatura não encontrada.'); return null; }
    return app;
}

// GET /admin/seller-applications/:id
exports.adminGet = async (req, res) => {
    const app = await load(req, res);
    if (!app) return;
    await audit(req, 'seller_application.view', 'seller_application', app.id);
    res.json({ ...view(app, { admin: true }), user: app.user, reviewer: app.reviewer });
};

// GET /admin/seller-applications/:id/documents/:key
exports.adminDocument = async (req, res) => {
    const app = await SellerApplication.findByPk(req.params.id);
    if (!app) return fail(res, 404, 'Candidatura não encontrada.');
    await audit(req, 'seller_application.document_view', 'seller_application', app.id, { key: req.params.key });
    return streamDocument(res, app, req.params.key);
};

// POST /admin/seller-applications/:id/checks
exports.adminRecheck = async (req, res) => {
    const app = await load(req, res);
    if (!app) return;
    app.checks = await kyc.runChecks(app, { User, SellerApplication, Store });
    app.checkedAt = new Date();
    await app.save();
    res.json({ ...view(app, { admin: true }), user: app.user, reviewer: app.reviewer });
};

function decided(app, req, status, note) {
    app.status = status;
    app.reviewedBy = req.user.id;
    app.reviewedAt = new Date();
    app.reviewNote = note ? String(note).slice(0, 500) : null;
}

// POST /admin/seller-applications/:id/approve { note }
exports.adminApprove = async (req, res) => {
    const app = await load(req, res);
    if (!app) return;
    if (app.status !== 'submitted') return fail(res, 409, `A candidatura está "${STATUS_LABEL[app.status]}".`);
    let store;
    try {
        store = await sequelize.transaction(async (t) => {
            const locked = await SellerApplication.findByPk(app.id, { transaction: t, lock: t.LOCK.UPDATE });
            if (locked.status !== 'submitted') { const e = new Error('Candidatura já decidida.'); e.status = 409; throw e; }
            if (await Store.findOne({ where: { ownerId: app.userId }, transaction: t })) { const e = new Error('Este utilizador já tem uma loja.'); e.status = 409; throw e; }
            const coords = cityCoords(app.city, app.province);
            const s = await Store.create({
                name: app.storeName, category: app.category, type: app.type, description: app.description,
                city: app.city, province: app.province, address: app.address, phone: app.phone || app.user?.phone,
                logoUrl: app.logoUrl, lat: coords?.[0] ?? null, lng: coords?.[1] ?? null,
                ownerId: app.userId, verified: true, isActive: true,
                // Dados fiscais verificados no KYC (usados nas faturas)
                nuit: app.nuit || null, legalName: (app.type === 'pme' ? app.companyName : app.legalName) || null,
            }, { transaction: t });
            const user = await User.findByPk(app.userId, { transaction: t });
            if (user.role === 'client') await user.update({ role: 'seller' }, { transaction: t });
            decided(app, req, 'approved', req.body.note);
            app.storeId = s.id;
            pushEvent(app, 'approved', req.user.id, req.body.note, true);
            await require('../services/legal').attachStore(app.id, s.id, { transaction: t });
            await app.save({ transaction: t });
            return s;
        });
    } catch (e) {
        return fail(res, e.status || 500, e.status ? e.message : 'Erro ao aprovar.');
    }
    await audit(req, 'seller_application.approve', 'seller_application', app.id, { storeId: store.id });
    await tell(app.userId, { title: 'A sua loja foi aprovada', body: `${store.name} já está activa. Adicione os seus primeiros produtos.`, sms: `a sua loja ${store.name} foi aprovada. Entre na sua conta para começar a vender.` });
    res.json({ ok: true, storeId: store.id });
};

// POST /admin/seller-applications/:id/request-changes { note, docs: [] }
exports.adminRequestChanges = async (req, res) => {
    const app = await load(req, res);
    if (!app) return;
    if (app.status !== 'submitted') return fail(res, 409, `A candidatura está "${STATUS_LABEL[app.status]}".`);
    const note = String(req.body.note || '').trim();
    if (note.length < 5) return fail(res, 400, 'Explique ao candidato o que tem de corrigir.');
    const docs = (Array.isArray(req.body.docs) ? req.body.docs : []).filter((k) => kyc.DOCS[k]);
    decided(app, req, 'changes_requested', note);
    app.requestedDocs = docs;
    pushEvent(app, 'changes_requested', req.user.id, note, true);
    await app.save();
    await audit(req, 'seller_application.request_changes', 'seller_application', app.id, { note, docs });
    await tell(app.userId, { title: 'Candidatura: correcções pedidas', body: note, sms: 'a sua candidatura a vendedor precisa de correcções. Veja os detalhes na sua conta.' });
    res.json({ ok: true });
};

// POST /admin/seller-applications/:id/reject { note }
exports.adminReject = async (req, res) => {
    const app = await load(req, res);
    if (!app) return;
    if (!['submitted', 'changes_requested'].includes(app.status)) return fail(res, 409, `A candidatura está "${STATUS_LABEL[app.status]}".`);
    const note = String(req.body.note || '').trim();
    if (note.length < 5) return fail(res, 400, 'Indique o motivo da recusa.');
    decided(app, req, 'rejected', note);
    pushEvent(app, 'rejected', req.user.id, note, true);
    await app.save();
    await audit(req, 'seller_application.reject', 'seller_application', app.id, { note });
    await tell(app.userId, { title: 'Candidatura recusada', body: note, sms: 'a sua candidatura a vendedor foi recusada. Veja o motivo na sua conta.' });
    res.json({ ok: true });
};

exports.STATUS_LABEL = STATUS_LABEL;
exports.OPEN = OPEN;
