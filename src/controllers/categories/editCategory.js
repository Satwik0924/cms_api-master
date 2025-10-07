// src/controllers/categories/editCategory.js
const sequelize = require('../../config/db.config');
const Category = require('../../models/category');
const Client = require('../../models/clients');
const generateCustomUUID = require('../../utils/customUUIDGenerator');

const editCategory = async (req, res) => {
  try {
    // Get client ID from request
    const clientId = req.user.clientId;

    // Get category ID from the URL parameter
    const { categoryId } = req.params;

    const { name, slug, description } = req.body;

    // Basic validation
    if (!name) {
      return res.status(400).json({
        message: 'Category name is required'
      });
    }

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

    // Find the category to update
    const category = await Category.findOne({
      where: {
        uuid: categoryId,
        client_id: client.id
      }
    });

    if (!category) {
      return res.status(404).json({
        message: 'Category not found'
      });
    }

    // Generate new slug if not provided, or if slug is being updated
    let categorySlug = slug || category.slug;
    if (slug && slug !== category.slug) {
      // If slug is provided and different, we need to ensure it's unique
      categorySlug = slug
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

      // Check if slug already exists for this client
      const existingCategory = await Category.findOne({
        where: {
          client_id: client.id,
          slug: categorySlug
        }
      });

      if (existingCategory) {
        // Append a timestamp to make the slug unique
        const timestamp = new Date().getTime().toString().slice(-6);
        categorySlug = `${categorySlug}-${timestamp}`;
      }
    }

    // Update the category
    category.name = name;
    category.slug = categorySlug;
    category.description = description || category.description;

    // Save the updated category
    await category.save();

    res.status(200).json({
      success: true,
      message: 'Category updated successfully',
      category: {
        id: category.uuid,
        name: category.name,
        slug: category.slug,
        description: category.description
      }
    });
  } catch (error) {
    console.error('Error updating category:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating category',
      error: error.message
    });
  }
};

module.exports = editCategory;
