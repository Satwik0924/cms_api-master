// src/controllers/tags/deleteTag.js
const sequelize = require('../../config/db.config');
const Tag = require('../../models/tags');
const Client = require('../../models/clients');
const PostTag = require('../../models/postTag');

const deleteTag = async (req, res) => {
  let transaction;
  
  try {
    transaction = await sequelize.transaction();
    
    // Get client ID from request
    const clientId = req.user.clientId;
    const { tagId } = req.params;

    if (!tagId) {
      return res.status(400).json({ 
        message: 'Tag ID is required' 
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

    // Find the tag
    const tag = await Tag.findOne({
      where: {
        uuid: tagId,
        client_id: client.id
      },
      transaction
    });

    if (!tag) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Tag not found' 
      });
    }

    // Check if tag is used in any posts
    const postsUsingTag = await PostTag.count({
      where: {
        tag_id: tag.id
      },
      transaction
    });

    if (postsUsingTag > 0) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'Cannot delete tag that is currently used in posts',
        postsCount: postsUsingTag
      });
    }

    // Delete the tag if it's not in use
    await tag.destroy({ transaction });

    // Commit the transaction
    await transaction.commit();
    transaction = null;

    res.json({
      success: true,
      message: 'Tag deleted successfully',
      tagId: tagId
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
    
    console.error('Error deleting tag:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error deleting tag',
      error: error.message 
    });
  }
};

module.exports = deleteTag;