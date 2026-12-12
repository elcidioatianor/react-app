'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

/**
 * Cupão de desconto. storeId nulo = cupão DUBANING (a plataforma paga o desconto);
 * com storeId = cupão da loja (o desconto sai do valor do vendedor).
 */
module.exports = (sequelize, DataTypes) => {
    class Coupon extends Model {}
    Coupon.init({
        code: { type: DataTypes.STRING(30), allowNull: false },
        description: DataTypes.STRING(160),
        type: { type: DataTypes.ENUM('percent', 'fixed'), allowNull: false },
        value: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        minSubtotal: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
        maxDiscount: DataTypes.DECIMAL(12, 2),
        storeId: DataTypes.INTEGER,
        categories: json(DataTypes, 'categories', []),
        startsAt: DataTypes.DATE,
        endsAt: DataTypes.DATE,
        usageLimit: DataTypes.INTEGER,
        perUserLimit: { type: DataTypes.INTEGER, defaultValue: 1 },
        usedCount: { type: DataTypes.INTEGER, defaultValue: 0 },
        isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
        createdBy: DataTypes.INTEGER,
    }, {
        sequelize, modelName: 'Coupon', tableName: 'coupons', underscored: true,
        indexes: [{ name: 'coupon_code', unique: true, fields: ['code'] }],
    });
    return Coupon;
};
