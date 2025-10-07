// src/routes/faqs.js
const express = require('express');
const router = express.Router();
const {
  getAllFAQs,
  getFAQById,
  createFAQ,
  updateFAQ,
  deleteFAQ,
  updateFAQOrder
} = require('../controllers/faqController');

// Get all FAQs with optional filtering
// Query params: page, limit, postSlug, status, featured, search
router.get('/', getAllFAQs);

// Get FAQ by ID
router.get('/:faqId', getFAQById);

// Create new FAQ
router.post('/', createFAQ);

// Update FAQ
router.put('/:faqId', updateFAQ);

// Delete FAQ
router.delete('/:faqId', deleteFAQ);

// Bulk update FAQ display order
router.patch('/reorder', updateFAQOrder);

module.exports = router;