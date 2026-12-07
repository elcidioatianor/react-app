'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class Notification extends Model {
        static associate(models) {
            Notification.belongsTo(models.User, { as: 'user', foreignKey: 'userId' });
        }
    }
    Notification.init({
        userId: { type: DataTypes.INTEGER, allowNull: false },
        type: { type: DataTypes.STRING(30), defaultValue: 'info' }, // order | shipping | review | system | security
        title: { type: DataTypes.STRING(150), allowNull: false },
        body: { type: DataTypes.TEXT },
        link: { type: DataTypes.STRING(200) },
        readAt: { type: DataTypes.DATE, allowNull: true },
    }, { sequelize, modelName: 'Notification', tableName: 'notifications', underscored: true });
    return Notification;
};
