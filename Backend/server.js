const express = require('express');
const cors = require('cors');
require('dotenv').config();

const db = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const resumeRoutes = require('./routes/resumeRoutes');
const jobRoutes = require('./routes/jobRoutes');
const companyRoutes = require('./routes/companyRoutes');
const profileRoutes = require('./routes/profileRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const mockInterviewRoutes = require('./routes/mockInterviewRoutes');
const aiRoutes = require('./routes/aiRoutes');
const companyReviewRoutes = require('./routes/companyReviewRoutes');
const DeadlineService = require('./services/deadlineService');

const app = express();
const PORT = process.env.PORT || 5500;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logger middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res
    .status(200)
    .json({ status: 'OK', message: 'CareerConnect Backend API is running' });
});

// Authentication Routes
app.use('/api/auth', authRoutes);

// Resume Routes
app.use('/api/resumes', resumeRoutes);

// Job Posting Routes
app.use('/api/jobs', jobRoutes);

// Company Page Routes
app.use('/api/companies', companyRoutes);

// Conversation and Message Routes
const messageRoutes = require('./routes/messageRoutes');

// Notification Routes
app.use('/api/notifications', notificationRoutes);
app.use('/api/conversations', messageRoutes);

// Profile Management Routes
app.use('/api/profile', profileRoutes);

// Application Routes
app.use('/api/applications', applicationRoutes);

// US-19: Interview Review Hub
app.use('/api/company-reviews', companyReviewRoutes);

// Automated Mock Interview Routes
app.use('/api/mock-interviews', mockInterviewRoutes);
app.use('/api/interviews', mockInterviewRoutes);

// GenAI Routes (cover letter generation)
app.use('/api/ai', aiRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Global Error Handler
app.use((err, req, res, _next) => {
  console.error('Unhandled Error:', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

// Initialize DB and Start Server
db.initDb()
  .then(() => {
    // Check immediately on startup, then poll for upcoming deadlines.
    DeadlineService.checkExpiringSavedJobs();

    app.listen(PORT, () => {
      console.log(
        `🚀 CareerConnect Backend Server running on http://localhost:${PORT}`
      );

      setInterval(
        () => {
          DeadlineService.checkExpiringSavedJobs();
        },
        15 * 60 * 1000
      );
    });
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });

module.exports = app;
