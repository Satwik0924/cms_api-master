const { Op } = require('sequelize');
const sequelize = require('../../config/db.config');
const Post = require('../../models/post');
const User = require('../../models/user');
const Client = require('../../models/clients');
const Media = require('../../models/media');
const Category = require('../../models/category');
const Tag = require('../../models/tags');
const Video = require('../../models/video');
const PostVideo = require('../../models/postVideo');
const PostTag = require('../../models/postTag');

const getAllPosts = async (req, res) => {
  let transaction;
  
  try {
    // Start a read transaction for consistency
    transaction = await sequelize.transaction({ readOnly: true });
    
    // Get client ID and query parameters
    const clientId = req.user.clientId;
    const { 
      page = 1, 
      limit = 10,
      status = 'published', 
      search 
    } = req.query;
    
    // Convert to numbers to avoid SQL injection and proper pagination
    const numericPage = parseInt(page, 10);
    const numericLimit = parseInt(limit, 10);
    
    // Validate client existence - use a lean query with just the id
    const client = await Client.findOne({
      where: { 
        uuid: clientId,
        status: 'active' 
      },
      attributes: ['id'], // Only select the ID field
      transaction
    });

    if (!client) {
      await transaction.rollback();
      return res.status(403).json({ 
        message: 'Invalid client' 
      });
    }

    // Build the WHERE clause
    const whereCondition = {
      client_id: client.id,
      ...(status !== 'all' && { status }),
      ...(search && {
        [Op.or]: [
          { title: { [Op.like]: `%${search}%` } },
          { content: { [Op.like]: `%${search}%` } }
        ]
      })
    };

    // Get total count
    const count = await Post.count({
      where: whereCondition,
      transaction
    });

    // Only fetch required columns from posts
    const posts = await Post.findAll({
      attributes: [
        'id', 'uuid', 'title', 'slug', 'excerpt', 'status', 
        'published_at', 'featured_image_id'
      ],
      where: whereCondition,
      include: [
        { 
          model: User, 
          as: 'author', 
          attributes: ['uuid', 'username'],
          required: false // LEFT JOIN
        },
        {
          model: Category,
          as: 'Categories',
          attributes: ['uuid', 'name', 'slug'],
          through: { attributes: [] }
        },
        {
          model: Tag,
          as: 'Tags',
          attributes: ['uuid', 'name', 'slug'],
          through: { attributes: [] }
        },
        {
          model: Video,
          as: 'Videos',
          attributes: ['youtube_id'],
          through: { attributes: [] },
          required: false
        }
      ],
      offset: (numericPage - 1) * numericLimit,
      limit: numericLimit,
      order: [['published_at', 'DESC']],
      transaction
    });
    
    // Batch fetch featured images
    const featuredImageIds = posts
      .filter(post => post.featured_image_id)
      .map(post => post.featured_image_id);
    
    let featuredImages = {};
    if (featuredImageIds.length > 0) {
      const mediaItems = await Media.findAll({
        attributes: ['id', 'uuid', 'file_name', 'spaces_key', 'link', 'alt_text'],
        where: {
          id: featuredImageIds
        },
        transaction
      });
      
      featuredImages = mediaItems.reduce((acc, media) => {
        acc[media.id] = {
          id: media.uuid,
          fileName: media.file_name,
          spacesKey: media.spaces_key,
          link: media.link,
          altText: media.alt_text
        };
        return acc;
      }, {});
    }

    // Format the response
    const formattedPosts = posts.map(post => ({
      id: post.uuid,
      title: post.title,
      slug: post.slug,
      status: post.status,
      excerpt: post.excerpt,
      publishedAt: post.published_at,
      featuredImage: post.featured_image_id && featuredImages[post.featured_image_id] ? {
        id: featuredImages[post.featured_image_id].id,
        spacesKey: featuredImages[post.featured_image_id].spacesKey,
        link: featuredImages[post.featured_image_id].link,
        altText: featuredImages[post.featured_image_id].altText
      } : null,
      videoId: post.Videos && post.Videos.length > 0 ? post.Videos[0].youtube_id : null,
      categories: post.Categories.map(category => ({
        id: category.uuid,
        name: category.name,
        slug: category.slug
      })),
      tags: post.Tags.map(tag => ({
        id: tag.uuid,
        name: tag.name,
        slug: tag.slug
      }))
    }));

    // Commit transaction
    await transaction.commit();

    // Set cache control headers for better performance
    res.set('Cache-Control', 'public, max-age=60'); // Cache for 60 seconds
    
    res.json({
      totalPosts: count,
      totalPages: Math.ceil(count / numericLimit),
      page: numericPage,
      limit: numericLimit,
      posts: formattedPosts
    });
  } catch (error) {
    console.error('Error retrieving posts:', error);
    
    // Rollback transaction on error
    if (transaction && !transaction.finished) {
      await transaction.rollback();
    }
    
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving posts',
      error: error.message 
    });
  }
};

module.exports = getAllPosts;