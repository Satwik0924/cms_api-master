const { DataTypes } = require('sequelize');
const sequelize = require('../config/db.config');
const Client = require('./clients');
const User = require('./user');

const Media = sequelize.define('Media', {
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
  file_name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  spaces_key: {
    type: DataTypes.STRING,
    allowNull: true
  },
  link: {                        // New column
    type: DataTypes.STRING,
    allowNull: true
  },
  file_type: {
    type: DataTypes.STRING,
    allowNull: false
  },
  file_size: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  alt_text: {
    type: DataTypes.STRING,
    allowNull: true
  },
  uploaded_by: {
    type: DataTypes.INTEGER,
    references: {
      model: User,
      key: 'id'
    }
  }
}, {
  tableName: 'media',
  timestamps: true,
  underscored: true
});

Media.belongsTo(Client, { 
  foreignKey: 'client_id',
  onDelete: 'CASCADE'
});
Client.hasMany(Media, { 
  foreignKey: 'client_id'
});

Media.belongsTo(User, { 
  foreignKey: 'uploaded_by',
  as: 'uploader'
});
User.hasMany(Media, { 
  foreignKey: 'uploaded_by'
});

module.exports = Media;