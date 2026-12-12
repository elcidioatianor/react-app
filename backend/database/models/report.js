'use strict';
const { Model } = require('sequelize');

/** Denúncia de um produto ou loja feita por um utilizador. */
module.exports = (sequelize, DataTypes) => {
    class Report extends Model {
        static associate(models) {
            Report.belongsTo(models.User, { as: 'reporter', foreignKey: 'reporterId' });
        }
    }
    Report.init({
        reporterId: { type: DataTypes.INTEGER, allowNull: false },
        targetType: { type: DataTypes.ENUM('product', 'store'), allowNull: false },
        targetId: { type: DataTypes.INTEGER, allowNull: false },
        reason: { type: DataTypes.STRING(40), allowNull: false },
        details: DataTypes.STRING(500),
        status: { type: DataTypes.ENUM('open', 'resolved', 'dismissed'), defaultValue: 'open' },
        resolution: DataTypes.STRING(255),
        resolvedBy: DataTypes.INTEGER,
    }, { sequelize, modelName: 'Report', tableName: 'reports', underscored: true });
    return Report;
};
