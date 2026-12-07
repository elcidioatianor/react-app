'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class Wishlist extends Model {
        static associate(models) {
            Wishlist.belongsTo(models.Product, { as: 'product', foreignKey: 'productId' });
            Wishlist.belongsTo(models.User, { as: 'user', foreignKey: 'userId' });
        }
    }
    Wishlist.init({
        userId: { type: DataTypes.INTEGER, allowNull: false },
        productId: { type: DataTypes.INTEGER, allowNull: false },
    }, {
        sequelize, modelName: 'Wishlist', tableName: 'wishlists', underscored: true,
        indexes: [{ unique: true, fields: ['user_id', 'product_id'] }],
    });
    return Wishlist;
};
