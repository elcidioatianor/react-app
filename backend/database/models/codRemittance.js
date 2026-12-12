'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

/** Depósito da transportadora do dinheiro recebido na entrega (pagamento em dinheiro). */
module.exports = (sequelize, DataTypes) => {
    class CodRemittance extends Model {
        static associate(models) {
            CodRemittance.belongsTo(models.Carrier, { as: 'carrier', foreignKey: 'carrierId' });
        }
    }
    CodRemittance.init({
        carrierId: { type: DataTypes.INTEGER, allowNull: false },
        amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        method: { type: DataTypes.STRING(12), allowNull: false }, // mpesa | emola | mkesh | bank | cash
        reference: { type: DataTypes.STRING(80), allowNull: false }, // referência da transferência
        orderIds: json(DataTypes, 'orderIds', []),
        status: { type: DataTypes.ENUM('submitted', 'confirmed', 'rejected'), defaultValue: 'submitted' },
        note: DataTypes.STRING(255),
        submittedBy: DataTypes.INTEGER,
        reviewedBy: DataTypes.INTEGER,
        reviewedAt: DataTypes.DATE,
    }, { sequelize, modelName: 'CodRemittance', tableName: 'cod_remittances', underscored: true });
    return CodRemittance;
};
