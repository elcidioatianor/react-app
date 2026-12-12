/**
 * Pagamentos simulados (desenvolvimento e servidor de testes). Nenhum dinheiro real se move.
 * Números terminados em 9999 simulam falha (saldo insuficiente), para testar o fluxo de erro.
 */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = (phone) => String(phone || '').replace(/\D/g, '').endsWith('9999');
const id = (p) => `SIM${p}${Date.now().toString(36).toUpperCase()}`;

module.exports = {
    name: 'simulated',
    isConfigured: () => true,
    async charge({ phone }) {
        await wait(Number(process.env.PAYMENTS_SIMULATED_DELAY_MS ?? 4000));
        return fails(phone)
            ? { status: 'failed', message: 'Saldo insuficiente (simulado).' }
            : { status: 'succeeded', providerRef: id('C'), message: 'Pagamento simulado aceite.' };
    },
    async payout({ phone }) {
        return fails(phone) ? { status: 'failed', message: 'Número inválido (simulado).' } : { status: 'paid', providerRef: id('B'), message: 'Levantamento simulado pago.' };
    },
    async refund() { return { status: 'refunded', providerRef: id('R'), message: 'Estorno simulado.' }; },
};
