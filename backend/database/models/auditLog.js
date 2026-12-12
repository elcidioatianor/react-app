'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

/** Registo das acções sensíveis (admin, dinheiro). Só se acrescenta, nunca se altera. */
module.exports = (sequelize, DataTypes) => {
    class AuditLog extends Model {
        static associate(models) {
            AuditLog.belongsTo(models.User, { as: 'actor', foreignKey: 'actorId' });
        }
    }
    AuditLog.init({
        actorId: DataTypes.INTEGER,
        actorRole: DataTypes.STRING(20),
        action: { type: DataTypes.STRING(60), allowNull: false },
        entity: DataTypes.STRING(30),
        entityId: DataTypes.INTEGER,
        details: json(DataTypes, 'details'),
        ip: DataTypes.STRING(45),
    }, {
        sequelize, modelName: 'AuditLog', tableName: 'audit_logs', underscored: true, updatedAt: false,
        indexes: [{ name: 'audit_entity', fields: ['entity', 'entity_id'] }],
    });
    return AuditLog;
};
