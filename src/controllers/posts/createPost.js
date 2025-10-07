// src/controllers/posts/createPost.js - COMPLETE ENHANCED VERSION
const { Op } = require('sequelize');
const sequelize = require('../../config/db.config');
const Post = require('../../models/post');
const User = require('../../models/user');
const Client = require('../../models/clients');
const Media = require('../../models/media');
const Category = require('../../models/category');
const Tag = require('../../models/tags');
const Video = require('../../models/video');
const PostCategory = require('../../models/postCategory');
const PostTag = require('../../models/postTag');
const PostVideo = require('../../models/postVideo');
const SEO = require('../../models/seo');
const generateCustomUUID = require('../../utils/customUUIDGenerator');

/**
 * Enhanced Upload/Create a new blog post with smart auto-creation
 * 
 * SUPPORTS ALL FORMATS:
 * 
 * CATEGORIES:
 * - UUID arrays: ["uuid1", "uuid2"]
 * - Object arrays: [{"name": "Tech", "slug": "tech"}]
 * - String arrays: ["Technology", "Business"]
 * - Comma-separated: "Technology,Business,AI"
 * 
 * TAGS:
 * - UUID arrays: ["uuid1", "uuid2"]
 * - Object arrays: [{"name": "AI", "slug": "ai"}]
 * - String arrays: ["AI", "Machine Learning"]
 * - Comma-separated: "AI,Machine Learning,Tech"
 * 
 * MEDIA:
 * - Legacy UUID: featuredMediaId: "uuid"
 * - Smart URL: featuredImage: {"link": "url", "fileName": "optional", "altText": "optional"}
 * - Minimal URL: featuredImage: {"link": "url"}
 */
const createPost = async (req, res) => {
  let transaction;
  
  try {
    transaction = await sequelize.transaction();

    const clientId = req.user.clientId;
    const userId = req.user.userId;

    const { 
      postTitle, 
      postContent, 
      postExcerpt,
      customSlug, 
      postStatus = 'draft',
      categories = [],
      tags = [],
      videoId,
      featuredMediaId,  // Legacy format
      featuredImage,    // New smart format
      allowIndexing = true,
      scheduledPublishDate,
      seoMetadata = {}
    } = req.body;

    // Enhanced validation for required fields
    const validationErrors = [];
    
    if (!postTitle) validationErrors.push('Post title is required');
    if (!postContent) validationErrors.push('Post content is required');
    if (!postExcerpt) validationErrors.push('Post excerpt is required');
    
    // Check for featured media (either old or new format)
    if (!featuredMediaId && !featuredImage) {
      validationErrors.push('Featured media is required (either featuredMediaId or featuredImage)');
    }
    
    // Validate SEO metadata
    if (!seoMetadata.title) validationErrors.push('Meta title is required');
    if (!seoMetadata.description) validationErrors.push('Meta description is required');
    if (!seoMetadata.canonicalUrl) validationErrors.push('Canonical URL is required');

    // Focus keyword is optional but validate if provided
    if (seoMetadata.focusKeyword && seoMetadata.focusKeyword.trim().split(/\s+/).length > 4) {
      validationErrors.push('Focus keyword should be 1-4 words maximum');
    }

    if (validationErrors.length > 0) {
      await transaction.rollback();
      return res.status(400).json({ 
        success: false,
        message: 'Validation errors found',
        errors: validationErrors
      });
    }

    // Find the client
    const client = await Client.findOne({
      where: { 
        uuid: clientId,
        status: 'active' 
      },
      transaction
    });

    if (!client) {
      await transaction.rollback();
      return res.status(403).json({ 
        success: false,
        message: 'Invalid client' 
      });
    }

    // Find the author if userId is provided
    let authorId = null;
    if (userId) {
      const author = await User.findOne({
        where: { 
          uuid: userId,
          client_id: client.id,
          status: 'active'
        },
        transaction
      });

      if (!author) {
        await transaction.rollback();
        return res.status(403).json({ 
          success: false,
          message: 'Invalid author' 
        });
      }
      
      authorId = author.id;
    }

    // Generate slug if not provided
    let slug = customSlug;
    if (!slug) {
      slug = postTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }

    // Check if slug already exists for this client
    const existingPost = await Post.findOne({
      where: {
        client_id: client.id,
        slug
      },
      transaction
    });

    if (existingPost) {
      const timestamp = new Date().getTime().toString().slice(-6);
      slug = `${slug}-${timestamp}`;
    }

    // ENHANCED: Handle featured image (both old and new format)
    let featuredImageDbId = null;
    
    if (featuredMediaId) {
      // OLD FORMAT: Use existing media UUID
      const media = await Media.findOne({
        where: {
          uuid: featuredMediaId,
          client_id: client.id
        },
        transaction
      });

      if (!media) {
        await transaction.rollback();
        return res.status(400).json({ 
          success: false,
          message: 'Invalid featured media ID' 
        });
      }
      featuredImageDbId = media.id;
      
    } else if (featuredImage) {
      // NEW FORMAT: Create media from external link
      try {
        const mediaData = await createMediaFromUrl(featuredImage, client.id, authorId, transaction);
        featuredImageDbId = mediaData.id;
        console.log(`✓ Processed media from URL: ${featuredImage.link}`);
      } catch (error) {
        await transaction.rollback();
        return res.status(400).json({ 
          success: false,
          message: 'Failed to process featured image',
          error: error.message
        });
      }
    }

    // Prepare published date
    let publishDate = null;
    if (postStatus === 'published') {
      publishDate = scheduledPublishDate ? new Date(scheduledPublishDate) : new Date();
    }

    // Create the post
    const post = await Post.create({
      uuid: generateCustomUUID(),
      client_id: client.id,
      title: postTitle,
      slug,
      content: postContent,
      excerpt: postExcerpt,
      status: postStatus,
      is_indexable: allowIndexing,
      author_id: authorId,
      featured_image_id: featuredImageDbId,
      published_at: publishDate
    }, { transaction });

    // ENHANCED: Process categories (supports all formats)
    if (categories && (Array.isArray(categories) ? categories.length > 0 : categories.trim().length > 0)) {
      const categoryIds = await processCategoriesSmartly(categories, client.id, transaction);
      
      if (categoryIds.length > 0) {
        const categoryAssociations = categoryIds.map(categoryId => ({
          post_id: post.id,
          category_id: categoryId
        }));
        await PostCategory.bulkCreate(categoryAssociations, { transaction });
        console.log(`✓ Associated ${categoryIds.length} categories`);
      }
    }

    // ENHANCED: Process tags (supports all formats)
    if (tags && (Array.isArray(tags) ? tags.length > 0 : tags.trim().length > 0)) {
      const tagIds = await processTagsSmartly(tags, client.id, transaction);
      
      if (tagIds.length > 0) {
        const tagAssociations = tagIds.map(tagId => ({
          post_id: post.id,
          tag_id: tagId
        }));
        await PostTag.bulkCreate(tagAssociations, { transaction });
        console.log(`✓ Associated ${tagIds.length} tags`);
      }
    }

    // Process YouTube video if provided
    if (videoId) {
      let video = await Video.findOne({
        where: {
          youtube_id: videoId,
          client_id: client.id
        },
        transaction
      });

      if (!video) {
        video = await Video.create({
          uuid: generateCustomUUID(),
          client_id: client.id,
          youtube_id: videoId,
          title: postTitle,
          description: postExcerpt
        }, { transaction });
      }

      await PostVideo.create({
        post_id: post.id,
        video_id: video.id,
        display_order: 0
      }, { transaction });
    }

    // Process SEO metadata
    await SEO.create({
      uuid: generateCustomUUID(),
      client_id: client.id,
      entity_type: 'post',
      entity_id: post.id,
      meta_title: seoMetadata.title,
      meta_description: seoMetadata.description,
      canonical_url: seoMetadata.canonicalUrl,
      og_title: seoMetadata.ogTitle || seoMetadata.title,
      og_description: seoMetadata.ogDescription || seoMetadata.description,
      og_image_id: seoMetadata.ogImageId,
      twitter_title: seoMetadata.twitterTitle || seoMetadata.title,
      twitter_description: seoMetadata.twitterDescription || seoMetadata.description,
      twitter_image_id: seoMetadata.twitterImageId,
      focus_keyword: seoMetadata.focusKeyword || null // Optional field
    }, { transaction });

    // Commit the transaction
    await transaction.commit();
    transaction = null;

    // Get response data
    const responseData = await getPostResponseData(post.id);

    res.status(201).json({
      success: true,
      message: 'Blog post uploaded successfully',
      post: responseData
    });

  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        console.error('Error rolling back transaction:', rollbackError);
      }
    }
    
    console.error('Error uploading blog post:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error uploading blog post',
      error: error.message 
    });
  }
};

/**
 * SMART CATEGORY PROCESSING
 * Handles multiple formats:
 * 1. UUID arrays: ["uuid1", "uuid2"]
 * 2. Object arrays: [{"name": "Tech", "slug": "tech"}]
 * 3. Comma-separated string: "tech,business,ai"
 * 4. Simple string array: ["tech", "business", "ai"]
 * Creates categories if they don't exist
 */
async function processCategoriesSmartly(categories, clientId, transaction) {
  const categoryIds = [];
  let categoryList = [];

  // Handle different input formats
  if (typeof categories === 'string') {
    // FORMAT 3: Comma-separated string "tech,business,ai"
    categoryList = categories.split(',').map(cat => cat.trim()).filter(cat => cat.length > 0);
  } else if (Array.isArray(categories)) {
    categoryList = categories;
  } else {
    return categoryIds; // Invalid format
  }
  
  for (const category of categoryList) {
    if (typeof category === 'string') {
      // Check if it's a UUID format (contains hyphens and is 36 chars)
      const isUUID = category.length === 36 && category.includes('-');
      
      if (isUUID) {
        // OLD FORMAT: UUID string
        const existingCategory = await Category.findOne({
          where: { uuid: category, client_id: clientId },
          transaction
        });
        
        if (existingCategory) {
          categoryIds.push(existingCategory.id);
          console.log(`✓ Found existing category UUID: ${category}`);
        } else {
          console.warn(`Category UUID ${category} not found, skipping`);
        }
      } else {
        // NEW FORMAT: Simple category name string
        const categorySlug = category
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
        
        // Check if category exists by slug
        let existingCategory = await Category.findOne({
          where: { client_id: clientId, slug: categorySlug },
          transaction
        });
        
        if (!existingCategory) {
          // Create new category
          existingCategory = await Category.create({
            uuid: generateCustomUUID(),
            client_id: clientId,
            name: category,
            slug: categorySlug,
            description: ''
          }, { transaction });
          
          console.log(`✓ Created new category: ${category} (slug: ${categorySlug})`);
        } else {
          console.log(`✓ Found existing category: ${category}`);
        }
        
        categoryIds.push(existingCategory.id);
      }
      
    } else if (typeof category === 'object' && category.name) {
      // OBJECT FORMAT: {name: "Tech", slug: "tech"}
      const categorySlug = category.slug || category.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      
      // Check if category exists by slug
      let existingCategory = await Category.findOne({
        where: { client_id: clientId, slug: categorySlug },
        transaction
      });
      
      if (!existingCategory) {
        // Create new category
        existingCategory = await Category.create({
          uuid: generateCustomUUID(),
          client_id: clientId,
          name: category.name,
          slug: categorySlug,
          description: category.description || ''
        }, { transaction });
        
        console.log(`✓ Created new category: ${category.name} (slug: ${categorySlug})`);
      } else {
        console.log(`✓ Found existing category: ${category.name}`);
      }
      
      categoryIds.push(existingCategory.id);
    }
  }
  
  return categoryIds;
}

/**
 * SMART TAG PROCESSING
 * Handles multiple formats:
 * 1. UUID arrays: ["uuid1", "uuid2"]
 * 2. Object arrays: [{"name": "AI", "slug": "ai"}]
 * 3. Comma-separated string: "ai,machine-learning,tech"
 * 4. Simple string array: ["ai", "machine learning", "tech"]
 * Creates tags if they don't exist
 */
async function processTagsSmartly(tags, clientId, transaction) {
  const tagIds = [];
  let tagList = [];

  // Handle different input formats
  if (typeof tags === 'string') {
    // FORMAT 3: Comma-separated string "ai,machine-learning,tech"
    tagList = tags.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0);
  } else if (Array.isArray(tags)) {
    tagList = tags;
  } else {
    return tagIds; // Invalid format
  }
  
  for (const tag of tagList) {
    if (typeof tag === 'string') {
      // Check if it's a UUID format (contains hyphens and is 36 chars)
      const isUUID = tag.length === 36 && tag.includes('-');
      
      if (isUUID) {
        // OLD FORMAT: UUID string
        const existingTag = await Tag.findOne({
          where: { uuid: tag, client_id: clientId },
          transaction
        });
        
        if (existingTag) {
          tagIds.push(existingTag.id);
          console.log(`✓ Found existing tag UUID: ${tag}`);
        } else {
          console.warn(`Tag UUID ${tag} not found, skipping`);
        }
      } else {
        // NEW FORMAT: Simple tag name string
        const tagSlug = tag
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
        
        // Check if tag exists by slug
        let existingTag = await Tag.findOne({
          where: { client_id: clientId, slug: tagSlug },
          transaction
        });
        
        if (!existingTag) {
          // Create new tag
          existingTag = await Tag.create({
            uuid: generateCustomUUID(),
            client_id: clientId,
            name: tag,
            slug: tagSlug
          }, { transaction });
          
          console.log(`✓ Created new tag: ${tag} (slug: ${tagSlug})`);
        } else {
          console.log(`✓ Found existing tag: ${tag}`);
        }
        
        tagIds.push(existingTag.id);
      }
      
    } else if (typeof tag === 'object' && tag.name) {
      // OBJECT FORMAT: {name: "AI", slug: "ai"}
      const tagSlug = tag.slug || tag.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      
      // Check if tag exists by slug
      let existingTag = await Tag.findOne({
        where: { client_id: clientId, slug: tagSlug },
        transaction
      });
      
      if (!existingTag) {
        // Create new tag
        existingTag = await Tag.create({
          uuid: generateCustomUUID(),
          client_id: clientId,
          name: tag.name,
          slug: tagSlug
        }, { transaction });
        
        console.log(`✓ Created new tag: ${tag.name} (slug: ${tagSlug})`);
      } else {
        console.log(`✓ Found existing tag: ${tag.name}`);
      }
      
      tagIds.push(existingTag.id);
    }
  }
  
  return tagIds;
}

/**
 * ENHANCED CREATE MEDIA FROM EXTERNAL URL
 * Checks if URL already exists before creating new media record
 * Avoids duplicate media entries for the same URL
 */
async function createMediaFromUrl(featuredImage, clientId, authorId, transaction) {
  try {
    // Validate required fields
    if (!featuredImage.link) {
      throw new Error('Media link is required');
    }
    
    // ENHANCEMENT: Check if media with this URL already exists
    let existingMedia = await Media.findOne({
      where: { 
        client_id: clientId, 
        link: featuredImage.link 
      },
      transaction
    });
    
    if (existingMedia) {
      console.log(`✓ Found existing media for URL: ${featuredImage.link}`);
      return existingMedia; // Return existing media instead of creating new one
    }
    
    // Extract file info
    const fileName = featuredImage.fileName || getFileNameFromUrl(featuredImage.link);
    const fileType = getFileTypeFromUrl(featuredImage.link);
    const altText = featuredImage.altText || fileName;
    
    // Generate a unique spaces_key for external URLs to avoid NULL constraint
    const uniqueKey = `external/${generateCustomUUID()}-${fileName}`;
    
    // Create new media record since it doesn't exist
    const media = await Media.create({
      uuid: generateCustomUUID(),
      client_id: clientId,
      file_name: fileName,
      spaces_key: uniqueKey, // Use generated key instead of NULL
      link: featuredImage.link, // Store the external URL
      file_type: fileType,
      file_size: 0, // Use 0 instead of NULL for external URLs
      alt_text: altText,
      uploaded_by: authorId
    }, { transaction });
    
    console.log(`✓ Created new media from URL: ${featuredImage.link}`);
    return media;
    
  } catch (error) {
    throw new Error(`Failed to create media from URL: ${error.message}`);
  }
}

/**
 * Helper functions
 */
function getFileNameFromUrl(url) {
  try {
    const urlPath = new URL(url).pathname;
    return urlPath.split('/').pop() || 'external-image';
  } catch {
    return 'external-image';
  }
}

function getFileTypeFromUrl(url) {
  try {
    const extension = url.split('.').pop().toLowerCase();
    const imageTypes = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'];
    return imageTypes.includes(extension) ? `image/${extension}` : 'image/jpeg';
  } catch {
    return 'image/jpeg';
  }
}

/**
 * Get formatted post response data
 */
async function getPostResponseData(postId) {
  const post = await Post.findOne({
    where: { id: postId },
    include: [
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
        through: { attributes: [] }
      }
    ]
  });

  const media = await Media.findOne({
    where: { id: post.featured_image_id },
    attributes: ['uuid', 'file_name', 'spaces_key', 'link', 'alt_text']
  });

  const seoData = await SEO.findOne({
    where: { entity_type: 'post', entity_id: post.id },
    attributes: ['meta_title', 'meta_description', 'canonical_url', 'focus_keyword']
  });

  return {
    id: post.uuid,
    title: post.title,
    slug: post.slug,
    content: post.content,
    excerpt: post.excerpt,
    status: post.status,
    publishedAt: post.published_at,
    createdAt: post.created_at,
    updatedAt: post.updated_at,
    featuredImage: media ? {
      id: media.uuid,
      fileName: media.file_name,
      spacesKey: media.spaces_key,
      link: media.link,
      altText: media.alt_text
    } : null,
    videoId: post.Videos && post.Videos.length > 0 ? post.Videos[0].youtube_id : null,
    categories: post.Categories.map(cat => ({
      id: cat.uuid,
      name: cat.name,
      slug: cat.slug
    })),
    tags: post.Tags.map(tag => ({
      id: tag.uuid,
      name: tag.name,
      slug: tag.slug
    })),
    seo: {
      metaTitle: seoData?.meta_title || post.title,
      metaDescription: seoData?.meta_description || post.excerpt,
      canonicalUrl: seoData?.canonical_url,
      focusKeyword: seoData?.focus_keyword
    }
  };
}

module.exports = createPost;