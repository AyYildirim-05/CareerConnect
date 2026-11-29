
import React, {
  useCallback,
  useEffect,
  useRef,
  useState
} from 'react';

import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import apiRequest from '../services/apiRequest';
import {
  fetchPublishedJobs,
  fetchJob
} from '../services/jobService';
import { generateCoverLetter } from '../services/aiService';

import './CoverLetterGenerator.css';

// Helpers

const unwrap = (res, ...keys) => {
  if (Array.isArray(res)) return res;

  for (const key of keys) {
    if (res && Array.isArray(res[key])) {
      return res[key];
    }
  }

  return [];
};

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const PROFILE_KEYS = [
  'personalInfo',
  'workExperience',
  'education',
  'projects',
  'skills'
];

function findProfile(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return null;
  }

  if (PROFILE_KEYS.some(key => key in obj)) {
    return obj;
  }

  for (const value of Object.values(obj)) {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      PROFILE_KEYS.some(key => key in value)
    ) {
      return value;
    }
  }

  return null;
}

function toText(value) {
  if (value === undefined || value === null) {
    return '';
  }

  if (Array.isArray(value)) {
    return value.map(toText).filter(Boolean).join('\n');
  }

  if (typeof value === 'object') {
    return Object.values(value)
      .map(toText)
      .filter(Boolean)
      .join('\n');
  }

  return String(value);
}

const pick = (obj, keys) => {
  for (const key of keys) {
    const value = obj && obj[key];

    if (
      value !== undefined &&
      value !== null &&
      toText(value).trim()
    ) {
      return toText(value).trim();
    }
  }

  return '';
};

function buildJobPayload(listJob, fullJob) {
  const job = {
    ...(listJob || {}),
    ...(fullJob || {})
  };

  const companyObj =
    job.company && typeof job.company === 'object'
      ? job.company
      : null;

  return {
    raw: job,

    title: pick(job, [
      'title',
      'jobTitle',
      'job_title',
      'position',
      'name'
    ]),

    company:
      pick(job, [
        'companyName',
        'company_name',
        'employer'
      ]) ||
      (
        companyObj
          ? pick(companyObj, ['name', 'companyName'])
          : pick(job, ['company'])
      ),

    description: pick(job, [
      'description',
      'jobDescription',
      'job_description',
      'details',
      'summary',
      'responsibilities',
      'about'
    ]),

    requirements: pick(job, [
      'requirements',
      'qualifications',
      'requiredSkills',
      'required_skills',
      'skills'
    ])
  };
}

function htmlToText(html) {
  const element = document.createElement('div');

  element.innerHTML = html
    .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n');

  return (element.textContent || '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const paragraphsToHtml = (text) =>
  String(text || '')
    .split(/\n\s*\n/)
    .map(paragraph =>
      `<p>${escapeHtml(paragraph.trim())}</p>`
    )
    .join('');

// UI icons

function CoverIcon({ name, size = 20 }) {
  const icons = {
    document: (
      <>
        <path d="M6 3h8l5 5v13H6z" />
        <path d="M14 3v6h5M9 13h7M9 17h7" />
      </>
    ),

    arrow: (
      <>
        <path d="m12 19-7-7 7-7" />
        <path d="M5 12h14" />
      </>
    ),

    sparkles: (
      <>
        <path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" />
        <path d="M5 3v4M3 5h4M19 17v4M17 19h4" />
      </>
    ),

    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),

    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </>
    ),

    copy: (
      <>
        <rect x="8" y="8" width="12" height="12" rx="2" />
        <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
      </>
    ),

    download: (
      <>
        <path d="M12 3v12m-5-5 5 5 5-5" />
        <path d="M4 16v4h16v-4" />
      </>
    )
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  );
}

// Cover Letter Generator

export default function CoverLetterGenerator() {
  const { token } = useAuth();
  const [params] = useSearchParams();

  const editorRef = useRef(null);
  const noticeTimer = useRef(null);

  const [jobs, setJobs] = useState([]);
  const [jobId, setJobId] = useState(
    params.get('jobId') || ''
  );

  const [resumeProfile, setResumeProfile] = useState(null);
  const [resumeText, setResumeText] = useState('');
  const [tone, setTone] = useState('professional');

  const [initialLoading, setInitialLoading] = useState(true);
  const [jobsError, setJobsError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [hasDraft, setHasDraft] = useState(false);
  const [source, setSource] = useState('');
  const [wordCount, setWordCount] = useState(0);

  // Load available jobs and saved resume

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      if (!token) {
        setInitialLoading(false);
        return;
      }

      setInitialLoading(true);
      setJobsError('');

      try {
        const [jobsRes, profileRes] =
          await Promise.allSettled([
            fetchPublishedJobs(token),
            apiRequest('/resumes/profile', token)
          ]);

        if (cancelled) return;

        if (jobsRes.status === 'fulfilled') {
          setJobs(
            unwrap(jobsRes.value, 'jobs', 'data')
          );
        } else {
          setJobsError(
            'Unable to load job postings. Please refresh and try again.'
          );
        }

        if (profileRes.status === 'fulfilled') {
          setResumeProfile(
            findProfile(profileRes.value)
          );
        } else {
          setResumeProfile(null);
        }
      } catch {
        if (!cancelled) {
          setJobsError('Unable to load job postings.');
        }
      } finally {
        if (!cancelled) {
          setInitialLoading(false);
        }
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    return () => {
      clearTimeout(noticeTimer.current);
    };
  }, []);

  const flash = (message) => {
    clearTimeout(noticeTimer.current);

    setNotice(message);

    noticeTimer.current = setTimeout(() => {
      setNotice('');
    }, 2500);
  };

  const getText = useCallback(() => {
    return htmlToText(
      editorRef.current
        ? editorRef.current.innerHTML
        : ''
    );
  }, []);

  const updateWordCount = useCallback(() => {
    setWordCount(
      getText().split(/\s+/).filter(Boolean).length
    );
  }, [getText]);

  // Generate cover letter

  const handleGenerate = async () => {
    if (loading) return;

    setError('');
    setNotice('');

    if (!jobId) {
      setError('Please select a job posting.');
      return;
    }

    if (
      !resumeProfile &&
      resumeText.trim().length < 50
    ) {
      setError(
        'No resume found. Upload a resume in Resume Management, or paste your resume text below.'
      );
      return;
    }

    setLoading(true);

    try {
      const listJob = jobs.find(
        job => String(job.id) === String(jobId)
      );

      let fullJob = null;

      try {
        const jobRes = await fetchJob(jobId, token);

        fullJob =
          jobRes.job ||
          jobRes.data ||
          jobRes;
      } catch {
        // Fall back to listing data.
      }

      const job = buildJobPayload(listJob, fullJob);

      if (!job.title) {
        throw new Error(
          'Could not read the job title from this posting.'
        );
      }

      if (!job.description && !job.requirements) {
        throw new Error(
          'This job posting has no readable description or requirements. ' +
          `Fields found: ${Object.keys(job.raw).join(', ') || '(none)'}`
        );
      }

      const result = await generateCoverLetter(
        {
          ...(
            resumeProfile && !resumeText.trim()
              ? { resumeProfile }
              : { resumeText }
          ),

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

      if (
        !result ||
        typeof result.coverLetter !== 'string' ||
        !result.coverLetter.trim()
      ) {
        throw new Error(
          'No cover letter was returned. Please try again.'
        );
      }

      if (editorRef.current) {
        editorRef.current.innerHTML =
          paragraphsToHtml(result.coverLetter);
      }

      setHasDraft(true);
      setSource(result.source || '');
      updateWordCount();

      flash('Cover letter generated successfully.');
    } catch (err) {
      const message =
        err?.error ||
        err?.message ||
        'Failed to generate cover letter.';

      setError(
        err?.detail
          ? `${message} (${err.detail})`
          : message
      );
    } finally {
      setLoading(false);
    }
  };

  // Editor formatting

  const exec = (command) => {
    if (!editorRef.current) return;

    editorRef.current.focus();

    document.execCommand(command, false, null);

    updateWordCount();
  };

  // Copy to clipboard

  const handleCopy = async () => {
    const text = getText();

    try {
      await navigator.clipboard.writeText(text);

      flash('Copied to clipboard.');
    } catch {
      if (!editorRef.current) return;

      const range = document.createRange();
      const selection = window.getSelection();

      if (!selection) return;

      range.selectNodeContents(editorRef.current);

      selection.removeAllRanges();
      selection.addRange(range);

      const copied = document.execCommand('copy');

      selection.removeAllRanges();

      if (copied) {
        flash('Copied to clipboard.');
      } else {
        setError(
          'Unable to copy automatically. Please select and copy the text manually.'
        );
      }
    }
  };

  // Export TXT

  const handleExportText = () => {
    const blob = new Blob(
      [getText()],
      { type: 'text/plain;charset=utf-8' }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');

    link.href = url;
    link.download = 'cover-letter.txt';

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);

    flash('Text export started.');
  };

  // Export PDF using browser print dialog

  const handleExportPdf = () => {
    if (!editorRef.current) return;

    const printWindow = window.open(
      '',
      '_blank',
      'width=800,height=900'
    );

    if (!printWindow) {
      setError('Please allow pop-ups to export as PDF.');
      return;
    }

    printWindow.opener = null;

    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Cover Letter</title>
          <style>
            @page {
              margin: 25mm;
            }

            body {
              font-family: Georgia, 'Times New Roman', serif;
              font-size: 12pt;
              line-height: 1.5;
              color: #000;
              overflow-wrap: anywhere;
            }

            p {
              margin: 0 0 12pt;
            }
          </style>
        </head>

        <body></body>
      </html>
    `);

    printWindow.document.close();

    // Preserve supported formatting without copying
    // arbitrary HTML attributes into the print window.

    const allowedTags = new Set([
      'P', 'DIV', 'BR', 'B', 'STRONG',
      'I', 'EM', 'U', 'UL', 'OL', 'LI',
      'H1', 'H2', 'H3', 'H4', 'H5', 'H6'
    ]);

    function copySafeNode(node, parent) {
      if (node.nodeType === 3) {
        parent.appendChild(
          printWindow.document.createTextNode(
            node.textContent
          )
        );
        return;
      }

      if (node.nodeType !== 1) return;

      if (['SCRIPT', 'STYLE', 'IFRAME'].includes(node.tagName)) {
        return;
      }

      let target = parent;

      if (allowedTags.has(node.tagName)) {
        target = printWindow.document.createElement(
          node.tagName.toLowerCase()
        );

        parent.appendChild(target);
      }

      Array.from(node.childNodes).forEach(child => {
        copySafeNode(child, target);
      });
    }

    Array.from(editorRef.current.childNodes).forEach(node => {
      copySafeNode(node, printWindow.document.body);
    });

    printWindow.focus();

    setTimeout(() => {
      if (!printWindow.closed) {
        printWindow.print();
      }
    }, 300);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    handleGenerate();
  };

  const usingCustomResume = Boolean(resumeText.trim());

  return (
    <main className="cc-cl-page">

      <div className="cc-cl-container">

        {/* Navigation */}

        <Link
          to="/dashboard"
          className="cc-cl-back"
        >
          <CoverIcon name="arrow" size={18} />
          Back to Dashboard
        </Link>

        {/* Page header */}

        <header className="cc-cl-header">

          <div className="cc-cl-header-icon">
            <CoverIcon name="document" size={30} />
          </div>

          <div className="cc-cl-header-content">

            <div className="cc-cl-title-row">
              <h1>AI Cover Letter Generator</h1>

              <span className="cc-cl-ai-badge">
                <CoverIcon name="sparkles" size={14} />
                AI Powered
              </span>
            </div>

            <p>
              Create, personalize and refine a tailored
              cover letter for your next career opportunity.
            </p>

          </div>

        </header>

        {/* Configuration card */}

        <section
          className="cc-cl-card"
          aria-labelledby="cc-cl-config-heading"
        >

          <div className="cc-cl-card-header">

            <div className="cc-cl-step">1</div>

            <div>
              <h2 id="cc-cl-config-heading">
                Cover Letter Configuration
              </h2>

              <p>
                Choose a job and customize your writing preferences.
              </p>
            </div>

          </div>

          <form
            className="cc-cl-form"
            onSubmit={handleSubmit}
            noValidate
          >

            <fieldset disabled={loading || initialLoading}>

              {/* Job posting */}

              <div className="cc-cl-field">

                <label htmlFor="cc-cl-job">
                  Job Posting
                  <span className="cc-cl-required"> *</span>
                </label>

                <select
                  id="cc-cl-job"
                  value={jobId}
                  onChange={event => setJobId(event.target.value)}
                  required
                >
                  <option value="">
                    {initialLoading
                      ? 'Loading job postings...'
                      : 'Select a job opportunity...'}
                  </option>

                  {jobId &&
                    !jobs.some(job =>
                      String(job.id) === String(jobId)
                    ) && (
                      <option value={jobId}>
                        Selected job posting
                      </option>
                    )}

                  {jobs.map(job => (
                    <option key={job.id} value={job.id}>
                      {job.title}
                      {job.companyName
                        ? ` — ${job.companyName}`
                        : ''}
                    </option>
                  ))}

                </select>

                {jobsError ? (
                  <p className="cc-cl-field-error" role="alert">
                    {jobsError}
                  </p>
                ) : (
                  <p className="cc-cl-help">
                    Select the position you are applying for.
                  </p>
                )}

              </div>

              {/* Resume source */}

              <div className="cc-cl-field">

                <span className="cc-cl-label">
                  Resume Source
                </span>

                <div
                  className={
                    resumeProfile || usingCustomResume
                      ? 'cc-cl-resume-status cc-cl-resume-ready'
                      : 'cc-cl-resume-status cc-cl-resume-missing'
                  }
                >

                  <CoverIcon
                    name={
                      resumeProfile || usingCustomResume
                        ? 'check'
                        : 'info'
                    }
                    size={23}
                  />

                  <div>

                    <strong>
                      {initialLoading
                        ? 'Checking resume profile...'
                        : usingCustomResume
                          ? 'Custom resume text selected'
                          : resumeProfile
                            ? 'Saved resume profile'
                            : 'No saved resume found'}
                    </strong>

                    <p>
                      {initialLoading
                        ? 'Please wait.'
                        : usingCustomResume
                          ? 'Your pasted resume text will be used.'
                          : resumeProfile
                            ? 'Your existing resume information will be used.'
                            : 'Upload a resume or paste your resume text below.'}
                    </p>

                    {!initialLoading &&
                      resumeProfile &&
                      !usingCustomResume &&
                      resumeProfile.personalInfo?.fullName && (
                        <span className="cc-cl-resume-name">
                          {resumeProfile.personalInfo.fullName}
                        </span>
                      )}

                    {!initialLoading &&
                      !resumeProfile &&
                      !usingCustomResume && (
                        <Link to="/resume-management">
                          Go to Resume Management
                        </Link>
                      )}

                  </div>

                </div>

              </div>

              {/* Custom resume text */}

              <div className="cc-cl-field">

                <label htmlFor="cc-cl-resume-text">
                  Custom Resume Text

                  <span className="cc-cl-optional">
                    {resumeProfile ? 'Optional' : 'Required'}
                  </span>
                </label>

                <textarea
                  id="cc-cl-resume-text"
                  value={resumeText}
                  onChange={event =>
                    setResumeText(event.target.value)
                  }
                  rows={resumeProfile ? 4 : 6}
                  maxLength={12000}
                  required={!resumeProfile}
                  placeholder="Paste your experience, education, skills and qualifications here..."
                />

                <div className="cc-cl-field-meta">

                  <span>
                    {resumeProfile
                      ? 'Leave empty to use your saved resume.'
                      : 'Enter at least 50 characters.'}
                  </span>

                  <span>
                    {resumeText.length.toLocaleString()} / 12,000
                  </span>

                </div>

              </div>

              {/* Tone */}

              <div className="cc-cl-field">

                <label htmlFor="cc-cl-tone">
                  Writing Tone
                </label>

                <select
                  id="cc-cl-tone"
                  value={tone}
                  onChange={event => setTone(event.target.value)}
                >
                  <option value="professional">
                    Professional
                  </option>

                  <option value="enthusiastic">
                    Enthusiastic
                  </option>

                  <option value="concise">
                    Concise
                  </option>
                </select>

                <p className="cc-cl-help">
                  {tone === 'professional'
                    ? 'A polished and formal writing style.'
                    : tone === 'enthusiastic'
                      ? 'A confident and energetic writing style.'
                      : 'A direct and focused writing style.'}
                </p>

              </div>

            </fieldset>

            <div className="cc-cl-form-footer">

              <span className="cc-cl-form-note">
                <CoverIcon name="info" size={16} />
                Review your generated draft before applying.
              </span>

              <button
                type="submit"
                className="cc-cl-button cc-cl-button-primary"
                disabled={loading || initialLoading}
              >

                {loading ? (
                  <span
                    className="cc-cl-spinner"
                    aria-hidden="true"
                  />
                ) : (
                  <CoverIcon name="sparkles" size={18} />
                )}

                {loading
                  ? 'Generating...'
                  : hasDraft
                    ? 'Regenerate Draft'
                    : 'Generate Cover Letter'}

              </button>

            </div>

          </form>

        </section>

        {/* Error message */}

        {error && (
          <div className="cc-cl-error" role="alert">
            <CoverIcon name="info" size={20} />
            <span>{error}</span>
          </div>
        )}

        {/* Editor card */}

        <section
          className="cc-cl-card"
          aria-labelledby="cc-cl-editor-heading"
          aria-busy={loading}
        >

          <div className="cc-cl-card-header">

            <div className="cc-cl-step">2</div>

            <div>
              <h2 id="cc-cl-editor-heading">
                Your Cover Letter
              </h2>

              <p>
                Review, edit and export your personalized draft.
              </p>
            </div>

          </div>

          {/* Empty or generating state */}

          {!hasDraft && (
            <div
              className="cc-cl-empty"
              role="status"
            >

              <div className="cc-cl-empty-icon">

                {loading ? (
                  <span
                    className="cc-cl-spinner cc-cl-spinner-large"
                    aria-hidden="true"
                  />
                ) : (
                  <CoverIcon name="document" size={36} />
                )}

              </div>

              <h3>
                {loading
                  ? 'Generating your cover letter...'
                  : 'Your draft will appear here'}
              </h3>

              <p>
                {loading
                  ? 'Preparing a personalized draft based on your resume and selected job.'
                  : 'Complete the configuration above to generate your first cover letter.'}
              </p>

            </div>
          )}

          {/* Keep editor mounted so generation can populate it */}

          <div
            className="cc-cl-editor-area"
            hidden={!hasDraft}
          >

            {source === 'template' && (
              <div className="cc-cl-template-notice">

                <CoverIcon name="info" size={18} />

                Basic template draft — AI service is not configured.

              </div>
            )}

            <div
              className="cc-cl-toolbar"
              role="group"
              aria-label="Text formatting"
            >

              <div className="cc-cl-toolbar-group">

                <button
                  type="button"
                  title="Bold"
                  aria-label="Bold"
                  disabled={loading}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => exec('bold')}
                >
                  <strong>B</strong>
                </button>

                <button
                  type="button"
                  title="Italic"
                  aria-label="Italic"
                  disabled={loading}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => exec('italic')}
                >
                  <em>I</em>
                </button>

                <button
                  type="button"
                  title="Underline"
                  aria-label="Underline"
                  disabled={loading}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => exec('underline')}
                >
                  <u>U</u>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => exec('insertUnorderedList')}
                >
                  • List
                </button>

              </div>

              <div className="cc-cl-toolbar-group">

                <button
                  type="button"
                  disabled={loading}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => exec('undo')}
                >
                  Undo
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => exec('redo')}
                >
                  Redo
                </button>

              </div>

            </div>

            <div className="cc-cl-editor-background">

              <div
                ref={editorRef}
                className="cc-cl-editor"
                contentEditable={!loading}
                suppressContentEditableWarning
                role="textbox"
                aria-label="Cover letter editor"
                aria-multiline="true"
                onInput={updateWordCount}
              />

            </div>

            <div className="cc-cl-editor-meta">

              <span>
                {wordCount} {wordCount === 1 ? 'word' : 'words'}
              </span>

              <span>
                Editable draft
              </span>

            </div>

            {/* Export actions */}

            <div className="cc-cl-export-footer">

              <div
                className="cc-cl-notice"
                role="status"
                aria-live="polite"
              >
                {notice && (
                  <>
                    <CoverIcon name="check" size={18} />
                    {notice}
                  </>
                )}
              </div>

              <div className="cc-cl-export-actions">

                <button
                  type="button"
                  className="cc-cl-button cc-cl-button-secondary"
                  onClick={handleCopy}
                  disabled={loading}
                >
                  <CoverIcon name="copy" size={17} />
                  Copy
                </button>

                <button
                  type="button"
                  className="cc-cl-button cc-cl-button-secondary"
                  onClick={handleExportText}
                  disabled={loading}
                >
                  <CoverIcon name="download" size={17} />
                  Export TXT
                </button>

                <button
                  type="button"
                  className="cc-cl-button cc-cl-button-primary"
                  onClick={handleExportPdf}
                  disabled={loading}
                >
                  <CoverIcon name="download" size={17} />
                  Export PDF
                </button>

              </div>

            </div>

          </div>

        </section>

      </div>

    </main>
  );
}
