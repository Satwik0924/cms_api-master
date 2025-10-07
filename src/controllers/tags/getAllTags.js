// src/controllers/tags/getAllTags.js
const sequelize = require('../../config/db.config');
const Tag = require('../../models/tags');
const Client = require('../../models/clients');
const Post = require('../../models/post');
const PostTag = require('../../models/postTag');

const getAllTags = async (req, res) => {
  try {
    // Get client ID from request - works for both token auth and API key auth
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

    // Parse pagination parameters
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;

    // Get total count for pagination
    const totalCount = await Tag.count({
      where: {
        client_id: client.id
      }
    });

    // Get paginated tags for this client
    const tags = await Tag.findAll({
      where: {
        client_id: client.id
      },
      order: [['name', 'ASC']],
      limit,
      offset
    });

    // Get post counts for each tag
    const tagIds = tags.map(tag => tag.id);
    
    // Use raw query for performance in counting posts per tag
    const postCountsPerTag = await PostTag.findAll({
      attributes: ['tag_id', [sequelize.fn('COUNT', sequelize.col('post_id')), 'postCount']],
      where: {
        tag_id: tagIds
      },
      include: [{
        model: Post,
        required: true,
        attributes: []
      }],
      group: ['tag_id']
    });
    
    // Create a map of tag ID to post count
    const postCountMap = postCountsPerTag.reduce((map, item) => {
      map[item.tag_id] = parseInt(item.get('postCount'));
      return map;
    }, {});

    // Format the response
    const formattedTags = tags.map(tag => ({
      id: tag.uuid,
      name: tag.name,
      slug: tag.slug,
      postCount: postCountMap[tag.id] || 0
    }));

    // Calculate pagination metadata
    const totalPages = Math.ceil(totalCount / limit);
    const hasNextPage = page < totalPages;
    const hasPrevPage = page > 1;

    res.json({
      success: true,
      tags: formattedTags,
      pagination: {
        total: totalCount,
        totalPages,
        currentPage: page,
        limit,
        hasNextPage,
        hasPrevPage
      }
    });
  } catch (error) {
    console.error('Error retrieving tags:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving tags',
      error: error.message 
    });
  }
};

module.exports = getAllTags;