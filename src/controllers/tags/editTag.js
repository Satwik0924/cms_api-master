const sequelize = require('../../config/db.config');
const Tag = require('../../models/tags');
const Client = require('../../models/clients');
const generateCustomUUID = require('../../utils/customUUIDGenerator');

const editTag = async (req, res) => {
  try {
    // Get client ID from request - works for both token auth and API key auth
    const clientId = req.user.clientId;

    // Get the tag ID from the URL parameter
    const tagId = req.params.tagId;

    // Get the updated data from the request body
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

    // Find the tag to ensure it exists
    const tag = await Tag.findOne({
      where: {
        uuid: tagId,
        client_id: client.id
      }
    });

    if (!tag) {
      return res.status(404).json({ 
        message: 'Tag not found' 
      });
    }

    // Generate slug if not provided
    let tagSlug = slug || tag.slug; // Use the existing slug if slug is not provided
    if (!slug) {
      tagSlug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }

    // Check if the new slug already exists for this client
    const existingTag = await Tag.findOne({
      where: {
        client_id: client.id,
        slug: tagSlug,
        uuid: { [sequelize.Op.ne]: tagId }  // Exclude the current tag
      }
    });

    if (existingTag) {
      // Append a timestamp to make the slug unique if it exists
      const timestamp = new Date().getTime().toString().slice(-6);
      tagSlug = `${tagSlug}-${timestamp}`;
    }

    // Update the tag
    tag.name = name;
    tag.slug = tagSlug;
    await tag.save();

    res.status(200).json({
      success: true,
      message: 'Tag updated successfully',
      tag: {
        id: tag.uuid,
        name: tag.name,
        slug: tag.slug
      }
    });
  } catch (error) {
    console.error('Error updating tag:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error updating tag',
      error: error.message 
    });
  }
};

module.exports = editTag;
