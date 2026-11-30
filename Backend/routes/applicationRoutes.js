const express = require('express');
const router = express.Router();
const ApplicationController = require('../controllers/applicationController');
const {
  authenticateToken,
  authorizeRoles
} = require('../middleware/authMiddleware');

// All application routes require authentication
router.use(authenticateToken);

// Job Seeker endpoints
router.post('/', authorizeRoles('Job Seeker'), ApplicationController.submit);
router.get(
  '/mine',
  authorizeRoles('Job Seeker'),
  ApplicationController.listMine
);
router.get(
  '/stats',
  authorizeRoles('Job Seeker'),
  ApplicationController.getStats
);
router.get(
  '/:id/job-details',
  authorizeRoles('Job Seeker'),
  ApplicationController.getArchivedJobDetails
);
router.delete(
  '/job/:jobId',
  authorizeRoles('Job Seeker'),
  ApplicationController.withdraw
);
router.delete(
  '/:id',
  authorizeRoles('Job Seeker'),
  ApplicationController.withdraw
);

// Recruiter pipeline endpoints
router.get(
  '/notification-templates',
  authorizeRoles('Recruiter'),
  ApplicationController.getNotificationTemplates
);
router.patch(
  '/:id/status',
  authorizeRoles('Recruiter'),
  ApplicationController.updateStatus
);
router.get(
  '/job/:jobId',
  authorizeRoles('Recruiter'),
  ApplicationController.listByJob
);
router.post(
  '/job/:jobId/close',
  authorizeRoles('Recruiter'),
  ApplicationController.closeJob
);
router.get(
  '/:id/applicant',
  authorizeRoles('Recruiter'),
  ApplicationController.viewApplicant
);
router.get(
  '/:id/notes',
  authorizeRoles('Recruiter'),
  ApplicationController.listNotes
);
router.post(
  '/:id/notes',
  authorizeRoles('Recruiter'),
  ApplicationController.addNote
);

module.exports = router;
