'use strict';
const { Model } = require('sequelize');

// Banners do carrossel da página inicial (geridos pela administração)
module.exports = (sequelize, DataTypes) => {
    class Banner extends Model {}
    Banner.init({
        kicker: { type: DataTypes.STRING(60) },
        title: { type: DataTypes.STRING(120), allowNull: false },
        text: { type: DataTypes.STRING(200) },
        imageUrl: { type: DataTypes.STRING(500), allowNull: false },
        ctaLabel: { type: DataTypes.STRING(40), defaultValue: 'Ver mais' },
        link: { type: DataTypes.STRING(300), defaultValue: '/' },
        position: { type: DataTypes.INTEGER, defaultValue: 0 },
        startsAt: { type: DataTypes.DATE },
        endsAt: { type: DataTypes.DATE },
        isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
        clicks: { type: DataTypes.INTEGER, defaultValue: 0 },
    }, { sequelize, modelName: 'Banner', tableName: 'banners', underscored: true });
    return Banner;
};
