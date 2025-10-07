const { DataTypes } = require('sequelize');
const sequelize = require('../config/db.config');
const Client = require('./clients');

const Category = sequelize.define('Category', {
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
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  slug: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'categories',
  timestamps: true,
  underscored: true
});

Category.belongsTo(Client, { 
  foreignKey: 'client_id',
  onDelete: 'CASCADE'
});
Client.hasMany(Category, { 
  foreignKey: 'client_id'
});

module.exports = Category;