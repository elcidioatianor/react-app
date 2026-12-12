'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

/**
 * Pedido de antecipação de saldo: o vendedor (ou transportadora) pede para receber já o dinheiro
 * de vendas entregues que ainda estão no prazo de retenção, pagando uma taxa.
 */
module.exports = (sequelize, DataTypes) => {
    class ReleaseRequest extends Model {}
    const money = (f) => ({ type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0, get() { return Number(this.getDataValue(f)); } });
    ReleaseRequest.init({
        ownerType: { type: DataTypes.ENUM('store', 'carrier'), allowNull: false },
        ownerId: { type: DataTypes.INTEGER, allowNull: false },
        reference: { type: DataTypes.STRING(20), allowNull: false, unique: true },
        amount: money('amount'),       // valor antecipado (bruto)
        fee: money('fee'),             // taxa cobrada
        feePct: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0, get() { return Number(this.getDataValue('feePct')); } },
        // [{ id, orderId, amount, availableAt }] — movimentos incluídos (fixados no pedido)
        entries: json(DataTypes, 'entries', []),
        status: { type: DataTypes.ENUM('requested', 'approved', 'rejected', 'cancelled'), defaultValue: 'requested' },
        autoApproved: { type: DataTypes.BOOLEAN, defaultValue: false },
        note: DataTypes.STRING(255),
        requestedBy: DataTypes.INTEGER,
        reviewedBy: DataTypes.INTEGER,
        reviewedAt: DataTypes.DATE,
    }, { sequelize, modelName: 'ReleaseRequest', tableName: 'release_requests', underscored: true, indexes: [{ fields: ['owner_type', 'owner_id', 'status'] }] });
    return ReleaseRequest;
};
