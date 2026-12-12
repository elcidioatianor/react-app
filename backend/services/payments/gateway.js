/**
 * Driver genérico para um agregador / API de operadora (e-Mola, mKesh, ou M-Pesa via agregador).
 *
 * Cada método usa as suas variáveis (PREFIX = EMOLA, MKESH ou MPESA):
 *   PREFIX_GATEWAY_URL      URL base da API (ex.: https://api.agregador.co.mz/v1)
 *   PREFIX_GATEWAY_KEY      chave de API (enviada como Bearer)
 *   PREFIX_WEBHOOK_SECRET   segredo para validar as notificações (HMAC-SHA256 do corpo, cabeçalho X-Signature)
 *
 * Contrato assumido (ADAPTAR em toRequest/fromResponse quando o contrato for assinado):
 *   POST {URL}/charges  { reference, msisdn, amount, currency, description, callback_url } → { id, status, message }
 *   POST {URL}/payouts  { reference, msisdn, amount, currency }                            → { id, status, message }
 *   POST {URL}/refunds  { reference, transaction_id, amount }                              → { id, status, message }
 *   status: succeeded | pending | failed
 * Notificação (webhook) para POST /payments/webhook/{metodo}: { reference, id, status, message }
 */
const crypto = require('crypto');

const env = (prefix, key) => process.env[`${prefix}_${key}`];

function fromResponse(body, okStatus) {
    const s = String(body.status || '').toLowerCase();
    const status = ['succeeded', 'success', 'successful', 'completed', 'paid'].includes(s) ? okStatus
        : ['pending', 'processing', 'queued'].includes(s) ? 'pending' : 'failed';
    return { status, providerRef: body.id || body.transaction_id, message: body.message || body.error, raw: body };
}

function make(method, prefix) {
    const isConfigured = () => !!(env(prefix, 'GATEWAY_URL') && env(prefix, 'GATEWAY_KEY'));
    async function post(path, payload, okStatus, timeoutMs = 60000) {
        const res = await fetch(`${env(prefix, 'GATEWAY_URL').replace(/\/$/, '')}${path}`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${env(prefix, 'GATEWAY_KEY')}`, 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(timeoutMs),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok && !body.status) body.status = 'failed';
        return fromResponse(body, okStatus);
    }
    const msisdn = (phone) => `258${String(phone).replace(/\D/g, '').slice(-9)}`;
    return {
        name: `gateway:${method}`,
        isConfigured,
        charge: ({ amount, phone, reference, description }) => post('/charges', {
            reference, msisdn: msisdn(phone), amount: Number(amount), currency: 'MZN', description,
            callback_url: process.env.PUBLIC_URL ? `${process.env.PUBLIC_URL.replace(/\/$/, '')}/payments/webhook/${method}` : undefined,
        }, 'succeeded', 120000),
        payout: ({ amount, phone, reference }) => post('/payouts', { reference, msisdn: msisdn(phone), amount: Number(amount), currency: 'MZN' }, 'paid'),
        refund: ({ providerRef, amount, reference }) => post('/refunds', { reference, transaction_id: providerRef, amount: Number(amount) }, 'refunded'),
        /** Valida a assinatura de uma notificação. rawBody = Buffer do corpo recebido. */
        verifyWebhook(rawBody, signature) {
            const secret = env(prefix, 'WEBHOOK_SECRET');
            if (!secret || !signature || !rawBody) return false;
            const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
            const a = Buffer.from(expected), b = Buffer.from(String(signature).replace(/^sha256=/, ''));
            return a.length === b.length && crypto.timingSafeEqual(a, b);
        },
        parseWebhook: (body) => ({ reference: body.reference, ...fromResponse(body, 'succeeded') }),
    };
}

module.exports = { make };
