// src/routes/client.js
const express = require('express');
const router = express.Router();
const getClientInfo = require('../controllers/clients/getClientInfo');

// Get client information and API documentation
// This endpoint requires x-api-key authentication
router.get('/info', getClientInfo);

module.exports = router;