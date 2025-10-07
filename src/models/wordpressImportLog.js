// src/models/wordpressImportLog.js
const { DataTypes } = require('sequelize');
const sequelize = require('../config/db.config');
const Client = require('./clients');

const WordpressImportLog = sequelize.define('WordpressImportLog', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  client_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: Client,
      key: 'id'
    }
  },
  wordpress_post_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    comment: 'The ID of the post in WordPress database'
  },
  cms_post_uuid: {
    type: DataTypes.STRING,
    allowNull: false,
    comment: 'The UUID of the imported post in our CMS'
  },
  wordpress_post_title: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Title of the WordPress post for reference'
  },
  import_status: {
    type: DataTypes.ENUM('success', 'failed', 'partial'),
    defaultValue: 'success'
  },
  import_notes: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: 'Any notes about the import process'
  },
  imported_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'wordpress_import_logs',
  timestamps: true,
  underscored: true,
  indexes: [
    {
      unique: true,
      fields: ['client_id', 'wordpress_post_id'],
      name: 'unique_client_wordpress_post'
    },
    {
      fields: ['client_id', 'imported_at'],
      name: 'client_import_date_idx'
    }
  ]
});

// Define associations
WordpressImportLog.belongsTo(Client, { 
  foreignKey: 'client_id',
  onDelete: 'CASCADE'
});
Client.hasMany(WordpressImportLog, { 
  foreignKey: 'client_id'
});

module.exports = WordpressImportLog;