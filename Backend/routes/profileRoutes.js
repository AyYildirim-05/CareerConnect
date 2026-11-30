const express = require('express');
const router = express.Router();

const {
  authenticateToken,
  authorizeRoles
} = require('../middleware/authMiddleware');

const {
  getProfile,
  updateProfile
} = require('../controllers/profileController');

const upload = require('../middleware/uploadMiddleware');

const {
  uploadProfileResume,
  previewProfileResume,
  deleteProfileResume
} = require('../controllers/profileResumeController');

router.use(authenticateToken);

// Personal profile routes for both Job Seekers and Recruiters.
router.get('/', authorizeRoles('Job Seeker', 'Recruiter'), getProfile);
router.put('/', authorizeRoles('Job Seeker', 'Recruiter'), updateProfile);

// PDF resume management (Job Seekers only).
router.post(
  '/resume',
  authorizeRoles('Job Seeker'),
  upload.single('resume'),
  uploadProfileResume
);
router.get('/resume', authorizeRoles('Job Seeker'), previewProfileResume);
router.delete('/resume', authorizeRoles('Job Seeker'), deleteProfileResume);

module.exports = router;
