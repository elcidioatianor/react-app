'use strict';
const { Model } = require('sequelize');

/** Último número emitido por emissor, tipo e série (numeração sem saltos). */
module.exports = (sequelize, DataTypes) => {
    class DocumentSequence extends Model {}
    DocumentSequence.init({
        issuerType: { type: DataTypes.STRING(10), allowNull: false },
        issuerId: { type: DataTypes.INTEGER, allowNull: false },
        type: { type: DataTypes.STRING(4), allowNull: false },
        series: { type: DataTypes.STRING(10), allowNull: false },
        last: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        lastHash: DataTypes.STRING(64),
    }, { sequelize, modelName: 'DocumentSequence', tableName: 'document_sequences', underscored: true, indexes: [{ unique: true, fields: ['issuer_type', 'issuer_id', 'type', 'series'] }] });
    return DocumentSequence;
};
