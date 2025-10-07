// src/controllers/authController.js
const Client = require('../models/clients');
const User = require('../models/user');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const generateCustomUUID = require('../utils/customUUIDGenerator');

// Client registration - no changes needed
exports.registerClient = async function(req, res) {
  try {
    const { 
      companyName, 
      contactName, 
      contactEmail, 
      subdomain,
      adminUsername,
      adminEmail,
      adminPassword
    } = req.body;

    // Validate input
    if (!companyName || !contactName || !contactEmail || !subdomain || 
        !adminUsername || !adminEmail || !adminPassword) {
      return res.status(400).json({ 
        message: 'All fields are required' 
      });
    }

    // Check if subdomain already exists
    const existingClient = await Client.findOne({ 
      where: { subdomain: subdomain } 
    });

    if (existingClient) {
      return res.status(400).json({ 
        message: 'Subdomain already exists' 
      });
    }

    // Create new client
    const newClient = await Client.create({
      uuid: generateCustomUUID('e3b2d763'),
      company_name: companyName,
      contact_name: contactName,
      contact_email: contactEmail,
      subdomain: subdomain,
      status: 'active',
      subscription_plan: 'free',
      subscription_status: 'trial'
    });

    // Store password as plaintext (no hashing)
    // Create admin user for the client
    const newUser = await User.create({
      uuid: generateCustomUUID('da9e1d2c'),
      client_id: newClient.id,
      username: adminUsername,
      email: adminEmail,
      password: adminPassword, // Using plaintext password
      role: 'admin',
      status: 'active'
    });

    res.status(201).json({ 
      message: 'Client and admin user created successfully',
      clientId: newClient.uuid,
      userId: newUser.uuid
    });
  } catch (error) {
    console.error('Client registration error:', error);
    res.status(500).json({ 
      message: 'Error in client registration',
      error: error.message 
    });
  }
};

// Updated user registration to use client ID from JWT token
exports.registerUser = async function(req, res) {
  try {
    const { 
      username, 
      email, 
      password, 
      role 
    } = req.body;

    // Validate input
    if (!username || !email || !password) {
      return res.status(400).json({ 
        message: 'Username, email, and password are required' 
      });
    }

    // Ensure client info is available from token (through middleware)
    if (!req.client) {
      return res.status(403).json({ 
        message: 'Client authentication required' 
      });
    }

    // Check if user has admin role
    if (req.user.role !== 'admin') {
      return res.status(403).json({ 
        message: 'Only admin users can register new users' 
      });
    }

    // Check if user email already exists
    const existingUser = await User.findOne({ 
      where: { email: email } 
    });

    if (existingUser) {
      return res.status(400).json({ 
        message: 'User email already exists' 
      });
    }

    // Store password as plaintext (no hashing)
    
    // Create new user with client_id from the authenticated request
    const newUser = await User.create({
      uuid: generateCustomUUID(),
      client_id: req.client.id, // Use client ID from JWT token
      username: username,
      email: email,
      password: password, // Using plaintext password
      role: role || 'viewer',
      status: 'active'
    });

    res.status(201).json({ 
      message: 'User created successfully',
      userId: newUser.uuid
    });
  } catch (error) {
    console.error('User registration error:', error);
    res.status(500).json({ 
      message: 'Error in user registration',
      error: error.message 
    });
  }
};

// Login - no major changes but adding more details in JWT
exports.login = async function(req, res) {
  try {
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({ 
        message: 'Email and password are required' 
      });
    }

    // Find user
    const user = await User.findOne({ 
      where: { email: email },
      include: [{ model: Client }]
    });

    if (!user) {
      return res.status(404).json({ 
        message: 'User not found' 
      });
    }

    // Using plaintext password comparison
    if (password !== user.password) {
      return res.status(401).json({ 
        message: 'Invalid credentials' 
      });
    }

    const expiresIn = 14400; // 1 hour

    // Generate JWT token with client information
    const token = jwt.sign(
      { 
        userId: user.uuid, 
        clientId: user.Client.uuid,
        role: user.role,
        username: user.username // Add username for better logging/tracking
      },
      process.env.JWT_SECRET || 'your-default-secret-key',
      { expiresIn: expiresIn }
    );

    // Update last login
    await user.update({ last_login: new Date() });

    res.status(200).json({ 
      message: 'Logged in successfully',
      token: token,
      expiresIn: expiresIn
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ 
      message: 'Error in login',
      error: error.message 
    });
  }
};