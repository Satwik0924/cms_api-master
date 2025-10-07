// src/controllers/ai/generateBlogContent.js
const axios = require('axios');
const Client = require('../../models/clients');

const GEMINI_API_KEY = "AIzaSyDQcKppZ3Zjrhwv4Tpc1ZrQzUiurxuKYdk";
const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";

/**
 * Generate comprehensive blog content using Gemini AI
 * Takes input content and generates title, content, excerpt, meta data, etc.
 */
const generateBlogContent = async (req, res) => {
  try {
    // Get client ID from request
    const clientId = req.user.clientId;
    const { inputContent, contentType = 'blog', tone = 'professional', targetAudience = 'general' } = req.body;

    // Basic validation
    if (!inputContent || inputContent.trim().length < 10) {
      return res.status(400).json({
        success: false,
        message: 'Input content must be at least 10 characters long'
      });
    }

    // Find the client to ensure it exists and is active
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

    // Prepare the prompt for Gemini AI
    const prompt = `
    You are a 10-year expert in writing blogs with a Master’s degree in English from Harvard University. You are highly skilled in crafting SEO-optimized, engaging blog content and have participated in numerous blog competitions. You possess a rich vocabulary, mastery over multiple languages, and deep expertise in blog writing.
    
    Based on the following input content, generate a comprehensive blog post with all the necessary components. The content should be ${tone} in tone and suitable for ${targetAudience} audience.
    
    Input Content: "${inputContent}"
    
    Please generate the following components in a structured JSON format:
    
    1. Blog Title (engaging, SEO-friendly, 50-60 characters)
    2. Meta Title (optimized for search engines, 50-60 characters)
    3. Meta Description (compelling, 150-160 characters)
    4. Blog Content (comprehensive, well-structured with headings, at least 800 words)
    5. Excerpt (engaging summary, 150-200 characters)
    6. Focus Keyword (main SEO keyword, 1-3 words)
    7. Canonical URL slug (SEO-friendly URL slug)
    8. Tags (5-7 relevant tags as array)
    9. Categories (2-3 relevant categories as array)
    
    Requirements:
    - Content should be original and engaging
    - Use proper HTML heading structure with one <h1> for the main title, <h2> for main sections, and <h4> for subsections
    - Use <ul> for bullet points to enhance readability
    - Make it SEO optimized
    - Ensure smooth readability and logical flow
    - Include actionable insights where applicable
    - Use numbered lists and bullet points as appropriate
    
    Return the response in this exact JSON structure:
    {
      "title": "Generated blog title",
      "metaTitle": "SEO optimized meta title",
      "metaDescription": "Compelling meta description",
      "content": "Full blog content with HTML formatting",
      "excerpt": "Brief engaging summary",
      "focusKeyword": "main keyword",
      "slug": "seo-friendly-slug",
      "tags": ["tag1", "tag2", "tag3"],
      "categories": ["category1", "category2"],
      "canonicalUrl": "https://yourdomain.com/blog/seo-friendly-slug"
    }
    `;
    
    

    // Make request to Gemini API
    const response = await axios.post(
      `${GEMINI_API_URL}?key=${GEMINI_API_KEY}`,
      {
        contents: [
          {
            parts: [
              {
                text: prompt
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.7,
          topK: 40,
          topP: 0.95,
          maxOutputTokens: 4000,
        }
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
        timeout: 30000 // 30 second timeout
      }
    );

    // Extract the generated content
    const generatedText = response.data.candidates[0].content.parts[0].text;
    
    // Try to parse JSON from the response
    let blogData;
    try {
      // Extract JSON from the response (in case there's extra text)
      const jsonMatch = generatedText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        blogData = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON found in response');
      }
    } catch (parseError) {
      console.error('Failed to parse AI response as JSON:', parseError);
      
      // Fallback: create structured response from plain text
      const lines = generatedText.split('\n').filter(line => line.trim());
      blogData = {
        title: extractValue(lines, 'title') || 'Generated Blog Post',
        metaTitle: extractValue(lines, 'meta title') || extractValue(lines, 'title') || 'Generated Blog Post',
        metaDescription: extractValue(lines, 'meta description') || 'Discover valuable insights in this comprehensive blog post.',
        content: generatedText.replace(/```json[\s\S]*?```/g, '').trim(),
        excerpt: extractValue(lines, 'excerpt') || generatedText.substring(0, 150) + '...',
        focusKeyword: extractValue(lines, 'keyword') || 'blog',
        slug: generateSlug(extractValue(lines, 'title') || 'generated-blog-post'),
        tags: ['blog', 'content', 'article'],
        categories: ['General', 'Blog'],
        canonicalUrl: `https://yourdomain.com/blog/${generateSlug(extractValue(lines, 'title') || 'generated-blog-post')}`
      };
    }

    // Validate and sanitize the generated data
    const sanitizedData = {
      title: sanitizeString(blogData.title, 60) || 'Generated Blog Post',
      metaTitle: sanitizeString(blogData.metaTitle, 60) || sanitizeString(blogData.title, 60) || 'Generated Blog Post',
      metaDescription: sanitizeString(blogData.metaDescription, 160) || 'Discover valuable insights in this comprehensive blog post.',
      content: blogData.content || 'Content could not be generated. Please try again.',
      excerpt: sanitizeString(blogData.excerpt, 200) || sanitizeString(blogData.metaDescription, 200) || 'Brief summary of the blog post.',
      focusKeyword: sanitizeString(blogData.focusKeyword, 50) || 'blog',
      slug: generateSlug(blogData.slug || blogData.title || 'generated-blog-post'),
      tags: Array.isArray(blogData.tags) ? blogData.tags.slice(0, 7) : ['blog', 'content'],
      categories: Array.isArray(blogData.categories) ? blogData.categories.slice(0, 3) : ['General'],
      canonicalUrl: blogData.canonicalUrl || `https://yourdomain.com/blog/${generateSlug(blogData.slug || blogData.title || 'generated-blog-post')}`
    };

    // Log successful generation for debugging
    console.log(`AI blog content generated successfully for client: ${client.company_name}`);

    res.json({
      success: true,
      message: 'Blog content generated successfully',
      data: sanitizedData,
      metadata: {
        generatedAt: new Date().toISOString(),
        inputLength: inputContent.length,
        outputLength: sanitizedData.content.length,
        tone: tone,
        targetAudience: targetAudience
      }
    });

  } catch (error) {
    console.error('Error generating blog content:', error);
    
    // Handle specific API errors
    if (error.response) {
      const status = error.response.status;
      const message = error.response.data?.error?.message || 'AI service error';
      
      if (status === 429) {
        return res.status(429).json({
          success: false,
          message: 'AI service rate limit exceeded. Please try again later.',
          error: 'RATE_LIMIT_EXCEEDED'
        });
      } else if (status === 403) {
        return res.status(403).json({
          success: false,
          message: 'AI service access denied. Please check API key.',
          error: 'ACCESS_DENIED'
        });
      }
      
      return res.status(500).json({
        success: false,
        message: `AI service error: ${message}`,
        error: 'AI_SERVICE_ERROR'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Error generating blog content',
      error: error.message
    });
  }
};

// Helper function to extract values from text lines
function extractValue(lines, keyword) {
  const line = lines.find(l => l.toLowerCase().includes(keyword.toLowerCase()));
  if (line) {
    const colonIndex = line.indexOf(':');
    if (colonIndex > -1) {
      return line.substring(colonIndex + 1).trim().replace(/['"]/g, '');
    }
  }
  return null;
}

// Helper function to sanitize strings
function sanitizeString(str, maxLength) {
  if (!str || typeof str !== 'string') return '';
  return str.trim().substring(0, maxLength);
}

// Helper function to generate URL-friendly slugs
function generateSlug(text) {
  if (!text) return 'generated-blog-post';
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .substring(0, 50);
}

module.exports = generateBlogContent;