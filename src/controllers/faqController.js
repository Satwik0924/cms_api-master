// src/controllers/faqController.js
const { Op } = require('sequelize');
const sequelize = require('../config/db.config');
const FAQ = require('../models/faq');
const Client = require('../models/clients');
const Post = require('../models/post');
const generateCustomUUID = require('../utils/customUUIDGenerator');

/**
 * Get all FAQs for a client with optional filtering
 */
const getAllFAQs = async (req, res) => {
  try {
    const clientId = req.user.clientId;
    const { 
      page = 1, 
      limit = 20,
      postSlug,
      postId,
      status = 'active',
      featured,
      search
    } = req.query;

    // Find the client
    const client = await Client.findOne({
      where: { 
        uuid: clientId,
        status: 'active' 
      }
    });

    if (!client) {
      return res.status(403).json({ 
        success: false,
        message: 'Invalid client' 
      });
    }

    // Build where conditions
    const whereConditions = {
      client_id: client.id,
      ...(status !== 'all' && { status }),
      ...(featured !== undefined && { is_featured: featured === 'true' }),
      ...(search && {
        [Op.or]: [
          { question: { [Op.like]: `%${search}%` } },
          { answer: { [Op.like]: `%${search}%` } }
        ]
      })
    };

    // Handle post-specific filtering - support both postSlug and postId
    if (postSlug || postId) {
      let post;
      
      if (postId) {
        // Filter by post UUID
        post = await Post.findOne({
          where: {
            uuid: postId,
            client_id: client.id
          }
        });
      } else if (postSlug) {
        // Filter by post slug
        post = await Post.findOne({
          where: {
            slug: postSlug,
            client_id: client.id
          }
        });
      }

      if (post) {
        whereConditions.post_id = post.id;
      } else {
        return res.status(404).json({
          success: false,
          message: 'Post not found'
        });
      }
    }

    // Get total count
    const totalCount = await FAQ.count({ where: whereConditions });

    // Get FAQs with pagination
    const faqs = await FAQ.findAll({
      where: whereConditions,
      include: [
        {
          model: Post,
          as: 'post',
          attributes: ['uuid', 'title', 'slug'],
          required: false
        }
      ],
      order: [['display_order', 'ASC'], ['created_at', 'DESC']],
      offset: (page - 1) * limit,
      limit: parseInt(limit)
    });

    // Format response
    const formattedFAQs = faqs.map(faq => ({
      id: faq.uuid,
      question: faq.question,
      answer: faq.answer,
      displayOrder: faq.display_order,
      status: faq.status,
      isFeatured: faq.is_featured,
      post: faq.post ? {
        id: faq.post.uuid,
        title: faq.post.title,
        slug: faq.post.slug
      } : null,
      createdAt: faq.created_at,
      updatedAt: faq.updated_at
    }));

    res.json({
      success: true,
      data: {
        faqs: formattedFAQs,
        pagination: {
          total: totalCount,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(totalCount / limit)
        }
      }
    });

  } catch (error) {
    console.error('Error retrieving FAQs:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving FAQs',
      error: error.message 
    });
  }
};

/**
 * Get FAQ by ID
 */
const getFAQById = async (req, res) => {
  try {
    const clientId = req.user.clientId;
    const { faqId } = req.params;

    if (!faqId) {
      return res.status(400).json({ 
        success: false,
        message: 'FAQ ID is required' 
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
        success: false,
        message: 'Invalid client' 
      });
    }

    // Find the FAQ
    const faq = await FAQ.findOne({
      where: {
        uuid: faqId,
        client_id: client.id
      },
      include: [
        {
          model: Post,
          as: 'post',
          attributes: ['uuid', 'title', 'slug'],
          required: false
        }
      ]
    });

    if (!faq) {
      return res.status(404).json({ 
        success: false,
        message: 'FAQ not found' 
      });
    }

    // Format response
    const faqData = {
      id: faq.uuid,
      question: faq.question,
      answer: faq.answer,
      displayOrder: faq.display_order,
      status: faq.status,
      isFeatured: faq.is_featured,
      post: faq.post ? {
        id: faq.post.uuid,
        title: faq.post.title,
        slug: faq.post.slug
      } : null,
      createdAt: faq.created_at,
      updatedAt: faq.updated_at
    };

    res.json({
      success: true,
      data: faqData
    });

  } catch (error) {
    console.error('Error retrieving FAQ:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving FAQ',
      error: error.message 
    });
  }
};

/**
 * Create new FAQ
 */
const createFAQ = async (req, res) => {
  let transaction;
  
  try {
    transaction = await sequelize.transaction();
    
    const clientId = req.user.clientId;
    const { 
      question, 
      answer, 
      postSlug,
      postId,
      displayOrder = 0,
      status = 'active',
      isFeatured = false
    } = req.body;

    // Validation
    if (!question || !answer) {
      return res.status(400).json({ 
        success: false,
        message: 'Question and answer are required' 
      });
    }

    // Check if both postSlug and postId are provided
    if (postSlug && postId) {
      return res.status(400).json({ 
        success: false,
        message: 'Please provide either postSlug or postId, not both' 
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

    // Find post if postSlug or postId is provided
    let postDbId = null;
    if (postSlug || postId) {
      let post;
      
      if (postId) {
        // Find by post UUID
        post = await Post.findOne({
          where: {
            uuid: postId,
            client_id: client.id
          },
          transaction
        });
      } else if (postSlug) {
        // Find by post slug
        post = await Post.findOne({
          where: {
            slug: postSlug,
            client_id: client.id
          },
          transaction
        });
      }

      if (!post) {
        await transaction.rollback();
        return res.status(404).json({
          success: false,
          message: postId ? 'Post with given ID not found' : 'Post with given slug not found'
        });
      }
      postDbId = post.id;
    }

    // Create the FAQ
    const faq = await FAQ.create({
      uuid: generateCustomUUID(),
      client_id: client.id,
      post_id: postDbId,
      question: question.trim(),
      answer: answer.trim(),
      display_order: parseInt(displayOrder),
      status: status,
      is_featured: Boolean(isFeatured)
    }, { transaction });

    await transaction.commit();

    // Get the created FAQ with post details
    const createdFAQ = await FAQ.findOne({
      where: { uuid: faq.uuid },
      include: [
        {
          model: Post,
          as: 'post',
          attributes: ['uuid', 'title', 'slug'],
          required: false
        }
      ]
    });

    res.status(201).json({
      success: true,
      message: 'FAQ created successfully',
      data: {
        id: createdFAQ.uuid,
        question: createdFAQ.question,
        answer: createdFAQ.answer,
        displayOrder: createdFAQ.display_order,
        status: createdFAQ.status,
        isFeatured: createdFAQ.is_featured,
        post: createdFAQ.post ? {
          id: createdFAQ.post.uuid,
          title: createdFAQ.post.title,
          slug: createdFAQ.post.slug
        } : null,
        createdAt: createdFAQ.created_at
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
    
    console.error('Error creating FAQ:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error creating FAQ',
      error: error.message 
    });
  }
};

/**
 * Update FAQ
 */
const updateFAQ = async (req, res) => {
  let transaction;
  
  try {
    transaction = await sequelize.transaction();
    
    const clientId = req.user.clientId;
    const { faqId } = req.params;
    const { 
      question, 
      answer, 
      postSlug,
      postId,
      displayOrder,
      status,
      isFeatured
    } = req.body;

    if (!faqId) {
      return res.status(400).json({ 
        success: false,
        message: 'FAQ ID is required' 
      });
    }

    // Check if both postSlug and postId are provided
    if (postSlug && postId) {
      return res.status(400).json({ 
        success: false,
        message: 'Please provide either postSlug or postId, not both' 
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

    // Find the FAQ
    const faq = await FAQ.findOne({
      where: {
        uuid: faqId,
        client_id: client.id
      },
      transaction
    });

    if (!faq) {
      await transaction.rollback();
      return res.status(404).json({ 
        success: false,
        message: 'FAQ not found' 
      });
    }

    // Find post if postSlug or postId is provided
    let postDbId = faq.post_id; // Keep existing post_id if not changing
    if (postSlug !== undefined || postId !== undefined) {
      if ((postSlug === null || postSlug === '') && (postId === null || postId === '')) {
        postDbId = null; // Remove post association
      } else {
        let post;
        
        if (postId) {
          // Find by post UUID
          post = await Post.findOne({
            where: {
              uuid: postId,
              client_id: client.id
            },
            transaction
          });
        } else if (postSlug) {
          // Find by post slug
          post = await Post.findOne({
            where: {
              slug: postSlug,
              client_id: client.id
            },
            transaction
          });
        }

        if (!post) {
          await transaction.rollback();
          return res.status(404).json({
            success: false,
            message: postId ? 'Post with given ID not found' : 'Post with given slug not found'
          });
        }
        postDbId = post.id;
      }
    }

    // Build update object
    const updateData = {};
    if (question !== undefined) updateData.question = question.trim();
    if (answer !== undefined) updateData.answer = answer.trim();
    if (postSlug !== undefined || postId !== undefined) updateData.post_id = postDbId;
    if (displayOrder !== undefined) updateData.display_order = parseInt(displayOrder);
    if (status !== undefined) updateData.status = status;
    if (isFeatured !== undefined) updateData.is_featured = Boolean(isFeatured);

    // Update the FAQ
    await faq.update(updateData, { transaction });

    await transaction.commit();

    // Get the updated FAQ with post details
    const updatedFAQ = await FAQ.findOne({
      where: { uuid: faq.uuid },
      include: [
        {
          model: Post,
          as: 'post',
          attributes: ['uuid', 'title', 'slug'],
          required: false
        }
      ]
    });

    res.json({
      success: true,
      message: 'FAQ updated successfully',
      data: {
        id: updatedFAQ.uuid,
        question: updatedFAQ.question,
        answer: updatedFAQ.answer,
        displayOrder: updatedFAQ.display_order,
        status: updatedFAQ.status,
        isFeatured: updatedFAQ.is_featured,
        post: updatedFAQ.post ? {
          id: updatedFAQ.post.uuid,
          title: updatedFAQ.post.title,
          slug: updatedFAQ.post.slug
        } : null,
        updatedAt: updatedFAQ.updated_at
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
    
    console.error('Error updating FAQ:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error updating FAQ',
      error: error.message 
    });
  }
};

/**
 * Delete FAQ
 */
const deleteFAQ = async (req, res) => {
  let transaction;
  
  try {
    transaction = await sequelize.transaction();
    
    const clientId = req.user.clientId;
    const { faqId } = req.params;

    if (!faqId) {
      return res.status(400).json({ 
        success: false,
        message: 'FAQ ID is required' 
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

    // Find the FAQ
    const faq = await FAQ.findOne({
      where: {
        uuid: faqId,
        client_id: client.id
      },
      transaction
    });

    if (!faq) {
      await transaction.rollback();
      return res.status(404).json({ 
        success: false,
        message: 'FAQ not found' 
      });
    }

    // Delete the FAQ
    await faq.destroy({ transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: 'FAQ deleted successfully',
      data: {
        deletedId: faqId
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
    
    console.error('Error deleting FAQ:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error deleting FAQ',
      error: error.message 
    });
  }
};

/**
 * Bulk update FAQ display order
 */
const updateFAQOrder = async (req, res) => {
  let transaction;
  
  try {
    transaction = await sequelize.transaction();
    
    const clientId = req.user.clientId;
    const { faqOrders } = req.body; // Array of { id, displayOrder }

    if (!Array.isArray(faqOrders) || faqOrders.length === 0) {
      return res.status(400).json({ 
        success: false,
        message: 'FAQ orders array is required' 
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

    // Update each FAQ's display order
    const updatePromises = faqOrders.map(async (orderData) => {
      const { id, displayOrder } = orderData;
      
      return await FAQ.update(
        { display_order: parseInt(displayOrder) },
        {
          where: {
            uuid: id,
            client_id: client.id
          },
          transaction
        }
      );
    });

    await Promise.all(updatePromises);
    await transaction.commit();

    res.json({
      success: true,
      message: 'FAQ display order updated successfully',
      data: {
        updatedCount: faqOrders.length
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
    
    console.error('Error updating FAQ order:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error updating FAQ order',
      error: error.message 
    });
  }
};

module.exports = {
  getAllFAQs,
  getFAQById,
  createFAQ,
  updateFAQ,
  deleteFAQ,
  updateFAQOrder
};