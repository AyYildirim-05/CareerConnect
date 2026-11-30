const express = require('express');
const router = express.Router();
const JobController = require('../controllers/jobController');
const SavedJobController = require('../controllers/savedJobController');
const JobMatchController = require('../controllers/jobMatchController');
const ApplicationController = require('../controllers/applicationController');
const {
  authenticateToken,
  authorizeRoles
} = require('../middleware/authMiddleware');

// All job routes require a logged-in user
router.use(authenticateToken);

// Any logged-in user: browse active (published) job listings
router.get('/', JobController.listPublished);

// Recruiter only: own postings, including drafts
// (must be declared before '/:id' so "mine" isn't treated as an id)
router.get('/mine', authorizeRoles('Recruiter'), JobController.listMine);

// Saved jobs list (also before '/:id' so "saved" isn't treated as an id)
router.get('/saved', SavedJobController.listMine);

// AI-ranked job recommendations sorted from 100% down to 0% (Job Seekers only)
router.get(
  '/recommendations',
  authorizeRoles('Job Seeker'),
  JobMatchController.getRecommendedJobs
);

router.get('/:id', JobController.getById);

// Recruiter only: view and filter applicants for a job posting
router.get(
  '/:id/applicants',
  authorizeRoles('Recruiter'),
  ApplicationController.listByJob
);

// AI Compatibility Match & Gap Analysis (Task 9.2)
router.get('/:id/match', JobMatchController.getMatchAnalysis);
router.post('/:id/match', JobMatchController.getMatchAnalysis);

// Bookmark / un-bookmark a job
router.post('/:id/save', SavedJobController.save);
router.delete('/:id/save', SavedJobController.unsave);

// Recruiter only: create, edit, publish, delete
router.post('/', authorizeRoles('Recruiter'), JobController.create);
router.put('/:id', authorizeRoles('Recruiter'), JobController.update);
router.patch(
  '/:id/publish',
  authorizeRoles('Recruiter'),
  JobController.publish
);
router.delete('/:id', authorizeRoles('Recruiter'), JobController.remove);

module.exports = router;
