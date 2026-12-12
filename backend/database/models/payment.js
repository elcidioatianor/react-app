'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

/**
 * Cobrança ao cliente (C2B). Um pagamento pode cobrir vários pedidos do mesmo checkout
 * (um por loja). O dinheiro fica retido na DUBANING até à entrega (ver services/ledger.js).
 */
module.exports = (sequelize, DataTypes) => {
    class Payment extends Model {
        static associate(models) {
            Payment.belongsTo(models.User, { as: 'buyer', foreignKey: 'buyerId' });
            Payment.hasMany(models.Order, { as: 'orders', foreignKey: 'paymentId' });
        }
    }
    Payment.init({
        reference: { type: DataTypes.STRING(20), allowNull: false },
        buyerId: { type: DataTypes.INTEGER, allowNull: false },
        amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        method: { type: DataTypes.STRING(12), allowNull: false },     // mpesa | emola | mkesh | bank
        provider: { type: DataTypes.STRING(20), allowNull: false },   // driver usado (mpesa, gateway, bank, simulated)
        msisdn: DataTypes.STRING(15),
        status: {
            type: DataTypes.ENUM('pending', 'processing', 'awaiting_transfer', 'succeeded', 'failed', 'cancelled', 'refunded', 'partially_refunded'),
            defaultValue: 'pending',
        },
        providerRef: DataTypes.STRING(80),
        refundedAmount: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
        failureReason: DataTypes.STRING(255),
        raw: json(DataTypes, 'raw'),
        paidAt: DataTypes.DATE,
        expiresAt: DataTypes.DATE,
    }, {
        sequelize, modelName: 'Payment', tableName: 'payments', underscored: true,
        indexes: [{ name: 'payment_reference', unique: true, fields: ['reference'] }, { name: 'payment_provider_ref', fields: ['provider_ref'] }],
    });
    return Payment;
};
