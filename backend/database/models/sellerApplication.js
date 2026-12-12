'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

/**
 * Candidatura a vendedor (registo da loja + KYC). A loja só é criada quando a equipa aprova.
 * Estados: draft → submitted → (changes_requested → submitted)* → approved | rejected
 */
module.exports = (sequelize, DataTypes) => {
    class SellerApplication extends Model {
        static associate(models) {
            SellerApplication.belongsTo(models.User, { as: 'user', foreignKey: 'userId' });
            SellerApplication.belongsTo(models.User, { as: 'reviewer', foreignKey: 'reviewedBy' });
            SellerApplication.belongsTo(models.Store, { as: 'store', foreignKey: 'storeId' });
        }
    }
    SellerApplication.init({
        userId: { type: DataTypes.INTEGER, allowNull: false },
        status: { type: DataTypes.ENUM('draft', 'submitted', 'changes_requested', 'approved', 'rejected'), defaultValue: 'draft' },
        type: { type: DataTypes.ENUM('individual', 'pme'), defaultValue: 'individual' },
        // Loja
        storeName: DataTypes.STRING(100),
        category: DataTypes.STRING(50),
        description: DataTypes.TEXT,
        city: DataTypes.STRING(80),
        province: DataTypes.STRING(40),
        address: DataTypes.STRING(255),
        phone: DataTypes.STRING(20),
        logoUrl: DataTypes.STRING(255),
        // Identificação (KYC)
        legalName: DataTypes.STRING(150),
        idType: { type: DataTypes.ENUM('bi', 'passaporte', 'dire'), defaultValue: 'bi' },
        idNumber: DataTypes.STRING(30),
        idExpiry: DataTypes.DATEONLY,
        nuit: DataTypes.STRING(9),
        companyName: DataTypes.STRING(150),
        companyRegistration: DataTypes.STRING(40),
        // { id_front: { file, name, mime, size, uploadedAt }, ... } — ficheiros privados, nunca servidos estaticamente
        documents: json(DataTypes, 'documents', {}),
        // [{ key, label, status: pass|warn|fail|manual|not_integrated|simulated, detail }]
        checks: json(DataTypes, 'checks', []),
        checkedAt: DataTypes.DATE,
        termsAcceptedAt: DataTypes.DATE,
        submittedAt: DataTypes.DATE,
        reviewedAt: DataTypes.DATE,
        reviewedBy: DataTypes.INTEGER,
        reviewNote: DataTypes.STRING(500),
        requestedDocs: json(DataTypes, 'requestedDocs', []),
        // [{ at, status, by, note }]
        events: json(DataTypes, 'events', []),
        storeId: DataTypes.INTEGER,
    }, {
        sequelize,
        modelName: 'SellerApplication',
        tableName: 'seller_applications',
        underscored: true,
        indexes: [{ fields: ['user_id'] }, { fields: ['status'] }, { fields: ['id_number'] }, { fields: ['nuit'] }],
    });
    return SellerApplication;
};
