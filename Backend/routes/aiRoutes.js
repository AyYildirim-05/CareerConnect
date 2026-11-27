const express = require('express');
const { sanitizeCoverLetterInput, resolveProfile, flattenProfile } = require('../services/sanitize');
const { createRateLimiter } = require('../middleware/rateLimitMiddleware');
const { generateCoverLetter } = require('../services/coverLetterService');
const ResumeParserService = require('../services/resumeParserService');

const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

// 10 generations per user per hour, plus a short burst guard.
const hourlyLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: 'Cover letter limit reached (10 per hour). Please try again later.'
});
const burstLimiter = createRateLimiter({
  windowMs: 10 * 1000,
  max: 2,
  message: 'Please wait a few seconds before generating again.'
});

// POST /api/ai/cover-letter
router.post(
  '/cover-letter',
  authenticateToken,
  authorizeRoles('Job Seeker'),
  burstLimiter,
  hourlyLimiter,
  async (req, res) => {
  // The client may send the saved resume profile (JSON); convert it with the existing parser helper.
  let body = req.body || {};
  const hasText = typeof body.resumeText === 'string' && body.resumeText.trim().length > 0;
  const profile = hasText ? null : resolveProfile(body.resumeProfile);
  if (profile) {
    let text = '';
    try {
      text = ResumeParserService.profileToText(profile);
    } catch (e) {
      text = '';
    }
    if (text.trim().length < 50) text = flattenProfile(profile); // unusual profile shape
    const info = profile.personalInfo || {};
    body = { ...body, resumeText: text, candidateName: body.candidateName || info.fullName || '' };
  }

  const { errors, value } = sanitizeCoverLetterInput(body);
  if (errors.length) {
    return res.status(400).json({ error: errors[0], errors });
  }

  try {
    const { paragraphs, source } = await generateCoverLetter(value);
    res.status(200).json({
      coverLetter: paragraphs.join('\n\n'),
      paragraphs,
      source
    });
  } catch (err) {
    console.error('Cover letter generation failed:', err.message);
    const busy = err.status === 429 || err.status === 503;
    const payload = {
      error: busy
        ? 'The AI service is busy right now. Please try again in a minute.'
        : 'Could not generate a cover letter right now. Please try again.'
    };
    if (process.env.NODE_ENV !== 'production') payload.detail = err.message;
    res.status(busy ? 503 : 502).json(payload);
  }
  }
);

module.exports = router;