const { Op } = require('sequelize');
const sequelize = require('../../config/db.config');
const Post = require('../../models/post');
const User = require('../../models/user');
const Client = require('../../models/clients');
const Media = require('../../models/media');
const Category = require('../../models/category');
const PostCategory = require('../../models/postCategory');
const Tag = require('../../models/tags');
const Video = require('../../models/video');
const PostVideo = require('../../models/postVideo');

const getPostsByCategory = async (req, res) => {
  let transaction;

  try {
    // Start a read transaction for consistency
    transaction = await sequelize.transaction({ readOnly: true });
    
    // Get client ID from request
    const clientId = req.user.clientId;

    // Get the category slug from request params
    const { categorySlug } = req.params;

    // Pagination and filters from query parameters with proper parsing
    const page = parseInt(req.query.page || 1, 10);
    const limit = parseInt(req.query.limit || 10, 10);
    const status = req.query.status || 'published';

    if (!categorySlug) {
      await transaction.rollback();
      return res.status(400).json({ 
        message: 'Category slug is required' 
      });
    }

    // Find the client with minimal attributes
    const client = await Client.findOne({
      where: { 
        uuid: clientId,
        status: 'active' 
      },
      attributes: ['id'],
      transaction
    });

    if (!client) {
      await transaction.rollback();
      return res.status(403).json({ 
        message: 'Invalid client' 
      });
    }

    // Find the category with minimal attributes
    const category = await Category.findOne({
      where: {
        client_id: client.id,
        slug: categorySlug
      },
      attributes: ['id', 'uuid', 'name', 'slug', 'description'],
      transaction
    });

    if (!category) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Category not found' 
      });
    }

    // Find all post IDs from the post_categories table for this category
    const postCategories = await PostCategory.findAll({
      where: {
        category_id: category.id
      },
      attributes: ['post_id'],
      transaction
    });

    // Extract just the post_id values
    const postIdValues = postCategories.map(item => item.post_id);

    // If no posts found for this category
    if (postIdValues.length === 0) {
      await transaction.commit();
      return res.json({
        total: 0,
        page,
        limit,
        categoryName: category.name,
        categorySlug: category.slug,
        categoryId: category.uuid,
        categoryDescription: category.description,
        posts: []
      });
    }

    // Create the status filter condition
    const statusCondition = status === 'all' 
      ? {} 
      : { status };

    // Base where condition for both count and fetch
    const whereCondition = {
      id: postIdValues,
      client_id: client.id,
      ...statusCondition
    };
    
    // Get total count
    const count = await Post.count({
      where: whereCondition,
      transaction
    });

    // Fetch posts with needed attributes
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
          required: false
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
      offset: (page - 1) * limit,
      limit,
      order: [['published_at', 'DESC']],
      transaction
    });
    
    // Get all featured image IDs from the posts
    const featuredImageIds = posts
      .filter(post => post.featured_image_id)
      .map(post => post.featured_image_id);
    
    // Fetch featured images if there are any
    let featuredImages = {};
    if (featuredImageIds.length > 0) {
      const mediaItems = await Media.findAll({
        attributes: ['id', 'uuid', 'file_name', 'spaces_key', 'link', 'alt_text'],
        where: {
          id: featuredImageIds
        },
        transaction
      });
      
      // Create a map of ID to image data for easy lookup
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

    await transaction.commit();

    // Set cache headers for better performance
    res.set('Cache-Control', 'public, max-age=60');
    
    // Return formatted response
    res.json({
      page,
      limit,
      totalCount: count,
      totalPages: Math.ceil(count / limit),
      categoryName: category.name,
      categorySlug: category.slug,
      categoryId: category.uuid,
      categoryDescription: category.description,
      posts: posts.map(post => ({
        id: post.uuid,
        title: post.title,
        slug: post.slug,
        status: post.status,
        publishedAt: post.published_at,
        excerpt: post.excerpt,
        featuredImage: post.featured_image_id && featuredImages[post.featured_image_id] ? {
          id: featuredImages[post.featured_image_id].id,
          spacesKey: featuredImages[post.featured_image_id].spacesKey,
          link: featuredImages[post.featured_image_id].link,
          altText: featuredImages[post.featured_image_id].altText
        } : null,
        videoId: post.Videos && post.Videos.length > 0 ? post.Videos[0].youtube_id : null,
        categories: post.Categories ? post.Categories.map(category => ({
          id: category.uuid,
          name: category.name,
          slug: category.slug
        })) : [],
        tags: post.Tags ? post.Tags.map(tag => ({
          id: tag.uuid,
          name: tag.name,
          slug: tag.slug
        })) : []
      }))
    });
  } catch (error) {
    console.error('Error retrieving posts by category:', error);
    
    // Rollback transaction on error
    if (transaction && !transaction.finished) {
      await transaction.rollback();
    }
    
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving posts by category',
      error: error.message 
    });
  }
};

module.exports = getPostsByCategory;