// src/controllers/users/getAllUsers.js
const User = require('../../models/user');
const Client = require('../../models/clients');

const getAllUsers = async (req, res) => {
  try {
    // Get client ID from request - works for both token auth and API key auth
    const clientId = req.user.clientId;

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

    // Check if user has admin role
    if (req.user.role !== 'admin' && req.user.role !== 'api') {
      return res.status(403).json({ 
        message: 'Only admin users can view all users' 
      });
    }

    // Get all users for this client
    const users = await User.findAll({
      where: {
        client_id: client.id
      },
      attributes: ['uuid', 'username', 'email', 'role', 'status', 'last_login', 'created_at', 'updated_at'],
      order: [['created_at', 'DESC']]
    });

    // Format the response
    const formattedUsers = users.map(user => ({
      id: user.uuid,
      username: user.username,
      email: user.email,
      role: user.role,
      status: user.status,
      lastLogin: user.last_login,
      createdAt: user.created_at,
      updatedAt: user.updated_at
    }));

    res.json({
      success: true,
      users: formattedUsers
    });
  } catch (error) {
    console.error('Error retrieving users:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error retrieving users',
      error: error.message 
    });
  }
};

module.exports = getAllUsers;