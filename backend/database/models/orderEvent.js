'use strict';
const { Model } = require('sequelize');

// Linha do tempo de um pedido (tracking)
module.exports = (sequelize, DataTypes) => {
    class OrderEvent extends Model {
        static associate(models) {
            OrderEvent.belongsTo(models.Order, { as: 'order', foreignKey: 'orderId' });
        }
    }
    OrderEvent.init({
        orderId: { type: DataTypes.INTEGER, allowNull: false },
        status: { type: DataTypes.STRING(20) },
        title: { type: DataTypes.STRING(150), allowNull: false },
        note: { type: DataTypes.STRING(255) },
        location: { type: DataTypes.STRING(120) },
        lat: { type: DataTypes.DOUBLE },
        lng: { type: DataTypes.DOUBLE },
        actorRole: { type: DataTypes.STRING(20) }, // buyer | seller | courier | admin | system
    }, { sequelize, modelName: 'OrderEvent', tableName: 'order_events', underscored: true });
    return OrderEvent;
};
