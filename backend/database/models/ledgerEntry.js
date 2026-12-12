'use strict';
const { Model } = require('sequelize');

/**
 * Livro-razão: cada movimento de dinheiro é uma linha IMUTÁVEL (nunca se edita o valor).
 * O saldo de uma conta é sempre a soma das suas linhas.
 *
 *  accountType  store | carrier | platform
 *  kind         sale (+ vendedor) · commission (+ DUBANING) · shipping (+ transportadora)
 *               cod_collected (− transportadora: dinheiro recebido na entrega, em dívida)
 *               cod_remittance (+ transportadora: depósito confirmado)
 *               coupon (− DUBANING: desconto pago pela plataforma)
 *               refund (estorno após entrega) · payout (− levantamento) · payout_reversal (+)
 *               adjustment (correcção manual do admin, sempre com nota)
 *  availableAt  a partir de quando conta como "disponível" (retenção de payoutDays)
 *  holdReason   'cod' enquanto o dinheiro de um pedido pago na entrega não chega à DUBANING
 */
module.exports = (sequelize, DataTypes) => {
    class LedgerEntry extends Model {
        static associate(models) {
            LedgerEntry.belongsTo(models.Order, { as: 'order', foreignKey: 'orderId' });
        }
    }
    LedgerEntry.init({
        accountType: { type: DataTypes.ENUM('store', 'carrier', 'platform'), allowNull: false },
        accountId: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        kind: { type: DataTypes.STRING(20), allowNull: false },
        amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        orderId: DataTypes.INTEGER,
        payoutId: DataTypes.INTEGER,
        remittanceId: DataTypes.INTEGER,
        availableAt: DataTypes.DATE,
        holdReason: DataTypes.STRING(20),
        note: DataTypes.STRING(255),
        createdBy: DataTypes.INTEGER,
    }, {
        sequelize, modelName: 'LedgerEntry', tableName: 'ledger_entries', underscored: true, updatedAt: false,
        indexes: [
            { name: 'ledger_account', fields: ['account_type', 'account_id'] },
            { name: 'ledger_order', fields: ['order_id'] },
            // Garante que a mesma venda não é lançada duas vezes
            { name: 'ledger_order_kind_account', unique: true, fields: ['order_id', 'kind', 'account_type', 'account_id'] },
        ],
    });
    return LedgerEntry;
};
