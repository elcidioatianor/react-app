'use strict';
const { Model } = require('sequelize');

/** Conta onde um vendedor ou transportadora recebe os levantamentos. */
module.exports = (sequelize, DataTypes) => {
    class PayoutAccount extends Model {}
    PayoutAccount.init({
        ownerType: { type: DataTypes.ENUM('store', 'carrier'), allowNull: false },
        ownerId: { type: DataTypes.INTEGER, allowNull: false },
        method: { type: DataTypes.ENUM('mpesa', 'emola', 'mkesh', 'bank'), allowNull: false },
        holderName: { type: DataTypes.STRING(120), allowNull: false },
        msisdn: DataTypes.STRING(15),
        bankName: DataTypes.STRING(80),
        accountNumber: DataTypes.STRING(40), // NIB (21 dígitos) ou número de conta
        isDefault: { type: DataTypes.BOOLEAN, defaultValue: true },
        // Protecção contra roubo de conta: uma conta nova só pode receber depois desta data
        activeFrom: { type: DataTypes.DATE, allowNull: false },
        createdBy: DataTypes.INTEGER,
        removedAt: DataTypes.DATE,
    }, { sequelize, modelName: 'PayoutAccount', tableName: 'payout_accounts', underscored: true });
    return PayoutAccount;
};
