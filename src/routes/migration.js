// src/routes/migration.js
const express = require('express');
const router = express.Router();
const wordpressImport = require('../controllers/migration/wordpressImport');

// Import posts from WordPress
router.post('/import-wordpress', wordpressImport.importFromWordPress);

// Get import status and statistics
router.get('/import-status', wordpressImport.getImportStatus);

// Get detailed import history with filtering
router.get('/import-history', wordpressImport.getImportHistory);

// Clean up old failed import logs
router.post('/cleanup-logs', wordpressImport.cleanupImportLogs);

module.exports = router;