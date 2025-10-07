// src/controllers/users/deleteUser.js
const User = require('../../models/user');
const Client = require('../../models/clients');

const deleteUser = async (req, res) => {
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

    // Only admins can delete users
    if (req.user.role !== 'admin') {
      return res.status(403).json({ 
        message: 'Access denied. Only admins can delete users.' 
      });
    }

    // Find the user to delete
    const user = await User.findOne({
      where: {
        uuid: userId,
        client_id: client.id
      }
    });

    if (!user) {
      return res.status(404).json({ 
        message: 'User not found' 
      });
    }

    // Check if user is trying to delete themselves
    if (req.user.userId === userId) {
      return res.status(400).json({ 
        message: 'Cannot delete your own account' 
      });
    }

    // Delete the user
    await user.destroy();

    res.json({
      success: true,
      message: 'User deleted successfully',
      userId: userId
    });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error deleting user',
      error: error.message 
    });
  }
};

module.exports = deleteUser;