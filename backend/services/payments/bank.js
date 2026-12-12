/**
 * Transferência bancária. Não há API: o cliente transfere com a referência do pagamento
 * e o admin confirma a entrada no extracto (Admin → Finanças → Transferências).
 * Os levantamentos por banco também são pagos à mão e marcados como pagos pelo admin.
 */
module.exports = {
    name: 'bank',
    isConfigured: () => true,
    async charge({ amount, reference, settings }) {
        if (!settings.bankNib) return { status: 'failed', message: 'Pagamento por transferência ainda não está configurado.' };
        return {
            status: 'awaiting_transfer',
            instructions: {
                bankName: settings.bankName, holder: settings.bankAccountHolder, nib: settings.bankNib,
                reference, amount: Number(amount), note: settings.bankInstructions,
            },
        };
    },
    async payout() { return { status: 'manual', message: 'Transferir pelo banco e marcar como pago.' }; },
    async refund() { return { status: 'manual', message: 'Devolver por transferência e registar a referência.' }; },
};
