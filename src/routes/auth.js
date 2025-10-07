// src/routes/auth.js
const express = require('express');
const router = express.Router();
const authCtrl = require('../controllers/authController');
const combinedAuthMiddleware = require('../middleware/combinedAuthMiddleware'); // Change this line


router.post('/login', function(req, res) {
  authCtrl.login(req, res);
});

router.post('/register-client', function(req, res) {
  authCtrl.registerClient(req, res);
});

// Use combinedAuthMiddleware instead of authMiddleware
router.post('/register-user', combinedAuthMiddleware, function(req, res) {
  authCtrl.registerUser(req, res);
});

module.exports = router;