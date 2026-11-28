# Claude Code Chat Log — 2026-10-26

**Author:** Nassim
**Tool:** Claude Code (Claude Opus 5.5)
**Topic:** Backend unit tests for job postings/editing and company creating/joining/editing

---

## 1. Request

> Inside BackEnd. In test file. Write tests for Job postings/editing and Tests for Company Creating/joining/editing

### What Claude did
- Read `Backend/controllers/jobController.js`, `Backend/controllers/companyController.js`, the models, and the existing `tests/resumeUpdate.test.js` so the new tests follow the same style (`node:test`, `node:assert`, mock `res` object, stubbed model methods).
- Created two test files. Model methods are stubbed with `t.mock.method` (auto-restored after each test), so no database is touched.

**`Backend/tests/jobPosting.test.js`** (14 tests)
- **Create:** saves as draft by default; publishes when `publish: true`; trims fields; rejects missing required fields; rejects invalid `jobType` / `workMode`; requires the recruiter to have a company; 404 when recruiter not found; 500 on DB error.
- **Edit:** updates an owned posting and re-links it to the recruiter's company; 404 missing posting; 403 editing another recruiter's posting; 400 invalid fields; 400 no company; 500 on DB error.

**`Backend/tests/company.test.js`** (17 tests)
- **Create:** creates company (name trimmed); rejects missing name/description; rejects invalid size/website; 409 duplicate name; 409 recruiter already owns a company; 409 recruiter already a member; 500 on DB error.
- **Join:** joins and sets `companyId` on the user; 404 unknown company; 409 already owns a company; 409 already a member.
- **Edit:** updates without renaming jobs when name unchanged; renames job postings when name changes; 404 no company; 400 invalid fields; 409 name taken by another company; 500 on DB error.

### Note found along the way
`npm test` runs `node --test tests/`, which fails on Node 22 (treats the folder as a file). CI uses Node 20, where it works. Locally, run:

```
node --test "tests/*.test.js"
```

---

## 2. Request

> Run the tests

### Result
```
# tests 44
# pass 44
# fail 0
# duration_ms 364.6568
```
All 44 backend tests pass (31 new + 13 existing).

---

## 3. Request

> Save this chat somewhere

### What Claude did
Saved this log to `Documentation/AI_Log/Nassim/Claude_Chat_Log_2026-10-26.md` and added an entry to `Documentation/AI_Usage_Log.md`.
