
import apiRequest from './apiRequest';

/**
 * US-19: Interview Review Hub
 *
 * API service for anonymous interview reviews.
 */

/**
 * Fetch public anonymous reviews and company statistics.
 */
export function fetchCompanyReviews(companyId, token) {
  return apiRequest(
    `/company-reviews/company/${encodeURIComponent(companyId)}`,
    token
  );
}

/**
 * Check whether the current job seeker can submit a review.
 */
export function fetchReviewEligibility(companyId, token) {
  return apiRequest(
    `/company-reviews/eligibility/${encodeURIComponent(companyId)}`,
    token
  );
}

/**
 * Submit a new anonymous interview review.
 */
export function createCompanyReview(reviewData, token) {
  return apiRequest('/company-reviews', token, {
    method: 'POST',
    body: reviewData
  });
}

/**
 * Update an existing review owned by the current user.
 */
export function updateCompanyReview(reviewId, reviewData, token) {
  return apiRequest(
    `/company-reviews/${encodeURIComponent(reviewId)}`,
    token,
    {
      method: 'PUT',
      body: reviewData
    }
  );
}

/**
 * Delete an existing review owned by the current user.
 */
export function deleteCompanyReview(reviewId, token) {
  return apiRequest(
    `/company-reviews/${encodeURIComponent(reviewId)}`,
    token,
    {
      method: 'DELETE'
    }
  );
}
