'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class Address extends Model {
        static associate(models) {
            Address.belongsTo(models.User, { as: 'user', foreignKey: 'userId' });
        }
    }
    Address.init({
        userId: { type: DataTypes.INTEGER, allowNull: false },
        label: { type: DataTypes.STRING(40), defaultValue: 'Casa' },
        recipientName: { type: DataTypes.STRING(100), allowNull: false },
        phone: { type: DataTypes.STRING(20), allowNull: false },
        province: { type: DataTypes.STRING(40), allowNull: false },
        city: { type: DataTypes.STRING(60), allowNull: false },
        neighborhood: { type: DataTypes.STRING(100) },
        street: { type: DataTypes.STRING(200) },
        reference: { type: DataTypes.STRING(200) },
        lat: { type: DataTypes.DOUBLE },
        lng: { type: DataTypes.DOUBLE },
        isDefault: { type: DataTypes.BOOLEAN, defaultValue: false },
    }, { sequelize, modelName: 'Address', tableName: 'addresses', underscored: true });
    return Address;
};
