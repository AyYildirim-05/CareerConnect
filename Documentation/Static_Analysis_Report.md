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
| **SA-07** | Maintainability / Tool Blindspot | Repository Audit + `node --check` | `Backend/services/deadlineService` → `Backend/services/deadlineService.js` | File lacked a `.js` extension, causing both `find Backend -name "*.js"` syntax checks and ESLint to silently skip it. | Renamed to `Backend/services/deadlineService.js`, formatted to match `.prettierrc`, and verified with `node --check` and ESLint. | *Sprint 4 Cleanup PR (Pending Merge)* |
| **SA-08** | Dependency Hygiene & Test Script | Repository Audit | `package.json`, `Frontend/package.json` | Root `package.json` declared a duplicate `multer` dependency belonging to `Backend/`; `Frontend/package.json` lacked a `test` script even though root defined `test:frontend`. | Removed stray root `multer` dependency and added `"test"` script to `Frontend/package.json`. | *Sprint 4 Cleanup PR (Pending Merge)* |

---

## 3. Maintenance & Refactoring Highlights (Sprint 4)

Beyond static analysis fixes, the following targeted maintenance and reliability improvements were completed during Sprint 4:

1. **Transactional Application Withdrawal & Cleanup (`fb548a0`, `f0045ce`)**:
   * Implemented atomic Firestore transactions in `ApplicationModel.withdraw` to delete an application, decrement `applicantCount`, and clean up orphaned private screening notes (`ApplicationNoteModel.deleteByApplication`), preventing data drift if a candidate re-applies.
2. **Mutual Conversation Purge & Storage Hygiene (`732bc4e`)**:
   * Implemented per-user soft delete (`deletedBy`, `clearedAt`) with automatic Firestore batch purge of conversation documents and `messages` subcollections once all participants delete a thread.
3. **Notification & Cover Letter Latency Optimization (`e8ef5da`)**:
   * Resolved notification delivery bugs and tuned Gemini thinking budget/levels (`thinkingConfigFor`) plus retry backoff in `coverLetterService.js` to cut cover letter generation latency and gracefully handle transient `429`/`503` responses.
4. **UI Standardization & Dead Code Cleanup (`da9f718`, `eb3c62e`, `7a40247`)**:
   * Consolidated styling into shared design tokens (`Frontend/src/index.css`) and dedicated component stylesheets (`JobSearchFilter.css`, `MockInterview.css`, `MyJobPostings.css`), and removed hardcoded demo login shortcuts from production auth flows.

---

## 4. Known Remaining Maintenance Items (Tracked for Completion)

* **Unused Frontend Component**: `Frontend/src/components/SkillTagFilter.js` (introduced in PR #66) is not yet wired into `MyJobPostings.js` — tracked for integration alongside recruiter applicant status/date filtering.
* **Test Coverage Expansion**: Five backend modules (`authController.js`, `profileController.js`, `profileResumeController.js`, `notificationController.js`, `deadlineService.js`) and React frontend components currently lack dedicated unit test files.
* **Current Verification Snapshot (2026-11-30)**:
  * `cd Backend && npm run lint` → **0 errors, 0 warnings**
  * `cd Frontend && npm run lint` → **0 errors, 0 warnings**
  * `node --check Backend/services/deadlineService.js` → **Passed**
  * `cd Backend && npm test` → **18 test suites (188 tests)**
