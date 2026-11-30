import apiRequest from './apiRequest';

/**
 * Fetch the AI compatibility match score and 2-3 bullet gap analysis for a job posting
 * @param {string} jobId
 * @param {string} token
 * @returns {Promise<{ success: boolean, match: { jobId: string, jobTitle: string, provider: string, matchScore: number, matchedSkills: string[], missingSkills: string[], summaryBullets: string[] } }>}
 */
export function fetchJobMatch(jobId, token) {
  return apiRequest(`/jobs/${jobId}/match`, token, { method: 'GET' });
}

/**
 * Fetch all matching open jobs ranked by AI compatibility score (100 down to 0)
 * @param {string} token
 * @param {Object} [filters={}] - { keyword, location, type, workMode, limit, mode }
 */
export function fetchRecommendedJobs(token, filters = {}) {
  const params = new URLSearchParams();
  if (filters.keyword && filters.keyword.trim()) {
    params.append('keyword', filters.keyword.trim());
  }
  if (filters.location && filters.location.trim()) {
    params.append('location', filters.location.trim());
  }
  if (filters.category && filters.category.trim()) {
    params.append('category', filters.category.trim());
  }
  if (filters.type && filters.type.trim()) {
    params.append('type', filters.type.trim());
  }
  if (filters.workMode && filters.workMode.trim()) {
    params.append('workMode', filters.workMode.trim());
  }
  if (filters.limit !== undefined && filters.limit !== null) {
    params.append('limit', String(filters.limit));
  }
  if (filters.mode && filters.mode.trim()) {
    params.append('mode', filters.mode.trim());
  }
  const queryString = params.toString() ? `?${params.toString()}` : '';
  return apiRequest(`/jobs/recommendations${queryString}`, token, {
    method: 'GET'
  });
}

/**
 * Calculate compatibility match against an explicit custom profile/resume payload
 * @param {string} jobId
 * @param {Object} payload - { resumeProfile, resumeText, skills, useLlm }
 * @param {string} token
 */
export function analyzeCustomJobMatch(jobId, payload, token) {
  return apiRequest(`/jobs/${jobId}/match`, token, {
    method: 'POST',
    body: payload
  });
}
