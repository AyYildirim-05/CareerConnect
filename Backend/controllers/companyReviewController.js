
const CompanyReviewModel = require(
  '../models/companyReviewModel'
);

const CompanyModel = require(
  '../models/companyModel'
);

const ApplicationModel = require(
  '../models/applicationModel'
);

const JobPostingModel = require(
  '../models/jobPostingModel'
);

/**
 * Resolve the company associated with an application.
 * Supports older applications without companyId.
 */
async function getApplicationCompanyId(application) {
  if (application.companyId) {
    return String(application.companyId);
  }

  const job = await JobPostingModel.findById(
    application.jobId
  );

  return job?.companyId
    ? String(job.companyId)
    : null;
}

function handleError(res, error) {
  switch (error.code) {
    case 'VALIDATION_ERROR':
      return res.status(400).json({
        error: error.message,
        errors: error.errors
      });

    case 'NOT_FOUND':
      return res.status(404).json({
        error: error.message
      });

    case 'FORBIDDEN':
      return res.status(403).json({
        error: error.message
      });

    case 'DUPLICATE_REVIEW':
      return res.status(409).json({
        error: error.message
      });

    default:
      console.error(
        'CompanyReviewController error:',
        error
      );

      return res.status(500).json({
        error: 'Unable to process interview review.'
      });
  }
}

class CompanyReviewController {
  /**
   * GET /api/company-reviews/company/:companyId
   *
   * Public anonymous reviews.
   */
  static async listByCompany(req, res) {
    try {
      const { companyId } = req.params;

      const company = await CompanyModel.findById(
        companyId
      );

      if (!company) {
        return res.status(404).json({
          error: 'Company not found.'
        });
      }

      const reviews =
        await CompanyReviewModel.findByCompany(
          companyId
        );

      const total = reviews.length;

      const averageDifficulty = total
        ? Number(
            (
              reviews.reduce(
                (sum, review) =>
                  sum + review.difficulty,
                0
              ) / total
            ).toFixed(1)
          )
        : null;

      const averageRounds = total
        ? Number(
            (
              reviews.reduce(
                (sum, review) =>
                  sum + review.roundCount,
                0
              ) / total
            ).toFixed(1)
          )
        : null;

      const distribution = {
        1: 0,
        2: 0,
        3: 0,
        4: 0,
        5: 0
      };

      reviews.forEach(review => {
        distribution[review.difficulty]++;
      });

      return res.status(200).json({
        reviews: reviews.map(review =>
          CompanyReviewModel.toPublic(review)
        ),
        summary: {
          total,
          averageDifficulty,
          averageRounds,
          distribution
        }
      });
    } catch (error) {
      return handleError(res, error);
    }
  }

  /**
   * GET /api/company-reviews/eligibility/:companyId
   *
   * Job seekers only.
   */
  static async checkEligibility(req, res) {
    try {
      const userId = req.user.id;
      const { companyId } = req.params;

      const company = await CompanyModel.findById(
        companyId
      );

      if (!company) {
        return res.status(404).json({
          error: 'Company not found.'
        });
      }

      const applications =
        await ApplicationModel.findByUser(userId);

      const existingReviews =
        await CompanyReviewModel.findByUser(
          userId
        );

      const reviewedIds = new Set(
        existingReviews.map(review =>
          String(review.applicationId)
        )
      );

      const eligibleApplications = [];

      for (const application of applications) {
        if (
          String(application.userId) !==
          String(userId)
        ) {
          continue;
        }

        if (application.status !== 'Interview') {
          continue;
        }

        const associatedCompanyId =
          await getApplicationCompanyId(
            application
          );

        if (
          associatedCompanyId !== String(companyId)
        ) {
          continue;
        }

        if (
          reviewedIds.has(String(application.id))
        ) {
          continue;
        }

        eligibleApplications.push({
          id: application.id,
          jobTitle:
            application.jobTitle || 'Interview',
          status: application.status
        });
      }

      const myReviews = existingReviews
        .filter(
          review =>
            String(review.companyId) ===
            String(companyId)
        )
        .map(review =>
          CompanyReviewModel.toPublic(review)
        );

      return res.status(200).json({
        eligible: eligibleApplications.length > 0,
        applications: eligibleApplications,
        myReviews
      });
    } catch (error) {
      return handleError(res, error);
    }
  }

  /**
   * POST /api/company-reviews
   *
   * Submit an anonymous interview review.
   */
  static async create(req, res) {
    try {
      const userId = req.user.id;

      const {
        companyId,
        applicationId,
        difficulty,
        roundCount,
        notes
      } = req.body || {};

      if (
        typeof companyId !== 'string' ||
        !companyId.trim() ||
        typeof applicationId !== 'string' ||
        !applicationId.trim() ||
        companyId.includes('/') ||
        applicationId.includes('/')
      ) {
        return res.status(400).json({
          error:
            'Company ID and application ID are required.'
        });
      }

      const company = await CompanyModel.findById(
        companyId
      );

      if (!company) {
        return res.status(404).json({
          error: 'Company not found.'
        });
      }

      const application =
        await ApplicationModel.findById(
          applicationId
        );

      if (
        !application ||
        String(application.userId) !==
          String(userId)
      ) {
        return res.status(404).json({
          error: 'Application not found.'
        });
      }

      if (application.status !== 'Interview') {
        return res.status(403).json({
          error:
            'Only applications with Interview status can be reviewed.'
        });
      }

      const associatedCompanyId =
        await getApplicationCompanyId(application);

      if (
        associatedCompanyId !== String(companyId)
      ) {
        return res.status(403).json({
          error:
            'This application does not belong to the selected company.'
        });
      }

      const review =
        await CompanyReviewModel.create({
          companyId,
          applicationId,
          userId,
          fields: {
            difficulty,
            roundCount,
            notes
          }
        });

      return res.status(201).json({
        message:
          'Your anonymous interview review has been submitted.',
        review: CompanyReviewModel.toPublic(review)
      });
    } catch (error) {
      return handleError(res, error);
    }
  }

  /**
   * PUT /api/company-reviews/:id
   *
   * Update the current user's own review.
   */
  static async update(req, res) {
    try {
      const { id } = req.params;

      const {
        difficulty,
        roundCount,
        notes
      } = req.body || {};

      const review =
        await CompanyReviewModel.update(
          id,
          req.user.id,
          {
            difficulty,
            roundCount,
            notes
          }
        );

      return res.status(200).json({
        message: 'Interview review updated.',
        review: CompanyReviewModel.toPublic(review)
      });
    } catch (error) {
      return handleError(res, error);
    }
  }

  /**
   * DELETE /api/company-reviews/:id
   *
   * Delete the current user's own review.
   */
  static async delete(req, res) {
    try {
      await CompanyReviewModel.delete(
        req.params.id,
        req.user.id
      );

      return res.status(200).json({
        message: 'Interview review deleted.'
      });
    } catch (error) {
      return handleError(res, error);
    }
  }
}

module.exports = CompanyReviewController;
