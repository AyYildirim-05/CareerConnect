import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

import {
  fetchJob,
  createJob,
  updateJob,
  publishJob
} from '../services/jobService';

import './JobPostingForm.css';

const JOB_TYPES = [
  'Full-time',
  'Part-time',
  'Contract',
  'Internship'
];

const WORK_MODES = [
  'On-site',
  'Remote',
  'Hybrid'
];

const EMPTY_FORM = {
  title: '',
  description: '',
  department: '',
  location: '',
  jobType: JOB_TYPES[0],
  workMode: WORK_MODES[0],
  requirements: '',
  deadline: ''
};

// Convert ISO date-time to local YYYY-MM-DD.
function toDateInput(value) {
  if (!value) return '';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1
  ).padStart(2, '0');

  const day = String(
    date.getDate()
  ).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function FormIcon({ name, size = 20 }) {
  const icons = {
    back: (
      <>
        <path d="m12 19-7-7 7-7" />
        <path d="M5 12h14" />
      </>
    ),

    company: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M9 21v-4h6v4" />
        <path d="M9 7h.01M15 7h.01M9 12h.01M15 12h.01" />
      </>
    ),

    briefcase: (
      <>
        <rect x="3" y="7" width="18" height="14" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        <path d="M3 13h18" />
      </>
    ),

    document: (
      <>
        <path d="M6 3h8l5 5v13H6z" />
        <path d="M14 3v6h5" />
        <path d="M9 13h7M9 17h7" />
      </>
    ),

    save: (
      <>
        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2z" />
        <path d="M7 3v6h10V3M7 21v-8h10v8" />
      </>
    ),

    publish: (
      <>
        <path d="m22 2-7 20-4-9-9-4 20-7Z" />
        <path d="M22 2 11 13" />
      </>
    ),

    alert: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v4M12 16h.01" />
      </>
    ),

    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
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
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  );
}

function FormField({
  name,
  label,
  error,
  required = false,
  fullWidth = false,
  children
}) {
  return (
    <div
      className={[
        'cc-jpf-field',
        fullWidth ? 'cc-jpf-field-full' : '',
        error ? 'cc-jpf-field-invalid' : ''
      ].filter(Boolean).join(' ')}
    >
      <label
        className="cc-jpf-label"
        htmlFor={name}
      >
        {label}

        {required && (
          <span
            className="cc-jpf-required"
            aria-hidden="true"
          >
            *
          </span>
        )}
      </label>

      {children}

      {error && (
        <p
          id={`${name}-error`}
          className="cc-jpf-field-error"
          role="alert"
        >
          <FormIcon name="alert" size={15} />
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * US-25: Modern Recruiter Job Posting Form.
 *
 * Supports:
 * - Create and edit job postings
 * - Save drafts
 * - Publish job postings
 * - Application deadlines
 * - Form validation
 * - Responsive layout
 *
 * Preserves deadline functionality from main.
 */
export default function JobPostingForm() {
  const { id } = useParams();
  const isEditing = Boolean(id);

  const { token, company } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY_FORM);
  const [status, setStatus] = useState('draft');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(isEditing);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveAction, setSaveAction] = useState(null);

  const today = toDateInput(new Date());

  // Load existing posting in edit mode.
  useEffect(() => {
    let active = true;

    setErrors({});
    setServerError('');
    setLoadFailed(false);

    if (!isEditing) {
      setForm({ ...EMPTY_FORM });
      setStatus('draft');
      setLoading(false);
      return;
    }

    setLoading(true);

    async function loadJob() {
      try {
        const res = await fetchJob(id, token);

        if (!active) return;

        const job = res.job;

        setForm({
          title: job.title || '',
          description: job.description || '',
          department: job.department || '',
          location: job.location || '',
          jobType: job.jobType || JOB_TYPES[0],
          workMode: job.workMode || WORK_MODES[0],
          requirements: Array.isArray(job.requirements)
            ? job.requirements.join(', ')
            : job.requirements || '',
          deadline: toDateInput(job.deadline)
        });

        setStatus(job.status || 'draft');

      } catch (err) {
        if (!active) return;

        setLoadFailed(true);

        setServerError(
          err.error ||
          err.message ||
          'Failed to load job posting.'
        );

      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadJob();

    return () => {
      active = false;
    };

  }, [id, isEditing, token]);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm(prev => ({
      ...prev,
      [name]: value
    }));

    setErrors(prev => {
      if (!prev[name]) return prev;

      const updated = { ...prev };
      delete updated[name];

      return updated;
    });
  }

  function clearDeadline() {
    setForm(prev => ({
      ...prev,
      deadline: ''
    }));

    setErrors(prev => {
      const updated = { ...prev };
      delete updated.deadline;
      return updated;
    });
  }

  function validateForm() {
    const newErrors = {};

    const labels = {
      title: 'Job title',
      description: 'Description',
      department: 'Department',
      location: 'Location',
      requirements: 'Requirements'
    };

    Object.keys(labels).forEach(name => {
      if (!String(form[name] || '').trim()) {
        newErrors[name] =
          `${labels[name]} is required.`;
      }
    });

    if (!JOB_TYPES.includes(form.jobType)) {
      newErrors.jobType = 'Select a valid job type.';
    }

    if (!WORK_MODES.includes(form.workMode)) {
      newErrors.workMode = 'Select a valid work mode.';
    }

    // Optional application deadline.
    if (form.deadline) {
      const deadlineDate = new Date(
        `${form.deadline}T23:59:59`
      );

      if (Number.isNaN(deadlineDate.getTime())) {
        newErrors.deadline =
          'Please select a valid application deadline.';
      } else if (form.deadline < today) {
        newErrors.deadline =
          'Application deadline cannot be in the past.';
      }
    }

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      const firstInvalidField =
        Object.keys(newErrors)[0];

      document
        .getElementById(firstInvalidField)
        ?.focus();

      return false;
    }

    return true;
  }

  async function handleSave(publish) {
    if (saving || loading || loadFailed) return;

    setServerError('');

    if (!validateForm()) return;

    setSaving(true);
    setSaveAction(publish ? 'publish' : 'draft');

    try {
      // Preserve deadline behavior from main:
      // applications close at the end of the selected
      // day in the recruiter's local time.

      const payload = {
        ...form,
        deadline: form.deadline
          ? new Date(
              `${form.deadline}T23:59:59`
            ).toISOString()
          : ''
      };

      if (isEditing) {
        await updateJob(id, payload, token);

        if (publish && status !== 'published') {
          await publishJob(id, token);
        }

      } else {
        await createJob(
          {
            ...payload,
            publish
          },
          token
        );
      }

      navigate('/recruiter/jobs');

    } catch (err) {
      if (err.errors) {
        setErrors(err.errors);
      }

      setServerError(
        err.message ||
        err.error ||
        'Failed to save job posting.'
      );

    } finally {
      setSaving(false);
      setSaveAction(null);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    handleSave(true);
  }

  function fieldProps(name, required = false) {
    return {
      id: name,
      name,
      value: form[name],
      onChange: handleChange,
      disabled: saving,
      required,
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': errors[name]
        ? `${name}-error`
        : undefined
    };
  }

  const isPublished = status === 'published';

  const statusLabel = status
    ? status.charAt(0).toUpperCase() + status.slice(1)
    : 'Draft';

  return (
    <main className="cc-jpf-page">

      {/* Back navigation */}

      <Link
        to="/recruiter/jobs"
        className="cc-jpf-back"
      >
        <FormIcon name="back" size={18} />
        Back to My Postings
      </Link>

      {/* Page header */}

      <header className="cc-jpf-header">

        <div>
          <h1 className="cc-jpf-title">
            {isEditing
              ? 'Edit Job Posting'
              : 'Create Job Posting'}
          </h1>

          <p className="cc-jpf-subtitle">
            {isEditing
              ? 'Update the information and requirements for this position.'
              : 'Create a new opportunity and find the right talent for your company.'}
          </p>
        </div>

        {isEditing && !loading && !loadFailed && (
          <span
            className={[
              'cc-jpf-status',
              isPublished
                ? 'cc-jpf-status-published'
                : status === 'draft'
                  ? 'cc-jpf-status-draft'
                  : 'cc-jpf-status-other'
            ].join(' ')}
          >
            <span
              className="cc-jpf-status-dot"
              aria-hidden="true"
            />

            {statusLabel}

          </span>
        )}

      </header>

      {/* Company information */}

      <section
        className="cc-jpf-company"
        aria-label="Recruiting company"
      >
        <div className="cc-jpf-company-icon">
          <FormIcon name="company" size={24} />
        </div>

        <div className="cc-jpf-company-info">

          <span className="cc-jpf-company-label">
            Posting for
          </span>

          {company?.id ? (
            <Link
              to={`/companies/${company.id}`}
              className="cc-jpf-company-name"
            >
              {company.name || 'Your company'}
            </Link>
          ) : (
            <span className="cc-jpf-company-name">
              {company?.name || 'Company unavailable'}
            </span>
          )}

        </div>
      </section>

      {/* Server error */}

      {serverError && (
        <div
          className="cc-jpf-server-error"
          role="alert"
        >
          <FormIcon name="alert" size={22} />

          <div>
            <strong>
              {loadFailed
                ? 'Unable to load job posting'
                : 'Unable to save job posting'}
            </strong>

            <p>{serverError}</p>
          </div>
        </div>
      )}

      {/* Loading state */}

      {loading ? (
        <section
          className="cc-jpf-loading"
          role="status"
        >
          <div
            className="cc-jpf-spinner"
            aria-hidden="true"
          />

          <p>Loading job posting...</p>
        </section>

      ) : loadFailed ? (

        <section className="cc-jpf-loading">

          <Link
            to="/recruiter/jobs"
            className="cc-jpf-button cc-jpf-button-secondary"
          >
            Return to My Postings
          </Link>

        </section>

      ) : (

        <form
          className="cc-jpf-form"
          onSubmit={handleSubmit}
          noValidate
          aria-busy={saving}
        >

          {/* Basic Information */}

          <section
            className="cc-jpf-card"
            aria-labelledby="basic-information-heading"
          >
            <div className="cc-jpf-section-header">

              <div className="cc-jpf-section-icon">
                <FormIcon name="briefcase" size={22} />
              </div>

              <div>
                <h2 id="basic-information-heading">
                  Basic Information
                </h2>

                <p>
                  Provide the essential details about
                  this position.
                </p>
              </div>

            </div>

            <div className="cc-jpf-grid">

              <FormField
                name="title"
                label="Job Title"
                error={errors.title}
                required
                fullWidth
              >
                <input
                  {...fieldProps('title', true)}
                  type="text"
                  className="cc-jpf-input"
                  placeholder="e.g. Full Stack Software Engineer"
                />
              </FormField>

              <FormField
                name="department"
                label="Department"
                error={errors.department}
                required
              >
                <input
                  {...fieldProps('department', true)}
                  type="text"
                  className="cc-jpf-input"
                  placeholder="e.g. Engineering"
                />
              </FormField>

              <FormField
                name="location"
                label="Location"
                error={errors.location}
                required
              >
                <input
                  {...fieldProps('location', true)}
                  type="text"
                  className="cc-jpf-input"
                  placeholder="e.g. Montreal, QC"
                />
              </FormField>

              <FormField
                name="jobType"
                label="Job Type"
                error={errors.jobType}
                required
              >
                <select
                  {...fieldProps('jobType', true)}
                  className="cc-jpf-select"
                >
                  {JOB_TYPES.map(type => (
                    <option
                      key={type}
                      value={type}
                    >
                      {type}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField
                name="workMode"
                label="Work Mode"
                error={errors.workMode}
                required
              >
                <select
                  {...fieldProps('workMode', true)}
                  className="cc-jpf-select"
                >
                  {WORK_MODES.map(mode => (
                    <option
                      key={mode}
                      value={mode}
                    >
                      {mode}
                    </option>
                  ))}
                </select>
              </FormField>

            </div>

          </section>

          {/* Job Details */}

          <section
            className="cc-jpf-card"
            aria-labelledby="job-details-heading"
          >
            <div className="cc-jpf-section-header">

              <div className="cc-jpf-section-icon">
                <FormIcon name="document" size={22} />
              </div>

              <div>
                <h2 id="job-details-heading">
                  Job Details
                </h2>

                <p>
                  Help candidates understand the role
                  and its expectations.
                </p>
              </div>

            </div>

            <div className="cc-jpf-grid">

              <FormField
                name="description"
                label="Job Description"
                error={errors.description}
                required
                fullWidth
              >
                <textarea
                  {...fieldProps('description', true)}
                  className="cc-jpf-textarea"
                  rows={6}
                  placeholder="Describe the role, responsibilities, daily activities and career opportunities..."
                />

                <div className="cc-jpf-field-footer">

                  <span>
                    Explain what the successful
                    candidate will be doing.
                  </span>

                  <span className="cc-jpf-character-count">
                    {form.description.length} characters
                  </span>

                </div>

              </FormField>

              <FormField
                name="requirements"
                label="Requirements"
                error={errors.requirements}
                required
                fullWidth
              >
                <textarea
                  {...fieldProps('requirements', true)}
                  className="cc-jpf-textarea"
                  rows={5}
                  placeholder="List the required skills, qualifications, education and experience..."
                />

                <div className="cc-jpf-field-footer">

                  <span>
                    Include the essential skills
                    and qualifications.
                  </span>

                  <span className="cc-jpf-character-count">
                    {form.requirements.length} characters
                  </span>

                </div>

              </FormField>

            </div>

          </section>

          {/* Application Deadline */}

          <section
            className="cc-jpf-card"
            aria-labelledby="application-deadline-heading"
          >
            <div className="cc-jpf-section-header">

              <div className="cc-jpf-section-icon">
                <FormIcon name="calendar" size={22} />
              </div>

              <div>
                <h2 id="application-deadline-heading">
                  Application Deadline
                </h2>

                <p>
                  Set an optional closing date for
                  this job posting.
                </p>
              </div>

            </div>

            <div className="cc-jpf-grid">

              <FormField
                name="deadline"
                label="Closing Date (Optional)"
                error={errors.deadline}
                fullWidth
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px'
                  }}
                >
                  <input
                    {...fieldProps('deadline')}
                    type="date"
                    min={today}
                    className="cc-jpf-input"
                    aria-describedby={
                      errors.deadline
                        ? 'deadline-help deadline-error'
                        : 'deadline-help'
                    }
                    style={{
                      flex: '1 1 220px',
                      minWidth: 0
                    }}
                  />

                  {form.deadline && (
                    <button
                      type="button"
                      className="cc-jpf-button cc-jpf-button-secondary"
                      onClick={clearDeadline}
                      disabled={saving}
                    >
                      Clear Date
                    </button>
                  )}

                </div>

                <div
                  id="deadline-help"
                  className="cc-jpf-field-footer"
                >
                  <span>
                    {form.deadline
                      ? 'Applications close at 11:59 PM on the selected date in your local time.'
                      : 'Leave this field empty if the position has no application deadline.'}
                  </span>
                </div>

              </FormField>

            </div>

          </section>

          {/* Form actions */}

          <footer className="cc-jpf-actions">

            <div className="cc-jpf-actions-left">

              <Link
                to="/recruiter/jobs"
                className="cc-jpf-button cc-jpf-button-secondary"
                aria-disabled={saving}
                onClick={event => {
                  if (saving) event.preventDefault();
                }}
              >
                Cancel
              </Link>

              <span className="cc-jpf-required-note">
                <span>*</span> Required fields
              </span>

            </div>

            <div className="cc-jpf-actions-right">

              {isPublished ? (

                <button
                  type="submit"
                  className="cc-jpf-button cc-jpf-button-primary"
                  disabled={saving}
                >
                  <FormIcon name="save" size={18} />

                  {saving
                    ? 'Saving...'
                    : 'Save Changes'}
                </button>

              ) : (

                <>

                  <button
                    type="button"
                    className="cc-jpf-button cc-jpf-button-secondary"
                    onClick={() => handleSave(false)}
                    disabled={saving}
                  >
                    <FormIcon name="save" size={18} />

                    {saving && saveAction === 'draft'
                      ? 'Saving...'
                      : 'Save Draft'}

                  </button>

                  <button
                    type="submit"
                    className="cc-jpf-button cc-jpf-button-primary"
                    disabled={saving}
                  >
                    <FormIcon name="publish" size={18} />

                    {saving && saveAction === 'publish'
                      ? 'Publishing...'
                      : 'Publish Job'}

                  </button>

                </>

              )}

            </div>

          </footer>

        </form>

      )}

    </main>
  );
}