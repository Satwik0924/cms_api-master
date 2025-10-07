// src/controllers/categories/deleteCategory.js
const sequelize = require('../../config/db.config');
const Category = require('../../models/category');
const Client = require('../../models/clients');
const PostCategory = require('../../models/postCategory');

const deleteCategory = async (req, res) => {
  let transaction;
  
  try {
    transaction = await sequelize.transaction();
    
    // Get client ID from request
    const clientId = req.user.clientId;
    const { categoryId } = req.params;

    if (!categoryId) {
      return res.status(400).json({ 
        message: 'Category ID is required' 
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

    // Find the category
    const category = await Category.findOne({
      where: {
        uuid: categoryId,
        client_id: client.id
      },
      transaction
    });

    if (!category) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Category not found' 
      });
    }

    // Check if category is used in any posts
    const postsUsingCategory = await PostCategory.count({
      where: {
        category_id: category.id
      },
      transaction
    });

    if (postsUsingCategory > 0) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'Cannot delete category that is currently used in posts',
        postsCount: postsUsingCategory
      });
    }

    // Delete the category if it's not in use
    await category.destroy({ transaction });

    // Commit the transaction
    await transaction.commit();
    transaction = null;

    res.json({
      success: true,
      message: 'Category deleted successfully',
      categoryId: categoryId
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
    
    console.error('Error deleting category:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error deleting category',
      error: error.message 
    });
  }
};

module.exports = deleteCategory;