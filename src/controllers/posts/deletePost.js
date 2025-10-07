// src/controllers/posts/deletePost.js
const sequelize = require('../../config/db.config');
const Post = require('../../models/post');
const Client = require('../../models/clients');
const PostCategory = require('../../models/postCategory');
const PostTag = require('../../models/postTag');
const PostVideo = require('../../models/postVideo');
const SEO = require('../../models/seo');

const deletePost = async (req, res) => {
  // Start a transaction to ensure all operations succeed or fail together
  let transaction;
  
  try {
    transaction = await sequelize.transaction();
    
    // Get client ID from request
    const clientId = req.user.clientId;
    const { postId } = req.params;

    if (!postId) {
      return res.status(400).json({ 
        message: 'Post ID is required' 
      });
    }

    // Find the client to ensure it exists and is active
    const client = await Client.findOne({
      where: { 
        uuid: clientId,
        status: 'active' 
      },
      transaction
    });

    if (!client) {
      await transaction.rollback();
      return res.status(403).json({ 
        message: 'Invalid client' 
      });
    }

    // Find the post
    const post = await Post.findOne({
      where: {
        uuid: postId,
        client_id: client.id
      },
      transaction
    });

    if (!post) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Post not found' 
      });
    }

    // Delete all associated records first
    
    // Delete SEO data
    await SEO.destroy({
      where: {
        entity_type: 'post',
        entity_id: post.id
      },
      transaction
    });

    // Delete category associations
    await PostCategory.destroy({
      where: {
        post_id: post.id
      },
      transaction
    });

    // Delete tag associations
    await PostTag.destroy({
      where: {
        post_id: post.id
      },
      transaction
    });

    // Delete video associations
    await PostVideo.destroy({
      where: {
        post_id: post.id
      },
      transaction
    });

    // Finally delete the post itself
    await post.destroy({ transaction });

    // Commit the transaction
    await transaction.commit();
    transaction = null;

    res.json({
      success: true,
      message: 'Post deleted successfully',
      postId: postId
    });
  } catch (error) {
    // Rollback the transaction if something goes wrong and it's still active
    if (transaction) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        console.error('Error rolling back transaction:', rollbackError);
      }
    }
    
    console.error('Error deleting post:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error deleting post',
      error: error.message 
    });
  }
};

module.exports = deletePost;