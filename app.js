const express = require('express');
const cors = require('cors');
const path = require('path');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');
const sequelize = require('./src/config/db.config');
const authRoutes = require('./src/routes/auth');
const postsRoutes = require('./src/routes/posts');
const categoriesRoutes = require('./src/routes/categories');
const tagsRoutes = require('./src/routes/tags'); // Add tags routes
const mediaRoutes = require('./src/routes/media'); // Add media routes
const clientRoutes = require('./src/routes/client');
const dashboardRoutes =require('./src/routes/dashboard')
const combinedAuthMiddleware = require('./src/middleware/combinedAuthMiddleware');
const compressionMiddleware = require('./src/middleware/compressionMiddleware');
const analyticsRoutes=require('./src/routes/analytics');
const userRoutes = require('./src/routes/users');
const migrationRoutes = require('./src/routes/migration');
const faqRoutes = require('./src/routes/faqs');

const aiRoutes = require('./src/routes/ai'); // // Fixed: Added missing dot
const app = express();
const PORT = process.env.PORT || 3003;

// Add a test route to debug
app.get('/api/test', (req, res) => {
  res.json({ message: 'Test route works!' });
});

// Load Swagger document
const swaggerDocument = YAML.load(path.join(__dirname, 'docs/swagger.yaml'));

// CORS setup for localhost:3000
app.use(cors());

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(compressionMiddleware); // Enable compression globally

// Serve Swagger UI
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument, {
  explorer: true,
  customCss: '.swagger-ui .topbar { display: none }',
  swaggerOptions: {
    docExpansion: 'list',
    filter: true,
    showRequestDuration: true
  }
}));

// Also keep the static file serving for backward compatibility
app.use('/docs', express.static(path.join(__dirname, 'docs')));

// Open auth routes - login and client registration don't need authentication
app.use('/api/auth', authRoutes);

// Protected routes - require authentication
// The combinedAuthMiddleware will handle both Bearer token and API key
app.use('/api', combinedAuthMiddleware);

// Register all API routes
app.use('/api/categories', categoriesRoutes);
app.use('/api/tags', tagsRoutes); // Register tags routes
app.use('/api/media', mediaRoutes); // Register media routes
app.use('/api/posts', postsRoutes);
app.use('/api/users', userRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/client', clientRoutes); 
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/analytics',analyticsRoutes);
app.use('/api/migration', migrationRoutes);
app.use('/api/faqs', faqRoutes);// Fixed: Added missing forward slash
 
// Basic route
app.get('/', (req, res) => {
  res.send('Database connection is working!');
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'production' ? {} : err.message
  });
});

// Sync database connection
sequelize.sync()
  .then(() => {
    console.log('Database synchronized successfully');
    
    // Start the server
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
      console.log(`Swagger documentation available at http://localhost:${PORT}/api-docs`);
      console.log(`Static Swagger UI available at http://localhost:${PORT}/docs/swagger-ui.html`);
    });
  })
  .catch((error) => {
    console.error('Unable to connect to the database:', error);
  });

module.exports = app;