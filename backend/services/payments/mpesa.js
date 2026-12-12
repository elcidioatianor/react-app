/**
 * Driver M-Pesa (Vodacom Moçambique) — API "M-Pesa Open API".
 *
 * Variáveis de ambiente:
 *   MPESA_ENV                    sandbox | live
 *   MPESA_API_KEY                chave da aplicação (portal developer.mpesa.vm.co.mz)
 *   MPESA_PUBLIC_KEY             chave pública do portal (base64, sem cabeçalhos PEM)
 *   MPESA_SERVICE_PROVIDER_CODE  código do comerciante (shortcode); em sandbox 171717
 *   MPESA_INITIATOR_IDENTIFIER   para estornos (reversal)
 *   MPESA_SECURITY_CREDENTIAL    para estornos (reversal)
 *   MPESA_ORIGIN                 cabeçalho Origin registado no portal (omissão: *)
 *
 * A cobrança C2B é síncrona: a API só responde depois de o cliente aprovar no telemóvel
 * (ou expirar), por isso é sempre chamada em segundo plano.
 */
const crypto = require('crypto');

const HOSTS = { sandbox: 'api.sandbox.vm.co.mz', live: 'api.vm.co.mz' };
const API = {
    c2b: { port: 18352, path: '/ipg/v1x/c2bPayment/singleStage/', method: 'POST' },
    b2c: { port: 18345, path: '/ipg/v1x/b2cPayment/', method: 'POST' },
    reversal: { port: 18354, path: '/ipg/v1x/reversal/', method: 'PUT' },
    query: { port: 18353, path: '/ipg/v1x/queryTransactionStatus/', method: 'GET' },
};

// Mensagens para os códigos de resposta mais comuns
const MESSAGES = {
    'INS-0': 'Pagamento aceite.',
    'INS-5': 'Pagamento cancelado pelo cliente.',
    'INS-6': 'Transacção falhou.',
    'INS-9': 'Tempo esgotado: o cliente não confirmou a tempo.',
    'INS-10': 'Transacção duplicada.',
    'INS-2006': 'Saldo insuficiente.',
    'INS-2051': 'Número M-Pesa inválido.',
    'INS-2057': 'Idioma inválido.',
    'INS-996': 'Conta M-Pesa do cliente inactiva.',
    'INS-2001': 'Erro de autenticação do comerciante.',
};

const isConfigured = () => !!(process.env.MPESA_API_KEY && process.env.MPESA_PUBLIC_KEY && process.env.MPESA_SERVICE_PROVIDER_CODE);

function bearer() {
    const pem = `-----BEGIN PUBLIC KEY-----\n${process.env.MPESA_PUBLIC_KEY.replace(/\s+/g, '').match(/.{1,64}/g).join('\n')}\n-----END PUBLIC KEY-----`;
    const token = crypto.publicEncrypt({ key: pem, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(process.env.MPESA_API_KEY));
    return `Bearer ${token.toString('base64')}`;
}

async function call(op, params, timeoutMs = 120000) {
    const api = API[op];
    const host = HOSTS[process.env.MPESA_ENV === 'live' ? 'live' : 'sandbox'];
    let url = `https://${host}:${api.port}${api.path}`;
    const init = {
        method: api.method,
        headers: { Authorization: bearer(), 'Content-Type': 'application/json', Origin: process.env.MPESA_ORIGIN || '*' },
        signal: AbortSignal.timeout(timeoutMs),
    };
    if (api.method === 'GET') url += '?' + new URLSearchParams(params);
    else init.body = JSON.stringify(params);
    const res = await fetch(url, init);
    const body = await res.json().catch(() => ({}));
    const code = body.output_ResponseCode;
    return {
        ok: code === 'INS-0',
        code,
        message: MESSAGES[code] || body.output_ResponseDesc || `Erro M-Pesa (${res.status})`,
        transactionId: body.output_TransactionID,
        raw: body,
    };
}

// Referências M-Pesa: alfanuméricas e curtas
const ref = (s) => String(s).replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
const msisdn = (phone) => `258${String(phone).replace(/\D/g, '').slice(-9)}`;

module.exports = {
    name: 'mpesa',
    isConfigured,
    async charge({ amount, phone, reference }) {
        const r = await call('c2b', {
            input_TransactionReference: ref(reference),
            input_CustomerMSISDN: msisdn(phone),
            input_Amount: String(Number(amount).toFixed(2)),
            input_ThirdPartyReference: ref(reference),
            input_ServiceProviderCode: process.env.MPESA_SERVICE_PROVIDER_CODE,
        });
        return { status: r.ok ? 'succeeded' : 'failed', providerRef: r.transactionId, message: r.message, raw: r.raw };
    },
    async payout({ amount, phone, reference }) {
        const r = await call('b2c', {
            input_TransactionReference: ref(reference),
            input_CustomerMSISDN: msisdn(phone),
            input_Amount: String(Number(amount).toFixed(2)),
            input_ThirdPartyReference: ref(reference),
            input_ServiceProviderCode: process.env.MPESA_SERVICE_PROVIDER_CODE,
        }, 60000);
        return { status: r.ok ? 'paid' : 'failed', providerRef: r.transactionId, message: r.message, raw: r.raw };
    },
    async refund({ providerRef, amount, reference }) {
        const r = await call('reversal', {
            input_ReversalAmount: String(Number(amount).toFixed(2)),
            input_TransactionID: providerRef,
            input_ThirdPartyReference: ref(reference),
            input_ServiceProviderCode: process.env.MPESA_SERVICE_PROVIDER_CODE,
            input_InitiatorIdentifier: process.env.MPESA_INITIATOR_IDENTIFIER,
            input_SecurityCredential: process.env.MPESA_SECURITY_CREDENTIAL,
        }, 60000);
        return { status: r.ok ? 'refunded' : 'failed', providerRef: r.transactionId, message: r.message, raw: r.raw };
    },
    async status({ reference, providerRef }) {
        const r = await call('query', {
            input_QueryReference: providerRef || ref(reference),
            input_ServiceProviderCode: process.env.MPESA_SERVICE_PROVIDER_CODE,
            input_ThirdPartyReference: ref(reference),
        }, 30000);
        return { status: r.raw.output_ResponseTransactionStatus, message: r.message, raw: r.raw };
    },
};
