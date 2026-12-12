const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    class Store extends Model {
        static associate(models) {
            Store.belongsTo(models.User, { as: 'owner', foreignKey: 'ownerId' });
            Store.hasMany(models.Product, { as: 'products', foreignKey: 'storeId' });
            Store.hasMany(models.Review, { as: 'reviews', foreignKey: 'storeId' });
        }
    }

    Store.init({
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        name: {
            type: DataTypes.STRING(100),
            allowNull: false
        },
        category: {
            type: DataTypes.STRING(50),
            allowNull: false
        },
        type: {
            type: DataTypes.ENUM('individual', 'pme'),
            defaultValue: 'individual'
        },
        description: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        logoUrl: {
            type: DataTypes.STRING,
            allowNull: true
        },
        city: {
            type: DataTypes.STRING,
            allowNull: false
        },
        province: {
            type: DataTypes.STRING,
            allowNull: false
        },
        address: {
            type: DataTypes.STRING(255),
            allowNull: true
        },
        phone: {
            type: DataTypes.STRING(20),
            allowNull: true
        },
        lat: {
            type: DataTypes.DOUBLE,
            allowNull: true
        },
        lng: {
            type: DataTypes.DOUBLE,
            allowNull: true
        },
        // Loja suspensa pela administração (produtos deixam de aparecer)
        isActive: {
            type: DataTypes.BOOLEAN,
            defaultValue: true
        },
        views: {
            type: DataTypes.INTEGER,
            defaultValue: 0
        },
        verified: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },
        ownerId: {
            type: DataTypes.INTEGER,
            allowNull: false
        },
        // ---------- Faturação ----------
        legalName: DataTypes.STRING(150),          // nome/denominação nas faturas
        nuit: DataTypes.STRING(9),
        vatRegime: { type: DataTypes.ENUM('normal', 'simplificado', 'isento'), defaultValue: 'isento' },
        vatExemptionReason: DataTypes.STRING(200),
        invoiceFooter: DataTypes.STRING(300),
        acceptsQuotes: { type: DataTypes.BOOLEAN, defaultValue: true },
        // ---------- Assistente IA (recurso pago) ----------
        aiEnabled: { type: DataTypes.BOOLEAN, defaultValue: false },
        aiPlanUntil: DataTypes.DATE,
        aiTrialUsed: { type: DataTypes.BOOLEAN, defaultValue: false },
        aiInstructions: DataTypes.TEXT,
        // Retenção do saldo (dias após a entrega). null = regra geral `payoutDays` das Definições
        payoutDaysOverride: { type: DataTypes.INTEGER, allowNull: true }
    }, {
        sequelize,
        modelName: 'Store',
        underscored: true
    });

    return Store;
};
