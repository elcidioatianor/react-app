const { Setting } = require('../database/models');

// Valores por omissão (usados até a administração os alterar)
const DEFAULTS = {
    commissionPct: 8,
    payoutDays: 7,
    disputeDays: 7,
    supportPhone: '+258 84 000 0000',
    supportWhatsApp: '258840000000',
    supportEmail: 'apoio@dubaning.co.mz',
    address: 'Av. 24 de Julho, Maputo',
    // Empresa (documentos legais, faturas de comissões e comprovativos)
    companyLegalName: 'DUBANING, Lda',
    companyNuit: '',
    companyRegistration: '',          // matrícula na Conservatória (NUEL)
    companyVatRegime: 'normal',       // normal | simplificado | isento
    // Alertas e documentos financeiros
    smsMoneyAlerts: true,             // SMS de movimentos de dinheiro (vendas, levantamentos, reembolsos)
    commissionInvoices: true,         // fatura-recibo mensal das comissões e taxas a cada loja/transportadora
    announcement: '',
    announcementLink: '',
    // Dinheiro
    categoryCommissions: {},          // { "Eletrónica": 6, "Moda & Beleza": 12 } — sobrepõe commissionPct
    payoutMin: 500,                   // levantamento mínimo (MT)
    payoutFee: 0,                     // taxa fixa por levantamento (MT)
    payoutAutoApproveMax: 0,          // 0 = o admin aprova todos; >0 = aprovação automática até este valor
    payoutAccountHoldHours: 48,       // conta nova só recebe depois deste prazo
    codLimit: 50000,                  // dinheiro em dívida máximo de uma transportadora (MT)
    paymentExpiryHours: 24,           // pedido não pago é cancelado após este prazo
    requirePhoneVerification: true,   // confirmar o telemóvel por SMS antes da primeira compra
    bankName: '',
    bankAccountHolder: '',
    bankNib: '',
    bankInstructions: 'Indique a referência do pagamento no descritivo da transferência.',
    // Vendedores
    sellerApplicationsOpen: true,     // aceitar novas candidaturas a vendedor
    kycReapplyDays: 30,               // dias até poder candidatar-se de novo depois de uma recusa
    // Antecipação de saldo (receber antes do fim da retenção)
    earlyReleaseEnabled: true,
    earlyReleaseFeePct: 2.5,          // % sobre o valor antecipado
    earlyReleaseFeeMin: 25,           // taxa mínima (MT)
    earlyReleaseMinHours: 24,         // horas após a entrega antes de poder antecipar (tempo para o cliente reclamar)
    earlyReleaseAutoMax: 0,           // aprovação automática até este valor (0 = a equipa aprova sempre)
    // Cotações
    quotesEnabled: true,
    quotesMaxOpen: 10,                // pedidos de cotação em aberto por cliente
    // Assistente IA
    aiAssistantEnabled: true,         // assistente público da DUBANING
    aiPlanPrice: 750,                 // MT/mês: assistente IA da loja (pacote pago)
    aiPlanQuota: 1500,                // respostas IA por mês incluídas no pacote
    aiTrialDays: 14,                  // período experimental gratuito (uma vez por loja)
    aiPublicDailyLimit: 40,           // mensagens/dia por visitante no assistente público
};

// Definições que não são mostradas ao público (GET /content/settings)
const PRIVATE = ['payoutAutoApproveMax', 'codLimit', 'aiPublicDailyLimit', 'earlyReleaseAutoMax'];

// Tipos esperados (validação simples)
const SCHEMA = {
    commissionPct: { type: 'number', min: 0, max: 50 },
    payoutDays: { type: 'number', min: 0, max: 60 },
    disputeDays: { type: 'number', min: 1, max: 60 },
    supportPhone: { type: 'string', max: 30 },
    supportWhatsApp: { type: 'string', max: 20 },
    supportEmail: { type: 'string', max: 120 },
    address: { type: 'string', max: 200 },
    announcement: { type: 'string', max: 140 },
    announcementLink: { type: 'string', max: 300 },
    companyLegalName: { type: 'string', max: 150 },
    companyNuit: { type: 'string', max: 9 },
    companyRegistration: { type: 'string', max: 60 },
    companyVatRegime: { type: 'string', max: 15 },
    smsMoneyAlerts: { type: 'boolean' },
    commissionInvoices: { type: 'boolean' },
    categoryCommissions: { type: 'map', min: 0, max: 50 },
    payoutMin: { type: 'number', min: 0, max: 100000 },
    payoutFee: { type: 'number', min: 0, max: 1000 },
    payoutAutoApproveMax: { type: 'number', min: 0, max: 1000000 },
    payoutAccountHoldHours: { type: 'number', min: 0, max: 168 },
    codLimit: { type: 'number', min: 0, max: 10000000 },
    paymentExpiryHours: { type: 'number', min: 1, max: 168 },
    requirePhoneVerification: { type: 'boolean' },
    bankName: { type: 'string', max: 80 },
    bankAccountHolder: { type: 'string', max: 120 },
    bankNib: { type: 'string', max: 40 },
    bankInstructions: { type: 'string', max: 300 },
    sellerApplicationsOpen: { type: 'boolean' },
    kycReapplyDays: { type: 'number', min: 0, max: 365 },
    earlyReleaseEnabled: { type: 'boolean' },
    earlyReleaseFeePct: { type: 'number', min: 0, max: 20 },
    earlyReleaseFeeMin: { type: 'number', min: 0, max: 10000 },
    earlyReleaseMinHours: { type: 'number', min: 0, max: 720 },
    earlyReleaseAutoMax: { type: 'number', min: 0, max: 10000000 },
    quotesEnabled: { type: 'boolean' },
    quotesMaxOpen: { type: 'number', min: 1, max: 100 },
    aiAssistantEnabled: { type: 'boolean' },
    aiPlanPrice: { type: 'number', min: 0, max: 100000 },
    aiPlanQuota: { type: 'number', min: 0, max: 1000000 },
    aiTrialDays: { type: 'number', min: 0, max: 90 },
    aiPublicDailyLimit: { type: 'number', min: 1, max: 1000 },
};

let cache = null;
let cachedAt = 0;

async function getSettings() {
    if (cache && Date.now() - cachedAt < 60000) return cache;
    const rows = await Setting.findAll();
    cache = { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
    cachedAt = Date.now();
    return cache;
}

async function updateSettings(patch) {
    const errors = [];
    const clean = {};
    for (const [key, value] of Object.entries(patch || {})) {
        const rule = SCHEMA[key];
        if (!rule) continue;
        if (rule.type === 'boolean') {
            clean[key] = value === true || value === 'true' || value === 1 || value === '1';
        } else if (rule.type === 'map') {
            const obj = typeof value === 'string' ? (() => { try { return JSON.parse(value || '{}'); } catch { return null; } })() : value;
            if (!obj || typeof obj !== 'object' || Array.isArray(obj)) { errors.push(`${key}: formato inválido`); continue; }
            const out = {};
            for (const [k, v] of Object.entries(obj)) {
                const n = Number(v);
                if (!String(k).trim() || !Number.isFinite(n) || n < rule.min || n > rule.max) { errors.push(`${key}: "${k}" entre ${rule.min} e ${rule.max}`); continue; }
                out[String(k).trim().slice(0, 60)] = n;
            }
            clean[key] = out;
        } else if (rule.type === 'number') {
            const n = Number(value);
            if (!Number.isFinite(n) || n < rule.min || n > rule.max) { errors.push(`${key}: valor entre ${rule.min} e ${rule.max}`); continue; }
            clean[key] = n;
        } else {
            const s = String(value ?? '').trim();
            if (key === 'companyNuit' && s && !/^\d{9}$/.test(s)) { errors.push('NUIT da empresa: 9 dígitos'); continue; }
            if (key === 'companyVatRegime' && !['normal', 'simplificado', 'isento'].includes(s)) { errors.push('Regime de IVA inválido'); continue; }
            if (s.length > rule.max) { errors.push(`${key}: máximo ${rule.max} caracteres`); continue; }
            clean[key] = s;
        }
    }
    if (errors.length) {
        const err = new Error(errors.join('; '));
        err.status = 400;
        throw err;
    }
    await Promise.all(Object.entries(clean).map(([key, value]) => Setting.upsert({ key, value })));
    cache = null;
    return getSettings();
}

/** Definições visíveis ao público (sem limites internos). */
function publicSettings(s) {
    const out = { ...s };
    for (const k of PRIVATE) delete out[k];
    return out;
}

/** Comissão (%) aplicável a uma categoria. */
function commissionFor(settings, category) {
    const map = settings.categoryCommissions || {};
    return Number.isFinite(Number(map[category])) ? Number(map[category]) : Number(settings.commissionPct) || 0;
}

module.exports = { getSettings, updateSettings, publicSettings, commissionFor, DEFAULTS };
