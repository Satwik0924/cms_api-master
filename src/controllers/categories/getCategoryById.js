const Category = require('../../models/category');
const Client = require('../../models/clients');

const getCategoryById = async (req, res) => {
  try {
    // Get client ID from the request (assuming you're using authentication middleware)
    const clientId = req.user.clientId;

    // Get the category ID from the URL parameter
    const { categoryId } = req.params;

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

    // Find the category by UUID and client_id
    const category = await Category.findOne({
      where: {
        uuid: categoryId,
        client_id: client.id
      }
    });

    // If category not found, return 404 error
    if (!category) {
      return res.status(404).json({
        message: 'Category not found'
      });
    }

    // Return the category details
    res.status(200).json({
      success: true,
      category: {
        id: category.uuid,
        name: category.name,
        slug: category.slug,
        description: category.description
      }
    });
  } catch (error) {
    console.error('Error fetching category:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching category',
      error: error.message
    });
  }
};

module.exports = getCategoryById;
