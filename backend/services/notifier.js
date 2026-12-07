/**
 * Envio de SMS / e-mail.
 *
 * SMS: httpSMS (https://httpsms.com) — o SMS sai de um telemóvel Android ligado à conta
 * (HTTPSMS_FROM). Configuração no .env: SMS_PROVIDER=httpsms, HTTPSMS_KEY, HTTPSMS_FROM.
 *
 * Fora de produção, só são enviados SMS reais para os números em SMS_DEV_ALLOWLIST
 * (os utilizadores de demonstração têm números fictícios que podem pertencer a pessoas reais).
 * Os restantes são simulados: ficam no log e na caixa de saída em memória.
 *
 * E-mail: ainda sem fornecedor (simulado).
 */
const { normalizePhone } = require('../lib/phone');

const outbox = [];
const remember = (entry) => {
    outbox.push({ ...entry, at: new Date() });
    if (outbox.length > 100) outbox.shift();
};

const httpsmsConfigured = () => process.env.SMS_PROVIDER === 'httpsms' && !!process.env.HTTPSMS_KEY && !!process.env.HTTPSMS_FROM;

function toE164(phone) {
    const d = normalizePhone(phone);
    return /^8[2-7]\d{7}$/.test(d) ? `+258${d}` : null;
}

function allowedInThisEnv(e164) {
    // Em staging (servidor de testes da equipa) as contas demo têm números fictícios: só a allowlist recebe SMS reais
    if (process.env.NODE_ENV === 'production' && process.env.APP_STAGE !== 'staging') return true;
    const list = (process.env.SMS_DEV_ALLOWLIST || '').split(',').map((n) => toE164(n.trim())).filter(Boolean);
    return list.includes(e164);
}

async function sendViaHttpSms(to, content) {
    const res = await fetch('https://api.httpsms.com/v1/messages/send', {
        method: 'POST',
        headers: { 'x-api-key': process.env.HTTPSMS_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ content, from: toE164(process.env.HTTPSMS_FROM) || process.env.HTTPSMS_FROM, to }),
        signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
        const detail = await res.json().catch(() => ({}));
        throw new Error(`httpSMS ${res.status}: ${detail.message || 'erro desconhecido'}`);
    }
    return res.json().catch(() => ({}));
}

/** Envia um SMS. Devolve { delivered, simulated, error? } — nunca lança excepção. */
async function sendSMS(phone, text) {
    const to = toE164(phone);
    if (!to) return { delivered: false, simulated: true, error: 'Número inválido' };

    if (httpsmsConfigured() && allowedInThisEnv(to)) {
        try {
            await sendViaHttpSms(to, text);
            remember({ channel: 'sms', to, text, status: 'enviado' });
            console.log(`[SMS → ${to}] enviado via httpSMS`);
            return { delivered: true, simulated: false };
        } catch (err) {
            console.error(`[SMS → ${to}] falhou:`, err.message);
            remember({ channel: 'sms', to, text, status: 'falhou' });
            return { delivered: false, simulated: false, error: err.message };
        }
    }

    remember({ channel: 'sms', to, text, status: 'simulado' });
    console.log(`[SMS simulado → ${to}] ${text}`);
    return { delivered: false, simulated: true };
}

async function sendEmail(to, subject, text) {
    // TODO: integrar SMTP / serviço transaccional
    remember({ channel: 'email', to, subject, text, status: 'simulado' });
    console.log(`[EMAIL simulado → ${to}] ${subject}: ${text}`);
    return { delivered: false, simulated: true };
}

module.exports = { sendSMS, sendEmail, outbox, httpsmsConfigured };
