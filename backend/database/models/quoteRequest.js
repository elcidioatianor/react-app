'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

/**
 * Pedido de cotação (RFQ): o comprador pede preço a uma loja para certas quantidades.
 * Estados: open → quoted → (revision → quoted)* → accepted | declined | cancelled | expired
 */
module.exports = (sequelize, DataTypes) => {
    class QuoteRequest extends Model {
        static associate(models) {
            QuoteRequest.belongsTo(models.User, { as: 'buyer', foreignKey: 'buyerId' });
            QuoteRequest.belongsTo(models.Store, { as: 'store', foreignKey: 'storeId' });
            QuoteRequest.hasMany(models.Quotation, { as: 'quotations', foreignKey: 'quoteRequestId' });
        }
    }
    QuoteRequest.init({
        reference: { type: DataTypes.STRING(20), allowNull: false, unique: true },
        buyerId: { type: DataTypes.INTEGER, allowNull: false },
        storeId: { type: DataTypes.INTEGER, allowNull: false },
        status: { type: DataTypes.ENUM('open', 'quoted', 'revision', 'accepted', 'declined', 'cancelled', 'expired'), defaultValue: 'open' },
        // [{ productId, name, quantity, notes }]
        items: json(DataTypes, 'items', []),
        deliveryProvince: DataTypes.STRING(40),
        deliveryCity: DataTypes.STRING(80),
        neededBy: DataTypes.DATEONLY,
        message: DataTypes.TEXT,
        // { name, nuit, address, city } — cotação em nome de empresa
        billing: json(DataTypes, 'billing', null),
        declineReason: DataTypes.STRING(300),
        orderId: DataTypes.INTEGER,
        // [{ at, status, by, note }]
        events: json(DataTypes, 'events', []),
    }, { sequelize, modelName: 'QuoteRequest', tableName: 'quote_requests', underscored: true, indexes: [{ fields: ['buyer_id'] }, { fields: ['store_id', 'status'] }] });
    return QuoteRequest;
};
