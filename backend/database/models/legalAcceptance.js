'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

/**
 * Prova de aceitação/assinatura electrónica de um documento legal (Lei n.º 3/2017).
 * Guarda a versão e o hash exactos do texto aceite, quem, quando, de onde e em que contexto.
 * Nunca é alterada nem apagada (só revogada pelo próprio registo de uma versão mais recente).
 */
module.exports = (sequelize, DataTypes) => {
    class LegalAcceptance extends Model {
        static associate(models) {
            LegalAcceptance.belongsTo(models.LegalDocument, { as: 'document', foreignKey: 'documentId' });
            LegalAcceptance.belongsTo(models.User, { as: 'user', foreignKey: 'userId' });
        }
    }
    LegalAcceptance.init({
        userId: { type: DataTypes.INTEGER, allowNull: false },
        documentId: { type: DataTypes.INTEGER, allowNull: false },
        slug: { type: DataTypes.STRING(40), allowNull: false },
        version: { type: DataTypes.STRING(12), allowNull: false },
        contentHash: { type: DataTypes.STRING(64), allowNull: false },
        context: { type: DataTypes.STRING(30), allowNull: false },   // signup, reaccept, seller_application, carrier, checkout
        // Assinatura: nome escrito pelo signatário e qualidade em que assina
        signerName: DataTypes.STRING(150),
        signerCapacity: DataTypes.STRING(120),
        signerDocument: DataTypes.STRING(60),                         // "BI 1101…" (mascarado)
        party: json(DataTypes, 'party', null),                        // parte contratante (loja/empresa, NUIT)
        terms: json(DataTypes, 'terms', null),                        // condições comerciais em vigor no momento (anexo)
        accountType: DataTypes.STRING(10),
        accountId: DataTypes.INTEGER,
        applicationId: DataTypes.INTEGER,
        ip: DataTypes.STRING(64),
        userAgent: DataTypes.STRING(255),
        verifyCode: { type: DataTypes.STRING(24), allowNull: false, unique: true },
        acceptedAt: { type: DataTypes.DATE, allowNull: false },
    }, {
        sequelize, modelName: 'LegalAcceptance', tableName: 'legal_acceptances', underscored: true, updatedAt: false,
        indexes: [{ fields: ['user_id', 'slug'] }, { fields: ['document_id'] }],
    });
    return LegalAcceptance;
};
