'use strict';
const { Model } = require('sequelize');
const json = require('./_json');

/**
 * Conversa com o assistente (DUBANING ou de uma loja). Pode passar para um atendente humano.
 * Estados: bot → waiting_human → human → closed
 */
module.exports = (sequelize, DataTypes) => {
    class AssistantConversation extends Model {
        static associate(models) {
            AssistantConversation.belongsTo(models.User, { as: 'user', foreignKey: 'userId' });
            AssistantConversation.belongsTo(models.Store, { as: 'store', foreignKey: 'storeId', constraints: false });
        }
    }
    AssistantConversation.init({
        scope: { type: DataTypes.ENUM('platform', 'store'), allowNull: false },
        storeId: DataTypes.INTEGER,
        userId: DataTypes.INTEGER,
        guestKey: DataTypes.STRING(48),           // visitante sem conta (guardado no navegador)
        guestName: DataTypes.STRING(80),
        guestPhone: DataTypes.STRING(20),
        status: { type: DataTypes.ENUM('bot', 'waiting_human', 'human', 'closed'), defaultValue: 'bot' },
        // [{ role: user|assistant|agent|system, text, at, products?, by? }]
        messages: json(DataTypes, 'messages', []),
        handoffReason: DataTypes.STRING(300),
        handoffAt: DataTypes.DATE,
        assignedTo: DataTypes.INTEGER,
        lastMessageAt: DataTypes.DATE,
        unreadForUser: { type: DataTypes.INTEGER, defaultValue: 0 },
        unreadForAgent: { type: DataTypes.INTEGER, defaultValue: 0 },
        context: json(DataTypes, 'context', null), // { productId, page }
    }, { sequelize, modelName: 'AssistantConversation', tableName: 'assistant_conversations', underscored: true, indexes: [{ fields: ['scope', 'status'] }, { fields: ['store_id', 'status'] }, { fields: ['user_id'] }, { fields: ['guest_key'] }] });
    return AssistantConversation;
};
