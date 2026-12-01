# CareerConnect — Detailed Team Contribution Log

> **Course**: SOEN 341 — Software Process (Fall 2026)  
> **Project**: CareerConnect — Job Search & Application Tracking Platform  
> **Repository**: [https://github.com/AyYildirim-05/CareerConnect](https://github.com/AyYildirim-05/CareerConnect)  
> **Last Updated**: 2026-11-30

This document tracks individual contributions across **Sprint 1–4** based on Git commit history, Pull Requests, code reviews, testing, and documentation artifacts in the repository.

---

## Summary Overview

| Team Member | Student ID | GitHub Handle(s) | Primary Role | Key Sprints & Focus Areas |
| :--- | :--- | :--- | :--- | :--- |
| **Ahmet Yusuf Yildirim** | `40340020` | `@AyYildirim-05` | Scrum Master / Full-Stack & AI | Auth (US-01), Firestore models, PDF viewer & JSON parser (US-21), CI/CD & ESLint (US-30), AI Resume Feedback, AI Job Match, Mock Interview Engine, Conversation History (US-31), Application Withdrawal (US-32), Docs & Meeting Minutes |
| **Le Viet Cuong** | `40151142` | `@cuonglv1108` | Frontend & Profile Lead | PDF resume upload (US-02), Job Seeker profile management (US-02), Global CSS Design System & Responsive UI Standardization across all pages (US-25), Anonymous Interview Review Hub (US-19) |
| **Nassim Saidi** | `40345885` | `@nassimsaidipro` | Backend & Recruiter Lead | Company profiles & multi-recruiter support, Logo & Banner upload/cropping + tests, Recruiter job postings CRUD & deadlines, Recruiter applicant review panel & private notes (US-14), Backend unit tests |
| **Darwinsh Saint-Jean** | `40341644` | `@Darivaci` | Full-Stack Developer | Job model, Saved Jobs & bookmarking + tests, Notification & deadline reminder system (seeker & recruiter status alerts), Application history & analytics charts, AI Cover Letter Generator |
| **Shaarav Dhingra** | `40297531` | `@shaaravd` | Full-Stack Developer | Job search & multi-criteria filtering (US-04), Application submission & status tracking pipeline (US-05), Recruiter candidate triage & skill filtering engine (US-15) |
| **Andy Su** | `40226463` | `@su_andy` / `Bah-Sheeples` / `TemporaryPerhapsAccount` | Full-Stack & AI / QA | In-app direct messaging (US-07), AI Mock Interview Evaluation & 100-point rubric backend (US-12), Recruiter notification templates & job closure workflow (US-20), PR reviews & documentation |

---

## Detailed Per-Member Contribution Logs

### 1. Ahmet Yusuf Yildirim (`@AyYildirim-05` — ID: `40340020`)
* **Sprint 1**:
  * Initialized repository structure, README template, meeting notes, and AI log (`019d971`, `0a0cb97`, `44b731f`, `ee81adc`, `0fb30e8`).
  * Implemented Role-Based Authentication (US-01) with JWT & `bcryptjs` and Firestore OOP models (`a9888d0`).
  * Added PDF resume preview functionality (`7f72884`).
* **Sprint 2**:
  * Implemented automated PDF-to-JSON resume parser and manual profile editing UI (US-21) (`b2e9d95`, `86601a2`).
  * Configured initial GitHub Actions CI pipeline (`af70aba`) and fixed Frontend `npm ci` lockfile sync (`d7c5ff3`, `ab5d8fa`).
  * Implemented **AI Resume Feedback** service + Gemini/heuristic fallback + tests (`c62665f`, `e6d38ea`).
  * Implemented **AI Job Compatibility & Skill-Gap Analyzer** + `localCompatibilityAnalyzer.js` + tests (`dc97bc7`).
  * Reviewed and merged PR #46 (US-04) (`08c3689`).
* **Sprint 3**:
  * Implemented **Automated Mock Interview Engine** (question generation, interactive modal, 100-point rubric UI, custom/extra questions, saved critiques) (`0873a75`, `fb0076e`, `8afe9dc`).
  * Maintained weekly meeting notes, README, and AI session logs (`cb5db25`, `7cfcdc0`, `a9f3967`, `984199b`, `8363ac8`).
* **Sprint 4**:
  * Polished Mock Interview & Job Search UI styling and removed hardcoded demo accounts (`7a40247`).
  * Enhanced GitHub Actions CI with `workflow_dispatch`, Prettier checks, and backend coverage artifacts (`001c074`).
  * **US-30**: Configured ESLint across Frontend and Backend, resolved all lint warnings/errors, and added root/workspace `lint` scripts (`fb00c35`, `42038ad`).
  * **US-31**: Implemented conversation delete, clear history, and automatic mutual Firestore purge + unit tests (`732bc4e`).
  * **US-32**: Implemented transactional application withdrawal (`DELETE /api/applications/:id` and `/job/:jobId`), confirmation dialogs, and unit tests (`fb548a0`, `f0045ce`).
  * Reviewed and merged PR #66 (US-15) (`63916ed`).
  * Repository cleanup & Sprint 4 quality documentation (`deadlineService.js` rename, `AI_Feature_Validation.md`, `Static_Analysis_Report.md`, `Contribution_Log.md`, `README.md` Sprint 4 update — PR #80 `a8e9aae`).
  * **US-33 & US-34**: Implemented 5-stage `"Under Review"` application lifecycle status and wired recruiter applicant filters (status, date range, keyword, sort, `SkillTagFilter`) across Backend & Frontend (PR #83 `cda274d`).
  * Added missing Backend (`auth.test.js`, `profile.test.js`, `notification.test.js`) and Frontend Jest unit tests (`SkillTagFilter.test.js`, `JobSearchFilter.test.js`, `applicationService.test.js`) wired into CI, plus resolved post-merge lint/lockfile/Prettier fixes (PR #84 `60df727`, PR #85 `3c0e4db`, `a922741`, `89180e0`).
  * **US-35**: Implemented Recruiter Personal Profile viewing & editing across Backend (`profileRoutes.js`, `profileController.js`), Frontend (`App.js`, `Profile.js`, `Dashboard.js`, `Navbar.js`), and Backend/Frontend unit tests (PR #90 `5722eca`).
  * **US-36**: Implemented AI Job Recommendations ranked `100% → 0%` (`GET /api/jobs/recommendations`, `CompatibilityService.rankJobsForCandidate()`, ranked `/jobs` display with `Best Match` / `Newest First` toggle, Top 3 Dashboard recommendations, precomputed `initialMatch` optimization, tests, and `AI_Feature_Validation.md` update — PR #91 `8dbb549`).
  * Removed dead `"Screening Question Library"` Recruiter Dashboard card with unit test (PR #93 `d761a58`), fixed `DeadlineService` `0–3 day` upcoming deadline window with deduplication & tests (PR #94 `cdfcbe4`), added immediate application submission confirmation toast (PR #95 `267e3ba`), added Category/Department filtering across Backend & Frontend job search (PR #96 `d7b4c7e`), expanded Frontend Jest unit testing by 11 suites (`a603dfe`), and published a dedicated **Testing** section on the GitHub Wiki (`28ba92a`).
  * Fixed Prettier CI formatting on `Backend/controllers/jobController.js` (`5ebe80c`), rebased diverged `main` cleanly onto PR #97, and implemented application withdrawal notifications (`ApplicationModel.withdraw` recruiter & seeker in-app alerts), withdrawal confirmation toasts (`ApplyButton.js`, `ApplicationTracker.js`), instant Navbar bell refresh (`cc-notifications-refresh`), and corresponding Backend/Frontend unit tests (PR #98 `c54580b` / `d0c91a8`).
  * Completed final Sprint 4 edge-case & test hygiene fixes: added `company_reviews` / `company_review_locks` to `seed.js` teardown, reset `expiresAt` when clearing a job deadline in `JobPostingModel.update`, updated `NotificationTemplateModal.js` copy (`Under Review` & demo email note), added Job Seeker role guard to `/saved-jobs`, added `InterviewReviewHub.test.js` (18 Frontend suites / 42 tests) and Backend regression tests (23 suites / 243 tests), and synced docs & Wiki.

---

### 2. Le Viet Cuong (`@cuonglv1108` — ID: `40151142`)
* **Sprint 1**:
  * Implemented initial PDF resume upload integration (US-02) (`d940bb7`, `086b574`).
* **Sprint 2**:
  * Implemented Job Seeker Profile Management & profile resume manager (US-02) (`1bed7f7`, PR #47 `bb7db3a`).
* **Sprint 3**:
  * Finalized Job Seeker profile and resume management integration & conflict resolution (`d832c08`, `2749e0b`, PR #51 `d6dd2d2`).
  * **US-25**: Led comprehensive UI standardization and responsive design system overhaul across Dashboard, Navbar, Job Cards, Company pages, and Recruiter views (`5749706`, PR #53 `aedf7cf`, `6c95e97`, PR #54 `8498f39`, `50bee7c`, PR #55 `a4f0a49`, `f0fec9c`, PR #56 `5553541`).
* **Sprint 4**:
  * Finalized **US-25** UI consistency across both Job Seeker and Recruiter pages, resolved merge conflicts with Sprint 4 changes, and merged PR #60 (`da9f718`, `eb3c62e`, `f4ab63b`).
  * **US-19**: Implemented the full-stack Anonymous Interview Review Hub (`companyReviewModel.js`, `companyReviewController.js`, `companyReviewRoutes.js`, `companyReview.test.js` with 29 backend tests, `InterviewReviewHub.js`/`.css`, `companyReviewService.js`, and `CompanyPage.js` integration) with Prettier formatting and UTF-8 character fixes (PR #97 `05b9900`, `8705c0a`, `58c7c6e`; PR #99 `30ac9a8`, `85c25dd`).

---

### 3. Nassim Saidi (`@nassimsaidipro` — ID: `40345885`)
* **Sprint 1**:
  * Updated team documentation and project setup (`76e9c7c`, `c56f95a`).
* **Sprint 2**:
  * Built Recruiter Job Postings CRUD, Company Profiles, and multi-recruiter support with duplicate prevention (`657fa39`, `b1b8aee`, `d4db318`, PR #44 `6d2a623`, `66f850b`).
  * Added backend unit tests for job postings and companies (`a9eba1d`, `a701ba9`, `0346f42`).
  * Implemented Company Logo upload & interactive cropping with unit tests (`77f1f95`, `8e73dfb`).
* **Sprint 3**:
  * Implemented Company Banner upload, aspect-ratio fix, and automated tests (`2418917`, `db61659`, `d0d8828`).
  * Updated meeting notes (`0a4c8b8`).
* **Sprint 4**:
  * Added application deadline support to job postings + unit tests (`d2516cd`).
  * Implemented **US-14**: Cover letter attachment on applications and Recruiter Applicant Review Panel with private team notes + unit tests (`6100104`, `de7d71f`).

---

### 4. Darwinsh Saint-Jean (`@Darivaci` — ID: `40341644`)
* **Sprint 1**:
  * Added team profile and onboarding documentation (`1e0b85d`).
* **Sprint 2**:
  * Created Job model, Saved Jobs feature (bookmark button, toggle endpoints, Saved Jobs page), and backend unit tests (`59a69e7`, `2e4c294`, `d0d117a`, AI logs `e72a59c`, `9f6c2e9`, `cd10746`).
* **Sprint 3**:
  * Implemented Notification Center, deadline reminder service, and Clear All controls (`0114af3`, `ce77229`, `72e93a3`, `40af7b9`).
  * Implemented Application History & Analytics dashboard with charts (`974c8b2`, `9898c2b`).
* **Sprint 4**:
  * Implemented **AI Cover Letter Generator** (Gemini prompt pipeline, sanitization, rate limiting, tone controls, retry/fallback model support, and offline template fallback) (`2eef5cb`, `23c1afb`).
  * Added in-app notifications for application status updates (seeker side) and new application alerts (recruiter side) (`298080c`, `8b787ae`).
  * Fixed notification bugs and optimized AI cover letter generation latency (`e8ef5da`).

---

### 5. Shaarav Dhingra (`@shaaravd` — ID: `40297531`)
* **Sprint 1**:
  * Updated team member documentation (`89aaf99`).
* **Sprint 2**:
  * **US-04**: Implemented Job Search & multi-criteria filtering (debounced keywords, location, employment type, work mode) + unit tests (`35c87f5`, PR #46 `08c3689`).
* **Sprint 3**:
  * **US-05**: Implemented Application Submission & Status Tracking pipeline (`6afd466`, `ce76456`, PR #52 `f00936d`).
  * **US-15 (Backend)**: Started candidate triage & filtering engine (`e338dea`, `4ed8313`).
* **Sprint 4**:
  * **US-15**: Completed recruiter candidate filtering and skill search engine + `candidateTriage.test.js`, resolved branch sync, and merged via PR #66 (`3a49426`, `032a411`, `63916ed`).
  * **US-27**: Implemented guarded database cleanup & realistic data seeding utility (`Backend/scripts/seed.js`, `runSeed.js`, `seed.test.js`) merged via PR #79 (`5dc6fbe`, `ae4fb68`).

---

### 6. Andy Su (`@su_andy` / `Bah-Sheeples` / `TemporaryPerhapsAccount` — ID: `40226463`)
* **Sprint 1**:
  * Updated team documentation, AI usage log formatting, and reviewed/merged PR #42 (`0b43e3a`, `64beba6`, `9e8026b`, `7463da4`).
  * **US-07**: Implemented In-App Direct Messaging between Job Seekers and Recruiters (`357e906`).
* **Sprint 2**:
  * Resolved US-07 merge conflicts, merged PR #43, and updated AI usage logs (`2e7dfed`, `050f26a`, `aa559a1`, `b34bff6`).
* **Sprint 3**:
  * **US-12**: Implemented AI Mock Interview Evaluation service (Gemini + deterministic heuristic evaluator fallback, 100-point rubric normalizer, prompt builder, and unit tests) (`9571f60`, `d561a96`).
  * **US-20**: Implemented Recruiter Notification Templates & Job Closure workflow (`6f2b011`).
* **Sprint 4**:
  * Finalized **US-20** fixes and `MyJobPostings.js` integration for templated rejection and job closure notifications (`1e5e49e`, `5b69547`).

---

## Sprint 4 Action Items for Team Members

To ensure full individual credit during the Sprint 4 laboratory evaluation:
- [ ] **All 6 members**: Upload your personal **Sprint 4 AI Log PDF** to `Documentation/AI_Log/<YourName>/`.
- [ ] **All 6 members**: Ensure you participate in at least one **GitHub Pull Request code review** on Sprint 4 PRs before final evaluation.
- [ ] **All 6 members**: Update your assigned GitHub Issues and Project Board tasks to `Done` with linked commits/PRs.
