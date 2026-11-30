import apiRequest from './apiRequest';
 
/**
 * Generate a tailored 3-paragraph cover letter draft
 * @param {Object} payload - { resumeText, candidateName?, tone?, job: { title, company, description, requirements } }
 * @param {string} token
 * @returns {Promise<{ coverLetter: string, paragraphs: string[], source: 'ai'|'template' }>}
 */
export function generateCoverLetter(payload, token) {
  return apiRequest('/ai/cover-letter', token, { method: 'POST', body: payload });
}
 