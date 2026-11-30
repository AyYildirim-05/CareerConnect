
const express = require('express');
const router = express.Router();

const CompanyReviewController = require(
  '../controllers/companyReviewController'
);

const {
  authenticateToken,
  authorizeRoles
} = require('../middleware/authMiddleware');

// US-19: Interview Review Hub

// Public anonymous interview reviews
router.get(
  '/company/:companyId',
  CompanyReviewController.listByCompany
);

// All remaining routes require authentication
router.use(authenticateToken);

// Only Job Seekers can manage interview reviews
router.use(authorizeRoles('Job Seeker'));

// Check interview review eligibility
router.get(
  '/eligibility/:companyId',
  CompanyReviewController.checkEligibility
);

// Submit an anonymous interview review
router.post(
  '/',
  CompanyReviewController.create
);

// Update an existing review
router.put(
  '/:id',
  CompanyReviewController.update
);

// Delete an existing review
router.delete(
  '/:id',
  CompanyReviewController.delete
);

module.exports = router;
