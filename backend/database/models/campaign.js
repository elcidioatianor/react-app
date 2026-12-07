'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

/**
 * Campanhas promocionais (ex.: Black November DUBANING).
 * Produtos elegíveis: produtos escolhidos (productIds) OU produtos com desconto >= minDiscountPct
 * nas categorias indicadas (vazio = todas).
 */
module.exports = (sequelize, DataTypes) => {
    class Campaign extends Model {}
    Campaign.init({
        name: { type: DataTypes.STRING(100), allowNull: false },
        slug: { type: DataTypes.STRING(100), allowNull: false },
        tagline: { type: DataTypes.STRING(160) },
        description: { type: DataTypes.TEXT },
        bannerUrl: { type: DataTypes.STRING(500) },
        color: { type: DataTypes.STRING(9), defaultValue: '#0F172A' },
        accent: { type: DataTypes.STRING(9), defaultValue: '#EA580C' },
        startsAt: { type: DataTypes.DATE, allowNull: false },
        endsAt: { type: DataTypes.DATE, allowNull: false },
        minDiscountPct: { type: DataTypes.INTEGER, defaultValue: 10 },
        categories: json(DataTypes, 'categories', []),
        productIds: json(DataTypes, 'productIds', []),
        featured: { type: DataTypes.BOOLEAN, defaultValue: true }, // mostrar na página inicial
        isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
    }, { sequelize, modelName: 'Campaign', tableName: 'campaigns', underscored: true, indexes: [{ name: 'campaigns_slug', unique: true, fields: ['slug'] }] });
    return Campaign;
};
