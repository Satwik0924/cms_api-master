// src/controllers/clients/getClientInfo.js
const Client = require('../../models/clients');

/**
 * Get basic client information and API documentation
 * This endpoint works with both Bearer token authentication (for frontend dashboard)
 * and API key authentication (for direct API access)
 * Returns only essential client info and API documentation
 */
const getClientInfo = async (req, res) => {
  try {
    // Get client ID from JWT token or API key authentication
    const clientId = req.user.clientId;
    const userId = req.user.userId; // Can be null for API key auth
    const userRole = req.user.role;

    // Ensure client ID is present (both auth methods provide this)
    if (!clientId) {
      return res.status(401).json({ 
        success: false,
        message: 'Authentication required. Client ID not found.' 
      });
    }

    // For Bearer token auth, ensure user exists
    // For API key auth, userId will be null and that's okay
    if (userRole !== 'api' && !userId) {
      return res.status(401).json({ 
        success: false,
        message: 'User authentication required. Please login first.' 
      });
    }

    // Find the client with basic information
    const client = await Client.findOne({
      where: { 
        uuid: clientId,
        status: 'active' 
      },
      attributes: [
        'uuid', 'company_name', 'subdomain', 'contact_name', 
        'contact_email', 'status', 'subscription_plan', 
        'subscription_status', 'trial_ends_at', 'created_at'
      ]
    });

    if (!client) {
      return res.status(403).json({ 
        success: false,
        message: 'Invalid client or client not found' 
      });
    }

    // API Documentation structure
    const apiDocumentation = {
      baseUrl: `${req.protocol}://${req.get('host')}/api`,
      authentication: {
        method: "x-api-key",
        description: "Use your client UUID as the API key in the x-api-key header for your website integration",
        header: "x-api-key",
        apiKey: client.uuid,
        usage: "Include this header in all API requests from your website to access blog posts",
        note: "This API key is for your website integration, not for this dashboard"
      },
      endpoints: {
        posts: {
          list: "GET /posts",
          getBySlug: "GET /posts/slug/{slug}",
          getByCategory: "GET /posts/category/{categorySlug}",
          getByTag: "GET /posts/tag/{tagSlug}"
        }
      },
      exampleRequests: {
        getAllPosts: {
          url: `GET ${req.protocol}://${req.get('host')}/api/posts`,
          headers: {
            "x-api-key": client.uuid
          },
          queryParameters: {
            page: "1",
            limit: "10",
            status: "published",
            search: "optional search term"
          }
        },
        getPostBySlug: {
          url: `GET ${req.protocol}://${req.get('host')}/api/posts/slug/your-post-slug`,
          headers: {
            "x-api-key": client.uuid
          }
        },
        getPostsByCategory: {
          url: `GET ${req.protocol}://${req.get('host')}/api/posts/category/technology`,
          headers: {
            "x-api-key": client.uuid
          },
          queryParameters: {
            page: "1",
            limit: "10",
            status: "published"
          }
        },
        getPostsByTag: {
          url: `GET ${req.protocol}://${req.get('host')}/api/posts/tag/ai`,
          headers: {
            "x-api-key": client.uuid
          },
          queryParameters: {
            page: "1",
            limit: "10", 
            status: "published"
          }
        }
      },
      responseFormats: {
        success: {
          structure: {
            success: true,
            message: "Operation successful",
            data: "Response data object"
          }
        },
        error: {
          structure: {
            success: false,
            message: "Error description",
            error: "Detailed error information"
          }
        }
      },
      commonParameters: {
        pagination: {
          page: "Page number (default: 1)",
          limit: "Items per page (default: 10)"
        },
        postFilters: {
          status: "Post status: published, draft, archived, all",
          search: "Search in title and content"
        }
      }
    };

    // Format client information response
    const clientInfo = {
      company: {
        uuid: client.uuid,
        name: client.company_name,
        subdomain: client.subdomain,
        contactName: client.contact_name,
        contactEmail: client.contact_email,
        status: client.status,
        subscriptionPlan: client.subscription_plan,
        subscriptionStatus: client.subscription_status,
        trialEndsAt: client.trial_ends_at,
        createdAt: client.created_at
      },
      apiInfo: apiDocumentation,
      // Include auth method info in response for debugging
      authInfo: {
        method: userRole === 'api' ? 'API Key' : 'Bearer Token',
        userId: userId || 'N/A (API Key auth)',
        clientId: clientId
      }
    };

    res.json({
      success: true,
      message: 'Client information retrieved successfully',
      data: clientInfo
    });

  } catch (error) {
    console.error('Error retrieving client information:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving client information',
      error: error.message 
    });
  }
};

module.exports = getClientInfo;