// src/middleware/compressionMiddleware.js
const expressCompression = require('express-compression');

const compressionMiddleware = expressCompression({
  // Enable Brotli compression
  brotli: {
    enabled: true,
    // Compression level (0-11), where 11 is maximum compression
    params: {
      [expressCompression.BROTLI_PARAM_QUALITY]: 11,
    }
  },
  // Keep Gzip for fallback with maximum compression
  gzip: {
    enabled: true,
    params: {
      level: 9 // Maximum Gzip compression level (0-9)
    }
  },
  // Custom filter to determine when to apply compression
  filter: (req, res) => {
    if (req.headers['x-no-compression']) {
      return false;
    }
    
    // Always compress JSON responses even for small payloads
    const contentType = res.getHeader('Content-Type');
    if (contentType && contentType.includes('application/json')) {
      return true;
    }
    
    // For other content types, use default filter logic
    return req.headers['accept-encoding'];
  },
  // Threshold for compression in bytes (512 bytes)
  threshold: 512
});

module.exports = compressionMiddleware;