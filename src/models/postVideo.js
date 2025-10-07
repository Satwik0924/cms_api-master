const { DataTypes } = require('sequelize');
const sequelize = require('../config/db.config');
const Post = require('./post');
const Video = require('./video');

const PostVideo = sequelize.define('PostVideo', {
  post_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    primaryKey: true,
    references: {
      model: Post,
      key: 'id'
    }
  },
  video_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    primaryKey: true,
    references: {
      model: Video,
      key: 'id'
    }
  },
  display_order: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 0
  }
}, {
  tableName: 'post_videos',
  timestamps: false,  // No timestamps if the table doesn't have them
  underscored: true
});

// Define the many-to-many associations
Post.belongsToMany(Video, {
  through: PostVideo,
  foreignKey: 'post_id',
  otherKey: 'video_id',
  as: 'Videos'
});

Video.belongsToMany(Post, {
  through: PostVideo,
  foreignKey: 'video_id',
  otherKey: 'post_id',
  as: 'Posts'
});

// Add these lines after the many-to-many associations
PostVideo.belongsTo(Video, { foreignKey: 'video_id' });
Video.hasMany(PostVideo, { foreignKey: 'video_id' });

PostVideo.belongsTo(Post, { foreignKey: 'post_id' });
Post.hasMany(PostVideo, { foreignKey: 'post_id' });

module.exports = PostVideo;