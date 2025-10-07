// src/controllers/dashboard/getDashboardStats.js
const Client = require('../../models/clients');
const User = require('../../models/user');
const Post = require('../../models/post');
const Media = require('../../models/media');
const Category = require('../../models/category');
const Tag = require('../../models/tags');

/**
 * Get dashboard statistics and analytics ONLY
 * Returns only statistics, no client information
 */
const getDashboardStats = async (req, res) => {
  try {
    // Get client ID from JWT token (Bearer token authentication)
    const clientId = req.user.clientId;
    const userId = req.user.userId;

    // Ensure user is authenticated (has valid JWT token)
    if (!userId || !clientId) {
      return res.status(401).json({ 
        success: false,
        message: 'Authentication required. Please login first.' 
      });
    }

    // Find the client (just need the internal ID)
    const client = await Client.findOne({
      where: { 
        uuid: clientId,
        status: 'active' 
      },
      attributes: ['id']
    });

    if (!client) {
      return res.status(403).json({ 
        success: false,
        message: 'Invalid client or client not found' 
      });
    }

    // Get statistics in parallel for better performance
    const [
      totalUsers,
      totalPosts,
      publishedPosts,
      draftPosts,
      archivedPosts,
      totalMedia,
      totalCategories,
      totalTags,
      recentPosts,
      postsThisMonth,
      postsLastMonth
    ] = await Promise.all([
      User.count({ where: { client_id: client.id } }),
      Post.count({ where: { client_id: client.id } }),
      Post.count({ where: { client_id: client.id, status: 'published' } }),
      Post.count({ where: { client_id: client.id, status: 'draft' } }),
      Post.count({ where: { client_id: client.id, status: 'archived' } }),
      Media.count({ where: { client_id: client.id } }),
      Category.count({ where: { client_id: client.id } }),
      Tag.count({ where: { client_id: client.id } }),
      
      // Get recent posts for activity overview
      Post.findAll({
        where: { client_id: client.id },
        attributes: ['uuid', 'title', 'status', 'created_at', 'published_at'],
        include: [
          {
            model: User,
            as: 'author',
            attributes: ['uuid', 'username'],
            required: false
          }
        ],
        order: [['created_at', 'DESC']],
        limit: 10
      }),
      
      // Posts created this month
      Post.count({
        where: {
          client_id: client.id,
          created_at: {
            [require('sequelize').Op.gte]: new Date(new Date().getFullYear(), new Date().getMonth(), 1)
          }
        }
      }),
      
      // Posts created last month
      Post.count({
        where: {
          client_id: client.id,
          created_at: {
            [require('sequelize').Op.gte]: new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1),
            [require('sequelize').Op.lt]: new Date(new Date().getFullYear(), new Date().getMonth(), 1)
          }
        }
      })
    ]);

    // Calculate growth percentage
    const growthPercentage = postsLastMonth > 0 
      ? Math.round(((postsThisMonth - postsLastMonth) / postsLastMonth) * 100)
      : postsThisMonth > 0 ? 100 : 0;

    // Get most used categories and tags
    const [topCategories, topTags] = await Promise.all([
      // Top categories by post count
      require('../../config/db.config').query(`
        SELECT c.name, c.slug, COUNT(pc.post_id) as postCount
        FROM categories c
        LEFT JOIN post_categories pc ON c.id = pc.category_id
        LEFT JOIN posts p ON pc.post_id = p.id AND p.client_id = :clientId
        WHERE c.client_id = :clientId
        GROUP BY c.id, c.name, c.slug
        ORDER BY postCount DESC
        LIMIT 5
      `, {
        replacements: { clientId: client.id },
        type: require('sequelize').QueryTypes.SELECT
      }),
      
      // Top tags by post count
      require('../../config/db.config').query(`
        SELECT t.name, t.slug, COUNT(pt.post_id) as postCount
        FROM tags t
        LEFT JOIN post_tags pt ON t.id = pt.tag_id
        LEFT JOIN posts p ON pt.post_id = p.id AND p.client_id = :clientId
        WHERE t.client_id = :clientId
        GROUP BY t.id, t.name, t.slug
        ORDER BY postCount DESC
        LIMIT 5
      `, {
        replacements: { clientId: client.id },
        type: require('sequelize').QueryTypes.SELECT
      })
    ]);

    // Format the response - ONLY STATISTICS
    const dashboardStats = {
      overview: {
        totalPosts,
        publishedPosts,
        draftPosts,
        archivedPosts,
        totalUsers,
        totalMedia,
        totalCategories,
        totalTags
      },
      analytics: {
        postsThisMonth,
        postsLastMonth,
        growthPercentage,
        topCategories: topCategories.map(cat => ({
          name: cat.name,
          slug: cat.slug,
          postCount: parseInt(cat.postCount)
        })),
        topTags: topTags.map(tag => ({
          name: tag.name,
          slug: tag.slug,
          postCount: parseInt(tag.postCount)
        }))
      },
      recentActivity: {
        recentPosts: recentPosts.map(post => ({
          id: post.uuid,
          title: post.title,
          status: post.status,
          createdAt: post.created_at,
          publishedAt: post.published_at,
          author: post.author ? {
            id: post.author.uuid,
            username: post.author.username
          } : null
        }))
      },
      contentBreakdown: {
        byStatus: {
          published: publishedPosts,
          draft: draftPosts,
          archived: archivedPosts
        },
        mediaTypes: {
          total: totalMedia
          // You can add specific media type breakdowns here if needed
        }
      }
    };

    res.json({
      success: true,
      message: 'Dashboard statistics retrieved successfully',
      data: dashboardStats,
      generatedAt: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error retrieving dashboard statistics:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving dashboard statistics',
      error: error.message 
    });
  }
};

module.exports = getDashboardStats;