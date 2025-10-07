// src/controllers/media/uploadMedia.js
const sequelize = require('../../config/db.config');
const Media = require('../../models/media');
const Client = require('../../models/clients');
const User = require('../../models/user');
const generateCustomUUID = require('../../utils/customUUIDGenerator');
const CDNUploadService = require('../../utils/cdnUploadService'); // Add CDN service

const uploadMedia = async (req, res) => {
  try {
    // Get client ID from request
    const clientId = req.user.clientId;
    const userId = req.user.userId;

    // Validate input
    const {
      fileName,
      fileType,
      fileSize,
      altText
    } = req.body;

    // Basic validation
    if (!fileName || !fileType) {
      return res.status(400).json({
        message: 'File name and file type are required'
      });
    }

    // Find the client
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

    // Find the user if userId is provided
    let uploaderId = null;
    if (userId) {
      const user = await User.findOne({
        where: {
          uuid: userId,
          client_id: client.id,
          status: 'active'
        }
      });

      if (user) {
        uploaderId = user.id;
      }
    }

    // Use the CDN upload service to upload the file
    // The actual file should be in req.file (from multer)
    const uploadResult = await CDNUploadService.uploadFile(req.file, 'hyderabad-growth');

    // Create the media record
    // Create the media record
    const media = await Media.create({
      uuid: generateCustomUUID(),
      client_id: client.id,
      file_name: fileName,
      spaces_key: uploadResult.cdnKey, // Use the CDN key from upload
      link: uploadResult.cdnUrl,       // Store the CDN URL in the new link column
      file_type: fileType,
      file_size: fileSize || req.file.size,
      alt_text: altText || fileName,
      uploaded_by: uploaderId
    });

    // Return success response with CDN URL
    // Return success response with CDN URL
    res.status(201).json({
      success: true,
      message: 'Media uploaded successfully',
      media: {
        id: media.uuid,
        fileName: media.file_name,
        spacesKey: media.spaces_key,
        link: media.link,               // Include the link in the response
        cdnUrl: uploadResult.cdnUrl,    // Keep this for backwards compatibility
        fileType: media.file_type,
        fileSize: media.file_size,
        altText: media.alt_text,
        createdAt: media.created_at
      }
    });
  } catch (error) {
    console.error('Error uploading media:', error);
    res.status(500).json({
      success: false,
      message: 'Error uploading media',
      error: error.message
    });
  }
};

module.exports = uploadMedia;