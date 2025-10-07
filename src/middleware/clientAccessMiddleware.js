const Client = require('../models/clients');

const validateClientAccess = async (req, res, next) => {
  try {
    // Extract client UUID from request headers
    const clientUuid = req.headers['x-client-uuid'];

    if (!clientUuid) {
      return res.status(401).json({ 
        message: 'Client UUID is required' 
      });
    }

    // Find the client in the database
    const client = await Client.findOne({ 
      where: { 
        uuid: clientUuid,
        status: 'active' 
      } 
    });

    if (!client) {
      return res.status(403).json({ 
        message: 'Invalid or inactive client' 
      });
    }

    // Attach client information to the request
    req.client = client;

    next();
  } catch (error) {
    console.error('Client access validation error:', error);
    res.status(500).json({ 
      message: 'Error validating client access',
      error: error.message 
    });
  }
};

module.exports = validateClientAccess;