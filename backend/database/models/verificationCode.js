'use strict';
const { Model } = require('sequelize');

/** Códigos de uso único enviados por SMS (verificar telemóvel, nova conta de levantamento). */
module.exports = (sequelize, DataTypes) => {
    class VerificationCode extends Model {}
    VerificationCode.init({
        userId: { type: DataTypes.INTEGER, allowNull: false },
        purpose: { type: DataTypes.STRING(30), allowNull: false },
        target: DataTypes.STRING(40),
        codeHash: { type: DataTypes.STRING, allowNull: false },
        attempts: { type: DataTypes.INTEGER, defaultValue: 0 },
        expiresAt: { type: DataTypes.DATE, allowNull: false },
        usedAt: DataTypes.DATE,
    }, { sequelize, modelName: 'VerificationCode', tableName: 'verification_codes', underscored: true });
    return VerificationCode;
};
