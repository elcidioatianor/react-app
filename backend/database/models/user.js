'use strict'
const { Model } = require('sequelize')
const json = require('./_json')

module.exports = (sequelize, DataTypes) => {
  class User extends Model {
    static associate(models) {
      User.hasOne(models.Store, { as: 'store', foreignKey: 'ownerId' })
      User.belongsTo(models.Carrier, { as: 'carrier', foreignKey: 'carrierId' })
      User.hasMany(models.Address, { as: 'addresses', foreignKey: 'userId' })
    }

    // Representação segura para enviar ao cliente
    toSafeJSON() {
      const { password, refreshTokenHash, googleId, ...safe } = this.toJSON()
      safe.googleLinked = !!googleId
      return safe
    }
  }

  User.init(
    {
      name: {
        type: DataTypes.STRING(100),
        allowNull: false,
        validate: {
          notEmpty: true,
          len: [2, 100]
        }
      },

      phone: {
        type: DataTypes.STRING(20),
        allowNull: false
      },

      // Telemóvel confirmado por SMS (exigido para comprar quando a definição está activa)
      phoneVerifiedAt: DataTypes.DATE,

      // Dados para faturas em nome de empresa: { name, nuit, address, city }
      billing: json(DataTypes, 'billing', null),
      // Preferências de alertas: { smsMoney, smsOrders, smsMarketing } (alertas de segurança são sempre enviados)
      notificationPrefs: json(DataTypes, 'notificationPrefs', null),

      email: {
        type: DataTypes.STRING(100),
        allowNull: true,
        validate: {
          isEmail: true
        }
      },

      password: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
          len: [8, 255]
        }
      },

      role: {
        type: DataTypes.ENUM('client', 'seller', 'admin', 'courier', 'carrier'),
        allowNull: false,
        defaultValue: 'client'
      },

      refreshTokenHash: {
        type: DataTypes.TEXT,
        allowNull: true
      },

      isActive: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
      },

      avatarUrl: {
        type: DataTypes.STRING,
        allowNull: true
      },

      // Suspensão administrativa (isActive é usado para o estado da sessão)
      isSuspended: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
      },

      // Login social (Google): identificador "sub" da conta Google
      googleId: {
        type: DataTypes.STRING(64),
        allowNull: true
      },

      // Estafetas e gestores de transportadora: empresa a que pertencem
      carrierId: {
        type: DataTypes.INTEGER,
        allowNull: true
      },

      lastLoginAt: {
        type: DataTypes.DATE,
        allowNull: true
      }
    },
    {
      sequelize,
      modelName: 'User',
      tableName: 'users',
      timestamps: true,
      // Índices com nome: com unique:true na coluna o sync({alter}) criava um índice novo a cada arranque
      indexes: [
        { name: 'phone', unique: true, fields: ['phone'] },
        { name: 'email', unique: true, fields: ['email'] },
        { name: 'google_id', unique: true, fields: ['google_id'] }
      ]
    }
  )

  return User
}
