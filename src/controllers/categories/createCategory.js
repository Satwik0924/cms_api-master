// src/controllers/categories/createCategory.js
const sequelize = require('../../config/db.config'); 
const Category = require('../../models/category');
const Client = require('../../models/clients');
const generateCustomUUID = require('../../utils/customUUIDGenerator');

const createCategory = async (req, res) => {
  try {
    // Get client ID from request - works for both token auth and API key auth
    const clientId = req.user.clientId;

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

    // Generate slug if not provided
    let categorySlug = slug;
    if (!categorySlug) {
      categorySlug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }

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

    // Create the category
    const category = await Category.create({
      uuid: generateCustomUUID(),
      client_id: client.id,
      name,
      slug: categorySlug,
      description: description || ''
    });

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      category: {
        id: category.uuid,
        name: category.name,
        slug: category.slug,
        description: category.description
      }
    });
  } catch (error) {
    console.error('Error creating category:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error creating category',
      error: error.message 
    });
  }
};

module.exports = createCategory;