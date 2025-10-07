// src/controllers/users/editUser.js
const User = require('../../models/user');
const Client = require('../../models/clients');

const editUser = async (req, res) => {
  try {
    // Get client ID from request
    const clientId = req.user.clientId;
    const { userId } = req.params;
    
    // Validate input
    const { 
      username, 
      email, 
      password, 
      role,
      status
    } = req.body;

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

    // Verify if the user has permission to edit
    // Only admins can edit other users, and users can edit themselves
    if (req.user.role !== 'admin' && req.user.userId !== userId) {
      return res.status(403).json({ 
        message: 'Access denied. Only admins can edit other users.' 
      });
    }

    // Find the user to update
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

    // Check if email is being changed and if it already exists
    if (email && email !== user.email) {
      const existingUser = await User.findOne({
        where: {
          email: email,
          client_id: client.id,
          uuid: { [require('sequelize').Op.ne]: userId } // Not the current user
        }
      });

      if (existingUser) {
        return res.status(400).json({
          message: 'Email already in use'
        });
      }
    }

    // Build update object with only provided fields
    const updateData = {};
    if (username) updateData.username = username;
    if (email) updateData.email = email;
    if (password) updateData.password = password;
    
    // Only admins can change role and status
    if (req.user.role === 'admin') {
      if (role) updateData.role = role;
      if (status) updateData.status = status;
    }

    // Update the user
    await user.update(updateData);

    // Fetch the updated user data
    const updatedUser = await User.findOne({
      where: {
        uuid: userId,
        client_id: client.id
      },
      attributes: ['uuid', 'username', 'email', 'role', 'status', 'last_login', 'created_at', 'updated_at']
    });

    // Format the response
    const userData = {
      id: updatedUser.uuid,
      username: updatedUser.username,
      email: updatedUser.email,
      role: updatedUser.role,
      status: updatedUser.status,
      lastLogin: updatedUser.last_login,
      createdAt: updatedUser.created_at,
      updatedAt: updatedUser.updated_at
    };

    res.json({
      success: true,
      message: 'User updated successfully',
      user: userData
    });
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error updating user',
      error: error.message 
    });
  }
};

module.exports = editUser;