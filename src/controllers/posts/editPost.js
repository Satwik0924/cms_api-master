// src/controllers/posts/editPost.js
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

const editPost = async (req, res) => {
  let transaction;
  
  try {
    transaction = await sequelize.transaction();

    const clientId = req.user.clientId;
    const userId = req.user.userId;
    const { postId } = req.params;

    if (!postId) {
      return res.status(400).json({ 
        message: 'Post ID is required' 
      });
    }

    // Find client and post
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
        message: 'Invalid client' 
      });
    }

    const post = await Post.findOne({
      where: {
        uuid: postId,
        client_id: client.id
      },
      transaction
    });

    if (!post) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Post not found' 
      });
    }

    // Get existing SEO data
    const existingSeo = await SEO.findOne({
      where: {
        entity_type: 'post',
        entity_id: post.id
      },
      transaction
    });

    // Extract fields from request
    const { 
      title, 
      content, 
      excerpt,
      customSlug, 
      status,
      categories,
      tags,
      videoId,
      featuredImage,
      allowIndexing,
      scheduledPublishDate,
      metaTitle,
      metaDescription,
      canonicalUrl,
      ogTitle,
      ogDescription,
      ogImageId,
      twitterTitle,
      twitterDescription,
      twitterImageId,
      focusKeyword,
      seoMetadata
    } = req.body;

    // Build update object - FIXED: Check for null and empty string properly
    const updateObj = {};
    
    if (title !== undefined && title !== null) {
      updateObj.title = title;
    }
    
    // FIX: Handle content properly - allow empty string if intentional
    if (content !== undefined && content !== null) {
      updateObj.content = content;
    }
    
    if (excerpt !== undefined && excerpt !== null) {
      updateObj.excerpt = excerpt;
    }
    
    if (status !== undefined && status !== null) {
      updateObj.status = status;
    }
    
    if (allowIndexing !== undefined && allowIndexing !== null) {
      updateObj.is_indexable = allowIndexing;
    }

    // Handle slug
    if (customSlug && customSlug !== post.slug) {
      let slug = customSlug;
      
      const existingPost = await Post.findOne({
        where: {
          client_id: client.id,
          slug: slug,
          uuid: { [Op.ne]: postId }
        },
        transaction
      });

      if (existingPost) {
        const timestamp = new Date().getTime().toString().slice(-6);
        slug = `${slug}-${timestamp}`;
      }
      
      updateObj.slug = slug;
    }

    // Handle featured image
    if (featuredImage) {
      const featuredMediaId = typeof featuredImage === 'object' ? featuredImage.id : featuredImage;
      
      if (featuredMediaId) {
        const media = await Media.findOne({
          where: {
            uuid: featuredMediaId,
            client_id: client.id
          },
          transaction
        });

        if (media) {
          updateObj.featured_image_id = media.id;
        }
      }
    }

    // Handle author
    if (userId) {
      const author = await User.findOne({
        where: { 
          uuid: userId,
          client_id: client.id,
          status: 'active'
        },
        transaction
      });

      if (author) {
        updateObj.author_id = author.id;
      }
    }

    // Handle publish date
    if (status === 'published' && !post.published_at) {
      updateObj.published_at = scheduledPublishDate ? new Date(scheduledPublishDate) : new Date();
    } else if (status === 'published' && scheduledPublishDate) {
      updateObj.published_at = new Date(scheduledPublishDate);
    } else if (status && status !== 'published') {
      updateObj.published_at = null;
    }

    // PERFORM UPDATE - This is the key fix
    if (Object.keys(updateObj).length > 0) {
      await post.update(updateObj, { transaction });
      // Force reload to ensure we have fresh data
      await post.reload({ transaction });
    }

    // Handle categories
    if (categories !== undefined) {
      await PostCategory.destroy({
        where: { post_id: post.id },
        transaction
      });

      if (categories && categories.length > 0) {
        let categoryUuids = [];
        
        if (typeof categories[0] === 'object' && categories[0].slug) {
          const categoryEntities = await Category.findAll({
            where: {
              slug: { [Op.in]: categories.map(cat => cat.slug) },
              client_id: client.id
            },
            attributes: ['id', 'uuid'],
            transaction
          });
          categoryUuids = categoryEntities.map(cat => cat.uuid);
        } else {
          categoryUuids = categories;
        }

        const categoryEntities = await Category.findAll({
          where: {
            uuid: { [Op.in]: categoryUuids },
            client_id: client.id
          },
          transaction
        });

        if (categoryEntities.length > 0) {
          const categoryAssociations = categoryEntities.map(category => ({
            post_id: post.id,
            category_id: category.id
          }));
          await PostCategory.bulkCreate(categoryAssociations, { transaction });
        }
      }
    }

    // Handle tags
    if (tags !== undefined) {
      await PostTag.destroy({
        where: { post_id: post.id },
        transaction
      });

      if (tags && tags.length > 0) {
        let tagUuids = [];
        
        if (typeof tags[0] === 'object' && tags[0].slug) {
          const tagEntities = await Tag.findAll({
            where: {
              slug: { [Op.in]: tags.map(tag => tag.slug) },
              client_id: client.id
            },
            attributes: ['id', 'uuid'],
            transaction
          });
          tagUuids = tagEntities.map(tag => tag.uuid);
        } else {
          tagUuids = tags;
        }
        
        const tagEntities = await Tag.findAll({
          where: {
            uuid: { [Op.in]: tagUuids },
            client_id: client.id
          },
          transaction
        });

        if (tagEntities.length > 0) {
          const tagAssociations = tagEntities.map(tag => ({
            post_id: post.id,
            tag_id: tag.id
          }));
          await PostTag.bulkCreate(tagAssociations, { transaction });
        }
      }
    }

    // Handle video
    if (videoId !== undefined) {
      await PostVideo.destroy({
        where: { post_id: post.id },
        transaction
      });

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
            title: updateObj.title || post.title,
            description: updateObj.excerpt || post.excerpt
          }, { transaction });
        }

        await PostVideo.create({
          post_id: post.id,
          video_id: video.id,
          display_order: 0
        }, { transaction });
      }
    }

    // Handle SEO
    const resolvedSeoMetadata = {
      title: metaTitle || seoMetadata?.title || existingSeo?.meta_title || post.title,
      description: metaDescription || seoMetadata?.description || existingSeo?.meta_description || post.excerpt,
      canonicalUrl: canonicalUrl || seoMetadata?.canonicalUrl || existingSeo?.canonical_url,
      ogTitle: ogTitle || seoMetadata?.ogTitle || existingSeo?.og_title,
      ogDescription: ogDescription || seoMetadata?.ogDescription || existingSeo?.og_description,
      ogImageId: ogImageId || seoMetadata?.ogImageId || existingSeo?.og_image_id,
      twitterTitle: twitterTitle || seoMetadata?.twitterTitle || existingSeo?.twitter_title,
      twitterDescription: twitterDescription || seoMetadata?.twitterDescription || existingSeo?.twitter_description,
      twitterImageId: twitterImageId || seoMetadata?.twitterImageId || existingSeo?.twitter_image_id,
      focusKeyword: focusKeyword || seoMetadata?.focusKeyword || existingSeo?.focus_keyword
    };

    const seoFieldsProvided = metaTitle !== undefined || 
                             metaDescription !== undefined || 
                             canonicalUrl !== undefined ||
                             ogTitle !== undefined ||
                             ogDescription !== undefined ||
                             ogImageId !== undefined ||
                             twitterTitle !== undefined ||
                             twitterDescription !== undefined ||
                             twitterImageId !== undefined ||
                             focusKeyword !== undefined ||
                             seoMetadata !== undefined;
                             
    if (seoFieldsProvided) {
      if (existingSeo) {
        await existingSeo.update({
          meta_title: resolvedSeoMetadata.title,
          meta_description: resolvedSeoMetadata.description,
          canonical_url: resolvedSeoMetadata.canonicalUrl,
          og_title: resolvedSeoMetadata.ogTitle || resolvedSeoMetadata.title,
          og_description: resolvedSeoMetadata.ogDescription || resolvedSeoMetadata.description,
          og_image_id: resolvedSeoMetadata.ogImageId,
          twitter_title: resolvedSeoMetadata.twitterTitle || resolvedSeoMetadata.title,
          twitter_description: resolvedSeoMetadata.twitterDescription || resolvedSeoMetadata.description,
          twitter_image_id: resolvedSeoMetadata.twitterImageId,
          focus_keyword: resolvedSeoMetadata.focusKeyword ? 
          resolvedSeoMetadata.focusKeyword.toLowerCase().trim() : null
        }, { transaction });
      } else {
        await SEO.create({
          uuid: generateCustomUUID(),
          client_id: client.id,
          entity_type: 'post',
          entity_id: post.id,
          meta_title: resolvedSeoMetadata.title,
          meta_description: resolvedSeoMetadata.description,
          canonical_url: resolvedSeoMetadata.canonicalUrl,
          og_title: resolvedSeoMetadata.ogTitle || resolvedSeoMetadata.title,
          og_description: resolvedSeoMetadata.ogDescription || resolvedSeoMetadata.description,
          og_image_id: resolvedSeoMetadata.ogImageId,
          twitter_title: resolvedSeoMetadata.twitterTitle || resolvedSeoMetadata.title,
          twitter_description: resolvedSeoMetadata.twitterDescription || resolvedSeoMetadata.description,
          twitter_image_id: resolvedSeoMetadata.twitterImageId,
          focus_keyword: resolvedSeoMetadata.focusKeyword ? 
                        resolvedSeoMetadata.focusKeyword.toLowerCase().trim() : null
        }, { transaction });
      }
    }

    await transaction.commit();
    transaction = null;

    // Get updated data for response
    const updatedPost = await Post.findOne({
      where: { uuid: postId }
    });

    const postCategories = await PostCategory.findAll({
      where: { post_id: post.id },
      include: [{ model: Category, attributes: ['name', 'slug'] }]
    });

    const postTags = await PostTag.findAll({
      where: { post_id: post.id },
      include: [{ model: Tag, attributes: ['name', 'slug'] }]
    });

    const featuredImageData = await Media.findOne({
      where: { id: updatedPost.featured_image_id },
      attributes: ['uuid', 'file_name', 'spaces_key', 'alt_text','link']
    });

    const postVideo = await PostVideo.findOne({
      where: { post_id: post.id },
      include: [{ model: Video, attributes: ['youtube_id'] }]
    });

    const updatedSeo = await SEO.findOne({
      where: {
        entity_type: 'post',
        entity_id: post.id
      }
    });

    // Return response
    res.json({
      success: true,
      message: 'Blog post updated successfully',
      post: {
        id: updatedPost.uuid,
        title: updatedPost.title,
        slug: updatedPost.slug,
        content: updatedPost.content,
        excerpt: updatedPost.excerpt,
        status: updatedPost.status,
        publishedAt: updatedPost.published_at,
        createdAt: updatedPost.created_at,
        updatedAt: updatedPost.updated_at,
        author: userId ? {
          id: userId,
          username: null
        } : null,
        featuredImage: featuredImageData ? {
          id: featuredImageData.uuid,
          fileName: featuredImageData.file_name,
          spacesKey: featuredImageData.spaces_key,
          altText: featuredImageData.alt_text,
          link:featuredImageData.link
        } : null,
        videoId: postVideo?.Video?.youtube_id || null,
        categories: postCategories.map(pc => ({
          name: pc.Category.name,
          slug: pc.Category.slug
        })),
        tags: postTags.map(pt => ({
          name: pt.Tag.name,
          slug: pt.Tag.slug
        })),
        metaTitle: updatedSeo?.meta_title || updatedPost.title,
        metaDescription: updatedSeo?.meta_description || updatedPost.excerpt,
        canonicalUrl: updatedSeo?.canonical_url || null,
        focusKeyword: updatedSeo?.focus_keyword || null
      }
    });
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        console.error('Error rolling back transaction:', rollbackError);
      }
    }
    
    console.error('Error updating blog post:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error updating blog post',
      error: error.message 
    });
  }
};

module.exports = editPost;