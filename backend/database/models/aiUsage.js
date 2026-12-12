'use strict';
const { Model } = require('sequelize');

/** Consumo do assistente por mês (storeId 0 = assistente público da DUBANING). */
module.exports = (sequelize, DataTypes) => {
    class AiUsage extends Model {}
    AiUsage.init({
        storeId: { type: DataTypes.INTEGER, allowNull: false },
        month: { type: DataTypes.STRING(7), allowNull: false },
        replies: { type: DataTypes.INTEGER, defaultValue: 0 },
        inputTokens: { type: DataTypes.INTEGER, defaultValue: 0 },
        outputTokens: { type: DataTypes.INTEGER, defaultValue: 0 },
        cachedTokens: { type: DataTypes.INTEGER, defaultValue: 0 },
    }, { sequelize, modelName: 'AiUsage', tableName: 'ai_usage', underscored: true, indexes: [{ unique: true, fields: ['store_id', 'month'] }] });
    return AiUsage;
};
