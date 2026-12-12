'use strict';
const { Model } = require('sequelize');

/**
 * Transportadora / serviço de entrega / ponto de recolha.
 * rates: { city: {fee, minDays, maxDays}, province: {...}, national: {...} } — um escalão ausente
 * significa que o serviço não é oferecido para essa distância.
 * provinces: lista de províncias cobertas (null = todo o país).
 */
module.exports = (sequelize, DataTypes) => {
    class Carrier extends Model {
        static associate(models) {
            Carrier.hasMany(models.User, { as: 'couriers', foreignKey: 'carrierId' });
            Carrier.hasMany(models.Order, { as: 'orders', foreignKey: 'carrierId' });
        }
    }
    const json = (field) => ({
        type: DataTypes.TEXT,
        get() {
            const raw = this.getDataValue(field);
            if (raw == null) return null;
            try { return JSON.parse(raw); } catch { return null; }
        },
        set(value) {
            this.setDataValue(field, value == null ? null : JSON.stringify(value));
        },
    });
    Carrier.init({
        name: { type: DataTypes.STRING(100), allowNull: false },
        // Dados da empresa parceira
        legalName: { type: DataTypes.STRING(150) },
        nuit: { type: DataTypes.STRING(9) },
        contactName: { type: DataTypes.STRING(100) },
        contactEmail: { type: DataTypes.STRING(120) },
        website: { type: DataTypes.STRING(200) },
        fleetSize: { type: DataTypes.INTEGER },
        // pending = candidatura por aprovar · active = parceiro activo · suspended = suspenso
        status: { type: DataTypes.ENUM('pending', 'active', 'suspended'), defaultValue: 'active' },
        payoutDaysOverride: { type: DataTypes.INTEGER, allowNull: true }, // retenção própria (null = geral)
        applicationNote: { type: DataTypes.TEXT },
        contractStart: { type: DataTypes.DATEONLY },
        type: { type: DataTypes.ENUM('motoboy', 'transportadora', 'pickup'), allowNull: false },
        description: { type: DataTypes.STRING(255) },
        phone: { type: DataTypes.STRING(20) },
        logoUrl: { type: DataTypes.STRING },
        provinces: json('provinces'),
        rates: json('rates'),
        // Pontos de recolha
        address: { type: DataTypes.STRING(255) },
        city: { type: DataTypes.STRING(60) },
        province: { type: DataTypes.STRING(40) },
        lat: { type: DataTypes.DOUBLE },
        lng: { type: DataTypes.DOUBLE },
        openingHours: { type: DataTypes.STRING(100) },
        cashOnDelivery: { type: DataTypes.BOOLEAN, defaultValue: true },
        isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
    }, { sequelize, modelName: 'Carrier', tableName: 'carriers', underscored: true });
    return Carrier;
};
