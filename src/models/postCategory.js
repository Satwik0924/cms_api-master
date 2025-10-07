const { DataTypes } = require('sequelize');
const sequelize = require('../config/db.config');
const Post = require('./post');
const Category = require('./category');

const PostCategory = sequelize.define('PostCategory', {
  post_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    primaryKey: true,
    references: {
      model: Post,
      key: 'id'
    }
  },
  category_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    primaryKey: true,
    references: {
      model: Category,
      key: 'id'
    }
  }
}, {
  tableName: 'post_categories',
  timestamps: false,  // No timestamps if the table doesn't have them
  underscored: true
});

// Define the many-to-many associations
Post.belongsToMany(Category, {
  through: PostCategory,
  foreignKey: 'post_id',
  otherKey: 'category_id',
  as: 'Categories'  // This alias must match what's used in the query
});

Category.belongsToMany(Post, {
  through: PostCategory,
  foreignKey: 'category_id',
  otherKey: 'post_id',
  as: 'Posts'
});

// Add direct associations between the junction table and the models
// These are necessary for including the models through the junction table
PostCategory.belongsTo(Post, { foreignKey: 'post_id' });
PostCategory.belongsTo(Category, { foreignKey: 'category_id' });

module.exports = PostCategory;