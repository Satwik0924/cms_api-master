// src/controllers/analytics/pageViews.js - Complete Fixed Version
const sequelize = require('../../config/db.config');
const Client = require('../../models/clients');
const Post = require('../../models/post');

/**
 * Track page view
 * This endpoint can be called from the client's website to track views
 */
const trackPageView = async (req, res) => {
  try {
    const clientId = req.user.clientId;
    const { 
      postSlug, 
      referrer, 
      userAgent, 
      ipAddress,
      pageUrl 
    } = req.body;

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

    // Find the post if postSlug is provided
    let postId = null;
    if (postSlug) {
      const post = await Post.findOne({
        where: {
          client_id: client.id,
          slug: postSlug,
          status: 'published'
        }
      });
      
      if (post) {
        postId = post.id;
      }
    }

    // Insert page view record
    await sequelize.query(`
      INSERT INTO page_views (
        client_id, 
        post_id, 
        page_url, 
        referrer, 
        user_agent, 
        ip_address, 
        viewed_at
      ) VALUES (?, ?, ?, ?, ?, ?, NOW())
    `, {
      replacements: [
        client.id,
        postId,
        pageUrl || '',
        referrer || '',
        userAgent || req.headers['user-agent'] || '',
        ipAddress || req.ip || req.connection.remoteAddress || ''
      ],
      type: sequelize.QueryTypes.INSERT
    });

    res.json({
      success: true,
      message: 'Page view tracked successfully'
    });

  } catch (error) {
    console.error('Error tracking page view:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error tracking page view',
      error: error.message 
    });
  }
};

/**
 * Get page views analytics
 * Returns page view statistics for the dashboard
 */
const getPageViewsAnalytics = async (req, res) => {
  try {
    const clientId = req.user.clientId;
    const userId = req.user.userId;
    const userRole = req.user.role;
    
    // Query parameters for date range
    const { 
      days = 30,
      postSlug = null,
      groupBy = 'day' // day, week, month
    } = req.query;

    // Ensure user is authenticated (allow API key auth where userId is null)
    if (!clientId || (!userId && userRole !== 'api')) {
      return res.status(401).json({ 
        success: false,
        message: 'Authentication required. Please login first.' 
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

    // Calculate date range
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - parseInt(days));

    // Base where condition - Fixed: specify table alias
    let whereCondition = `pv.client_id = ${client.id} AND pv.viewed_at >= '${startDate.toISOString()}' AND pv.viewed_at <= '${endDate.toISOString()}'`;
    
    // Add post filter if specified
    if (postSlug) {
      const post = await Post.findOne({
        where: {
          client_id: client.id,
          slug: postSlug
        }
      });
      
      if (post) {
        whereCondition += ` AND pv.post_id = ${post.id}`;
      }
    }

    // Determine date grouping format
    let dateFormat;
    switch (groupBy) {
      case 'week':
        dateFormat = '%Y-%u'; // Year-Week
        break;
      case 'month':
        dateFormat = '%Y-%m'; // Year-Month
        break;
      default:
        dateFormat = '%Y-%m-%d'; // Year-Month-Day
    }

    // Get page views over time - Fixed: specify table alias
    const pageViewsOverTime = await sequelize.query(`
      SELECT 
        DATE_FORMAT(pv.viewed_at, '${dateFormat}') as period,
        COUNT(*) as views,
        COUNT(DISTINCT pv.ip_address) as uniqueViews
      FROM page_views pv
      WHERE ${whereCondition}
      GROUP BY period 
      ORDER BY period ASC
    `, {
      type: sequelize.QueryTypes.SELECT
    });

    // Get total stats - Fixed: specify table alias
    const totalStats = await sequelize.query(`
      SELECT 
        COUNT(*) as totalViews,
        COUNT(DISTINCT pv.ip_address) as uniqueVisitors,
        COUNT(DISTINCT pv.post_id) as viewedPosts
      FROM page_views pv
      WHERE ${whereCondition}
    `, {
      type: sequelize.QueryTypes.SELECT
    });

    // Get top posts by views - Fixed: specify table alias for client_id
    const topPosts = await sequelize.query(`
      SELECT 
        p.title,
        p.slug,
        COUNT(pv.id) as views,
        COUNT(DISTINCT pv.ip_address) as uniqueViews
      FROM page_views pv
      JOIN posts p ON pv.post_id = p.id
      WHERE p.client_id = :clientId AND pv.viewed_at >= :startDate AND pv.viewed_at <= :endDate AND pv.post_id IS NOT NULL
      GROUP BY p.id, p.title, p.slug
      ORDER BY views DESC
      LIMIT 10
    `, {
      replacements: { 
        clientId: client.id,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString()
      },
      type: sequelize.QueryTypes.SELECT
    });

    // Get top referrers - Fixed: specify table alias
    const topReferrers = await sequelize.query(`
      SELECT 
        CASE 
          WHEN pv.referrer = '' OR pv.referrer IS NULL THEN 'Direct'
          WHEN pv.referrer LIKE '%google%' THEN 'Google'
          WHEN pv.referrer LIKE '%facebook%' THEN 'Facebook'
          WHEN pv.referrer LIKE '%twitter%' THEN 'Twitter'
          WHEN pv.referrer LIKE '%linkedin%' THEN 'LinkedIn'
          ELSE SUBSTRING_INDEX(SUBSTRING_INDEX(pv.referrer, '/', 3), '/', -1)
        END as referrerSource,
        COUNT(*) as views
      FROM page_views pv
      WHERE ${whereCondition}
      GROUP BY referrerSource
      ORDER BY views DESC
      LIMIT 10
    `, {
      type: sequelize.QueryTypes.SELECT
    });

    const analytics = {
      summary: {
        totalViews: parseInt(totalStats[0].totalViews),
        uniqueVisitors: parseInt(totalStats[0].uniqueVisitors),
        viewedPosts: parseInt(totalStats[0].viewedPosts),
        dateRange: {
          start: startDate.toISOString(),
          end: endDate.toISOString(),
          days: parseInt(days)
        }
      },
      trends: {
        pageViewsOverTime: pageViewsOverTime.map(item => ({
          period: item.period,
          views: parseInt(item.views),
          uniqueViews: parseInt(item.uniqueViews)
        })),
        groupBy: groupBy
      },
      topContent: {
        posts: topPosts.map(post => ({
          title: post.title,
          slug: post.slug,
          views: parseInt(post.views),
          uniqueViews: parseInt(post.uniqueViews)
        }))
      },
      trafficSources: {
        referrers: topReferrers.map(ref => ({
          source: ref.referrerSource,
          views: parseInt(ref.views)
        }))
      }
    };

    res.json({
      success: true,
      message: 'Page views analytics retrieved successfully',
      data: analytics
    });

  } catch (error) {
    console.error('Error getting page views analytics:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving page views analytics',
      error: error.message 
    });
  }
};

module.exports = {
  trackPageView,
  getPageViewsAnalytics
};