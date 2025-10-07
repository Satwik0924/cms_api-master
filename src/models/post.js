const { DataTypes } = require('sequelize');
const sequelize = require('../config/db.config');
const Client = require('./clients');
const User = require('./user');
const Media = require('./media');

const Post = sequelize.define('Post', {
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
  title: {
    type: DataTypes.STRING,
    allowNull: false
  },
  slug: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: false
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  excerpt: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('draft', 'published', 'archived'),
    defaultValue: 'draft'
  },
  is_indexable: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  author_id: {
    type: DataTypes.INTEGER,
    references: {
      model: User,
      key: 'id'
    }
  },
  featured_image_id: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  published_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'posts',
  timestamps: true,
  underscored: true
});

// Basic associations
Post.belongsTo(Client, { 
  foreignKey: 'client_id',
  onDelete: 'CASCADE'
});
Client.hasMany(Post, { 
  foreignKey: 'client_id'
});

Post.belongsTo(User, { 
  foreignKey: 'author_id',
  as: 'author'
});
User.hasMany(Post, { 
  foreignKey: 'author_id'
});

Post.belongsTo(Media, {
  foreignKey: 'featured_image_id',
  as: 'featuredImage'
});

// Note: The many-to-many association with Category through PostCategory
// will be defined in the PostCategory model file to avoid circular dependencies

module.exports = Post;