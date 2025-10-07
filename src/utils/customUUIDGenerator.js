const crypto = require('crypto');

function generateCustomUUID(prefix = '') {
  const baseUUID = crypto.randomUUID();
  
  if (prefix) {
    const parts = baseUUID.split('-');
    parts[0] = prefix;
    return parts.join('-');
  }
  
  return baseUUID;
}

module.exports = generateCustomUUID;