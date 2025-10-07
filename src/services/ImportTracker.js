// src/services/ImportTracker.js
const WordpressImportLog = require('../models/wordpressImportLog');
const Post = require('../models/post');
const { Op } = require('sequelize');

class ImportTracker {
  /**
   * Get list of WordPress post IDs that have already been imported for a client
   * @param {number} clientId - The client's internal database ID
   * @returns {Array} Array of WordPress post IDs that were already imported
   */
  static async getImportedPostIds(clientId) {
    try {
      const importedPosts = await WordpressImportLog.findAll({
        where: { 
          client_id: clientId,
          import_status: 'success' // Only count successful imports
        },
        attributes: ['wordpress_post_id']
      });
      
      const postIds = importedPosts.map(log => log.wordpress_post_id);
      console.log(`Found ${postIds.length} previously imported posts for client ${clientId}`);
      return postIds;
    } catch (error) {
      console.error('Error fetching imported posts:', error.message);
      // Return empty array to continue with fresh import if tracking fails
      return [];
    }
  }

  /**
   * Log a successful import
   * @param {number} clientId - The client's internal database ID  
   * @param {number} wpPostId - WordPress post ID
   * @param {string} cmsPostUuid - Our CMS post UUID
   * @param {string} wpPostTitle - WordPress post title (for reference)
   * @param {Object} transaction - Database transaction object
   * @param {string} status - Import status (success, failed, partial)
   * @param {string} notes - Any notes about the import
   */
  static async logImport(clientId, wpPostId, cmsPostUuid, wpPostTitle = null, transaction = null, status = 'success', notes = null) {
    try {
      const logData = {
        client_id: clientId,
        wordpress_post_id: wpPostId,
        cms_post_uuid: cmsPostUuid,
        wordpress_post_title: wpPostTitle,
        import_status: status,
        import_notes: notes,
        imported_at: new Date()
      };

      if (transaction) {
        await WordpressImportLog.create(logData, { transaction });
      } else {
        await WordpressImportLog.create(logData);
      }

      console.log(`✓ Logged import: WP Post ${wpPostId} -> CMS Post ${cmsPostUuid} (${status})`);
    } catch (error) {
      console.error('Error logging import:', error.message);
      // Don't throw error - import tracking failure shouldn't stop the import process
    }
  }

  /**
   * Log a failed import attempt
   * @param {number} clientId - The client's internal database ID
   * @param {number} wpPostId - WordPress post ID that failed to import
   * @param {string} wpPostTitle - WordPress post title
   * @param {string} errorMessage - Error message describing why import failed
   * @param {Object} transaction - Database transaction object
   */
  static async logFailedImport(clientId, wpPostId, wpPostTitle, errorMessage, transaction = null) {
    await this.logImport(
      clientId, 
      wpPostId, 
      null, // No CMS UUID since import failed
      wpPostTitle, 
      transaction, 
      'failed', 
      errorMessage
    );
  }

  /**
   * Get comprehensive import statistics for a client
   * @param {number} clientId - The client's internal database ID
   * @returns {Object} Import statistics and recent activity
   */
  static async getImportStatus(clientId) {
    try {
      // Get overall statistics
      const [totalImported, successfulImports, failedImports] = await Promise.all([
        WordpressImportLog.count({
          where: { client_id: clientId }
        }),
        WordpressImportLog.count({
          where: { client_id: clientId, import_status: 'success' }
        }),
        WordpressImportLog.count({
          where: { client_id: clientId, import_status: 'failed' }
        })
      ]);

      // Get recent imports (last 10)
      const recentImports = await WordpressImportLog.findAll({
        where: { client_id: clientId },
        order: [['imported_at', 'DESC']],
        limit: 10,
        attributes: [
          'wordpress_post_id', 
          'cms_post_uuid', 
          'wordpress_post_title',
          'import_status',
          'import_notes',
          'imported_at'
        ]
      });

      // Get import activity by date (last 30 days)
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const dailyImports = await WordpressImportLog.findAll({
        where: {
          client_id: clientId,
          imported_at: {
            [Op.gte]: thirtyDaysAgo
          }
        },
        attributes: [
          [WordpressImportLog.sequelize.fn('DATE', WordpressImportLog.sequelize.col('imported_at')), 'import_date'],
          [WordpressImportLog.sequelize.fn('COUNT', WordpressImportLog.sequelize.col('id')), 'count'],
          'import_status'
        ],
        group: [
          WordpressImportLog.sequelize.fn('DATE', WordpressImportLog.sequelize.col('imported_at')),
          'import_status'
        ],
        order: [[WordpressImportLog.sequelize.fn('DATE', WordpressImportLog.sequelize.col('imported_at')), 'DESC']]
      });

      // Get the most recent import timestamp
      const lastImport = await WordpressImportLog.findOne({
        where: { client_id: clientId },
        order: [['imported_at', 'DESC']],
        attributes: ['imported_at']
      });

      return {
        summary: {
          total_attempts: totalImported,
          successful_imports: successfulImports,
          failed_imports: failedImports,
          success_rate: totalImported > 0 ? Math.round((successfulImports / totalImported) * 100) : 0,
          last_import_at: lastImport?.imported_at || null
        },
        recent_imports: recentImports.map(log => ({
          wordpress_post_id: log.wordpress_post_id,
          cms_post_uuid: log.cms_post_uuid,
          wordpress_post_title: log.wordpress_post_title,
          status: log.import_status,
          notes: log.import_notes,
          imported_at: log.imported_at
        })),
        daily_activity: dailyImports.map(activity => ({
          date: activity.get('import_date'),
          count: parseInt(activity.get('count')),
          status: activity.import_status
        }))
      };
    } catch (error) {
      throw new Error(`Error getting import status: ${error.message}`);
    }
  }

  /**
   * Check if a specific WordPress post has already been imported
   * @param {number} clientId - The client's internal database ID
   * @param {number} wpPostId - WordPress post ID to check
   * @returns {Object|null} Import log entry if found, null if not imported
   */
  static async checkPostImported(clientId, wpPostId) {
    try {
      return await WordpressImportLog.findOne({
        where: {
          client_id: clientId,
          wordpress_post_id: wpPostId,
          import_status: 'success'
        }
      });
    } catch (error) {
      console.error('Error checking if post was imported:', error.message);
      return null;
    }
  }

  /**
   * Clean up failed import attempts older than specified days
   * @param {number} clientId - The client's internal database ID
   * @param {number} daysOld - Remove failed imports older than this many days
   * @returns {number} Number of records cleaned up
   */
  static async cleanupFailedImports(clientId, daysOld = 30) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      const deletedCount = await WordpressImportLog.destroy({
        where: {
          client_id: clientId,
          import_status: 'failed',
          imported_at: {
            [Op.lt]: cutoffDate
          }
        }
      });

      console.log(`Cleaned up ${deletedCount} old failed import records for client ${clientId}`);
      return deletedCount;
    } catch (error) {
      console.error('Error cleaning up failed imports:', error.message);
      return 0;
    }
  }

  /**
   * Get duplicate import attempts (same WordPress post imported multiple times)
   * @param {number} clientId - The client's internal database ID
   * @returns {Array} Array of WordPress post IDs that have been imported multiple times
   */
  static async getDuplicateImports(clientId) {
    try {
      const duplicates = await WordpressImportLog.findAll({
        where: { client_id: clientId },
        attributes: [
          'wordpress_post_id',
          [WordpressImportLog.sequelize.fn('COUNT', WordpressImportLog.sequelize.col('wordpress_post_id')), 'count']
        ],
        group: ['wordpress_post_id'],
        having: WordpressImportLog.sequelize.where(
          WordpressImportLog.sequelize.fn('COUNT', WordpressImportLog.sequelize.col('wordpress_post_id')), 
          '>', 
          1
        ),
        order: [[WordpressImportLog.sequelize.fn('COUNT', WordpressImportLog.sequelize.col('wordpress_post_id')), 'DESC']]
      });

      return duplicates.map(dup => ({
        wordpress_post_id: dup.wordpress_post_id,
        import_count: parseInt(dup.get('count'))
      }));
    } catch (error) {
      console.error('Error finding duplicate imports:', error.message);
      return [];
    }
  }
}

module.exports = ImportTracker;