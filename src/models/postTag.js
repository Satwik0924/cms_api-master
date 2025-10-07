const { DataTypes } = require('sequelize');
const sequelize = require('../config/db.config');
const Post = require('./post');
const Tag = require('./tags');

const PostTag = sequelize.define('PostTag', {
  post_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    primaryKey: true,
    references: {
      model: Post,
      key: 'id'
    }
  },
  tag_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    primaryKey: true,
    references: {
      model: Tag,
      key: 'id'
    }
  }
}, {
  tableName: 'post_tags',
  timestamps: false,  // No timestamps if the table doesn't have them
  underscored: true
});

// Define the many-to-many associations
Post.belongsToMany(Tag, {
  through: PostTag,
  foreignKey: 'post_id',
  otherKey: 'tag_id',
  as: 'Tags'  // This alias must match what's used in the query
});

Tag.belongsToMany(Post, {
  through: PostTag,
  foreignKey: 'tag_id',
  otherKey: 'post_id',
  as: 'Posts'
});

// These are the missing associations needed for the PostTag model
// Add direct associations between PostTag and Post/Tag
PostTag.belongsTo(Post, { foreignKey: 'post_id' });
PostTag.belongsTo(Tag, { foreignKey: 'tag_id' });

module.exports = PostTag;