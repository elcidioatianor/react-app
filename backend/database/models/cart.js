'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

// Carrinho guardado na conta (sincronizado com o localStorage do dispositivo)
module.exports = (sequelize, DataTypes) => {
    class Cart extends Model {}
    Cart.init({
        userId: { type: DataTypes.INTEGER, allowNull: false },
        items: json(DataTypes, 'items', []),
    }, { sequelize, modelName: 'Cart', tableName: 'carts', underscored: true, indexes: [{ name: 'carts_user_id', unique: true, fields: ['user_id'] }] });
    return Cart;
};
