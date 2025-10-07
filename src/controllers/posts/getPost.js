const { Op } = require('sequelize');
const sequelize = require('../../config/db.config');
const Post = require('../../models/post');
const User = require('../../models/user');
const Client = require('../../models/clients');
const Media = require('../../models/media');
const SEO = require('../../models/seo');
const Category = require('../../models/category');
const Tag = require('../../models/tags');
const Video = require('../../models/video');
const PostVideo = require('../../models/postVideo');
const PostCategory = require('../../models/postCategory');
const PostTag = require('../../models/postTag');

const getPostBySlug = async (req, res) => {
  let transaction;
  
  try {
    // Start a read transaction for consistency
    transaction = await sequelize.transaction({ readOnly: true });
    
    // Get client ID from request
    const clientId = req.user.clientId;
    const { slug } = req.params;

    if (!slug) {
      await transaction.rollback();
      return res.status(400).json({ 
        message: 'Slug is required' 
      });
    }

    // Find the client with only necessary attributes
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

    // Find the post by slug with all necessary relations
    // but only select needed fields
    const post = await Post.findOne({
      attributes: [
        'id', 'uuid', 'title', 'slug', 'excerpt', 'content', 
        'published_at', 'created_at', 'featured_image_id'
      ],
      where: {
        client_id: client.id,
        slug: slug,
        status: 'published' // Only return published posts
      },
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
      transaction
    });

    if (!post) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Post not found' 
      });
    }

    // Get featured image and SEO data in parallel for better performance
    const [media, seoData] = await Promise.all([
      // Get featured image if it exists
      post.featured_image_id ? Media.findOne({
        attributes: ['uuid', 'file_name', 'spaces_key', 'link', 'alt_text'],
        where: { id: post.featured_image_id },
        transaction
      }) : Promise.resolve(null),
      
      // Get SEO metadata
      SEO.findOne({
        attributes: ['meta_title', 'meta_description', 'canonical_url','focus_keyword' ],
        where: {
          entity_type: 'post',
          entity_id: post.id
        },
        transaction
      })
    ]);

    // Process featured image data
    const featuredImage = media ? {
      id: media.uuid,
      fileName: media.file_name,
      spacesKey: media.spaces_key,
      link: media.link,
      altText: media.alt_text
    } : null;

    // Commit the transaction
    await transaction.commit();
    
    // Set cache control headers
    // Use a longer cache time for individual posts as they change less frequently
    res.set('Cache-Control', 'public, max-age=300'); // Cache for 5 minutes
    
    // Format the response
    const postData = {
      id: post.uuid,
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt,
      content: post.content,
      featuredImage,
      videoId: post.Videos && post.Videos.length > 0 ? post.Videos[0].youtube_id : null,
      author: post.author ? {
        id: post.author.uuid,
        username: post.author.username
      } : null,
      categories: post.Categories.map(category => ({
        id: category.uuid,
        name: category.name,
        slug: category.slug
      })),
      tags: post.Tags.map(tag => ({
        id: tag.uuid,
        name: tag.name,
        slug: tag.slug
      })),
      categoryIds: post.Categories.map(category => category.uuid),
      tagIds: post.Tags.map(tag => tag.uuid),
      publishedAt: post.published_at,
      createdAt: post.created_at,
      metaTitle: seoData?.meta_title || post.title,
      metaDescription: seoData?.meta_description || post.excerpt,
      canonicalUrl: seoData?.canonical_url || null,
      focusKeyword: seoData?.focus_keyword || null
    };

    res.json(postData);
  } catch (error) {
    console.error('Error retrieving post by slug:', error);
    
    // Rollback transaction on error
    if (transaction && !transaction.finished) {
      await transaction.rollback();
    }
    
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving post',
      error: error.message 
    });
  }
};

module.exports = getPostBySlug;