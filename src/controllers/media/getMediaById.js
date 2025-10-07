// src/controllers/media/getMediaById.js
const Media = require('../../models/media');
const Client = require('../../models/clients');
const User = require('../../models/user');

const getMediaById = async (req, res) => {
  try {
    // Get client ID from request
    const { clientId } = req.user;
    const { mediaId } = req.params;

    if (!mediaId) {
      return res.status(400).json({ 
        message: 'Media ID is required' 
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

    // Find the media item by UUID
    const media = await Media.findOne({
      where: {
        uuid: mediaId,
        client_id: client.id
      },
      include: [
        {
          model: User,
          as: 'uploader',
          attributes: ['uuid', 'username'],
          required: false // LEFT JOIN to allow empty uplouys
        }
      ]
    });

    if (!media) {
      return res.status(404).json({ 
        message: 'Media not found' 
      });
    }

    // Format the response
    const mediaData = {
      id: media.uuid,
      fileName: media.file_name,
      spacesKey: media.spaces_key,
      link: media.link,
      fileType: media.file_type,
      fileSize: media.file_size,
      altText: media.alt_text,
      uploadedBy: media.uploader ? {
        id: media.uploader.uuid,
        username: media.uploader.username
      } : null,
      createdAt: media.created_at,
      updatedAt: media.updated_at
    };

    res.json({
      success: true,
      media: mediaData
    });
  } catch (error) {
    console.error('Error retrieving media:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving media',
      error: error.message 
    });
  }
};

module.exports = getMediaById;