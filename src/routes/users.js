// src/routes/users.js
const express = require('express');
const router = express.Router();
const getAllUsers = require('../controllers/users/getAllUsers');
const getUserById = require('../controllers/users/getUserById');
const editUser = require('../controllers/users/editUser');
const deleteUser = require('../controllers/users/deleteUser');

// Get all users
router.get('/', getAllUsers);

// Get user by ID
router.get('/:userId', getUserById);

// Edit user
router.put('/:userId', editUser);

// Delete user
router.delete('/:userId', deleteUser);

module.exports = router;