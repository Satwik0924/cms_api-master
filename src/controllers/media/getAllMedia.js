// src/controllers/media/getAllMedia.js
const { Op } = require('sequelize');
const Media = require('../../models/media');
const Client = require('../../models/clients');
const User = require('../../models/user');

const getAllMedia = async (req, res) => {
  try {
    // Get client ID from request - works for both token auth and API key auth
    const { clientId } = req.user;

    // Pagination and filters from query parameters
    const { 
      page = 1, 
      limit = 20,
      fileType, // Optional filter by media type (image, video, document, etc.)
      search // Optional search by file name or alt text
    } = req.query;

    // Find the client to ensure it exists and is active
    const client = await Client.findOne({
      where: { 
        uuid: clientId,
        status: 'active' 
      },
      attributes: ['id'] // Only return necessary fields
    });

    if (!client) {
      return res.status(403).json({ message: 'Invalid client' });
    }

    // Build query conditions
    const whereConditions = {
      client_id: client.id,
      ...(fileType && { file_type: { [Op.like]: `${fileType}%` } }),
      ...(search && {
        [Op.or]: [
          { file_name: { [Op.like]: `%${search}%` } },
          { alt_text: { [Op.like]: `%${search}%` } }
        ]
      })
    };

    // Count total media items
    const totalCount = await Media.count({
      where: whereConditions
    });

    // Fetch media with pagination and include uploader
    const mediaItems = await Media.findAll({
      where: whereConditions,
      include: [
        {
          model: User,
          as: 'uploader',
          attributes: ['uuid', 'username'],
          required: false // LEFT JOIN to allow empty uploads
        }
      ],
      order: [['created_at', 'DESC']],
      offset: (page - 1) * limit,
      limit: Number(limit),
      attributes: ['uuid', 'file_name', 'spaces_key', 'link', 'file_type', 'file_size', 'alt_text', 'created_at', 'updated_at'] // Limit fields to reduce load
    });

    // Format the response
    const formattedMedia = mediaItems.map(media => ({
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
    }));

    res.json({
      success: true,
      page: Number(page),
      limit: Number(limit),
      totalItems: totalCount,
      totalPages: Math.ceil(totalCount / limit),
      media: formattedMedia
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

module.exports = getAllMedia;
