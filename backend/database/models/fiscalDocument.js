'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

/**
 * Documento comercial/fiscal emitido pela plataforma em nome de uma loja (ou da própria DUBANING).
 * Imutável depois de emitido: correcções fazem-se com nota de crédito.
 * Tipos: QT cotação · PF fatura pró-forma · FR fatura-recibo · RC recibo · NC nota de crédito · FT fatura
 */
module.exports = (sequelize, DataTypes) => {
    class FiscalDocument extends Model {
        static associate(models) {
            FiscalDocument.belongsTo(models.Store, { as: 'store', foreignKey: 'issuerId', constraints: false });
            FiscalDocument.belongsTo(models.Order, { as: 'order', foreignKey: 'orderId', constraints: false });
            FiscalDocument.belongsTo(models.FiscalDocument, { as: 'related', foreignKey: 'relatedId', constraints: false });
        }
    }
    const num = (f) => ({ type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0, get() { return Number(this.getDataValue(f)); } });
    FiscalDocument.init({
        issuerType: { type: DataTypes.ENUM('store', 'platform'), allowNull: false },
        issuerId: { type: DataTypes.INTEGER, allowNull: false },
        type: { type: DataTypes.ENUM('QT', 'PF', 'FT', 'FR', 'RC', 'NC'), allowNull: false },
        series: { type: DataTypes.STRING(10), allowNull: false },
        number: { type: DataTypes.INTEGER, allowNull: false },
        fullNumber: { type: DataTypes.STRING(40), allowNull: false },
        issuedAt: { type: DataTypes.DATE, allowNull: false },
        validUntil: DataTypes.DATEONLY,
        orderId: DataTypes.INTEGER,
        quotationId: DataTypes.INTEGER,
        relatedId: DataTypes.INTEGER,
        customerUserId: DataTypes.INTEGER,
        // Dados fixados no momento da emissão
        issuer: json(DataTypes, 'issuer', {}),
        customer: json(DataTypes, 'customer', {}),
        // [{ description, quantity, unitPrice, discount, taxRate, net, tax, total }]
        lines: json(DataTypes, 'lines', []),
        taxBreakdown: json(DataTypes, 'taxBreakdown', []),
        currency: { type: DataTypes.STRING(3), defaultValue: 'MZN' },
        netTotal: num('netTotal'),
        taxTotal: num('taxTotal'),
        total: num('total'),
        paymentMethod: DataTypes.STRING(30),
        notes: DataTypes.TEXT,
        status: { type: DataTypes.ENUM('issued', 'cancelled'), defaultValue: 'issued' },
        // Cadeia de integridade: hash = sha256(prevHash + conteúdo)
        hash: { type: DataTypes.STRING(64), allowNull: false },
        prevHash: DataTypes.STRING(64),
        verifyCode: { type: DataTypes.STRING(24), allowNull: false, unique: true },
        createdBy: DataTypes.INTEGER,
        // Documentos da DUBANING a uma conta (fatura de comissões mensal): conta e período "2026-11"
        accountType: DataTypes.STRING(10),
        accountId: DataTypes.INTEGER,
        periodKey: DataTypes.STRING(7),
    }, {
        sequelize, modelName: 'FiscalDocument', tableName: 'fiscal_documents', underscored: true,
        indexes: [
            { unique: true, fields: ['issuer_type', 'issuer_id', 'type', 'series', 'number'] },
            { fields: ['order_id'] }, { fields: ['customer_user_id'] }, { fields: ['account_type', 'account_id', 'period_key'] },
        ],
    });
    return FiscalDocument;
};
