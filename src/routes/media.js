// src/routes/media.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const uploadMedia = require('../controllers/media/uploadMedia');
const getAllMedia = require('../controllers/media/getAllMedia');
const deleteMedia = require('../controllers/media/deleteMedia');
const getMediaById = require('../controllers/media/getMediaById'); 

// Configure multer for file uploads
const upload = multer({ dest: 'uploads/' }); // Temporary storage

// Get all media
router.get('/', getAllMedia);

router.get('/:mediaId', getMediaById); // Add this new row

// Upload new media - add multer middleware
router.post('/upload', upload.single('file'), uploadMedia);

// Delete media
router.delete('/:mediaId', deleteMedia);

module.exports = router;