// src/controllers/tags/createTag.js
const sequelize = require('../../config/db.config');
const Tag = require('../../models/tags');
const Client = require('../../models/clients');
const generateCustomUUID = require('../../utils/customUUIDGenerator');

const createTag = async (req, res) => {
  try {
    // Get client ID from request - works for both token auth and API key auth
    const clientId = req.user.clientId;

    const { name, slug } = req.body;

    // Basic validation
    if (!name) {
      return res.status(400).json({ 
        message: 'Tag name is required' 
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
    let tagSlug = slug;
    if (!tagSlug) {
      tagSlug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }

    // Check if slug already exists for this client
    const existingTag = await Tag.findOne({
      where: {
        client_id: client.id,
        slug: tagSlug
      }
    });

    if (existingTag) {
      // Append a timestamp to make the slug unique
      const timestamp = new Date().getTime().toString().slice(-6);
      tagSlug = `${tagSlug}-${timestamp}`;
    }

    // Create the tag
    const tag = await Tag.create({
      uuid: generateCustomUUID(),
      client_id: client.id,
      name,
      slug: tagSlug
    });

    res.status(201).json({
      success: true,
      message: 'Tag created successfully',
      tag: {
        id: tag.uuid,
        name: tag.name,
        slug: tag.slug
      }
    });
  } catch (error) {
    console.error('Error creating tag:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error creating tag',
      error: error.message 
    });
  }
};

module.exports = createTag;