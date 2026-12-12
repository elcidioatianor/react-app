'use strict';
const { Model } = require('sequelize');

/** Pedido de levantamento (B2C ou transferência bancária). */
module.exports = (sequelize, DataTypes) => {
    class Payout extends Model {}
    Payout.init({
        ownerType: { type: DataTypes.ENUM('store', 'carrier'), allowNull: false },
        ownerId: { type: DataTypes.INTEGER, allowNull: false },
        amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        method: { type: DataTypes.STRING(12), allowNull: false },
        // Cópia dos dados da conta no momento do pedido (a conta pode mudar depois)
        destination: { type: DataTypes.STRING(160), allowNull: false },
        holderName: DataTypes.STRING(120),
        accountId: DataTypes.INTEGER,
        status: { type: DataTypes.ENUM('requested', 'approved', 'processing', 'paid', 'failed', 'rejected'), defaultValue: 'requested' },
        reference: { type: DataTypes.STRING(20), allowNull: false },
        providerRef: DataTypes.STRING(80),
        note: DataTypes.STRING(255),
        requestedBy: DataTypes.INTEGER,
        reviewedBy: DataTypes.INTEGER,
        reviewedAt: DataTypes.DATE,
        paidAt: DataTypes.DATE,
        // Código do comprovativo (QR de verificação pública)
        receiptCode: { type: DataTypes.STRING(24), unique: true },
    }, {
        sequelize, modelName: 'Payout', tableName: 'payouts', underscored: true,
        indexes: [{ name: 'payout_reference', unique: true, fields: ['reference'] }, { name: 'payout_owner', fields: ['owner_type', 'owner_id'] }],
    });
    return Payout;
};
