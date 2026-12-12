'use strict';
const { Model } = require('sequelize');

/**
 * Documento legal versionado (termos, privacidade, contratos).
 * Uma versão publicada é imutável: alterações criam uma versão nova (rascunho → publicada).
 * contentHash = sha256(slug|version|title|body) — é o que fica gravado em cada aceitação.
 */
module.exports = (sequelize, DataTypes) => {
    class LegalDocument extends Model {}
    LegalDocument.init({
        slug: { type: DataTypes.STRING(40), allowNull: false },
        version: { type: DataTypes.STRING(12), allowNull: false },
        title: { type: DataTypes.STRING(150), allowNull: false },
        summary: DataTypes.STRING(500),          // resumo das alterações (mostrado ao pedir nova aceitação)
        body: { type: DataTypes.TEXT('long'), allowNull: false },
        status: { type: DataTypes.ENUM('draft', 'published', 'archived'), defaultValue: 'draft' },
        requiresReaccept: { type: DataTypes.BOOLEAN, defaultValue: false },
        effectiveAt: DataTypes.DATE,
        publishedAt: DataTypes.DATE,
        publishedBy: DataTypes.INTEGER,
        contentHash: DataTypes.STRING(64),
        createdBy: DataTypes.INTEGER,
    }, {
        sequelize, modelName: 'LegalDocument', tableName: 'legal_documents', underscored: true,
        indexes: [{ unique: true, fields: ['slug', 'version'] }, { fields: ['slug', 'status'] }],
    });
    return LegalDocument;
};
