const { DataTypes } = require('sequelize');
const sequelize = require('../config/db.config');
const Client = require('./clients');

const SEO = sequelize.define('SEO', {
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
  client_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: Client,
      key: 'id'
    }
  },
  entity_type: {
    type: DataTypes.STRING,
    allowNull: false
  },
  entity_id: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  meta_title: {
    type: DataTypes.STRING,
    allowNull: true
  },
  meta_description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  canonical_url: {
    type: DataTypes.STRING,
    allowNull: true
  },
  og_title: {
    type: DataTypes.STRING,
    allowNull: true
  },
  og_description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  og_image_id: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  twitter_title: {
    type: DataTypes.STRING,
    allowNull: true
  },
  twitter_description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  twitter_image_id: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  focus_keyword: {
    type: DataTypes.STRING,
    allowNull: true
  }
}, {
  tableName: 'seo',
  timestamps: true,
  underscored: true
});

SEO.belongsTo(Client, { 
  foreignKey: 'client_id',
  onDelete: 'CASCADE'
});
Client.hasMany(SEO, { 
  foreignKey: 'client_id'
});

module.exports = SEO;