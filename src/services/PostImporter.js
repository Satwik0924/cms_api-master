const User = require('../models/user');
const Post = require('../models/post');
const Category = require('../models/category');
const Tag = require('../models/tags');
const SEO = require('../models/seo');
const PostCategory = require('../models/postCategory');
const PostTag = require('../models/postTag');
const generateCustomUUID = require('../utils/customUUIDGenerator');

class PostImporter {
  static async importSingle(wpConnection, wpPost, client, userId, transaction) {
    try {
      const authorId = await this.handleAuthor(wpPost, client, userId, transaction);
      const post = await this.createPost(wpPost, client, authorId, transaction);
      
      await Promise.all([
        this.handleCategories(wpConnection, wpPost.ID, post.id, client, transaction),
        this.handleTags(wpConnection, wpPost.ID, post.id, client, transaction),
        this.handleSEO(wpConnection, wpPost.ID, post.id, client, transaction)
      ]);

      return post;
    } catch (error) {
      throw new Error(`Failed to import post "${wpPost.post_title}": ${error.message}`);
    }
  }

  static async handleAuthor(wpPost, client, currentUserId, transaction) {
    try {
      if (!wpPost.author_email || !wpPost.author_username) {
        return currentUserId;
      }

      let author = await User.findOne({
        where: { email: wpPost.author_email, client_id: client.id },
        transaction
      });

      if (!author) {
        author = await User.create({
          uuid: generateCustomUUID(),
          client_id: client.id,
          username: wpPost.author_username || wpPost.author_name,
          email: wpPost.author_email,
          password: 'temp123',
          role: 'author',
          status: 'active'
        }, { transaction });

        console.log(`Created new author: ${wpPost.author_name}`);
      }

      return author.id;
    } catch (error) {
      console.log(`Author creation failed, using current user: ${error.message}`);
      return currentUserId;
    }
  }

  static async createPost(wpPost, client, authorId, transaction) {
    let slug = wpPost.slug || wpPost.post_title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const existingPost = await Post.findOne({
      where: { client_id: client.id, slug },
      transaction
    });

    if (existingPost) {
      const timestamp = new Date().getTime().toString().slice(-6);
      slug = `${slug}-${timestamp}`;
    }

    return await Post.create({
      uuid: generateCustomUUID(),
      client_id: client.id,
      title: wpPost.post_title,
      slug,
      content: wpPost.post_content,
      excerpt: wpPost.post_excerpt || '',
      status: wpPost.post_status === 'publish' ? 'published' : 'draft',
      is_indexable: true,
      author_id: authorId,
      featured_image_id: null,
      published_at: wpPost.post_date
    }, { transaction });
  }

  static async handleCategories(wpConnection, wpPostId, cmsPostId, client, transaction) {
    try {
      const [wpCategories] = await wpConnection.execute(`
        SELECT t.name, t.slug
        FROM wp_terms t
        INNER JOIN wp_term_taxonomy tt ON t.term_id = tt.term_id
        INNER JOIN wp_term_relationships tr ON tt.term_taxonomy_id = tr.term_taxonomy_id
        WHERE tr.object_id = ? AND tt.taxonomy = 'category'
      `, [wpPostId]);

      for (const wpCat of wpCategories) {
        let category = await Category.findOne({
          where: { client_id: client.id, slug: wpCat.slug },
          transaction
        });

        if (!category) {
          category = await Category.create({
            uuid: generateCustomUUID(),
            client_id: client.id,
            name: wpCat.name,
            slug: wpCat.slug,
            description: ''
          }, { transaction });
        }

        await PostCategory.create({
          post_id: cmsPostId,
          category_id: category.id
        }, { transaction });
      }

      if (wpCategories.length > 0) {
        console.log(`Added ${wpCategories.length} categories`);
      }
    } catch (error) {
      console.log(`Category handling failed: ${error.message}`);
    }
  }

  static async handleTags(wpConnection, wpPostId, cmsPostId, client, transaction) {
    try {
      const [wpTags] = await wpConnection.execute(`
        SELECT t.name, t.slug
        FROM wp_terms t
        INNER JOIN wp_term_taxonomy tt ON t.term_id = tt.term_id
        INNER JOIN wp_term_relationships tr ON tt.term_taxonomy_id = tr.term_taxonomy_id
        WHERE tr.object_id = ? AND tt.taxonomy = 'post_tag'
      `, [wpPostId]);

      for (const wpTag of wpTags) {
        let tag = await Tag.findOne({
          where: { client_id: client.id, slug: wpTag.slug },
          transaction
        });

        if (!tag) {
          tag = await Tag.create({
            uuid: generateCustomUUID(),
            client_id: client.id,
            name: wpTag.name,
            slug: wpTag.slug
          }, { transaction });
        }

        await PostTag.create({
          post_id: cmsPostId,
          tag_id: tag.id
        }, { transaction });
      }

      if (wpTags.length > 0) {
        console.log(`Added ${wpTags.length} tags`);
      }
    } catch (error) {
      console.log(`Tag handling failed: ${error.message}`);
    }
  }

  static async handleSEO(wpConnection, wpPostId, cmsPostId, client, transaction) {
    try {
      const [postMeta] = await wpConnection.execute(`
        SELECT meta_key, meta_value
        FROM wp_postmeta
        WHERE post_id = ?
        AND meta_key IN (
          '_yoast_wpseo_title', '_yoast_wpseo_metadesc', '_yoast_wpseo_canonical',
          '_yoast_wpseo_focuskw', '_aioseop_title', '_aioseop_description'
        )
      `, [wpPostId]);

      const metaData = {};
      postMeta.forEach(meta => {
        metaData[meta.meta_key] = meta.meta_value;
      });

      const metaTitle = metaData._yoast_wpseo_title || metaData._aioseop_title || null;
      const metaDescription = metaData._yoast_wpseo_metadesc || metaData._aioseop_description || null;
      const canonicalUrl = metaData._yoast_wpseo_canonical || null;
      const focusKeyword = metaData._yoast_wpseo_focuskw || null;

      if (metaTitle || metaDescription || canonicalUrl || focusKeyword) {
        await SEO.create({
          uuid: generateCustomUUID(),
          client_id: client.id,
          entity_type: 'post',
          entity_id: cmsPostId,
          meta_title: metaTitle,
          meta_description: metaDescription,
          canonical_url: canonicalUrl,
          og_title: metaTitle,
          og_description: metaDescription,
          og_image_id: null,
          twitter_title: metaTitle,
          twitter_description: metaDescription,
          twitter_image_id: null,
          focus_keyword: focusKeyword
        }, { transaction });

        console.log(`Added SEO data`);
      }
    } catch (error) {
      console.log(`SEO handling failed: ${error.message}`);
    }
  }
}

module.exports = PostImporter;