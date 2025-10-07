const express = require('express');
const router = express.Router();
const getAllPosts = require('../controllers/posts/getAllPosts');
const getPostBySlug = require('../controllers/posts/getPost');
const getPostsByCategory = require('../controllers/posts/getPostsByCategory');
const getPostsByTag = require('../controllers/posts/getPostsByTag');
const createPost = require('../controllers/posts/createPost');
const editPost = require('../controllers/posts/editPost');
const deletePost = require('../controllers/posts/deletePost');

// Get All Posts
router.get('/', getAllPosts);

// Get Post by Slug
router.get('/slug/:slug', getPostBySlug);

// Get Posts by Category
router.get('/category/:categorySlug', getPostsByCategory);

// Get Posts by Tag
router.get('/tag/:tagSlug', getPostsByTag);

// Create a new post - using "upload" as the endpoint name
router.post('/upload', createPost);

// Edit post
router.put('/:postId', editPost);

// Delete post
router.delete('/:postId', deletePost);

module.exports = router;