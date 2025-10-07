// src/controllers/users/getUserById.js
const User = require('../../models/user');
const Client = require('../../models/clients');

const getUserById = async (req, res) => {
  try {
    // Get client ID from request
    const clientId = req.user.clientId;
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ 
        message: 'User ID is required' 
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
        message: 'Invalid client' 
      });
    }

    // Check if user has admin role or is requesting their own data
    if (req.user.role !== 'admin' && req.user.userId !== userId && req.user.role !== 'api') {
      return res.status(403).json({ 
        message: 'Access denied' 
      });
    }

    // Find the user by UUID
    const user = await User.findOne({
      where: {
        uuid: userId,
        client_id: client.id
      },
      attributes: ['uuid', 'username', 'email', 'role', 'status', 'last_login', 'created_at', 'updated_at']
    });

    if (!user) {
      return res.status(404).json({ 
        message: 'User not found' 
      });
    }

    // Format the response
    const userData = {
      id: user.uuid,
      username: user.username,
      email: user.email,
      role: user.role,
      status: user.status,
      lastLogin: user.last_login,
      createdAt: user.created_at,
      updatedAt: user.updated_at
    };

    res.json({
      success: true,
      user: userData
    });
  } catch (error) {
    console.error('Error retrieving user:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving user',
      error: error.message 
    });
  }
};

module.exports = getUserById;