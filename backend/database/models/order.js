'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

module.exports = (sequelize, DataTypes) => {
    class Order extends Model {
        static associate(models) {
            Order.belongsTo(models.User, { foreignKey: 'buyerId', as: 'buyer' });
            Order.belongsTo(models.Store, { foreignKey: 'storeId', as: 'store' });
            Order.hasMany(models.OrderItem, { foreignKey: 'orderId', as: 'items' });
            Order.hasMany(models.OrderEvent, { foreignKey: 'orderId', as: 'events' });
            Order.belongsTo(models.Carrier, { foreignKey: 'carrierId', as: 'carrier' });
            Order.belongsTo(models.User, { foreignKey: 'courierId', as: 'courier' });
            Order.belongsTo(models.Payment, { foreignKey: 'paymentId', as: 'payment' });
        }
    }
    Order.init({
        status: {
            type: DataTypes.ENUM('novo', 'confirmado', 'preparacao', 'enviado', 'em_rota', 'entregue', 'cancelado'),
            defaultValue: 'novo'
        },
        total: {
            type: DataTypes.FLOAT,
            allowNull: false
        },
        paymentMethod: {
            type: DataTypes.STRING,
            allowNull: false
        },
        paymentStatus: {
            type: DataTypes.ENUM('pendente', 'pago', 'reembolsado'),
            defaultValue: 'pendente'
        },
        deliveryMethod: {
            type: DataTypes.STRING,
            allowNull: false
        },
        customerName: DataTypes.STRING,
        customerPhone: DataTypes.STRING,
        customerAddress: DataTypes.TEXT,
        trackingCode: DataTypes.STRING,
        subtotal: DataTypes.FLOAT,
        shippingFee: { type: DataTypes.FLOAT, defaultValue: 0 },
        carrierId: DataTypes.INTEGER,
        courierId: DataTypes.INTEGER,
        deliveryProvince: DataTypes.STRING(40),
        deliveryCity: DataTypes.STRING(60),
        deliveryReference: DataTypes.STRING(200),
        deliveryLat: DataTypes.DOUBLE,
        deliveryLng: DataTypes.DOUBLE,
        // Código que o cliente mostra ao estafeta para confirmar a entrega
        deliveryCode: DataTypes.STRING(6),
        estimatedDelivery: DataTypes.DATE,
        deliveredAt: DataTypes.DATE,
        // Dinheiro: valores fixados no momento da compra (a comissão pode mudar depois)
        paymentId: DataTypes.INTEGER,
        commissionPct: DataTypes.FLOAT,
        commissionAmount: DataTypes.FLOAT,
        discount: { type: DataTypes.FLOAT, defaultValue: 0 },          // desconto total do cupão
        platformDiscount: { type: DataTypes.FLOAT, defaultValue: 0 },  // parte paga pela DUBANING
        couponCode: DataTypes.STRING(30),
        codRemittanceId: DataTypes.INTEGER,
        cancelReason: DataTypes.STRING(255),
        // Faturação: { name, nuit, address, city } fixado no momento da compra (null = consumidor final)
        billing: json(DataTypes, 'billing', null),
        // Pedido criado a partir de uma cotação aceite
        quotationId: DataTypes.INTEGER,
        buyerId: {
            type: DataTypes.INTEGER,
            allowNull: false
        },
        storeId: {
            type: DataTypes.INTEGER,
            allowNull: false
        }
    }, {
        sequelize,
        modelName: 'Order',
        tableName: 'orders',
        underscored: true,
        indexes: [{ name: 'tracking_code', unique: true, fields: ['tracking_code'] }]
    });
    return Order;
};
