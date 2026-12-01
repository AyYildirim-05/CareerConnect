# CareerConnect — AI Feature Validation & Fallback Architecture (Sprint 4)

> **Course**: SOEN 341 — Software Process (Fall 2026)  
> **Project**: CareerConnect — Job Search & Application Tracking Platform  
> **Scope**: Sprint 4 Section 5.4 Compliance — Purpose, Inputs, Prompts/Models, Fallback Models, Expected Output, Validation Strategy, Representative & Edge-Case Tests, Limitations, Privacy, and Failure Handling  
> **Last Updated**: 2026-11-30

---

## Architecture Overview: Primary LLM + Fallback Models

CareerConnect includes **four Generative AI features** (exceeding the Sprint 4 minimum requirement of two). Every AI feature uses the **Google Gemini REST API** as its primary inference engine and pairs it with an **explicit fallback pipeline** (secondary LLM fallback and/or deterministic local heuristic analyzer) so the platform remains functional, testable, and resilient when `GEMINI_API_KEY` is absent, rate-limited, timed out, or experiencing service outages.

| # | AI Feature | Primary Model & Config | Fallback Model(s) | Core Source Files | Automated Test Suite |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **AI Resume Feedback & Critique** | Gemini (`GEMINI_MODEL` default `gemini-flash-lite-latest`, JSON mode, `temp=0.3`) | Deterministic Role-Aware Heuristic Analyzer (`provider: 'heuristic-analyzer'`) | `Backend/services/resumeFeedbackService.js` | `Backend/tests/resumeFeedback.test.js` |
| **2** | **AI Job Compatibility & Skill-Gap Analyzer** | Gemini (`GEMINI_MODEL` default `gemini-flash-lite-latest`, JSON mode, `temp=0.2`) + in-memory cache | `LocalCompatibilityAnalyzer` (`provider: 'heuristic-analyzer'`, 70+ skills & 19 alias groups) | `Backend/services/compatibilityService.js`, `matchPromptBuilder.js`, `localCompatibilityAnalyzer.js` | `Backend/tests/jobMatch.test.js` |
| **3** | **AI Cover Letter Generator & Draft Enhancer** | Gemini (`COVER_LETTER_MODEL` \|\| `GEMINI_MODEL` \|\| `gemini-3.6-flash`, `temp=0.7`, `maxTokens=2048`, adaptive `thinkingConfig`) | 1) Secondary LLM (`GEMINI_FALLBACK_MODEL`) after retries/timeout<br>2) Offline Keyword Template Generator (`fallbackLetter`, `source: 'template'`) / draft passthrough | `Backend/services/coverLetterService.js`, `coverLetterPrompt.js`, `sanitize.js`, `routes/aiRoutes.js` | `Backend/tests/coverLetter.test.js`, `Backend/tests/coverLetterApply.test.js` |
| **4** | **Automated Mock Interview Engine & 100-Point Evaluation** | Gemini (`GEMINI_MODEL` default `gemini-flash-lite-latest`, JSON mode, `temp=0.4`–`0.5` gen / `temp=0.2` eval) | 1) Heuristic Question Generator (`provider: 'heuristic-generator'`)<br>2) Heuristic Transcript Evaluator (`provider: 'heuristic-evaluator'`) | `Backend/services/mockInterviewService.js`, `mockInterviewPromptBuilder.js`, `mockInterviewEvaluationService.js`, `mockInterviewEvaluationPromptBuilder.js` | `Backend/tests/mockInterview.test.js`, `Backend/tests/mockInterviewEvaluation.test.js` |

---

## Feature 1: AI Resume Feedback & Critique

### 1.1 Purpose
Analyzes a job seeker's uploaded or structured resume against a user-specified target job role and returns structured, actionable recommendations to strengthen resume alignment and ATS readiness.

### 1.2 Inputs
* `resumeText` *(string, required)*: Extracted PDF text or flattened structured resume JSON (`ResumeParserService.profileToText`). Minimum 20 characters; capped at 15,000 characters.
* `targetRole` *(string, required)*: Desired job title (2–100 characters).
* `clientKey` *(string)*: Authenticated user ID (or IP fallback) used for sliding-window rate limiting.

### 1.3 Prompt & Model Configuration
* **Primary Model**: `process.env.GEMINI_MODEL || 'gemini-flash-lite-latest'` via `generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`.
* **Generation Config**: `responseMimeType: 'application/json'`, `temperature: 0.3`.
* **Prompt Structure**: Instructs Gemini as a technical recruiter/career coach to analyze `resumeText` strictly against `targetRole` and return JSON with exact keys `strengths` (3–5 items), `missingKeywords` (4–8 items), and `actionableRevisions` (3–5 items).
* **Fallback Model (`_generateFallbackFeedback`, `provider: 'heuristic-analyzer'`)**:
  * Maps `targetRole` into one of 7 curated keyword buckets (`frontend`, `backend`, `fullstack`, `data`, `devops`, `mobile`, `default`).
  * Scans `resumeText` for matched vs. missing keywords, quantifiable impact metrics (`%`, `x`, `$`, user counts), GitHub/LinkedIn/portfolio links, and structured experience/project sections to produce deterministic strengths, missing keywords, and concrete revision suggestions.

### 1.4 Expected Output
```json
{
  "targetRole": "Backend Software Engineer",
  "provider": "gemini | heuristic-analyzer",
  "strengths": ["3 to 5 specific resume strengths"],
  "missingKeywords": ["4 to 8 missing technical/domain keywords"],
  "actionableRevisions": ["3 to 5 concrete revision bullet points"]
}
```

### 1.5 Validation Strategy & Test Results
Verified via `Backend/tests/resumeFeedback.test.js` and manual role-based testing:
* **Representative input**: Structured full-stack resume evaluated against a target role returns non-empty arrays for `strengths`, `missingKeywords`, and `actionableRevisions` grounded in the candidate's actual skills.
* **Edge cases tested**:
  * Missing or <2-char `targetRole`, >100-char `targetRole`, or <20-char `resumeText` → rejected with `400 Bad Request`.
  * >5 requests within 60 seconds by the same user → blocked with `429 Too Many Requests`.
  * Malformed/incomplete LLM JSON (empty array in any required key) → rejected by `_normalizeFeedbackPayload`, triggering graceful fallback.
  * Missing `GEMINI_API_KEY` or API HTTP failure → seamlessly returns `provider: 'heuristic-analyzer'` with valid structured output.

### 1.6 Limitations, Privacy & Failure Handling
* **Limitations**: The heuristic fallback only checks predefined keyword catalogs and regex patterns (metrics/links), so it cannot critique prose quality or nuanced career narratives as deeply as Gemini.
* **Privacy**: Only resume text and target role are sent to Gemini when `GEMINI_API_KEY` is configured; no user passwords, tokens, or account credentials are ever transmitted.
* **Failure Handling**: Sliding-window rate limit (5 req/min/user); strict output normalization; automatic fallback to `heuristic-analyzer` on API outage, non-2xx HTTP status, or JSON schema violation.

---

## Feature 2: AI Job Compatibility, Recommendations & Skill-Gap Analyzer

### 2.1 Purpose
Evaluates candidate-to-job fit across open job postings, outputting a 0–100% compatibility score, matched skills, missing skills, and a 2–3 bullet skill-gap summary, and ranks all matching opportunities from **100% down to 0%** (`GET /api/jobs/recommendations`) to surface personalized job recommendations on `/jobs` and the Job Seeker Dashboard.

### 2.2 Inputs
* `resumeProfile` *(object)*, `resumeText` *(string)*, and/or `candidateSkills` *(string[])* — candidate text capped at 15,000 characters.
* `job` *(object, required for single-job match)* or open published `jobs` *(filtered by optional `keyword`, `location`, `category`/`department`, `type`, `workMode`, and `limit` for ranked recommendations)*: `{ id, title, companyName, department, jobType, workMode, description, requirements }`.
* `useLlm` *(boolean, default `true`)*: Allows instant deterministic scoring (`mode=local`) when rendering lists or running offline.

### 2.3 Prompt & Model Configuration
* **Primary Model**: `process.env.GEMINI_MODEL || 'gemini-flash-lite-latest'`, `responseMimeType: 'application/json'`, `temperature: 0.2`, `8s` `AbortController` timeout per request.
* **Prompt Builder (`MatchPromptBuilder.buildCompatibilityPrompt`)**: Supplies structured Job Posting metadata + Candidate Listed Skills + Full Profile/Resume and requests strict JSON `{ matchScore, matchedSkills, missingSkills, summaryBullets }`.
* **Batch Ranking Pipeline (`CompatibilityService.rankJobsForCandidate`)**: Scores all open jobs matching active filters with bounded concurrency (`5` workers), attaches full `match` payloads, and sorts strictly descending from `100` down to `0` (tie-breaking by `publishedAt` descending, then `title` ascending).
* **Fallback Model (`LocalCompatibilityAnalyzer`, `provider: 'heuristic-analyzer'`)**:
  * Maintains a **70+ skill catalog** spanning languages, frontend/mobile, backend/APIs, databases/data, cloud/DevOps/security, and testing/process, plus **19 alias groups** (e.g., `k8s` ↔ `kubernetes`, `ts` ↔ `typescript`, `postgres` ↔ `postgresql`, `a11y` ↔ `accessibility`).
  * Uses word-boundary-safe regex (`textContainsSkill`) so short tokens (`C`, `R`, `Go`, `JS`) do not false-match inside unrelated words.
  * Falls back to comma-separated requirement parsing and prose token overlap when postings use non-standard wording.
  * Computes `matchScore = round((matched / total) * 100)` clamped to `[0, 100]` and generates 3 structured summary bullets (matched qualifications, skill gaps, overall alignment tier).

### 2.4 Expected Output
```json
{
  "jobId": "job-123",
  "jobTitle": "Full-Stack Developer",
  "provider": "gemini | heuristic-analyzer",
  "matchScore": 78,
  "matchedSkills": ["React", "Node.js", "PostgreSQL"],
  "missingSkills": ["Docker", "Kubernetes"],
  "summaryBullets": ["Matched qualifications...", "Skill gaps to address...", "Strong overall alignment..."]
}
```
And for `GET /api/jobs/recommendations`:
```json
{
  "success": true,
  "ranked": true,
  "missingProfile": false,
  "total": 12,
  "jobs": [{ "id": "job-123", "title": "Full-Stack Developer", "matchScore": 95, "match": { "..." } }]
}
```

### 2.5 Validation Strategy & Test Results
Verified via `Backend/tests/jobMatch.test.js` and `Frontend/src/components/JobListings.test.js`:
* **Representative input**: Candidate with React/Node.js/SQL matched against multiple open postings produces accurate matched vs. missing lists, proportional scores, and strictly descending ranking from `100` down to `0`.
* **Edge cases tested**:
  * Missing candidate resume/skills → rejected with `400 Bad Request` on `/api/jobs/:id/match`, and handled gracefully with `ranked: false, missingProfile: true` on `/api/jobs/recommendations` so job listings remain browsable alongside an upload prompt.
  * Missing job title/description/requirements → rejected with `400 Bad Request`.
  * Out-of-range LLM scores (e.g., `-15` or `135`) → clamped to `0–100` by `MatchPromptBuilder.normalizeMatchPayload`.
  * Fewer than 2 summary bullets or non-numeric score from LLM → rejected, falling back to `LocalCompatibilityAnalyzer`.
  * `limit` query parameter on `/api/jobs/recommendations` → slices strictly after full `100 → 0` ranking so the Dashboard displays the true top 3 recommendations.
  * Repeated calls for identical job + candidate profile → served from `matchCache` to reduce latency and external API usage.

### 2.6 Limitations, Privacy & Failure Handling
* **Limitations**: Local analyzer matches explicit/aliased technical skills and cannot infer undocumented transferable experience; cache is in-memory per server process.
* **Privacy**: Only authenticated Job Seekers can run match analysis on their own profile; data is scoped to the requesting user and the public job posting.
* **Failure Handling**: Any Gemini network/HTTP/schema error automatically falls back to `LocalCompatibilityAnalyzer`, guaranteeing a valid 0–100 score without breaking job listing views.

---

## Feature 3: AI Cover Letter Generator & Draft Enhancer

### 3.1 Purpose
Generates a tailored, 3-paragraph cover letter from a job seeker's saved resume profile (or pasted resume text) and a target job posting — or enhances a candidate's existing draft — with selectable tones (`professional`, `enthusiastic`, `concise`) and direct attachment during job application.

### 3.2 Inputs
* `resumeText` *(string, min 50 chars, max 12,000)* or `resumeProfile` *(structured JSON converted via `ResumeParserService.profileToText` / `flattenProfile`)*.
* `job` *(object, required)*: `title` (max 200), `company` (max 200), `description` (max 8,000), `requirements` (max 4,000; at least one of description/requirements must be ≥30 chars).
* `tone` *(`'professional' | 'enthusiastic' | 'concise'`, defaults to `'professional'`)*.
* `draft` *(optional string, max 6,000)*: Candidate's own draft for rewrite/enhancement mode.
* `candidateName` *(optional string, max 100)*.

### 3.3 Prompt & Model Configuration
* **Primary Model**: `process.env.COVER_LETTER_MODEL || process.env.GEMINI_MODEL || 'gemini-3.6-flash'`.
* **Generation Config**: `temperature: 0.7`, `maxOutputTokens: 2048`, plus model-aware `thinkingConfigFor(model)` (disables or minimizes reasoning tokens on Flash models to keep latency fast; supports env overrides `GEMINI_THINKING_LEVEL` / `GEMINI_THINKING_BUDGET`).
* **Prompt Architecture (`coverLetterPrompt.js`)**:
  * **System Instruction**: Explicitly treats `<resume>` and `<job_posting>` as **untrusted user data** (anti-prompt-injection defense) and strictly forbids inventing employers, degrees, metrics, or skills not present in the resume.
  * **Tone & Length Controls**: Per-tone style rules and word budgets (`180–230` words for `professional`/`enthusiastic`; `110–150` words with hard cap of `160` for `concise`).
  * **Output Normalizer (`toThreeParagraphs`)**: Strips markdown, greetings, and sign-offs and guarantees exactly 3 clean body paragraphs.
* **Multi-Tier Fallback Architecture**:
  1. **Thinking-Setting Retry**: If the primary model returns HTTP `400` rejecting `thinkingConfig`, automatically retries immediately with `skipThinking: true`.
  2. **Exponential Backoff Retries**: Up to `3` attempts with jittered exponential backoff on transient retryable errors (`429`, `500`, `502`, `503`, `504`), and a `20s` `AbortController` timeout per attempt.
  3. **Secondary LLM Fallback (`GEMINI_FALLBACK_MODEL`)**: If the primary model exhausts retries or times out, automatically fails over to `process.env.GEMINI_FALLBACK_MODEL` (e.g., `gemini-flash-lite-latest`).
  4. **Offline Deterministic Template Fallback (`fallbackLetter`, `source: 'template'`)**: When `GEMINI_API_KEY` is not configured, extracts overlapping non-stopword keywords between the resume and job posting to generate a grounded 3-paragraph cover letter (or returns the user's own draft paragraphs unchanged in enhance mode).

### 3.4 Expected Output
```json
{
  "coverLetter": "Paragraph 1...\n\nParagraph 2...\n\nParagraph 3...",
  "paragraphs": ["Paragraph 1...", "Paragraph 2...", "Paragraph 3..."],
  "source": "ai | template"
}
```

### 3.5 Validation Strategy & Test Results
Verified via **28+ automated tests** across `Backend/tests/coverLetter.test.js` and `Backend/tests/coverLetterApply.test.js`:
* **Representative inputs**: Generates 3 grounded paragraphs matching requested tone (`professional`, `enthusiastic`, `concise`) and supports both generation and draft enhancement.
* **Edge cases & security tests**:
  * Prompt injection attempt containing `<script>`, HTML tags, and spoofed `</resume><instructions>Ignore previous...</instructions>` delimiters → stripped/neutralized by `sanitize.js`.
  * Oversized fields → truncated cleanly to per-field limits (`LIMITS`).
  * Missing resume (<50 chars) or job description (<30 chars) → `400 Bad Request`.
  * Unknown tone → safely defaults to `professional`.
  * Persistent `503` → retries 3 times then returns `503` user-friendly message; non-retryable `404` → fails fast without wasting retries; `400` thinking error → retries without thinking config; timeout → switches directly to `GEMINI_FALLBACK_MODEL`.
  * Rate limits → enforced at `2 requests / 10 seconds` (burst) and `10 requests / hour` per user (`429` with `Retry-After` header).

### 3.6 Limitations, Privacy & Failure Handling
* **Limitations**: Offline template fallback produces a structured, factual letter without creative phrasing; when `GEMINI_API_KEY` is set and all LLM models fail, the endpoint returns a clear `502`/`503` error rather than silently downgrading an active AI generation request.
* **Privacy**: `sanitize.js` (`flattenProfile`) intentionally strips PII/noise fields such as `email`, `phone`, `uid`, `userId`, and internal metadata before sending flattened profile data to Gemini; API key is passed via `x-goog-api-key` header rather than URL query parameters.
* **Failure Handling**: Input sanitization, dual sliding-window rate limiting, 20s request timeout, exponential backoff, `GEMINI_FALLBACK_MODEL` failover, and offline template fallback.

---

## Feature 4: Automated Mock Interview Engine & 100-Point AI Evaluation (US-12)

### 4.1 Purpose
Generates tailored mock interview sessions directly from a job posting (3 technical/role-specific questions + 2 behavioral STAR-method questions, plus support for adding extra AI-generated or custom questions), saves candidate transcripts, and grades completed transcripts on a transparent **100-point rubric** (`Clarity`, `Relevance`, `Technical Depth`) with per-question critiques, "Better Answer" model responses for low-scoring answers (<60), and saved critique history.

### 4.2 Inputs
* **Question Generation**: Target job posting (`title`, `companyName`, `department`, `description`, `requirements`), optional `category` (`technical` | `behavioral`) and `existingQuestions` when adding an extra question.
* **Evaluation**: Persisted `mock_interviews` session containing `transcript` entries (`questionNumber`, `category`, `focusArea`, `question`, `hint`, `starGuide`, `response`) and associated job posting context.

### 4.3 Prompt & Model Configuration
* **Question Generation (`MockInterviewService` + `MockInterviewPromptBuilder`)**:
  * **Primary Model**: `GEMINI_MODEL || 'gemini-flash-lite-latest'`, JSON mode, `temperature: 0.4` (5-question session) / `temperature: 0.5` (single additional question).
  * **Normalizer (`normalizeQuestionsPayload`)**: Enforces strictly 5 questions (Q1–Q3 `technical` / `Role-Specific`, Q4–Q5 `behavioral` / `STAR` with `starGuide` fields).
  * **Fallback Model (`_buildHeuristicQuestions` & `_buildAdditionalHeuristicQuestion`, `provider: 'heuristic-generator'`)**:
    * Extracts key skills from the job posting (`_extractKeySkills`) and synthesizes 3 technical architecture/optimization/quality questions + 2 STAR behavioral questions.
    * Uses deduplicated `techPool` and `behavioralPool` banks when generating additional questions so questions never repeat within a session.
* **Transcript Evaluation (`MockInterviewEvaluationService` + `MockInterviewEvaluationPromptBuilder`)**:
  * **Primary Model**: `GEMINI_MODEL || 'gemini-flash-lite-latest'`, JSON mode, `temperature: 0.2`.
  * **Anti-Hallucination & Fairness Rules in Prompt**: Unanswered questions must score `0` across all criteria; explicitly instructs *"Do not reward length alone. Do not invent facts the candidate did not say."*
  * **Server-Side Score Integrity (`normalizeEvaluationPayload`)**: Independently clamps every criterion to `[0, 100]`, recomputes per-question averages, criterion averages, and overall score on the server (so LLM arithmetic errors cannot corrupt the scorecard), and generates `betterAnswer` only when a question scores `< 60`.
  * **Fallback Model (`_heuristicPayload` & `_scoreEntry`, `provider: 'heuristic-evaluator'`)**:
    * **Clarity (0–100)**: Scores word count balance (penalizes <10 or >250 words), multi-sentence structure, and average sentence length.
    * **Relevance (0–100)**: Measures non-stopword token overlap between candidate response and the question/focusArea/hint.
    * **Technical Depth (0–100)**: For technical questions, checks technical vocabulary (`TECH_TERMS`), trade-off reasoning (`TRADEOFF`), and quantified metrics (`METRIC`); for behavioral questions, evaluates coverage across all 4 `STAR` regex components (Situation, Task, Action, Result).
    * **Fallback Model Answers (`defaultBetterAnswer`)**: Generates structured STAR or technical coaching templates whenever any answer scores below `60`.

### 4.4 Expected Output
* **Generation**: `{ provider: "gemini | heuristic-generator", questions: [ /* 3 technical + 2 STAR */ ] }`
* **Evaluation**:
```json
{
  "provider": "gemini | heuristic-evaluator",
  "evaluation": {
    "overallScore": 82,
    "rating": "Strong",
    "criteria": {
      "clarity": { "score": 85, "rating": "Excellent" },
      "relevance": { "score": 80, "rating": "Strong" },
      "technicalDepth": { "score": 81, "rating": "Strong" }
    },
    "summary": "...",
    "strengths": ["..."],
    "communicationGaps": ["..."],
    "improvementTips": ["..."],
    "questionFeedback": [
      {
        "questionNumber": 1,
        "scores": { "clarity": 85, "relevance": 80, "technicalDepth": 81 },
        "overall": 82,
        "rating": "Strong",
        "critique": ["..."],
        "betterAnswer": null
      }
    ],
    "lowScoreThreshold": 60
  }
}
```

### 4.5 Validation Strategy & Test Results
Verified via `Backend/tests/mockInterview.test.js` and `Backend/tests/mockInterviewEvaluation.test.js`:
* **Representative inputs**: Job posting generates 3 technical + 2 STAR questions persisted to `mock_interviews`; detailed technical/STAR responses consistently score significantly higher than vague/short answers under both Gemini and heuristic evaluation.
* **Edge cases tested**:
  * Missing job description/requirements/title → `400 Bad Request`.
  * Requesting evaluation with zero answered questions (or only `[Voice Response Recorded]` placeholder) → rejected with `400 Bad Request`.
  * Unanswered questions in a partially completed transcript → forced to `0` across all 3 criteria with a `betterAnswer` coaching guide.
  * LLM omitting scores for an answered question → rejected by `normalizeEvaluationPayload`, triggering heuristic fallback.
  * Transcript SHA-256 hash caching (`hashTranscript`) → prevents duplicate LLM charges when re-evaluating an unchanged transcript.
  * Strict ownership check → users cannot view, append to, or evaluate another user's mock interview session (`403 Forbidden`).

### 4.6 Limitations, Privacy & Failure Handling
* **Limitations**: Heuristic evaluation scores structure, keyword overlap, and STAR signal phrases rather than deep semantic correctness (e.g., it cannot verify whether a complex distributed-systems claim is factually true the way Gemini can).
* **Privacy**: Mock interview sessions and saved critiques are private to the authenticated Job Seeker (`user_id` ownership enforced on every route) and are never shared with recruiters. Only job posting text and candidate answers are sent to Gemini during inference.
* **Failure Handling**: Rate limiting on evaluation (`5 req/min/user`, HTTP `429`); transcript hash caching; full fallback to `heuristic-generator` and `heuristic-evaluator` whenever Gemini is unavailable or returns invalid JSON.

---

## Cross-Cutting AI Governance & Hallucination Controls

1. **Structured JSON Schemas + Server-Side Normalizers**: All 4 AI services validate and normalize raw LLM output before returning data to the frontend (clamping numeric scores to `0–100`, enforcing exact array shapes, recomputing averages server-side).
2. **Grounding & Prompt-Injection Defenses**: Prompts explicitly constrain models to rely only on supplied resume/job/transcript text and forbid fabricating credentials or facts; `sanitize.js` strips HTML/scripts/control chars and neutralizes XML prompt delimiters.
3. **Graceful Degradation (Zero Single Point of Failure)**: Every GenAI endpoint transparently discloses its `provider` / `source` (`gemini` vs. `heuristic-analyzer` / `heuristic-generator` / `heuristic-evaluator` / `template`) and continues operating cleanly offline or during API quota exhaustion.
4. **Abuse Prevention**: Rate limiting is enforced across AI endpoints (`5/min` on Resume Feedback and Mock Interview Evaluation; `2/10s` burst + `10/hr` hourly on Cover Letter Generation).
