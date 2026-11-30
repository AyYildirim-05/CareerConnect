const { SYSTEM_PROMPT, buildUserPrompt } = require('./coverLetterPrompt');

// Uses the Gemini REST API (same GEMINI_API_KEY as the rest of the backend); no SDK needed.
const MODEL =
  process.env.COVER_LETTER_MODEL ||
  process.env.GEMINI_MODEL ||
  'gemini-3.6-flash';
const geminiUrl = (model) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

const GREETING = /^(dear|to whom|hello|hi)\b/i;
const SIGNOFF =
  /^(sincerely|best regards|kind regards|regards|best|respectfully|yours (truly|sincerely)|thank you[,.!]?$)/i;

function splitSentences(text) {
  return text.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [text];
}

/**
 * Normalise model output into exactly three body paragraphs.
 * Tolerates markdown, greetings/sign-offs, single-newline separation and merged text.
 */
function toThreeParagraphs(text) {
  const cleaned = String(text || '')
    .replace(/\r/g, '')
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/\*\*|__/g, '')
    .replace(/^#+\s*/gm, '')
    .trim();
  if (!cleaned) return [];

  const split = (re) =>
    cleaned
      .split(re)
      .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
      .filter(Boolean);

  let paras = split(/\n\s*\n/);
  if (paras.length < 3) {
    const byLine = split(/\n/);
    if (byLine.length >= 3) paras = byLine;
  }

  // drop greeting / sign-off lines (short paragraphs only)
  paras = paras.filter(
    (p) => !((GREETING.test(p) || SIGNOFF.test(p)) && p.length < 80)
  );

  if (paras.length > 3) {
    paras = [paras[0], paras.slice(1, -1).join(' '), paras[paras.length - 1]];
  } else if (paras.length < 3 && paras.length > 0) {
    // regroup all sentences into three roughly equal paragraphs
    const sentences = splitSentences(paras.join(' '))
      .map((x) => x.trim())
      .filter(Boolean);
    if (sentences.length >= 3) {
      const size = Math.ceil(sentences.length / 3);
      paras = [0, 1, 2]
        .map((i) => sentences.slice(i * size, (i + 1) * size).join(' '))
        .filter(Boolean);
    }
  }
  return paras;
}

/**
 * Reasoning ("thinking") is the usual cause of slow replies for a short task like this.
 * Override with GEMINI_THINKING_LEVEL (e.g. minimal | low | medium | high),
 * GEMINI_THINKING_BUDGET (token number, 0 = off) or GEMINI_THINKING_LEVEL=none to send nothing.
 */
function thinkingConfigFor(model) {
  const level = process.env.GEMINI_THINKING_LEVEL;
  const budget = process.env.GEMINI_THINKING_BUDGET;
  if (level && level.toLowerCase() === 'none') return null;
  if (budget !== undefined && budget !== '' && !Number.isNaN(Number(budget)))
    return { thinkingBudget: Number(budget) };
  if (level) return { thinkingLevel: level };
  if (/flash/i.test(model) && /2\.5/.test(model)) return { thinkingBudget: 0 };
  if (/^gemini-3\.6-flash(?:-|$)/i.test(model))
    return { thinkingLevel: 'minimal' };
  if (/gemini-3/i.test(model)) return { thinkingLevel: 'low' };
  return null;
}

function generationConfig(model = MODEL, { skipThinking = false } = {}) {
  const cfg = { temperature: 0.7, maxOutputTokens: 2048 };
  const thinking = skipThinking ? null : thinkingConfigFor(model);
  if (thinking) cfg.thinkingConfig = thinking;
  return cfg;
}

async function callModel(prompt, model = MODEL, opts = {}) {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timeoutMs = Number(process.env.COVER_LETTER_TIMEOUT_MS) || 20000;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(geminiUrl(model), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: generationConfig(model, opts)
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      // If this model rejects our thinking setting, retry immediately without it.
      if (res.status === 400 && /think/i.test(detail) && !opts.skipThinking) {
        console.warn(
          `[cover-letter] ${model} rejected the thinking setting; retrying without it`
        );
        return callModel(prompt, model, { ...opts, skipThinking: true });
      }
      const err = new Error(
        `LLM request failed (${res.status}): ${detail.slice(0, 200)}`
      );
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    const cand = data.candidates && data.candidates[0];
    const parts = (cand && cand.content && cand.content.parts) || [];
    const out = parts.map((p) => p.text || '').join('');
    if (!out.trim()) {
      const why =
        (cand && cand.finishReason) ||
        (data.promptFeedback && data.promptFeedback.blockReason) ||
        'no text returned';
      throw new Error(`Gemini returned an empty response (${why}).`);
    }
    const u = data.usageMetadata || {};
    console.log(
      `[cover-letter] ${model} ${Date.now() - startedAt}ms ` +
        `prompt=${u.promptTokenCount || '?'} output=${u.candidatesTokenCount || '?'} thinking=${u.thoughtsTokenCount || 0}`
    );
    return out;
  } catch (e) {
    if (e && e.name === 'AbortError') {
      const err = new Error(
        `Gemini did not respond within ${Math.round(timeoutMs / 1000)}s`
      );
      err.timeout = true;
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}

// ---- retry with backoff (Gemini returns 503/429 during demand spikes) ----
const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const backoffBase = () => Number(process.env.COVER_LETTER_RETRY_BASE_MS) || 500;

/**
 * Try the primary model with retries; if it keeps failing and GEMINI_FALLBACK_MODEL is set,
 * try that model too.
 */
async function callWithRetry(prompt) {
  const models = [MODEL, process.env.GEMINI_FALLBACK_MODEL].filter(
    (m, i, a) => m && a.indexOf(m) === i
  );
  let lastErr;
  for (const model of models) {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        return await callModel(prompt, model);
      } catch (e) {
        lastErr = e;
        if (!RETRYABLE.has(e.status)) break; // On timeout, move directly to the configured fallback.
        if (attempt < MAX_ATTEMPTS)
          await sleep(backoffBase() * 2 ** (attempt - 1) + Math.random() * 250);
      }
    }
  }
  throw lastErr;
}

/* ---------- Offline fallback (used when no API key is configured) ---------- */

const STOP = new Set(
  (
    'the and for with that this you your our are will have from able work team experience ' +
    'skills years year strong using use including such must should can their they about role job position ' +
    'candidate ability knowledge understanding working preferred required requirements responsibilities'
  ).split(' ')
);

function keywords(text) {
  const counts = new Map();
  (text.toLowerCase().match(/[a-z][a-z+#.-]{2,}/g) || []).forEach((w) => {
    if (!STOP.has(w)) counts.set(w, (counts.get(w) || 0) + 1);
  });
  return counts;
}

function fallbackLetter({ resumeText, job, candidateName }) {
  const jobWords = keywords(`${job.requirements}\n${job.description}`);
  const resumeWords = keywords(resumeText);
  const matched = [...jobWords.entries()]
    .filter(([w]) => resumeWords.has(w))
    .sort((a, b) => b[1] - a[1])
    .map(([w]) => w)
    .slice(0, 4);
  const company = job.company || 'your company';
  const name = candidateName || 'I';

  const p1 =
    `I am excited to apply for the ${job.title} position at ${company}. ` +
    `${name === 'I' ? 'My' : 'My'} background aligns closely with what you are looking for, and I would welcome the chance to contribute to your team.`;
  const p2 = matched.length
    ? `Your posting emphasizes ${matched.join(', ')}, and my resume reflects hands-on work in these areas. ` +
      `I have applied these skills in previous roles and would bring the same focus and reliability to ${company}.`
    : `Your posting describes responsibilities that closely match the experience outlined in my resume, ` +
      `and I would bring the same focus and reliability to ${company}.`;
  const p3 =
    `I am motivated by the opportunity to grow with ${company} and would appreciate the chance to discuss how I can help. ` +
    `Thank you for your time and consideration.`;
  return [p1, p2, p3];
}

/**
 * @returns {Promise<{ paragraphs: string[], source: 'ai' | 'template' }>}
 */
async function generateCoverLetter(input) {
  if (!process.env.GEMINI_API_KEY) {
    // shortcut: without an API key, "enhance" returns the draft unchanged; set GEMINI_API_KEY for real enhancement
    if (input.draft)
      return {
        paragraphs: input.draft.split(/\n\s*\n/).filter(Boolean),
        source: 'template'
      };
    return { paragraphs: fallbackLetter(input), source: 'template' };
  }
  const raw = await callWithRetry(buildUserPrompt(input));
  const paragraphs = toThreeParagraphs(raw);
  if (paragraphs.length !== 3) {
    throw new Error(
      'The model returned an unexpected format: ' + String(raw).slice(0, 200)
    );
  }
  return { paragraphs, source: 'ai' };
}

module.exports = {
  generateCoverLetter,
  toThreeParagraphs,
  fallbackLetter,
  generationConfig,
  thinkingConfigFor
};
