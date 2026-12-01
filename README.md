# CareerConnect — Job Search & Application Tracking Platform

[![Course](https://img.shields.io/badge/SOEN-341_Software_Process-blue.svg)](https://www.concordia.ca/)
[![Node.js](https://img.shields.io/badge/Node.js-20.x-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![CI](https://github.com/AyYildirim-05/CareerConnect/actions/workflows/ci.yml/badge.svg)](https://github.com/AyYildirim-05/CareerConnect/actions/workflows/ci.yml)

> **Repository URL**: [https://github.com/AyYildirim-05/CareerConnect](https://github.com/AyYildirim-05/CareerConnect)  
> **Course**: SOEN 341 — Software Process (Fall 2026)  
> **Target Audience / Primary Users**: Job Seekers and Recruiters

---

## Table of Contents
- [Project Overview](#project-overview)
- [Identified Problem & Proposed Solution](#identified-problem--proposed-solution)
  - [The Problem](#the-problem)
  - [The Proposed Solution](#the-proposed-solution)
- [System Architecture & Tech Stack](#system-architecture--tech-stack)
- [Key Features](#key-features)
  - [Job Seeker & Core Platform Features](#job-seeker--core-platform-features)
  - [Recruiter & Company Management Features](#recruiter--company-management-features)
  - [Communication & Notifications](#communication--notifications)
  - [Generative AI Suite](#generative-ai-suite)
- [API Overview](#api-overview)
- [Development Setup & Installation](#development-setup--installation)
  - [Prerequisites](#prerequisites)
  - [1. Clone & Install Dependencies](#1-clone--install-dependencies)
  - [2. Environment Variables Configuration](#2-environment-variables-configuration)
  - [3. Run the Application](#3-run-the-application)
  - [4. Local In-Memory Mode & Database Seeding](#4-local-in-memory-mode--database-seeding)
  - [5. Running Tests & Linting](#5-running-tests--linting)
- [Team Process, Agile Governance & CI/CD](#team-process-agile-governance--cicd)
  - [Branching & Pull Request Strategy](#branching--pull-request-strategy)
  - [Definition of Ready (DoR)](#definition-of-ready-dor)
  - [Definition of Done (DoD)](#definition-of-done-dod)
  - [Code Review Guidelines](#code-review-guidelines)
  - [Continuous Integration (GitHub Actions)](#continuous-integration-github-actions)
- [Sprint Progression](#sprint-progression)
- [Repository Directory Structure](#repository-directory-structure)
- [Team Members & Contributions](#team-members--contributions)

---

## Project Overview

**CareerConnect** is a centralized, full-stack web application designed to simplify and optimize the employment lifecycle for both job seekers and talent acquisition teams.

Job seekers can manage their profiles and PDF resumes, automatically parse resumes into editable structured data, search and filter job openings, bookmark roles with automatic deadline alerts, submit or withdraw applications with tailored cover letters, monitor their full 5-stage recruitment funnel (`Applied` → `Under Review` → `Interview` → `Offered` → `Rejected`) with analytics visualizations, message recruiters directly with conversation history controls, and prepare for roles using a full **Generative AI suite** (resume critiques, job compatibility & skill-gap analysis, AI cover letter generation, and automated mock interviews with 100-point rubric evaluations — each backed by deterministic local fallback analyzers).

Simultaneously, recruiters can manage both their personal recruiter profile and branded company pages (with custom cropped logos and banners), publish and manage job postings with application deadlines, filter and triage applicants by status, date, keyword, and skills, review resumes, cover letters, and internal team notes, update pipeline statuses with customizable notification templates, and communicate with candidates in real time.

---

## Identified Problem & Proposed Solution

### The Problem
* **Fragmented Job Tracking**: Job seekers apply across disparate job boards, resulting in disorganized records, missed application deadlines, and poor visibility into application progress.
* **Resume Misalignment & Interview Prep Gaps**: Applicants struggle to tailor resumes and cover letters to specific roles, identify missing skills, or practice targeted technical and behavioral interview questions.
* **Recruiter Screening Inefficiencies**: Recruiters manage high volumes of applications across disconnected tools, making candidate review, status communication, and team collaboration slow and inconsistent.

### The Proposed Solution
* **Unified Application & Analytics Dashboard**: Centralizes application tracking, status history, archived job snapshots, interactive charts, and deadline reminders in one workspace.
* **Automated Resume Parsing & Management**: Extracts structured career details from uploaded PDF resumes into editable profile records alongside PDF preview and JSON import/export.
* **End-to-End Recruiter Workspace**: Branded company profiles, multi-recruiter support, job posting lifecycle controls, applicant review panels with internal notes, templated status notifications, and direct in-app messaging.
* **GenAI Career Assistant**: Powered by Google Gemini with automatic fallback models on every AI feature (5 deterministic local heuristic/template fallbacks plus optional secondary LLM failover via `GEMINI_FALLBACK_MODEL`) to deliver resume critiques, job compatibility scoring, tailored cover letters, and graded mock interviews.

---

## System Architecture & Tech Stack

| Layer | Technology | Description |
|---|---|---|
| **Frontend** | React 18, React Router v6, Custom CSS Design System | Responsive, component-driven SPA with centralized CSS variables (`Frontend/src/index.css`) and role-based route protection |
| **Backend / API** | Node.js (v20.x), Express.js (v4.19) | Modular RESTful API (routes, controllers, models, services, middleware) running on port `5500` |
| **Database** | Firebase Cloud Firestore (`firebase-admin`), In-Memory Mock Firestore, optional PostgreSQL (`pg`) | Cloud Firestore primary store with an automatic pre-seeded in-memory Firestore provider for zero-config local dev & demos, plus optional PostgreSQL support |
| **Authentication & Security** | JWT (`jsonwebtoken`), `bcryptjs`, Rate Limiting, Input Sanitization | Role-Based Access Control (`Job Seeker` / `Recruiter`), hashed passwords, and burst/hourly rate limiting on GenAI endpoints |
| **Document & Media Processing** | `multer`, `pdf-parse`, HTML5 Canvas (`ImageCropper.js`) | Multipart PDF resume upload/extraction and interactive client-side cropping for company logos and banners |
| **Generative AI** | Google Gemini API (`gemini-flash-lite-latest` / `gemini-3.6-flash`) + Fallback Models | Resume critique, job compatibility & skill-gap analysis, cover letter generation, and automated mock interview generation & evaluation — each backed by deterministic local heuristic/template fallbacks plus secondary LLM failover (`GEMINI_FALLBACK_MODEL`) for cover letters |
| **Testing, Linting & CI/CD** | Node.js Test Runner (`node --test`), Jest (`react-scripts test`), ESLint, Prettier, GitHub Actions | 23 backend test suites (243 tests) with coverage reporting, 18 frontend Jest test suites (42 tests), ESLint/Prettier static checks, and automated CI verifying lint, tests, and production builds |

---

## Key Features

### Job Seeker & Core Platform Features
1. **Role-Based Authentication (US-01)**: Secure registration and login separating `Job Seeker` and `Recruiter` roles with salted `bcryptjs` password hashing and JWT bearer tokens.
2. **Job Seeker Profile & PDF Resume Management (US-02)**: Manage personal profile information and upload, preview, replace, or delete PDF resumes directly from the profile and resume management pages.
3. **Automated Resume Parsing & Editable JSON Profile (US-21)**: Extracts work experience, education, skills, and personal details from uploaded PDF resumes into structured, manually editable fields with JSON upload and download support.
4. **Job Search & Multi-Criteria Filtering (US-04)**: Debounced search and multi-parameter filtering across published job postings (keywords, location, category/department, work mode, employment type).
5. **Saved Jobs & Automated Deadline Alerts**: Bookmark jobs to a Saved Jobs dashboard. The background worker checks every 15 minutes for saved jobs expiring within 48 hours by default and sends deduplicated in-app reminders.
6. **Application Submission, Withdrawal, Funnel Tracking & Analytics (US-05, US-32, US-33)**: Apply to jobs with a resume and optional cover letter, cancel/withdraw active applications atomically with confirmation dialogs, toast feedback, and in-app notifications, track the full 5-stage lifecycle (`Applied` → `Under Review` → `Interview` → `Offered` → `Rejected`), inspect archived job details even after postings close, and view visual pipeline analytics on `/application-analytics`.
7. **Anonymous Interview Review Hub (US-19)**: Eligible job seekers can publish, edit, and delete anonymous company interview reviews (difficulty, outcome, rating, and notes) directly on company pages (`/companies/:id`).
8. **Unified Responsive UI (US-25)**: Consistent global design system across dashboards, job cards, company pages, navigation, and modals.

### Recruiter & Company Management Features
1. **Recruiter Personal Profile Management (US-35)**: Recruiters can view and edit their own personal professional profile (name, phone, job title/position, department, location, and bio) on `/profile` alongside their company page.
2. **Company Profiles & Multi-Recruiter Support**: Recruiters can create a new company page or join an existing company, preventing duplicate company entries while allowing collaborative hiring.
3. **Company Branding (Logo & Banner Cropping)**: Upload, interactively crop, update, and remove company logos and banners with file-type validation (`PNG`, `JPEG`, `WebP`).
4. **Job Posting Lifecycle & Deadlines**: Create, edit, publish, close, and delete job postings with structured requirements, work modes, job types, and application deadlines.
5. **Candidate Triage, Applicant Filtering & Review Notes (US-14, US-15, US-34)**: Filter and sort applicants per posting by status (`Applied`, `Under Review`, `Interview`, `Offered`, `Rejected`), submission date range, keyword, and technical skill tags (`SkillTagFilter`), inspect resumes and submitted cover letters, and attach private recruiter team notes.
6. **Status Pipeline & Notification Templates (US-20)**: Update applicant statuses and close postings using customizable notification templates to keep candidates informed automatically.

### Communication & Notifications
1. **In-App Direct Messaging & Conversation History Management (US-07, US-31)**: Dedicated `/messages` hub enabling direct conversation threads between Job Seekers and Recruiters, with per-user soft delete, clear history, and automatic mutual Firestore batch purge once all participants remove a thread.
2. **In-App Notification Center**: Real-time notifications for application submissions, withdrawals (recruiter & seeker confirmation alerts with instant navbar refresh), status updates, and approaching saved-job deadlines, with per-item read, mark-all-read, and clear-all controls.

### Generative AI Suite
All four GenAI features use the Google Gemini API as the primary inference engine and include automatic fallback models (**6 fallback mechanisms total**: 5 deterministic local heuristic/template fallbacks + 1 configurable secondary LLM failover) so every feature remains functional offline or during API outages/rate limits (full prompt, fallback, privacy, and validation details in [`Documentation/AI_Feature_Validation.md`](Documentation/AI_Feature_Validation.md)):

1. **AI Resume Feedback & Critique**: Analyzes an uploaded PDF resume (optionally targeted toward a desired role/job) and returns structured strengths, missing keywords, and actionable revision recommendations — backed by a **role-aware local heuristic analyzer** (`provider: 'heuristic-analyzer'` in `resumeFeedbackService.js`).
2. **AI Job Compatibility, Recommendations & Skill-Gap Analyzer (US-36)**: Evaluates candidate-job fit across open postings (`GET /api/jobs/recommendations` and `GET /api/jobs/:id/match`), ranking opportunities from **100% down to 0%** on `/jobs` and showcasing Top 3 recommendations on the Job Seeker Dashboard, alongside matched skills, missing skills, and tailored improvement tips — backed by **`LocalCompatibilityAnalyzer`** (`provider: 'heuristic-analyzer'` in `localCompatibilityAnalyzer.js`, 70+ skills & 19 alias groups).
3. **AI Cover Letter Generator & Draft Enhancer**: Generates or enhances tailored multi-paragraph cover letters from the candidate's saved resume profile or pasted resume text and a target job description (with burst & hourly rate limiting and direct attachment during job applications) — backed by a two-tier fallback: **secondary LLM failover** (`GEMINI_FALLBACK_MODEL`) on retries/timeouts and an **offline keyword template fallback** (`fallbackLetter`, `source: 'template'` in `coverLetterService.js`).
4. **Automated Mock Interview Engine & 100-Point AI Evaluation (US-12)**:
   * Generates 5 job-specific interview questions (3 technical/role-specific + 2 behavioral STAR questions) inside an interactive modal (`MockInterviewModal.js`), with a **heuristic question generator fallback** (`provider: 'heuristic-generator'` in `mockInterviewService.js`).
   * Supports adding extra AI-generated or custom questions to an active session (`POST /api/mock-interviews/:interviewId/questions`).
   * Evaluates candidate transcripts on a **100-point grading rubric** with letter grades and per-question feedback (`MockInterviewScorecard.js`), with the option to save and revisit past critiques (`SavedCritiques.js`), backed by a **heuristic transcript evaluator fallback** (`provider: 'heuristic-evaluator'` in `mockInterviewEvaluationService.js`).

---

## API Overview

All endpoints are served under `/api` (default base URL: `http://localhost:5500/api`):

| Route Prefix | Purpose |
|---|---|
| `GET /api/health` | Service health check |
| `/api/auth` | User registration, login, and current session profile (`/register`, `/login`, `/me`) |
| `/api/profile` | Job Seeker & Recruiter personal profile management (`GET/PUT`) and Job Seeker PDF resume upload, preview, and deletion |
| `/api/resumes` | PDF resume upload & parsing, structured JSON profile CRUD/download, and AI resume feedback |
| `/api/companies` | Public company directory/pages, recruiter company create/join/update, and logo/banner media endpoints |
| `/api/jobs` | Job search & listing, recruiter job CRUD/publish, applicant triage & filtering (`/api/jobs/:id/applicants`), saved job bookmarks, and AI job match analysis |
| `/api/applications` | Application submission, transactional withdrawal (`DELETE`) with notifications, seeker tracking/stats/archived details, recruiter applicant review, notes, status updates, notification templates, and job closure |
| `/api/company-reviews` | Anonymous interview reviews per company, eligibility checks, and job-seeker review CRUD (`US-19`) |
| `/api/conversations` | In-app direct messaging conversations and message threads |
| `/api/notifications` | In-app notification listing, read toggles, and clear-all |
| `/api/mock-interviews` *(alias `/api/interviews`)* | Start/resume mock interviews, save transcripts, add custom/AI questions, run AI evaluations, and manage saved critiques |
| `/api/ai` | Rate-limited GenAI endpoints (tailored cover letter generation via `POST /api/ai/cover-letter`) |

---

## Development Setup & Installation

### Prerequisites
* **Node.js**: `v20.x` recommended (`v18.x` or higher supported)
* **npm**: `v9.x` or higher
* **Git**
* *(Optional)* **Firebase Firestore** service account credentials (if omitted, the backend automatically starts in **In-Memory Demo Mode** with pre-seeded data)
* *(Optional)* **Google Gemini API Key** for live GenAI responses

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/AyYildirim-05/CareerConnect.git
cd CareerConnect

# Install root, Backend, and Frontend dependencies in one command
npm run install:all
```

### 2. Environment Variables Configuration

Create `.env` files in `Backend/` and `Frontend/`:

**`Backend/.env`**:
```env
PORT=5500
JWT_SECRET=your_super_secret_jwt_key
JWT_EXPIRES_IN=24h

# Database provider: "firebase" (default), "mock" (in-memory demo), or "postgres"
DB_PROVIDER=firebase

# Option A: Firebase Firestore via service account file (relative to Backend/)
FIREBASE_SERVICE_ACCOUNT_PATH=config/firebase-service-account.json
FIREBASE_PROJECT_ID=your_firebase_project_id

# Option B: Firebase Firestore via inline credentials
# FIREBASE_CLIENT_EMAIL=your_service_account_email
# FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# Option C: PostgreSQL (requires DB_PROVIDER=postgres)
# DATABASE_URL=postgresql://postgres:password@localhost:5432/careerconnect
# PG_SSL=false

# Generative AI (Google Gemini)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-flash-lite-latest
# Optional overrides for cover letter generation:
# COVER_LETTER_MODEL=gemini-3.6-flash
# GEMINI_FALLBACK_MODEL=gemini-flash-lite-latest
```

**`Frontend/.env`**:
```env
REACT_APP_API_BASE_URL=http://localhost:5500/api
```

### 3. Run the Application

Run both Backend and Frontend concurrently from the repository root:
```bash
npm run dev
```

Or start each service individually in separate terminals:
```bash
# Terminal 1 — Backend API (http://localhost:5500)
cd Backend
npm run dev

# Terminal 2 — Frontend Client (http://localhost:3000)
cd Frontend
npm start
```

The frontend runs at `http://localhost:3000` and communicates with the backend at `http://localhost:5500/api`.

### 4. Local In-Memory Mode & Database Seeding
If no Firebase credentials are configured (or when `DB_PROVIDER=mock`), the backend automatically initializes an **In-Memory Firestore Provider** (`Backend/config/mockFirestore.js`) for local development and automated testing without requiring cloud credentials. Register a new Job Seeker or Recruiter account through `/register`, or populate realistic local/staging test data (3 companies, 3 recruiters, 5 job seekers, postings, and applications) with the guarded seeding utility (`Backend/scripts/runSeed.js`, blocked when `NODE_ENV=production`).

### 5. Running Tests & Linting
Backend unit and integration tests use Node's native test runner (`node --test`) across **23 test suites (243 tests)** covering authentication & RBAC, seeker/recruiter profiles, PDF resume storage & parsing, company branding, anonymous interview reviews (`US-19`), job postings/deadlines/search, saved jobs, applications & withdrawal notifications, candidate triage filtering, notifications & deduplicated deadline reminders, conversation history, database seeding, cover letters, AI job matching & `100 → 0` recommendations, resume feedback, and mock interviews. Frontend unit tests use Jest (`react-scripts test`) across **18 test suites (42 tests)** covering auth/RBAC, dashboards, navigation & notifications, job search & AI-ranked listings, saved jobs, anonymous interview reviews, application submission/withdrawal/tracking/analytics, recruiter skill filtering, AI components, and API services. See the **[Wiki — Testing](https://github.com/AyYildirim-05/CareerConnect/wiki/Testing)** page for the full inventory.

```bash
# Run backend tests from the repository root
npm test

# Run backend tests with code coverage
cd Backend && npm run test:coverage

# Run frontend Jest unit tests
npm run test:frontend

# Run ESLint across both Backend and Frontend
npm run lint
```

---

## Team Process, Agile Governance & CI/CD

### Branching & Pull Request Strategy
* **Primary Branches**:
  * `main`: Integration and release branch verified by CI.
  * `develop` / `dev`: Integration branches for sprint work when active.
* **Feature & Fix Branches**:
  * Features: `feature/US-<id>-<short-description>` (e.g., `feature/US-04-job-search-filtering`, `feature/US-25-ui-consistency`)
  * Bugfixes: `bugfix/<issue-id>-<short-description>` or `fix/<short-description>`
* **Pull Request (PR) Requirements**:
  1. Link the PR to its corresponding GitHub Issue (`Closes #IssueNumber`).
  2. Obtain at least **one peer code review approval** before merging.
  3. Ensure all GitHub Actions CI checks pass (Backend unit tests + Frontend production build).

### Definition of Ready (DoR)
A User Story is ready for sprint backlog inclusion when:
- [x] It follows standard Agile syntax: *"As a `<role>`, I want `<feature>` so that `<benefit>`"*.
- [x] Explicit Acceptance Criteria are defined.
- [x] Effort estimation (story points) has been assigned.
- [x] Technical dependencies and schema impacts are documented.
- [x] Assigned team member has reviewed and accepted the scope.

### Definition of Done (DoD)
A task or user story is considered Done when:
- [x] Code is implemented adhering to project conventions and UI consistency standards.
- [x] Backend tests pass (`npm test`) and Frontend builds cleanly (`npm run build`).
- [x] Code has been reviewed and merged cleanly without conflicts.
- [x] Acceptance criteria are verified in the running application.
- [x] GenAI interactions involved are logged in `Documentation/AI_Usage_Log.md` and `Documentation/AI_Log/`.

### Code Review Guidelines
* **Readability**: Logic is modular, clean, and separated cleanly across routes, controllers, models, and services.
* **Security**: Input validation/sanitization, password hashing, JWT verification, RBAC role guards, and AI rate limiting are enforced.
* **Scope Verification**: Implements all acceptance criteria stated in the linked user story with accompanying tests.

### Continuous Integration (GitHub Actions)
The workflow in `.github/workflows/ci.yml` runs automatically on pushes, pull requests to `main`, `dev`, and `develop`, and manual triggers (`workflow_dispatch`) using Node.js `20.x`:
1. **Lint & Format**: Verifies Backend JS syntax (`node --check`), runs ESLint with `--max-warnings=0` across `Backend/` and `Frontend/`, and enforces Prettier formatting on modified files.
2. **Backend Tests**: Installs dependencies with `npm ci` in `Backend/`, runs `npm run test:coverage` (`NODE_ENV=test`), publishes a coverage summary, and uploads coverage report artifacts.
3. **Frontend Tests & Build**: Installs dependencies with `npm ci` in `Frontend/`, runs frontend Jest unit tests (`npm test`, `CI=true`), and verifies the production build with `npm run build` (`CI=true`).

Team meeting logs, AI usage transcripts, validation reports, static analysis reports, and contribution logs are maintained under `Documentation/`:
* [`Documentation/Meeting Notes.md`](Documentation/Meeting%20Notes.md) — Weekly sprint meeting minutes
* [`Documentation/AI_Usage_Log.md`](Documentation/AI_Usage_Log.md) & `Documentation/AI_Log/` — Consolidated AI usage log and per-member AI logs/PDFs
* [`Documentation/AI_Feature_Validation.md`](Documentation/AI_Feature_Validation.md) — AI feature validation, prompts, fallback models, privacy, and failure handling
* [`Documentation/Static_Analysis_Report.md`](Documentation/Static_Analysis_Report.md) — Static analysis findings, resolutions, and linked fix commits
* [`Documentation/Contribution_Log.md`](Documentation/Contribution_Log.md) — Detailed per-member contribution log across Sprints 1–4

---

## Sprint Progression

* **Sprint 1 — Foundation & Core Auth**: Repository & Agile board initialization, Firestore OOP data models + in-memory demo provider, role-based registration & JWT login (US-01), initial PDF resume upload & viewer, and project documentation.
* **Sprint 2 — Core Job Marketplace & First GenAI Features**: Job Seeker profile & PDF resume management (US-02), automated PDF-to-JSON resume parsing with manual editing (US-21), company profiles & recruiter job postings CRUD with logo cropping, job search & multi-criteria filtering (US-04), saved jobs & bookmarks, in-app direct messaging (US-07), GitHub Actions CI pipeline, AI resume feedback, and AI job compatibility & skill-gap analyzer.
* **Sprint 3 — Full Pipeline, Analytics & Advanced GenAI**: Application submission & pipeline tracking (US-05), application analytics & history charts, notification & deadline reminder system, job posting deadlines, company banner cropping, AI automated mock interview engine with 100-point rubric evaluation & custom questions (US-12), recruiter notification templates & job closure workflow (US-20), AI cover letter generator with application attachment & recruiter review panel with notes, and responsive UI standardization (US-25).
* **Sprint 4 — Quality Assurance, Maintenance & Finalization**: Database cleanup & seeding utility (US-27), full-repository ESLint & Prettier enforcement in CI (US-30), CI coverage reporting & artifacts, candidate triage filtering backend & UI (US-15, US-34), conversation history deletion & mutual Firestore purge (US-31), transactional application withdrawal workflow with in-app notifications & confirmation toasts (US-32), `"Under Review"` 5-stage application lifecycle status (US-33), recruiter personal profile management (US-35), AI job recommendations ranked `100% → 0%` (US-36), anonymous interview review hub (US-19), category/department job filtering, `0–3 day` deduplicated deadline reminders, expanded backend & frontend unit test suites in CI (23 backend / 243 tests + 18 frontend / 42 tests), dedicated GitHub Wiki Testing section, and Sprint 4 quality/validation reports (`AI_Feature_Validation.md`, `Static_Analysis_Report.md`, `Contribution_Log.md`).

---

## Repository Directory Structure

```text
CareerConnect/
├── .github/
│   └── workflows/
│       └── ci.yml                       # GitHub Actions CI (Lint/Format + Backend tests/coverage + Frontend build)
├── .prettierrc                          # Shared Prettier formatting rules
├── Backend/
│   ├── .eslintrc.json                   # Backend ESLint configuration
│   ├── config/
│   │   ├── db.js                        # Firestore / Mock Firestore / PostgreSQL initializer
│   │   └── mockFirestore.js             # In-memory Firestore provider for local dev & tests
│   ├── controllers/                     # Route handlers (auth, jobs, applications, companies, company reviews, profile, resumes, messages, notifications, mock interviews, job match)
│   ├── middleware/                      # JWT auth & RBAC, Multer file uploads, AI rate limiter
│   ├── models/                          # Firestore data models (user, jobSeeker, recruiter, company, companyReview, jobPosting, savedJob, application, applicationNote, conversation, message, notification, mockInterview)
│   ├── routes/                          # Express REST API routers
│   ├── scripts/                         # Guarded database cleanup & seeding utilities (seed.js, runSeed.js)
│   ├── services/                        # Business logic & GenAI services (Gemini resume feedback, compatibility & local fallback, cover letter, mock interview & evaluation, PDF parser, deadlineService.js, notifications, sanitization)
│   ├── tests/                           # 23 Node test suites (243 tests, node --test)
│   ├── uploads/                         # Local storage for uploaded PDF resumes
│   ├── package.json
│   └── server.js                        # Express entry point (port 5500)
├── Frontend/
│   ├── .eslintrc.json                   # Frontend ESLint configuration
│   ├── public/
│   └── src/
│       ├── components/                  # UI components & Jest tests (Dashboard, Navbar, JobListings, JobCard, JobSearchFilter, MyJobPostings, JobPostingForm, Companies, CompanyPage, CompanyForm, InterviewReviewHub, ImageCropper, ApplyButton, ApplicationTracker, ApplicationCharts, ApplicantReviewPanel, SkillTagFilter, SavedJobs, Messages, ResumeUpload, ResumeProfileEditor, ProfileResumeManager, ResumeFeedbackCard, JobMatchWidget, SkillGapAnalysisPanel, CoverLetterGenerator, MockInterviewModal, MockInterviewScorecard, MockInterviewWidget, SavedCritiques, NotificationTemplateModal)
│       ├── context/                     # AuthContext
│       ├── hooks/                       # Custom hooks (useDebounce)
│       ├── pages/                       # Page views & Jest tests (Profile, ResumeManagement, ApplicationAnalytics, ApplicationTracking)
│       ├── services/                    # Frontend API client modules & Jest tests
│       ├── App.js                       # Router & role-protected routes
│       └── index.css                    # Global CSS Design System
├── Documentation/
│   ├── AI_Log/                          # Per-member AI session transcripts & Sprint 4 PDF reports
│   ├── AI_Feature_Validation.md         # GenAI validation, fallback models, privacy & failure handling
│   ├── AI_Usage_Log.md                  # Consolidated GenAI usage table
│   ├── Contribution_Log.md              # Detailed team contribution log (Sprints 1–4)
│   ├── Meeting Notes.md                 # Weekly sprint meeting minutes
│   └── Static_Analysis_Report.md        # Static analysis findings, fixes & commit links
├── package.json                         # Root workspace scripts (install:all, dev, test)
└── README.md
```

---

## Team Members & Contributions

| Member Name | Student ID | GitHub Handle | Primary Role | Key Contributions |
|---|---|---|---|---|
| **Ahmet Yusuf Yildirim** | `40340020` | `@AyYildirim-05` | Scrum Master / Full-Stack & AI | Repository & Agile setup, Auth (US-01), Firestore OOP models, PDF viewer & JSON resume parser (US-21), GitHub Actions CI & ESLint (US-30), AI resume feedback, AI job compatibility & recommendations (US-36), Automated mock interview engine & grading UI, Conversation history (US-31), Application withdrawal & notifications (US-32), Under Review status & applicant filter UI (US-33/34), Recruiter profile (US-35), Unit tests, Sprint 4 quality/validation reports & meeting minutes |
| **Le Viet Cuong** | `40151142` | `@cuonglv1108` | Frontend & Profile Lead | Job Seeker profile management (US-02), PDF resume upload/preview/delete integration, Global CSS design system & responsive UI consistency (US-25), Anonymous Interview Review Hub (US-19) |
| **Nassim Saidi** | `40345885` | `@nassimsaidipro` | Backend & Recruiter Lead | Company profiles & multi-recruiter support, logo & banner upload/cropping, recruiter job postings CRUD & deadlines, cover letter attachment & recruiter applicant review panel with notes (US-14), backend unit tests |
| **Darwinsh Saint-Jean** | `40341644` | `@Darivaci` | Full-Stack Developer | Job model, Saved Jobs & bookmarking, Notification & deadline reminder system (seeker & recruiter status alerts), Application history & analytics charts, AI Cover Letter generator |
| **Shaarav Dhingra** | `40297531` | `@shaaravd` | Full-Stack Developer | Job search & multi-criteria filtering (US-04), Application submission & status tracking pipeline (US-05), Candidate triage & filtering engine (US-15), Database cleanup & seeding utility (US-27) |
| **Andy Su** | `40226463` | `@su_andy` | Full-Stack & AI / QA | In-app direct messaging (US-07), AI mock interview evaluation (US-12), Recruiter notification templates & job closure workflow (US-20), Agile governance & README documentation |
