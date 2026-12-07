'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

// Definições da plataforma (chave → valor JSON), editáveis no painel de administração
module.exports = (sequelize, DataTypes) => {
    class Setting extends Model {}
    Setting.init({
        key: { type: DataTypes.STRING(60), primaryKey: true },
        value: json(DataTypes, 'value', null),
    }, { sequelize, modelName: 'Setting', tableName: 'settings', underscored: true });
    return Setting;
};
