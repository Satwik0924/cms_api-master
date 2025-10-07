const { DataTypes } = require('sequelize');
const sequelize = require('../config/db.config');

const Client = sequelize.define('Client', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  uuid: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: false
  },
  company_name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  subdomain: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: false
  },
  contact_name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  contact_email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      isEmail: true
    }
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive'),
    defaultValue: 'active'
  },
  subscription_plan: {
    type: DataTypes.ENUM('free', 'starter', 'pro'),
    defaultValue: 'free'
  },
  subscription_status: {
    type: DataTypes.ENUM('trial', 'active', 'expired'),
    defaultValue: 'trial'
  },
  trial_ends_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'clients',
  timestamps: true,
  underscored: true
});

module.exports = Client;