import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import apiRequest from '../services/apiRequest';
import { fetchPublishedJobs, fetchJob } from '../services/jobService';
import { generateCoverLetter } from '../services/aiService';

// ---- helpers -------------------------------------------------------------

const unwrap = (res, ...keys) => {
  if (Array.isArray(res)) return res;
  for (const k of keys) if (res && Array.isArray(res[k])) return res[k];
  return [];
};

const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The profile endpoint may wrap the profile, e.g. { success, profile: {...} }.
const PROFILE_KEYS = ['personalInfo', 'workExperience', 'education', 'projects', 'skills'];
function findProfile(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  if (PROFILE_KEYS.some((k) => k in obj)) return obj;
  for (const v of Object.values(obj)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && PROFILE_KEYS.some((k) => k in v)) return v;
  }
  return null;
}

// Job fields can be named differently depending on how the posting was saved.
const pick = (obj, keys) => {
  for (const k of keys) {
    const v = obj && obj[k];
    if (v !== undefined && v !== null && toText(v).trim()) return toText(v).trim();
  }
  return '';
};
function toText(v) {
  if (v === undefined || v === null) return '';
  if (Array.isArray(v)) return v.map(toText).filter(Boolean).join('\n');
  if (typeof v === 'object') return Object.values(v).map(toText).filter(Boolean).join('\n');
  return String(v);
}
function buildJobPayload(listJob, fullJob) {
  const job = { ...(listJob || {}), ...(fullJob || {}) };
  const companyObj = job.company && typeof job.company === 'object' ? job.company : null;
  return {
    raw: job,
    title: pick(job, ['title', 'jobTitle', 'job_title', 'position', 'name']),
    company:
      pick(job, ['companyName', 'company_name', 'employer']) ||
      (companyObj ? pick(companyObj, ['name', 'companyName']) : pick(job, ['company'])),
    description: pick(job, ['description', 'jobDescription', 'job_description', 'details', 'summary', 'responsibilities', 'about']),
    requirements: pick(job, ['requirements', 'qualifications', 'requiredSkills', 'required_skills', 'skills'])
  };
}

// Convert editor HTML to plain text, keeping paragraph breaks.
function htmlToText(html) {
  const el = document.createElement('div');
  el.innerHTML = html
    .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n');
  return (el.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

const paragraphsToHtml = (text) =>
  text
    .split(/\n\s*\n/)
    .map((p) => `<p>${escapeHtml(p.trim())}</p>`)
    .join('');

// ---- component -----------------------------------------------------------

export default function CoverLetterGenerator() {
  const { token } = useAuth();
  const [params] = useSearchParams();
  const editorRef = useRef(null);

  const [jobs, setJobs] = useState([]);
  const [jobId, setJobId] = useState(params.get('jobId') || '');
  const [resumeProfile, setResumeProfile] = useState(null);
  const [resumeText, setResumeText] = useState('');
  const [tone, setTone] = useState('professional');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [hasDraft, setHasDraft] = useState(false);
  const [source, setSource] = useState('');

  // Load jobs and resumes
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [jobsRes, profileRes] = await Promise.allSettled([
          fetchPublishedJobs(token),
          apiRequest('/resumes/profile', token)
        ]);
        if (cancelled) return;
        if (jobsRes.status === 'fulfilled') setJobs(unwrap(jobsRes.value, 'jobs', 'data'));
        if (profileRes.status === 'fulfilled') {
          const profile = findProfile(profileRes.value);
          if (profile) setResumeProfile(profile);
        }
      } catch (e) {
        /* the form still works with pasted resume text */
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2500);
  };

  const handleGenerate = async () => {
    setError('');
    if (!jobId) return setError('Please select a job posting.');
    if (!resumeProfile && resumeText.trim().length < 50) {
      return setError('No resume found. Upload a resume in Resume Management, or paste your resume text below.');
    }
    setLoading(true);
    try {
      const listJob = jobs.find((j) => String(j.id) === String(jobId));
      let fullJob = null;
      try {
        const jobRes = await fetchJob(jobId, token);
        fullJob = jobRes.job || jobRes.data || jobRes;
      } catch (e) {
        /* fall back to the listing data */
      }
      const job = buildJobPayload(listJob, fullJob);
      if (!job.title) throw { error: 'Could not read the job title from this posting.' };
      if (!job.description && !job.requirements) {
        throw {
          error: 'This job posting has no description or requirements text I can read. ' +
            `Fields found: ${Object.keys(job.raw).join(', ') || '(none)'}`
        };
      }

      const result = await generateCoverLetter(
        {
          ...(resumeProfile && !resumeText.trim() ? { resumeProfile } : { resumeText }),
          tone,
          job: {
            title: job.title,
            company: job.company,
            description: job.description,
            requirements: job.requirements
          }
        },
        token
      );
      if (editorRef.current) editorRef.current.innerHTML = paragraphsToHtml(result.coverLetter);
      setHasDraft(true);
      setSource(result.source);
    } catch (e) {
      const msg = (e && (e.error || e.message)) || 'Failed to generate cover letter.';
      setError(e && e.detail ? `${msg} (${e.detail})` : msg);
    } finally {
      setLoading(false);
    }
  };

  // ---- editor toolbar ----
  const exec = (cmd) => {
    editorRef.current && editorRef.current.focus();
    document.execCommand(cmd, false, null);
  };

  const getText = useCallback(
    () => htmlToText(editorRef.current ? editorRef.current.innerHTML : ''),
    []
  );

  const handleCopy = async () => {
    const text = getText();
    try {
      await navigator.clipboard.writeText(text);
      flash('Copied to clipboard');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(editorRef.current);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('copy');
      sel.removeAllRanges();
      flash('Copied to clipboard');
    }
  };

  const handleExportText = () => {
    const blob = new Blob([getText()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cover-letter.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // PDF: open a clean print view; "Save as PDF" is in the browser's print dialog.
  const handleExportPdf = () => {
    const w = window.open('', '_blank', 'width=800,height=900');
    if (!w) return setError('Please allow pop-ups to export as PDF.');
    w.document.write(`<!doctype html><html><head><title>Cover Letter</title>
<style>
  @page { margin: 25mm; }
  body { font-family: Georgia, 'Times New Roman', serif; font-size: 12pt; line-height: 1.5; color: #000; }
  p { margin: 0 0 12pt; }
</style></head><body>${editorRef.current.innerHTML}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); }, 300);
  };

  const wordCount = hasDraft ? getText().split(/\s+/).filter(Boolean).length : 0;

  return (
    <div style={{ maxWidth: 900, margin: '24px auto', padding: '0 16px' }}>
      <h1>AI Cover Letter Generator</h1>
      <p>Pick a job and a resume, generate a draft, then refine it before exporting.</p>

      <div style={{ display: 'grid', gap: 12, marginBottom: 16 }}>
        <label>
          Job posting
          <select value={jobId} onChange={(e) => setJobId(e.target.value)} style={{ display: 'block', width: '100%' }}>
            <option value="">Select a job…</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}{j.companyName ? ` – ${j.companyName}` : ''}
              </option>
            ))}
          </select>
        </label>

        {resumeProfile ? (
          <div style={{ fontSize: 14 }}>
            Using your saved resume profile
            {resumeProfile.personalInfo && resumeProfile.personalInfo.fullName ? ` (${resumeProfile.personalInfo.fullName})` : ''}.
          </div>
        ) : null}

        <label>
          {resumeProfile
            ? 'Optional: paste different resume text to use instead'
            : 'No saved resume found. Upload one in Resume Management, or paste your resume text here'}
          <textarea
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
            rows={resumeProfile ? 3 : 6}
            maxLength={12000}
            style={{ display: 'block', width: '100%' }}
          />
        </label>

        <label>
          Tone
          <select value={tone} onChange={(e) => setTone(e.target.value)} style={{ display: 'block' }}>
            <option value="professional">Professional</option>
            <option value="enthusiastic">Enthusiastic</option>
            <option value="concise">Concise</option>
          </select>
        </label>

        <div>
          <button onClick={handleGenerate} disabled={loading}>
            {loading ? 'Generating…' : hasDraft ? 'Regenerate draft' : 'Generate cover letter'}
          </button>
        </div>
      </div>

      {error && <div role="alert" style={{ color: '#b00020', marginBottom: 12 }}>{error}</div>}

      <section style={{ display: hasDraft ? 'block' : 'none' }}>
        <div role="toolbar" aria-label="Formatting" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('bold')}><b>B</b></button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('italic')}><i>I</i></button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('underline')}><u>U</u></button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertUnorderedList')}>• List</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('undo')}>Undo</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('redo')}>Redo</button>
          <span style={{ flex: 1 }} />
          <button type="button" onClick={handleCopy}>Copy</button>
          <button type="button" onClick={handleExportText}>Export .txt</button>
          <button type="button" onClick={handleExportPdf}>Export PDF</button>
        </div>

        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          aria-label="Cover letter editor"
          style={{
            minHeight: 320, padding: 16, border: '1px solid #ccc', borderRadius: 6,
            background: '#fff', color: '#111', lineHeight: 1.6, fontFamily: 'Georgia, serif'
          }}
        />
        <div style={{ fontSize: 13, color: '#666', marginTop: 6 }}>
          {wordCount} words
          {source === 'template' && ' · Basic template draft (AI service not configured)'}
          {notice && <span style={{ marginLeft: 12, color: '#0a7a2f' }}>{notice}</span>}
        </div>
      </section>
    </div>
  );
}