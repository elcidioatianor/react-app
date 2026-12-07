'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class PasswordReset extends Model {
        static associate(models) {
            PasswordReset.belongsTo(models.User, { as: 'user', foreignKey: 'userId' });
        }
    }
    PasswordReset.init({
        userId: { type: DataTypes.INTEGER, allowNull: false },
        channel: { type: DataTypes.ENUM('sms', 'email'), allowNull: false },
        codeHash: { type: DataTypes.STRING, allowNull: false },
        attempts: { type: DataTypes.INTEGER, defaultValue: 0 },
        expiresAt: { type: DataTypes.DATE, allowNull: false },
        usedAt: { type: DataTypes.DATE, allowNull: true },
    }, { sequelize, modelName: 'PasswordReset', tableName: 'password_resets', underscored: true });
    return PasswordReset;
};
