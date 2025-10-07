const express = require('express');
const router = express.Router();
const createTag = require('../controllers/tags/createTag');
const getAllTags = require('../controllers/tags/getAllTags');
const editTag = require('../controllers/tags/editTag');
const getTagById = require('../controllers/tags/getTagById');
const deleteTag = require('../controllers/tags/deleteTag');

// Get all tags
router.get('/', getAllTags);

// Get tag by ID
router.get('/:tagId', getTagById);

// Create a new tag
router.post('/add', createTag);

// Edit a tag
router.put('/:tagId', editTag);

// Delete a tag
router.delete('/:tagId', deleteTag);

module.exports = router;