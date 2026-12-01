# Claude Code Chat Log — 2026-11-30

**Author:** Nassim
**Tool:** Claude Code (Claude Opus 5.5)
**Topic:** GitHub acceptance tests for US-03, US-16 and US-14

---

## 1. Request

> I need to write acceptance tests for GitHub. Here is what I did and a reference of what I need to do.

Nassim gave a summary of his user stories, commits and test files, plus a screenshot of the US-13 acceptance test (#63) as the format to follow.

### What Claude did
- Read the GitHub issue list to match the work to its stories: job postings → **US-03 (#21)**, company profile → **US-16 (#34)**, cover letter + applicant review → **US-14 (#32)**.
- Corrected the guess that deadlines were US-14: the "US-14 finalized" commit only touched `ApplyButton.js`. Deadlines have no story of their own, so they went under US-03. The company banner went under US-16.
- Looked up the controllers, models, routes and frontend components for each story and wrote three issue bodies (acceptance criteria + implementation), with links pinned to commit `f0045ce` on `main`.
- Noted that US-16 asks for logos up to 2 MB `.png`/`.jpg`, while the code accepts PNG/JPEG/WebP up to 300 KB after cropping.

---

## 2. Request

> Can you do it like that (screenshot of the US-34 acceptance test, #87)

### What Claude did
Rewrote the three issues in the #87 style: title `Acceptance Test for US-XX`, `Parent story #N`, criteria naming pages (`/recruiter/jobs`, `/recruiter/company`, `/companies/:id`) and buttons in bold, links in brackets at the end of each item, and an Implementation section naming the functions and linking the test files.

---

## 3. Requests

> Where do I put this

Explained how to add each test as a sub-issue of its parent story (**Create sub-issue** on #21, #34 and #32), and to set Status to Done and the Feature label.

> Can you write a resume of this US / Just US-14 shorter

Wrote short summaries of the stories. Final US-14 summary:

> Job seekers apply with a cover letter that they write themselves or with AI. Recruiters read the cover letters, add private team notes and update each applicant's status, and every status change notifies the applicant.

---

## 4. Request

> I need the log of this for AI usage

### What Claude did
Saved this log to `Documentation/AI_Log/Nassim/Claude_Chat_Log_2026-11-30.md` and added an entry to `Documentation/AI_Usage_Log.md`.

### Not verified
The backend tests were not run in this session. A few frontend line ranges in the issue links are approximate.
