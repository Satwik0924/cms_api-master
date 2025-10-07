// src/routes/ai.js
const express = require('express');
const router = express.Router();
const generateBlogContent = require('../controllers/ai/generateBlogContent');

// Generate blog content using AI
router.post('/generate-blog', generateBlogContent);

module.exports = router;