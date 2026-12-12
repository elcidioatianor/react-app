'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

/** Resposta da loja a um pedido de cotação (cada revisão é uma nova versão). */
module.exports = (sequelize, DataTypes) => {
    class Quotation extends Model {
        static associate(models) {
            Quotation.belongsTo(models.QuoteRequest, { as: 'request', foreignKey: 'quoteRequestId' });
            Quotation.belongsTo(models.Store, { as: 'store', foreignKey: 'storeId' });
        }
    }
    const money = (f) => ({ type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0, get() { return Number(this.getDataValue(f)); } });
    Quotation.init({
        quoteRequestId: { type: DataTypes.INTEGER, allowNull: false },
        storeId: { type: DataTypes.INTEGER, allowNull: false },
        version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
        // [{ productId, name, quantity, unitPrice, discountPct }] — preços finais (IVA incluído se a loja liquida IVA)
        lines: json(DataTypes, 'lines', []),
        shippingFee: { type: DataTypes.DECIMAL(12, 2), allowNull: true, get() { const v = this.getDataValue('shippingFee'); return v == null ? null : Number(v); } },
        subtotal: money('subtotal'),
        discount: money('discount'),
        total: money('total'),
        validUntil: { type: DataTypes.DATEONLY, allowNull: false },
        deliveryDays: DataTypes.INTEGER,
        paymentTerms: DataTypes.STRING(200),
        notes: DataTypes.TEXT,
        status: { type: DataTypes.ENUM('sent', 'accepted', 'superseded', 'declined', 'expired'), defaultValue: 'sent' },
        documentId: DataTypes.INTEGER,
    }, { sequelize, modelName: 'Quotation', tableName: 'quotations', underscored: true, indexes: [{ fields: ['quote_request_id'] }] });
    return Quotation;
};
