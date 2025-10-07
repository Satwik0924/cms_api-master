// src/controllers/categories/getAllCategories.js
const sequelize = require('../../config/db.config');
const Category = require('../../models/category');
const Client = require('../../models/clients');
const PostCategory = require('../../models/postCategory');
// Don't import Post here to avoid circular dependency

const getAllCategories = async (req, res) => {
  try {
    // Get client ID from request
    const clientId = req.user.clientId;

    // Find the client to ensure it exists and is active
    const client = await Client.findOne({
      where: { 
        uuid: clientId,
        status: 'active' 
      }
    });

    if (!client) {
      return res.status(403).json({ 
        message: 'Invalid client' 
      });
    }

    // Get all categories for this client
    const categories = await Category.findAll({
      where: {
        client_id: client.id
      },
      order: [['name', 'ASC']]
    });

    // Instead of using associations, use a direct raw query to count posts
    const postCounts = await sequelize.query(`
      SELECT pc.category_id, COUNT(pc.post_id) as postCount
      FROM post_categories pc
      JOIN posts p ON pc.post_id = p.id 
      WHERE p.client_id = :clientId
      GROUP BY pc.category_id
    `, {
      replacements: { clientId: client.id },
      type: sequelize.QueryTypes.SELECT
    });
    
    // Create a map of category ID to post count
    const postCountMap = postCounts.reduce((map, item) => {
      map[item.category_id] = parseInt(item.postCount);
      return map;
    }, {});

    // Format the response
    const formattedCategories = categories.map(category => ({
      id: category.uuid,
      name: category.name,
      slug: category.slug,
      description: category.description,
      postCount: postCountMap[category.id] || 0
    }));

    res.json({
      success: true,
      categories: formattedCategories
    });
  } catch (error) {
    console.error('Error retrieving categories:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving categories',
      error: error.message 
    });
  }
};

module.exports = getAllCategories;