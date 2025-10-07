// src/models/faq.js
const { DataTypes } = require('sequelize');
const sequelize = require('../config/db.config');
const Client = require('./clients');
const Post = require('./post');

const FAQ = sequelize.define('FAQ', {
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
  post_id: {
    type: DataTypes.INTEGER,
    allowNull: true, // NULL means general FAQ, not tied to specific post
    references: {
      model: Post,
      key: 'id'
    }
  },
  question: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  answer: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  display_order: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive'),
    defaultValue: 'active'
  },
  is_featured: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  }
}, {
  tableName: 'faqs',
  timestamps: true,
  underscored: true,
  indexes: [
    {
      fields: ['client_id', 'post_id'],
      name: 'client_post_idx'
    },
    {
      fields: ['client_id', 'display_order'],
      name: 'client_order_idx'
    },
    {
      fields: ['client_id', 'status', 'is_featured'],
      name: 'client_status_featured_idx'
    }
  ]
});

// Define associations
FAQ.belongsTo(Client, { 
  foreignKey: 'client_id',
  onDelete: 'CASCADE'
});
Client.hasMany(FAQ, { 
  foreignKey: 'client_id'
});

FAQ.belongsTo(Post, { 
  foreignKey: 'post_id',
  as: 'post',
  onDelete: 'CASCADE'
});
Post.hasMany(FAQ, { 
  foreignKey: 'post_id',
  as: 'faqs'
});

module.exports = FAQ;