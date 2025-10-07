const mysql = require('mysql2/promise');

class WordPressConnection {
  static async connect(credentials) {
    try {
      const connection = await mysql.createConnection({
        host: credentials.host,
        user: credentials.username,
        password: credentials.password,
        database: credentials.database,
        port: credentials.port
      });

      // Test if it's a WordPress database
      const [tables] = await connection.execute(`SHOW TABLES LIKE 'wp_posts'`);
      if (tables.length === 0) {
        throw new Error('This does not appear to be a WordPress database (wp_posts table not found)');
      }

      console.log('Connected to WordPress database successfully');
      return connection;
    } catch (error) {
      throw new Error(`WordPress database connection failed: ${error.message}`);
    }
  }

  static async getPosts(wpConnection, limit, excludeIds = []) {
    try {
      const postLimit = Math.max(1, Math.min(parseInt(limit) || 10, 1000));
      
      let excludeCondition = '';
      if (excludeIds.length > 0) {
        const sanitizedIds = excludeIds.map(id => parseInt(id)).filter(id => !isNaN(id));
        if (sanitizedIds.length > 0) {
          excludeCondition = `AND p.ID NOT IN (${sanitizedIds.join(',')})`;
        }
      }
      
      console.log(`Fetching ${postLimit} WordPress posts (excluding ${excludeIds.length} already imported)...`);
      
      const [posts] = await wpConnection.query(`
        SELECT 
          p.ID, p.post_title, p.post_name as slug, p.post_content,
          p.post_excerpt, p.post_status, p.post_date, p.post_modified,
          p.post_author, u.display_name as author_name,
          u.user_login as author_username, u.user_email as author_email
        FROM wp_posts p
        LEFT JOIN wp_users u ON p.post_author = u.ID
        WHERE p.post_type = 'post' AND p.post_status = 'publish'
        ${excludeCondition}
        ORDER BY p.post_date DESC
        LIMIT ${postLimit}
      `);

      console.log(`Found ${posts.length} new WordPress posts to import`);
      return posts;
    } catch (error) {
      console.error('SQL Error, trying fallback query:', error.message);
      return await this.getPostsFallback(wpConnection, limit, excludeIds);
    }
  }

  static async getPostsFallback(wpConnection, limit, excludeIds) {
    const postLimit = Math.max(1, Math.min(parseInt(limit) || 10, 1000));
    
    let excludeCondition = '';
    if (excludeIds.length > 0) {
      const sanitizedIds = excludeIds.map(id => parseInt(id)).filter(id => !isNaN(id));
      if (sanitizedIds.length > 0) {
        excludeCondition = `AND p.ID NOT IN (${sanitizedIds.join(',')})`;
      }
    }
    
    const [posts] = await wpConnection.query(`
      SELECT 
        p.ID, p.post_title, p.post_name as slug, p.post_content,
        p.post_excerpt, p.post_status, p.post_date, p.post_modified,
        p.post_author, '' as author_name, '' as author_username, '' as author_email
      FROM wp_posts p
      WHERE p.post_type = 'post' AND p.post_status = 'publish'
      ${excludeCondition}
      ORDER BY p.post_date DESC
      LIMIT ${postLimit}
    `);
    
    console.log(`Found ${posts.length} WordPress posts using fallback query`);
    return posts;
  }
}

module.exports = WordPressConnection;