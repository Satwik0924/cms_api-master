// src/routes/analytics.js
const express = require('express');
const router = express.Router();
const { trackPageView, getPageViewsAnalytics } = require('../controllers/analytics/pageViews');

// Track a page view (can be called from client website)
router.post('/track', trackPageView);

// Get page views analytics for dashboard
router.get('/page-views', getPageViewsAnalytics);

module.exports = router;