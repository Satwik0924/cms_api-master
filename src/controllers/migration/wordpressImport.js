// src/controllers/migration/wordpressImport.js
const WordPressConnection = require('../../services/WordPressConnection');
const ImportTracker = require('../../services/ImportTracker');
const PostImporter = require('../../services/PostImporter');
const sequelize = require('../../config/db.config');
const Client = require('../../models/clients');

/**
 * Import posts from WordPress database
 */
const importFromWordPress = async (req, res) => {
  let wpConnection = null;
  let transaction = null;

  try {
    const clientId = req.user.clientId;
    const userId = req.user.userId;
    const { 
      host, 
      database, 
      username, 
      password, 
      port, 
      posts_count = 10,
      force_reimport = false // New option to reimport already imported posts
    } = req.body;

    // Validate required fields
    if (!host || !database || !username || !password || !port) {
      return res.status(400).json({
        success: false,
        message: 'Host, database, username, password, and port are required'
      });
    }

    // Validate posts_count
    const postsToImport = Math.max(1, Math.min(parseInt(posts_count) || 10, 100)); // Max 100 posts per import

    // Find the client
    const client = await Client.findOne({
      where: { uuid: clientId, status: 'active' }
    });

    if (!client) {
      return res.status(403).json({ 
        success: false,
        message: 'Invalid client' 
      });
    }

    console.log(`Starting WordPress import for client: ${client.company_name}`);
    console.log(`Requested posts: ${postsToImport}, Force reimport: ${force_reimport}`);

    // Connect to WordPress database
    try {
      wpConnection = await WordPressConnection.connect({
        host, database, username, password, port
      });
    } catch (connectionError) {
      return res.status(400).json({
        success: false,
        message: 'Failed to connect to WordPress database',
        error: connectionError.message
      });
    }

    // Start transaction
    transaction = await sequelize.transaction();

    // Get already imported post IDs (unless force reimport is enabled)
    let excludeIds = [];
    if (!force_reimport) {
      excludeIds = await ImportTracker.getImportedPostIds(client.id);
      console.log(`Found ${excludeIds.length} already imported posts`);
    } else {
      console.log('Force reimport enabled - will reimport all posts');
    }

    // Get WordPress posts excluding already imported ones
    const wpPosts = await WordPressConnection.getPosts(wpConnection, postsToImport, excludeIds);

    if (wpPosts.length === 0) {
      await transaction.rollback();
      await wpConnection.end();
      
      return res.json({
        success: true,
        message: excludeIds.length > 0 
          ? 'No new posts found to import. All recent posts have already been imported.'
          : 'No posts found to import from WordPress database',
        data: { 
          imported: 0, 
          failed: 0, 
          errors: [], 
          already_imported: excludeIds.length,
          posts_requested: postsToImport
        }
      });
    }

    console.log(`Found ${wpPosts.length} WordPress posts to import`);

    // Import posts with detailed tracking
    const results = await importPosts(wpConnection, wpPosts, client, userId, transaction);

    // Commit transaction
    await transaction.commit();
    await wpConnection.end();

    res.json({
      success: true,
      message: `WordPress import completed. ${results.imported} posts imported successfully, ${results.failed} failed.`,
      data: {
        ...results,
        total_attempted: wpPosts.length,
        already_imported_count: excludeIds.length,
        posts_requested: postsToImport,
        force_reimport: force_reimport
      }
    });

  } catch (error) {
    console.error('WordPress import error:', error);
    
    if (transaction) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        console.error('Transaction rollback error:', rollbackError);
      }
    }
    
    if (wpConnection) {
      try {
        await wpConnection.end();
      } catch (closeError) {
        console.error('WordPress connection close error:', closeError);
      }
    }

    res.status(500).json({
      success: false,
      message: 'WordPress import failed',
      error: error.message
    });
  }
};

/**
 * Import individual posts with comprehensive error handling and tracking
 */
const importPosts = async (wpConnection, wpPosts, client, userId, transaction) => {
  let imported = 0;
  let failed = 0;
  let skipped = 0;
  let errors = [];
  const importResults = [];

  for (const wpPost of wpPosts) {
    const startTime = Date.now();
    
    try {
      // Check if this post was already imported (double-check for safety)
      const existingImport = await ImportTracker.checkPostImported(client.id, wpPost.ID);
      
      if (existingImport) {
        console.log(`⚠️ Skipping already imported post: ${wpPost.post_title} (WP ID: ${wpPost.ID})`);
        skipped++;
        importResults.push({
          wordpress_post_id: wpPost.ID,
          wordpress_title: wpPost.post_title,
          status: 'skipped',
          reason: 'Already imported',
          cms_post_uuid: existingImport.cms_post_uuid
        });
        continue;
      }

      // Import the post
      console.log(`📝 Importing post: "${wpPost.post_title}" (WP ID: ${wpPost.ID})`);
      
      const post = await PostImporter.importSingle(wpConnection, wpPost, client, userId, transaction);
      
      // Log successful import
      await ImportTracker.logImport(
        client.id, 
        wpPost.ID, 
        post.uuid, 
        wpPost.post_title,
        transaction, 
        'success'
      );
      
      const duration = Date.now() - startTime;
      imported++;
      
      console.log(`✅ Successfully imported: "${wpPost.post_title}" (${duration}ms)`);
      
      importResults.push({
        wordpress_post_id: wpPost.ID,
        wordpress_title: wpPost.post_title,
        cms_post_uuid: post.uuid,
        cms_post_slug: post.slug,
        status: 'success',
        duration_ms: duration
      });

    } catch (error) {
      const duration = Date.now() - startTime;
      failed++;
      
      const errorInfo = {
        wordpress_post_id: wpPost.ID,
        wordpress_title: wpPost.post_title,
        status: 'failed',
        error: error.message,
        duration_ms: duration
      };
      
      errors.push(errorInfo);
      importResults.push(errorInfo);
      
      // Log failed import
      await ImportTracker.logFailedImport(
        client.id, 
        wpPost.ID, 
        wpPost.post_title, 
        error.message, 
        transaction
      );
      
      console.error(`❌ Failed to import "${wpPost.post_title}": ${error.message} (${duration}ms)`);
    }
  }

  // Log summary
  console.log(`\n📊 Import Summary:`);
  console.log(`   ✅ Imported: ${imported}`);
  console.log(`   ❌ Failed: ${failed}`);
  console.log(`   ⚠️ Skipped: ${skipped}`);
  console.log(`   📝 Total processed: ${wpPosts.length}`);

  return { 
    imported, 
    failed, 
    skipped,
    errors,
    detailed_results: importResults
  };
};

/**
 * Get import status and statistics
 */
const getImportStatus = async (req, res) => {
  try {
    const clientId = req.user.clientId;
    const client = await Client.findOne({
      where: { uuid: clientId, status: 'active' }
    });

    if (!client) {
      return res.status(403).json({ 
        success: false,
        message: 'Invalid client' 
      });
    }

    const status = await ImportTracker.getImportStatus(client.id);
    
    res.json({
      success: true,
      message: 'Import status retrieved successfully',
      data: status
    });
  } catch (error) {
    console.error('Error getting import status:', error);
    res.status(500).json({
      success: false,
      message: 'Error getting import status',
      error: error.message
    });
  }
};

/**
 * Get detailed import history with filtering
 */
const getImportHistory = async (req, res) => {
  try {
    const clientId = req.user.clientId;
    const { 
      status = 'all', // all, success, failed, partial
      limit = 50,
      offset = 0,
      days = 30 // Last N days
    } = req.query;

    const client = await Client.findOne({
      where: { uuid: clientId, status: 'active' }
    });

    if (!client) {
      return res.status(403).json({ 
        success: false,
        message: 'Invalid client' 
      });
    }

    // Build filter conditions
    const whereConditions = {
      client_id: client.id
    };

    // Filter by status
    if (status !== 'all') {
      whereConditions.import_status = status;
    }

    // Filter by date range
    if (days && days > 0) {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - parseInt(days));
      whereConditions.imported_at = {
        [require('sequelize').Op.gte]: cutoffDate
      };
    }

    // Get import history
    const { rows: imports, count: totalCount } = await require('../../models/wordpressImportLog').findAndCountAll({
      where: whereConditions,
      order: [['imported_at', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset),
      attributes: [
        'wordpress_post_id',
        'cms_post_uuid', 
        'wordpress_post_title',
        'import_status',
        'import_notes',
        'imported_at'
      ]
    });

    res.json({
      success: true,
      data: {
        imports: imports.map(imp => ({
          wordpress_post_id: imp.wordpress_post_id,
          cms_post_uuid: imp.cms_post_uuid,
          wordpress_post_title: imp.wordpress_post_title,
          status: imp.import_status,
          notes: imp.import_notes,
          imported_at: imp.imported_at
        })),
        pagination: {
          total: totalCount,
          limit: parseInt(limit),
          offset: parseInt(offset),
          has_more: (parseInt(offset) + parseInt(limit)) < totalCount
        },
        filters: {
          status,
          days: parseInt(days)
        }
      }
    });

  } catch (error) {
    console.error('Error getting import history:', error);
    res.status(500).json({
      success: false,
      message: 'Error getting import history',
      error: error.message
    });
  }
};

/**
 * Clean up old failed import logs
 */
const cleanupImportLogs = async (req, res) => {
  try {
    const clientId = req.user.clientId;
    const { days_old = 30 } = req.body;

    const client = await Client.findOne({
      where: { uuid: clientId, status: 'active' }
    });

    if (!client) {
      return res.status(403).json({ 
        success: false,
        message: 'Invalid client' 
      });
    }

    const cleanedCount = await ImportTracker.cleanupFailedImports(client.id, parseInt(days_old));

    res.json({
      success: true,
      message: `Cleaned up ${cleanedCount} old failed import records`,
      data: {
        cleaned_records: cleanedCount,
        days_old: parseInt(days_old)
      }
    });

  } catch (error) {
    console.error('Error cleaning up import logs:', error);
    res.status(500).json({
      success: false,
      message: 'Error cleaning up import logs',
      error: error.message
    });
  }
};

module.exports = {
  importFromWordPress,
  getImportStatus,
  getImportHistory,
  cleanupImportLogs
};