const express = require('express');
const router = express.Router();
const getDashboardStats = require('../controllers/dashboard/getDashboardStats');

router.get('/stats',getDashboardStats);

module.exports = router;