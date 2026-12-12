/**
 * KYC dos vendedores: requisitos, guarda privada dos documentos e verificações automáticas.
 *
 * Documentos: ficam fora da pasta pública (KYC_DIR), cifrados com AES-256-GCM quando
 * KYC_FILES_KEY está definida (64 caracteres hex). Em produção, sem chave, os envios são recusados.
 * Só o próprio candidato e os administradores os podem abrir, através da API.
 *
 * Verificações externas (por integrar — precisam de contrato/autorização):
 *   - Autenticidade do documento + comparação facial: fornecedor de verificação de identidade
 *     (KYC_PROVIDER, ex.: Smile ID, Sumsub, Onfido). Ver docs/KYC.md.
 *   - NUIT na Autoridade Tributária e registo comercial na Conservatória: sem API pública.
 *   - Listas de sanções / PEP.
 */
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { Op } = require('sequelize');

const KYC_DIR = process.env.KYC_DIR || path.join(__dirname, '..', 'public', 'uploads', '.private', 'kyc');
const MAX_SIZE = 8 * 1024 * 1024;
const MAGIC = Buffer.from('DZK1');

const DOCS = {
    id_front: { label: 'Documento de identificação — frente', hint: 'BI, passaporte ou DIRE, com todos os cantos visíveis' },
    id_back: { label: 'Documento de identificação — verso', hint: 'Não é preciso para passaporte' },
    selfie: { label: 'Selfie a segurar o documento', hint: 'Rosto e documento legíveis, sem óculos escuros' },
    nuit: { label: 'Cartão ou declaração do NUIT', hint: 'Obrigatório para empresas' },
    company_registration: { label: 'Certidão de registo comercial', hint: 'Emitida pela Conservatória do Registo das Entidades Legais' },
    alvara: { label: 'Alvará / licença de actividade', hint: 'Opcional' },
    address_proof: { label: 'Comprovativo de morada', hint: 'Opcional: factura de água/luz ou declaração do bairro' },
};

const ID_TYPES = { bi: 'BI', passaporte: 'Passaporte', dire: 'DIRE' };

/** Documentos pedidos para esta candidatura: [{ key, label, hint, required }]. */
function requirements(app) {
    const required = new Set(['id_front', 'selfie']);
    if (app.idType !== 'passaporte') required.add('id_back');
    if (app.type === 'pme') { required.add('nuit'); required.add('company_registration'); }
    const keys = ['id_front', 'id_back', 'selfie', 'nuit', 'company_registration', 'alvara', 'address_proof']
        .filter((k) => app.type === 'pme' || !['company_registration', 'alvara'].includes(k))
        .filter((k) => !(k === 'id_back' && app.idType === 'passaporte'));
    return keys.map((key) => ({ key, ...DOCS[key], required: required.has(key) }));
}

// ---------- Guarda privada ----------

function key() {
    const hex = process.env.KYC_FILES_KEY || '';
    return /^[0-9a-f]{64}$/i.test(hex) ? Buffer.from(hex, 'hex') : null;
}

function storageReady() {
    return !!key() || process.env.NODE_ENV !== 'production';
}

/** Tipo real pelos primeiros bytes. */
function sniff(buf) {
    if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
    if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', mime: 'image/png' };
    if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
    if (buf.length > 5 && buf.toString('ascii', 0, 5) === '%PDF-') return { ext: 'pdf', mime: 'application/pdf' };
    return null;
}

async function saveFile(userId, buffer) {
    const k = key();
    let out = buffer;
    if (k) {
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', k, iv);
        const enc = Buffer.concat([cipher.update(buffer), cipher.final()]);
        out = Buffer.concat([MAGIC, iv, cipher.getAuthTag(), enc]);
    }
    const dir = path.join(KYC_DIR, String(userId));
    await fs.mkdir(dir, { recursive: true });
    const name = `${Date.now().toString(36)}-${crypto.randomBytes(12).toString('hex')}.bin`;
    await fs.writeFile(path.join(dir, name), out, { mode: 0o600 });
    return `${userId}/${name}`;
}

function filePath(ref) {
    if (!/^\d+\/[a-z0-9-]+\.bin$/.test(String(ref || ''))) throw new Error('Referência inválida');
    return path.join(KYC_DIR, ref);
}

async function readFile(ref) {
    const buf = await fs.readFile(filePath(ref));
    if (!buf.subarray(0, 4).equals(MAGIC)) return buf;
    const k = key();
    if (!k) throw new Error('Documento cifrado e KYC_FILES_KEY não está definida.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', k, buf.subarray(4, 16));
    decipher.setAuthTag(buf.subarray(16, 32));
    return Buffer.concat([decipher.update(buf.subarray(32)), decipher.final()]);
}

async function removeFile(ref) {
    try { await fs.unlink(filePath(ref)); } catch { /* já não existe */ }
}

// ---------- Verificações ----------

const strip = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const tokens = (s) => strip(s).split(/[^a-z]+/).filter((t) => t.length > 2);

function mode() {
    if (process.env.KYC_PROVIDER) return 'live';
    return process.env.NODE_ENV !== 'production' || process.env.APP_STAGE === 'staging' ? 'simulated' : 'manual';
}

/** Autenticidade do documento + selfie. Ponto de integração do fornecedor de KYC. */
async function verifyIdentity(app) {
    const m = mode();
    if (m === 'simulated') {
        const fails = String(app.idNumber || '').toUpperCase().endsWith('X');
        return fails
            ? { status: 'fail', detail: 'Simulado: documento não reconhecido (números terminados em X falham).' }
            : { status: 'simulated', detail: 'Simulado: documento e rosto coincidem. Em produção, isto vem do fornecedor de KYC.' };
    }
    if (m === 'live') {
        // TODO(integração): enviar id_front/id_back/selfie ao fornecedor (KYC_PROVIDER, KYC_PROVIDER_URL, KYC_PROVIDER_KEY)
        // e guardar o resultado. Ver docs/KYC.md.
        return { status: 'manual', detail: `Fornecedor "${process.env.KYC_PROVIDER}" configurado, mas o conector ainda não está implementado. Verificar à mão.` };
    }
    return { status: 'not_integrated', detail: 'Sem fornecedor de verificação de identidade. Comparar o documento e a selfie à mão.' };
}

/** Corre todas as verificações e devolve a lista para guardar em app.checks. */
async function runChecks(app, { User, SellerApplication, Store }) {
    const user = await User.findByPk(app.userId);
    const checks = [];
    const add = (key, label, status, detail) => checks.push({ key, label, status, detail });

    add('phone', 'Telemóvel confirmado por SMS', user?.phoneVerifiedAt ? 'pass' : 'fail',
        user?.phoneVerifiedAt ? `Confirmado a ${new Date(user.phoneVerifiedAt).toLocaleDateString('pt-PT')}` : 'O candidato ainda não confirmou o telemóvel');

    const id = String(app.idNumber || '').toUpperCase();
    const idOk = app.idType === 'bi' ? /^\d{12}[A-Z]$/.test(id) : app.idType === 'passaporte' ? /^[A-Z0-9]{7,9}$/.test(id) : /^[A-Z0-9]{8,15}$/.test(id);
    add('id_format', `Formato do número (${ID_TYPES[app.idType] || 'documento'})`, idOk ? 'pass' : 'warn',
        idOk ? id : app.idType === 'bi' ? 'O BI moçambicano tem 12 algarismos e uma letra (ex.: 110100123456B)' : 'Formato pouco habitual');

    if (app.idExpiry) {
        const expired = new Date(app.idExpiry) < new Date();
        add('id_expiry', 'Validade do documento', expired ? 'fail' : 'pass', expired ? `Caducado a ${app.idExpiry}` : `Válido até ${app.idExpiry}`);
    } else add('id_expiry', 'Validade do documento', 'warn', 'Data de validade não indicada');

    const names = tokens(app.legalName);
    const userNames = tokens(user?.name);
    const overlap = names.filter((t) => userNames.includes(t)).length;
    add('name_match', 'Nome do documento igual ao da conta', overlap >= Math.min(2, names.length, userNames.length) && overlap > 0 ? 'pass' : 'warn',
        `Documento: "${app.legalName || '—'}" · Conta: "${user?.name || '—'}"`);

    if (app.nuit) {
        const ok = /^\d{9}$/.test(app.nuit);
        add('nuit_format', 'Formato do NUIT (9 algarismos)', ok ? 'pass' : 'fail', app.nuit);
        add('nuit_registry', 'NUIT na Autoridade Tributária', 'not_integrated', 'Sem API pública da AT. Confirmar com o cartão/declaração anexado.');
    } else {
        add('nuit_format', 'NUIT', app.type === 'pme' ? 'fail' : 'warn', app.type === 'pme' ? 'Obrigatório para empresas' : 'Não indicado (aceitável para vendedor individual)');
    }

    if (app.type === 'pme') {
        add('company_registry', 'Registo comercial', app.companyRegistration ? 'not_integrated' : 'fail',
            app.companyRegistration ? `NUEL ${app.companyRegistration}: confirmar com a certidão anexada (sem API da Conservatória)` : 'Número de registo em falta');
    }

    // Mesma identidade usada por outra conta
    const same = [];
    if (id) same.push({ idNumber: id });
    if (app.nuit) same.push({ nuit: app.nuit });
    const dupes = same.length ? await SellerApplication.findAll({
        where: { userId: { [Op.ne]: app.userId }, status: { [Op.in]: ['submitted', 'changes_requested', 'approved'] }, [Op.or]: same },
        attributes: ['id', 'userId', 'status', 'storeName'],
    }) : [];
    add('duplicate', 'Identidade não usada por outra conta', dupes.length ? 'fail' : 'pass',
        dupes.length ? `Também em: ${dupes.map((d) => `candidatura #${d.id} (${d.storeName}, ${d.status})`).join('; ')}` : 'Sem repetições');

    const sameName = app.storeName ? await Store.count({ where: { name: app.storeName } }) : 0;
    add('store_name', 'Nome da loja disponível', sameName ? 'warn' : 'pass', sameName ? 'Já existe uma loja com este nome' : app.storeName);

    const docs = app.documents || {};
    const missing = requirements(app).filter((r) => r.required && !docs[r.key]);
    add('documents', 'Documentos obrigatórios', missing.length ? 'fail' : 'pass', missing.length ? `Em falta: ${missing.map((m) => m.label).join(', ')}` : 'Todos anexados');

    const idv = await verifyIdentity(app);
    add('identity', 'Autenticidade do documento e selfie', idv.status, idv.detail);
    add('sanctions', 'Listas de sanções / PEP', mode() === 'simulated' ? 'simulated' : 'not_integrated',
        mode() === 'simulated' ? 'Simulado: sem correspondências.' : 'Por integrar (fornecedor de KYC ou lista da ONU/UE).');
    return checks;
}

module.exports = { DOCS, ID_TYPES, MAX_SIZE, requirements, sniff, saveFile, readFile, removeFile, storageReady, runChecks, mode };
