const Tag = require('../../models/tags');
const Client = require('../../models/clients');

const getTagById = async (req, res) => {
  try {
    // Get client ID from the request (assuming you're using authentication middleware)
    const clientId = req.user.clientId;

    // Get the tag ID from the URL parameter
    const { tagId } = req.params;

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

    // Find the tag by UUID and client_id
    const tag = await Tag.findOne({
      where: {
        uuid: tagId,
        client_id: client.id
      }
    });

    // If tag not found, return 404 error
    if (!tag) {
      return res.status(404).json({
        message: 'Tag not found'
      });
    }

    // Return the tag details
    res.status(200).json({
      success: true,
      tag: {
        id: tag.uuid,
        name: tag.name,
        slug: tag.slug
      }
    });
  } catch (error) {
    console.error('Error fetching tag:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching tag',
      error: error.message
    });
  }
};

module.exports = getTagById;