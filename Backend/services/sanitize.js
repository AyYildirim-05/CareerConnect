/**
 * Input sanitization for the cover letter pipeline.
 * User-supplied text ends up inside an LLM prompt, so we strip markup and control
 * characters, cap lengths, and neutralise the delimiter tags used by the prompt.
 */

const LIMITS = {
  resumeText: 12000,
  jobTitle: 200,
  company: 200,
  jobDescription: 8000,
  requirements: 4000,
  candidateName: 100,
  tone: 30,
  draft: 6000
};

const ALLOWED_TONES = ['professional', 'enthusiastic', 'concise'];

function stripControlChars(s) {
  // keep \n and \t, drop other control chars
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

function stripHtml(s) {
  return s
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ');
}

// Prevent user text from closing/opening the prompt's own delimiter tags.
function neutraliseDelimiters(s) {
  return s.replace(
    /<\/?\s*(resume|job_posting|instructions|system|draft)[^>]*>/gi,
    ' '
  );
}

function cleanText(value, maxLen) {
  if (value === undefined || value === null) return '';
  let s = typeof value === 'string' ? value : String(value);
  s = stripControlChars(s);
  s = stripHtml(s);
  s = neutraliseDelimiters(s);
  s = s
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

/**
 * Validate and sanitize the request body.
 * @returns {{ errors: string[], value: Object }}
 */
function sanitizeCoverLetterInput(body = {}) {
  const job = body.job && typeof body.job === 'object' ? body.job : {};
  const value = {
    resumeText: cleanText(body.resumeText, LIMITS.resumeText),
    candidateName: cleanText(body.candidateName, LIMITS.candidateName),
    // Optional: the seeker's own letter to enhance instead of writing from scratch
    draft: cleanText(body.draft, LIMITS.draft),
    job: {
      title: cleanText(job.title, LIMITS.jobTitle),
      company: cleanText(job.company, LIMITS.company),
      description: cleanText(job.description, LIMITS.jobDescription),
      requirements: cleanText(job.requirements, LIMITS.requirements)
    },
    tone: ALLOWED_TONES.includes(String(body.tone || '').toLowerCase())
      ? String(body.tone).toLowerCase()
      : 'professional'
  };

  const errors = [];
  if (value.resumeText.length < 50) {
    errors.push('Resume text is required (at least 50 characters).');
  }
  if (!value.job.title) errors.push('Job title is required.');
  if (value.job.description.length < 30 && value.job.requirements.length < 30) {
    errors.push('Job description or requirements are required.');
  }
  return { errors, value };
}

// ---- resume profile helpers ------------------------------------------------

const PROFILE_KEYS = [
  'personalInfo',
  'workExperience',
  'education',
  'projects',
  'skills'
];

/** Find the resume profile object, even if it is wrapped like { success, profile: {...} }. */
function resolveProfile(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  if (PROFILE_KEYS.some((k) => k in obj)) return obj;
  for (const v of Object.values(obj)) {
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      PROFILE_KEYS.some((k) => k in v)
    )
      return v;
  }
  return null;
}

const NOISE_KEYS = new Set([
  'id',
  'uid',
  'userId',
  'createdAt',
  'updatedAt',
  'metadata',
  'email',
  'phone'
]);
const humanize = (k) =>
  k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');

/** Generic "Label: value" flattening, used if the standard converter yields too little text. */
function flattenProfile(node) {
  if (node === null || node === undefined || node === '') return '';
  if (typeof node !== 'object') return String(node);
  if (Array.isArray(node)) {
    const parts = node.map(flattenProfile).filter(Boolean);
    return node.every((n) => typeof n !== 'object')
      ? parts.join(', ')
      : parts.map((x) => `- ${x.replace(/\n/g, '; ')}`).join('\n');
  }
  return Object.entries(node)
    .filter(([k]) => !NOISE_KEYS.has(k))
    .map(([k, v]) => {
      const t = flattenProfile(v);
      return t ? `${humanize(k)}: ${t}` : '';
    })
    .filter(Boolean)
    .join('\n');
}

module.exports = {
  resolveProfile,
  flattenProfile,
  sanitizeCoverLetterInput,
  cleanText,
  ALLOWED_TONES,
  LIMITS
};
