# CareerConnect — Static Analysis & Maintenance Report (Sprint 4)

> **Course**: SOEN 341 — Software Process (Fall 2026)  
> **Project**: CareerConnect — Job Search & Application Tracking Platform  
> **Repository**: [https://github.com/AyYildirim-05/CareerConnect](https://github.com/AyYildirim-05/CareerConnect)  
> **Last Updated**: 2026-11-30

---

## 1. Overview & Static Analysis Toolchain

To maintain consistent code quality, catch potential bugs early, and enforce coding standards across both the Node.js/Express backend and the React frontend, the team integrated automated static analysis and formatting checks directly into the GitHub Actions CI/CD pipeline (`.github/workflows/ci.yml`).

| Tool / Check | Scope | Configuration | Enforcement in CI |
| :--- | :--- | :--- | :--- |
| **ESLint (`eslint@8.57.1`) — Backend** | All `.js` files in `Backend/` (excluding `node_modules/`, `uploads/`, `coverage/`) | `Backend/.eslintrc.json` (`eslint:recommended`, Node + ES2022, `no-unused-vars`, `no-var`, `prefer-const`, `eqeqeq`) | `npm run lint` (`--max-warnings=0`) — **blocking** |
| **ESLint (`eslint-config-react-app`) — Frontend** | All `.js`/`.jsx` files in `Frontend/src/` | `Frontend/.eslintrc.json` (`extends: ["react-app"]` — React hooks, JSX accessibility, unused symbols, browser globals) | `npm run lint` (`--max-warnings=0`) — **blocking** |
| **Node.js Syntax Check (`node --check`)** | All `.js` files under `Backend/` | Built-in V8 parser syntax verification | Runs on every push/PR in `lint` job — **blocking** |
| **Prettier (`prettier@3.3.3`)** | Modified `.js`, `.jsx`, `.css`, `.json` files | `.prettierrc` (`semi: true`, `singleQuote: true`, `tabWidth: 2`, `trailingComma: "none"`) & `.prettierignore` | `prettier --check` on changed files — **blocking** |
| **Node Test Coverage (`--experimental-test-coverage`)** | All Backend unit & integration tests | `Backend/package.json` (`test:coverage`) | Generates summary in `$GITHUB_STEP_SUMMARY` and uploads `backend-test-coverage-report` artifact |

### CI/CD Integration Commits
* [`af70aba`](https://github.com/AyYildirim-05/CareerConnect/commit/af70aba) — Initial GitHub Actions CI pipeline for Backend tests and Frontend production build.
* [`001c074`](https://github.com/AyYildirim-05/CareerConnect/commit/001c074) — Added `workflow_dispatch`, modified-file lint/Prettier checks, and automated backend test coverage artifacts.
* [`fb00c35`](https://github.com/AyYildirim-05/CareerConnect/commit/fb00c35) — Configured full-repository ESLint (`Backend/.eslintrc.json`, `Frontend/.eslintrc.json`), added `lint`/`lint:fix` scripts across root/Backend/Frontend `package.json`, and upgraded CI to run full-repo ESLint (`--max-warnings=0`).

---

## 2. Static Analysis Findings & Resolutions

Running ESLint (`--max-warnings=0`), Prettier, and repository structure audits across the codebase surfaced the following bugs, code smells, security/hygiene issues, and maintainability defects. Every resolved item is linked to its corresponding fix commit.

| ID | Category | Tool / Rule | Affected File(s) | Description of Issue | Resolution | Linked Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **SA-01** | Bug / React Hooks | ESLint (`react-hooks/exhaustive-deps`) | `Frontend/src/components/MockInterviewModal.js` | Missing dependency in React hook effect caused stale closure risk when syncing interview modal state. | Refactored hook dependencies cleanly so modal state stays synchronized without stale closures. | [`fb00c35`](https://github.com/AyYildirim-05/CareerConnect/commit/fb00c35) |
| **SA-02** | Code Smell / Dead Code | ESLint (`no-unused-vars`) | `Frontend/src/components/ResumeProfileEditor.js` | Multiple unused inline style variables and stale helper references cluttered the component. | Removed unused style declarations and tightened variable usage. | [`fb00c35`](https://github.com/AyYildirim-05/CareerConnect/commit/fb00c35) |
| **SA-03** | Code Smell / Unused Imports & Params | ESLint (`no-unused-vars`) | `Backend/controllers/profileResumeController.js`, `Backend/controllers/resumeController.js`, `Backend/server.js`, `Backend/tests/resumeUpdate.test.js` | Unused imports, unused Express error middleware parameter (`next`), and unused variables in controllers and tests. | Removed unused imports/variables and adopted `_`-prefix convention for intentionally unused Express middleware args (`_next`). | [`fb00c35`](https://github.com/AyYildirim-05/CareerConnect/commit/fb00c35) |
| **SA-04** | Regex / Security Hygiene | ESLint (`no-useless-escape`, `no-control-regex`) | `Backend/services/coverLetterService.js`, `Backend/services/sanitize.js` | Redundant regex escape sequences and intentional ASCII control-character stripping flagged by ESLint. | Cleaned unnecessary escapes in `coverLetterService.js` and explicitly documented/annotated the intentional control-character sanitization regex in `sanitize.js` (`eslint-disable-next-line no-control-regex`). | [`fb00c35`](https://github.com/AyYildirim-05/CareerConnect/commit/fb00c35) |
| **SA-05** | Code Style / Maintainability | Prettier (`prettier@3.3.3`) | `Backend/controllers/applicationController.js`, `Backend/models/applicationModel.js`, `Backend/routes/applicationRoutes.js`, `Frontend/src/components/MyJobPostings.js`, `ApplyButton.js`, `ApplicationTracker.js`, `JobListings.js`, `SavedJobs.js` (13 files) | Inconsistent indentation, semicolons, quotes, and trailing commas across recently merged Sprint 3/4 features caused CI formatting failures. | Standardized formatting across all 13 affected backend and frontend files using `.prettierrc`. | [`42038ad`](https://github.com/AyYildirim-05/CareerConnect/commit/42038ad) |
| **SA-06** | Build Reproducibility / CI Defect | `npm ci` Lockfile Check | `Frontend/package-lock.json` | Lockfile drift (`Missing: yaml@2.9.1 from lock file`) broke clean CI installs across npm 10 and npm 11. | Regenerated and synchronized `Frontend/package-lock.json` so `npm ci` succeeds deterministically in GitHub Actions. | [`d7c5ff3`](https://github.com/AyYildirim-05/CareerConnect/commit/d7c5ff3) |
| **SA-07** | Maintainability / Tool Blindspot | Repository Audit + `node --check` | `Backend/services/deadlineService` → `Backend/services/deadlineService.js` | File lacked a `.js` extension, causing both `find Backend -name "*.js"` syntax checks and ESLint to silently skip it. | Renamed to `Backend/services/deadlineService.js`, formatted to match `.prettierrc`, and verified with `node --check` and ESLint. | [`a8e9aae`](https://github.com/AyYildirim-05/CareerConnect/commit/a8e9aae) (PR #80) |
| **SA-08** | Dependency Hygiene & Test Script | Repository Audit | `package.json`, `Frontend/package.json` | Root `package.json` declared a duplicate `multer` dependency belonging to `Backend/`; `Frontend/package.json` lacked a `test` script even though root defined `test:frontend`. | Removed stray root `multer` dependency and added `"test"` script to `Frontend/package.json`. | [`a8e9aae`](https://github.com/AyYildirim-05/CareerConnect/commit/a8e9aae) (PR #80) |
| **SA-09** | Dead Component Integration | Repository Audit | `Frontend/src/components/SkillTagFilter.js`, `Frontend/src/components/MyJobPostings.js` | `SkillTagFilter` from PR #66 was unused dead code and recruiters lacked status/date applicant filtering in the UI. | Integrated `SkillTagFilter` with status, date-range, keyword, and sort controls into `MyJobPostings.js` and extended `ApplicationModel.filterByJob`. | [`cda274d`](https://github.com/AyYildirim-05/CareerConnect/commit/cda274d) (PR #83) |
| **SA-10** | Merge Defect / Duplicate Key & Parsing Error | ESLint (`no-dupe-keys`, `no-unused-vars`, parsing error) + Prettier | `Backend/config/mockFirestore.js`, `Backend/tests/seed.test.js`, `Frontend/src/components/Dashboard.js`, `Frontend/package-lock.json` | Post-merge duplicate `runTransaction` key shadowed atomic transactions; `seed.test.js` had unused vars and did not isolate `DB_PROVIDER=mock`; duplicate `const displayName` broke `Dashboard.js`; commit `5dc6fbe` reverted `yaml@2.9.1` in `Frontend/package-lock.json`. | Removed duplicate `runTransaction`, isolated `seed.test.js` to mock Firestore, deduplicated & formatted `Dashboard.js`, and restored `yaml@2.9.1` in lockfile. | [`3c0e4db`](https://github.com/AyYildirim-05/CareerConnect/commit/3c0e4db), [`a922741`](https://github.com/AyYildirim-05/CareerConnect/commit/a922741), [`89180e0`](https://github.com/AyYildirim-05/CareerConnect/commit/89180e0) (PR #85) |
| **SA-11** | Dead UI Placeholder | Codebase Audit | `Frontend/src/components/Dashboard.js` | Non-clickable `"Screening Question Library"` placeholder card remained on the Recruiter Dashboard. | Removed dead placeholder card and added `Dashboard.test.js` asserting all Recruiter tool cards are interactive links. | [`d761a58`](https://github.com/AyYildirim-05/CareerConnect/commit/d761a58) (PR #93) |
| **SA-12** | Logic Bug / Hardcoded Test Window & Duplicate Alerts | Codebase Audit + Unit Tests | `Backend/services/deadlineService.js`, `Backend/tests/notification.test.js` | Scheduled deadline reminder check still used a hardcoded `29–31 day` test window instead of upcoming deadlines and sent duplicate notifications on repeated runs. | Fixed window to `0–3 days` (`72h`, env-configurable), skipped non-published jobs, added `(userId, jobId, expiresAt)` deduplication, and added unit tests. | [`cdfcbe4`](https://github.com/AyYildirim-05/CareerConnect/commit/cdfcbe4) (PR #94) |
| **SA-13** | Formatting, Encoding & Edge-Case Hygiene | Prettier + Codebase Audit + Unit Tests | `Backend/controllers/jobController.js`, `Frontend/src/components/InterviewReviewHub.js`, `Backend/scripts/seed.js`, `Backend/models/jobPostingModel.js`, `Frontend/src/components/NotificationTemplateModal.js`, `Frontend/src/App.js` | CI Prettier drift on `jobController.js`; corrupted UTF-8 em-dash characters in `InterviewReviewHub.js`; `seed.js` teardown missed `company_reviews` / `company_review_locks`; clearing a job deadline left stale `expiresAt`; close-job modal omitted `Under Review` and showed `"placeholder"` text; `/saved-jobs` lacked a Job Seeker role guard. | Formatted `jobController.js` (`5ebe80c`), fixed UTF-8 characters (`30ac9a8`, PR #99), added US-19 collections to `seed.js`, reset `expiresAt` when clearing deadlines, updated modal copy, added `allowedRoles={['Job Seeker']}` to `/saved-jobs`, and added `InterviewReviewHub.test.js` + backend regression tests. | [`5ebe80c`](https://github.com/AyYildirim-05/CareerConnect/commit/5ebe80c), [`30ac9a8`](https://github.com/AyYildirim-05/CareerConnect/commit/30ac9a8) (PR #99) |

---

## 3. Maintenance & Refactoring Highlights (Sprint 4)

Beyond static analysis fixes, the following targeted maintenance and reliability improvements were completed during Sprint 4:

1. **Transactional Application Withdrawal & Cleanup (`fb548a0`, `f0045ce`)**:
   * Implemented atomic Firestore transactions in `ApplicationModel.withdraw` to delete an application, decrement `applicantCount`, and clean up orphaned private screening notes (`ApplicationNoteModel.deleteByApplication`), preventing data drift if a candidate re-applies.
2. **Mutual Conversation Purge & Storage Hygiene (`732bc4e`)**:
   * Implemented per-user soft delete (`deletedBy`, `clearedAt`) with automatic Firestore batch purge of conversation documents and `messages` subcollections once all participants delete a thread.
3. **Notification & Cover Letter Latency Optimization (`e8ef5da`, `cdfcbe4`, `267e3ba`)**:
   * Resolved notification delivery bugs, fixed `DeadlineService` to monitor real `0–3 day` upcoming deadlines with deduplication, added immediate submission confirmation toasts in `ApplyButton.js`, and tuned Gemini thinking budget/levels (`thinkingConfigFor`) plus retry backoff in `coverLetterService.js`.
4. **UI Standardization, AI Ranking & Dead Code Cleanup (`da9f718`, `eb3c62e`, `7a40247`, `8dbb549`, `d761a58`)**:
   * Consolidated styling into shared design tokens (`Frontend/src/index.css`) and dedicated component stylesheets, removed hardcoded demo login shortcuts and dead Recruiter Dashboard cards, added `100% → 0%` AI job recommendations (`GET /api/jobs/recommendations`) with precomputed `initialMatch` props to eliminate redundant per-card requests, and added category/department filtering on `/jobs`.

---

## 4. Verification Snapshot (2026-11-30)

All identified Sprint 4 maintenance items — integrating `SkillTagFilter.js` (PR #83), covering untested backend modules and expanding frontend Jest coverage to 18 suites (PR #84, PR #90, `a603dfe`, plus `InterviewReviewHub.test.js`), resolving post-merge lint/lockfile issues (PR #85, `5ebe80c`), adding `100% → 0%` AI job recommendations (PR #91), removing dead UI cards (PR #93), fixing upcoming deadline reminders (PR #94), adding application submit/withdrawal toasts and notifications (PR #95, PR #98), adding category/department job filtering (PR #96), merging US-19 Anonymous Interview Review Hub + UTF-8 fix (PR #97, PR #99), and finishing seeding/deadline/modal/RBAC edge-case fixes — have been completed and verified:

* `cd Backend && npm run lint` → **0 errors, 0 warnings**
* `cd Frontend && npm run lint` → **0 errors, 0 warnings**
* `node --check` on all Backend `.js` files (including `deadlineService.js`) → **Passed**
* `cd Backend && npm test` → **23 test suites (243 tests passing)**
* `CI=true npm run test:frontend` → **18 Jest test suites (42 tests passing)**
* `cd Frontend && CI=true npm run build` → **Compiled successfully**
