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
    announcement: '',
    announcementLink: '',
};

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
        if (rule.type === 'number') {
            const n = Number(value);
            if (!Number.isFinite(n) || n < rule.min || n > rule.max) { errors.push(`${key}: valor entre ${rule.min} e ${rule.max}`); continue; }
            clean[key] = n;
        } else {
            const s = String(value ?? '').trim();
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

module.exports = { getSettings, updateSettings, DEFAULTS };
