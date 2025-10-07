const express = require('express');
const router = express.Router();
const createCategory = require('../controllers/categories/createCategory');
const getAllCategories = require('../controllers/categories/getAllCategories');
const getCategoryById = require('../controllers/categories/getCategoryById');
const editCategory = require('../controllers/categories/editCategory');
const deleteCategory = require('../controllers/categories/deleteCategory');

// Get all categories
router.get('/', getAllCategories);

// Get category by ID
router.get('/:categoryId', getCategoryById);

// Create a new category
router.post('/add', createCategory);

// Edit an existing category
router.put('/:categoryId', editCategory);

// Delete a category
router.delete('/:categoryId', deleteCategory);

module.exports = router;