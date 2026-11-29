
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

import {
  fetchMyJobs,
  publishJob,
  deleteJob
} from '../services/jobService';

import {
  fetchJobApplicants,
  updateApplicationStatus
} from '../services/applicationService';

import './MyJobPostings.css';

const APPLICATION_STATUSES = [
  'Applied',
  'Interview',
  'Offered',
  'Rejected'
];

function PostingIcon({ name, size = 20 }) {
  const icons = {
    plus: (
      <path d="M12 5v14M5 12h14" />
    ),

    briefcase: (
      <>
        <rect x="3" y="7" width="18" height="14" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" />
      </>
    ),

    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),

    document: (
      <>
        <path d="M6 3h8l5 5v13H6z" />
        <path d="M14 3v6h5M9 13h7M9 17h7" />
      </>
    ),

    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 5 5" />
      </>
    ),

    location: (
      <>
        <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),

    building: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M9 21v-4h6v4M9 7h.01M15 7h.01M9 12h.01M15 12h.01" />
      </>
    ),

    edit: (
      <>
        <path d="m14 5 5 5M4 20l4-1 13-13-5-5L3 14z" />
      </>
    ),

    delete: (
      <>
        <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />
      </>
    ),

    publish: (
      <>
        <path d="m22 2-7 20-4-9-9-4 20-7Z" />
        <path d="M22 2 11 13" />
      </>
    ),

    users: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 5" />
      </>
    ),

    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M8 3v4M16 3v4M3 10h18" />
      </>
    ),

    chevron: (
      <path d="m6 9 6 6 6-6" />
    ),

    alert: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v4M12 16h.01" />
      </>
    ),

    close: (
      <path d="m6 6 12 12M18 6 6 18" />
    ),

    refresh: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M6 7a7 7 0 0 1 12-1l2 6M4 12l2 6a7 7 0 0 0 12-1" />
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

function formatDate(value) {
  if (!value) return 'Date unavailable';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return date.toLocaleDateString('en-CA', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function getInitials(name) {
  return (name || 'Applicant')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(word => word.charAt(0).toUpperCase())
    .join('') || 'A';
}

function getStatusLabel(status) {
  if (!status) return 'Unknown';

  return status.charAt(0).toUpperCase() + status.slice(1);
}

function StatCard({ label, value, icon, variant }) {
  return (
    <div className="cc-mjp-stat-card">
      <div
        className={`cc-mjp-stat-icon cc-mjp-stat-${variant}`}
      >
        <PostingIcon name={icon} size={22} />
      </div>

      <div className="cc-mjp-stat-info">
        <span className="cc-mjp-stat-value">
          {value}
        </span>

        <span className="cc-mjp-stat-label">
          {label}
        </span>
      </div>
    </div>
  );
}

/**
 * US-25: Modern Recruiter Job Management.
 *
 * Preserves:
 * - Fetch recruiter job postings
 * - Create and edit navigation
 * - Publish job postings
 * - Delete job postings
 * - View applicants
 * - Update application status
 */
export default function MyJobPostings() {
  const { token } = useAuth();

  const [jobs, setJobs] = useState([]);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('success');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [busyJobs, setBusyJobs] = useState({});

  // Applicants view state
  const [activeJobId, setActiveJobId] = useState(null);
  const [jobApplicants, setJobApplicants] = useState({});
  const [loadingApplicants, setLoadingApplicants] = useState({});
  const [applicantErrors, setApplicantErrors] = useState({});
  const [updatingApplicants, setUpdatingApplicants] = useState({});

  // Load recruiter job postings.
  useEffect(() => {
    let active = true;

    async function loadJobs() {
      setLoading(true);
      setLoadError('');

      try {
        const res = await fetchMyJobs(token);

        if (active) {
          setJobs(res.jobs || []);
        }
      } catch (err) {
        if (active) {
          setLoadError(
            err.error ||
            err.message ||
            'Failed to load your job postings.'
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    if (token) {
      loadJobs();
    } else {
      setLoading(false);
      setLoadError('Please log in to view your job postings.');
    }

    return () => {
      active = false;
    };
  }, [token, reloadKey]);

  function showMessage(text, type = 'success') {
    setMessage(text);
    setMessageType(type);
  }

  function setJobBusy(id, action) {
    setBusyJobs(prev => ({
      ...prev,
      [id]: action
    }));
  }

  function clearJobBusy(id) {
    setBusyJobs(prev => {
      const updated = { ...prev };
      delete updated[id];
      return updated;
    });
  }

  // Publish an existing job posting.
  async function handlePublish(id) {
    if (busyJobs[id]) return;

    setMessage('');
    setJobBusy(id, 'publish');

    try {
      const res = await publishJob(id, token);

      setJobs(prev =>
        prev.map(job =>
          job.id === id ? res.job : job
        )
      );

      showMessage(
        res.message || 'Job posting published successfully.'
      );
    } catch (err) {
      showMessage(
        err.error ||
        err.message ||
        'Failed to publish job posting.',
        'error'
      );
    } finally {
      clearJobBusy(id);
    }
  }

  // Delete a job posting.
  async function handleDelete(job) {
    if (busyJobs[job.id]) return;

    const confirmed = window.confirm(
      `Delete "${job.title}"? This cannot be undone.`
    );

    if (!confirmed) return;

    setMessage('');
    setJobBusy(job.id, 'delete');

    try {
      const res = await deleteJob(job.id, token);

      setJobs(prev =>
        prev.filter(item => item.id !== job.id)
      );

      setActiveJobId(prev =>
        prev === job.id ? null : prev
      );

      setJobApplicants(prev => {
        const updated = { ...prev };
        delete updated[job.id];
        return updated;
      });

      showMessage(
        res.message || 'Job posting deleted successfully.'
      );
    } catch (err) {
      showMessage(
        err.error ||
        err.message ||
        'Failed to delete job posting.',
        'error'
      );
    } finally {
      clearJobBusy(job.id);
    }
  }

  // Fetch applicants for a specific job.
  async function loadApplicants(jobId) {
    if (loadingApplicants[jobId]) return;

    setLoadingApplicants(prev => ({
      ...prev,
      [jobId]: true
    }));

    setApplicantErrors(prev => ({
      ...prev,
      [jobId]: ''
    }));

    try {
      const res = await fetchJobApplicants(
        token,
        jobId
      );

      setJobApplicants(prev => ({
        ...prev,
        [jobId]: res.applications || []
      }));
    } catch (err) {
      setApplicantErrors(prev => ({
        ...prev,
        [jobId]:
          err.error ||
          err.message ||
          'Failed to fetch applicants.'
      }));
    } finally {
      setLoadingApplicants(prev => ({
        ...prev,
        [jobId]: false
      }));
    }
  }

  // Expand or collapse the applicants panel.
  function toggleApplicants(jobId) {
    if (activeJobId === jobId) {
      setActiveJobId(null);
      return;
    }

    setActiveJobId(jobId);

    if (!jobApplicants[jobId]) {
      loadApplicants(jobId);
    }
  }

  // Update a candidate's application status.
  async function handleStatusChange(
    jobId,
    applicationId,
    newStatus
  ) {
    if (updatingApplicants[applicationId]) return;

    setUpdatingApplicants(prev => ({
      ...prev,
      [applicationId]: true
    }));

    setApplicantErrors(prev => ({
      ...prev,
      [jobId]: ''
    }));

    try {
      await updateApplicationStatus(
        token,
        applicationId,
        newStatus
      );

      setJobApplicants(prev => ({
        ...prev,
        [jobId]: (prev[jobId] || []).map(app =>
          app.id === applicationId
            ? { ...app, status: newStatus }
            : app
        )
      }));

      showMessage(
        'Application status updated successfully.'
      );
    } catch (err) {
      setApplicantErrors(prev => ({
        ...prev,
        [jobId]:
          err.error ||
          err.message ||
          'Failed to update application status.'
      }));
    } finally {
      setUpdatingApplicants(prev => ({
        ...prev,
        [applicationId]: false
      }));
    }
  }

  // Calculate statistics using actual API data.
  const totalJobs = jobs.length;

  const publishedCount = jobs.filter(
    job => job.status === 'published'
  ).length;

  const draftCount = jobs.filter(
    job => job.status === 'draft'
  ).length;

  const filters = [
    {
      value: 'all',
      label: 'All Postings',
      count: totalJobs
    },
    {
      value: 'published',
      label: 'Published',
      count: publishedCount
    },
    {
      value: 'draft',
      label: 'Drafts',
      count: draftCount
    }
  ];

  // Client-side search and status filtering.
  const filteredJobs = jobs.filter(job => {
    const matchesStatus =
      statusFilter === 'all' ||
      job.status === statusFilter;

    const keyword = search.trim().toLowerCase();

    const searchableText = [
      job.title,
      job.department,
      job.location,
      job.jobType,
      job.workMode
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return (
      matchesStatus &&
      searchableText.includes(keyword)
    );
  });

  function resetFilters() {
    setSearch('');
    setStatusFilter('all');
  }

  return (
    <main className="cc-mjp-page">

      {/* Page header */}
      <header className="cc-mjp-header">
        <div className="cc-mjp-heading">
          <h1 className="cc-mjp-title">
            My Job Postings
          </h1>

          <p className="cc-mjp-subtitle">
            Manage your job postings and track
            candidate applications.
          </p>
        </div>

        <Link
          to="/recruiter/jobs/new"
          className="cc-mjp-button cc-mjp-button-primary"
        >
          <PostingIcon name="plus" size={19} />
          Create Job Posting
        </Link>
      </header>

      {/* Feedback messages */}
      {message && (
        <div
          className={[
            'cc-mjp-alert',
            messageType === 'error'
              ? 'cc-mjp-alert-error'
              : 'cc-mjp-alert-success'
          ].join(' ')}
          role={messageType === 'error' ? 'alert' : 'status'}
        >
          <PostingIcon
            name={messageType === 'error' ? 'alert' : 'check'}
          />

          <span>{message}</span>

          <button
            type="button"
            className="cc-mjp-dismiss"
            onClick={() => setMessage('')}
            aria-label="Dismiss message"
          >
            <PostingIcon name="close" size={18} />
          </button>
        </div>
      )}

      {loading ? (
        <section
          className="cc-mjp-state"
          role="status"
        >
          <div
            className="cc-mjp-spinner"
            aria-hidden="true"
          />

          <p>Loading your job postings...</p>
        </section>
      ) : loadError ? (
        <section
          className="cc-mjp-state"
          role="alert"
        >
          <div className="cc-mjp-state-icon cc-mjp-state-error">
            <PostingIcon name="alert" size={28} />
          </div>

          <h2>Unable to load job postings</h2>
          <p>{loadError}</p>

          <button
            type="button"
            className="cc-mjp-button cc-mjp-button-secondary"
            onClick={() => setReloadKey(prev => prev + 1)}
          >
            <PostingIcon name="refresh" size={18} />
            Try Again
          </button>
        </section>
      ) : (
        <>

          {/* Summary statistics */}
          <section
            className="cc-mjp-stats"
            aria-label="Job posting statistics"
          >
            <StatCard
              label="Total Postings"
              value={totalJobs}
              icon="briefcase"
              variant="blue"
            />

            <StatCard
              label="Published"
              value={publishedCount}
              icon="check"
              variant="green"
            />

            <StatCard
              label="Drafts"
              value={draftCount}
              icon="document"
              variant="amber"
            />
          </section>

          {/* Search and filters */}
          <section
            className="cc-mjp-filter-card"
            aria-label="Filter job postings"
          >
            <div className="cc-mjp-filter-bar">
              <div className="cc-mjp-tabs">
                {filters.map(filter => (
                  <button
                    key={filter.value}
                    type="button"
                    className={[
                      'cc-mjp-tab',
                      statusFilter === filter.value
                        ? 'cc-mjp-tab-active'
                        : ''
                    ].filter(Boolean).join(' ')}
                    aria-pressed={
                      statusFilter === filter.value
                    }
                    onClick={() =>
                      setStatusFilter(filter.value)
                    }
                  >
                    {filter.label}

                    <span className="cc-mjp-tab-count">
                      {filter.count}
                    </span>
                  </button>
                ))}
              </div>

              <div className="cc-mjp-search">
                <PostingIcon name="search" size={18} />

                <input
                  type="search"
                  aria-label="Search job postings"
                  placeholder="Search postings..."
                  value={search}
                  onChange={event =>
                    setSearch(event.target.value)
                  }
                />
              </div>
            </div>

            <div className="cc-mjp-results">
              <span role="status">
                Showing {filteredJobs.length} of {totalJobs}
                {' '}job postings
              </span>

              {(search || statusFilter !== 'all') && (
                <button
                  type="button"
                  className="cc-mjp-reset"
                  onClick={resetFilters}
                >
                  Clear Filters
                </button>
              )}
            </div>
          </section>

          {/* Empty state */}
          {filteredJobs.length === 0 ? (
            <section className="cc-mjp-state">
              <div className="cc-mjp-state-icon">
                <PostingIcon
                  name={totalJobs === 0 ? 'briefcase' : 'search'}
                  size={30}
                />
              </div>

              <h2>
                {totalJobs === 0
                  ? 'No job postings yet'
                  : 'No matching job postings'}
              </h2>

              <p>
                {totalJobs === 0
                  ? 'Create your first job posting to start finding qualified candidates.'
                  : 'Try a different search keyword or change the selected filter.'}
              </p>

              {totalJobs === 0 ? (
                <Link
                  to="/recruiter/jobs/new"
                  className="cc-mjp-button cc-mjp-button-primary"
                >
                  <PostingIcon name="plus" size={18} />
                  Create Job Posting
                </Link>
              ) : (
                <button
                  type="button"
                  className="cc-mjp-button cc-mjp-button-secondary"
                  onClick={resetFilters}
                >
                  Clear Filters
                </button>
              )}
            </section>
          ) : (

            /* Job posting cards */
            <section
              className="cc-mjp-list"
              aria-label="Your job postings"
            >
              {filteredJobs.map(job => {
                const isPublished =
                  job.status === 'published';

                const isExpanded =
                  activeJobId === job.id;

                const busyAction =
                  busyJobs[job.id];

                const applicants =
                  jobApplicants[job.id] || [];

                const applicantsLoading =
                  loadingApplicants[job.id];

                const applicantsError =
                  applicantErrors[job.id];

                return (
                  <article
                    key={job.id}
                    className="cc-mjp-job-card"
                    aria-labelledby={`job-title-${job.id}`}
                  >

                    {/* Job information */}
                    <div className="cc-mjp-job-header">
                      <div className="cc-mjp-job-identity">
                        <div className="cc-mjp-job-icon">
                          <PostingIcon
                            name="briefcase"
                            size={24}
                          />
                        </div>

                        <div className="cc-mjp-job-info">
                          <h2
                            id={`job-title-${job.id}`}
                            className="cc-mjp-job-title"
                          >
                            {job.title}
                          </h2>

                          <div className="cc-mjp-job-meta">
                            {job.department && (
                              <span>
                                <PostingIcon
                                  name="building"
                                  size={15}
                                />
                                {job.department}
                              </span>
                            )}

                            {job.location && (
                              <span>
                                <PostingIcon
                                  name="location"
                                  size={15}
                                />
                                {job.location}
                              </span>
                            )}
                          </div>

                          <div className="cc-mjp-job-badges">
                            {job.jobType && (
                              <span className="cc-mjp-badge cc-mjp-badge-type">
                                {job.jobType}
                              </span>
                            )}

                            {job.workMode && (
                              <span className="cc-mjp-badge cc-mjp-badge-mode">
                                {job.workMode}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <span
                        className={[
                          'cc-mjp-status',
                          isPublished
                            ? 'cc-mjp-status-published'
                            : job.status === 'draft'
                              ? 'cc-mjp-status-draft'
                              : 'cc-mjp-status-other'
                        ].join(' ')}
                      >
                        <span
                          className="cc-mjp-status-dot"
                          aria-hidden="true"
                        />

                        {getStatusLabel(job.status)}
                      </span>
                    </div>

                    {/* Job actions */}
                    <div className="cc-mjp-job-footer">
                      <div className="cc-mjp-job-footer-left">
                        {job.publishedAt && (
                          <div className="cc-mjp-date">
                            <PostingIcon
                              name="calendar"
                              size={17}
                            />

                            <span>
                              Posted {formatDate(job.publishedAt)}
                            </span>
                          </div>
                        )}

                        {isPublished && (
                          <button
                            type="button"
                            className={[
                              'cc-mjp-button',
                              'cc-mjp-button-applicants',
                              isExpanded
                                ? 'cc-mjp-applicants-active'
                                : ''
                            ].filter(Boolean).join(' ')}
                            onClick={() =>
                              toggleApplicants(job.id)
                            }
                            aria-expanded={isExpanded}
                            aria-controls={`applicants-${job.id}`}
                            disabled={Boolean(busyAction)}
                          >
                            <PostingIcon
                              name="users"
                              size={18}
                            />

                            {isExpanded
                              ? 'Hide Applicants'
                              : 'View Applicants'}

                            {jobApplicants[job.id] && (
                              <span className="cc-mjp-applicant-count">
                                {applicants.length}
                              </span>
                            )}

                            <span
                              className={[
                                'cc-mjp-chevron',
                                isExpanded
                                  ? 'cc-mjp-chevron-open'
                                  : ''
                              ].join(' ')}
                            >
                              <PostingIcon
                                name="chevron"
                                size={16}
                              />
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="cc-mjp-job-actions">
                        <Link
                          to={`/recruiter/jobs/${job.id}/edit`}
                          className="cc-mjp-button cc-mjp-button-secondary"
                          aria-disabled={Boolean(busyAction)}
                          onClick={event => {
                            if (busyAction) {
                              event.preventDefault();
                            }
                          }}
                        >
                          <PostingIcon name="edit" size={16} />
                          Edit
                        </Link>

                        {!isPublished && (
                          <button
                            type="button"
                            className="cc-mjp-button cc-mjp-button-primary"
                            onClick={() =>
                              handlePublish(job.id)
                            }
                            disabled={Boolean(busyAction)}
                          >
                            <PostingIcon
                              name="publish"
                              size={17}
                            />

                            {busyAction === 'publish'
                              ? 'Publishing...'
                              : 'Publish'}
                          </button>
                        )}

                        <button
                          type="button"
                          className="cc-mjp-button cc-mjp-button-danger"
                          onClick={() => handleDelete(job)}
                          disabled={Boolean(busyAction)}
                        >
                          <PostingIcon
                            name="delete"
                            size={17}
                          />

                          {busyAction === 'delete'
                            ? 'Deleting...'
                            : 'Delete'}
                        </button>
                      </div>
                    </div>

                    {/* Applicants panel */}
                    <section
                      id={`applicants-${job.id}`}
                      className="cc-mjp-applicants"
                      aria-label={`Applicants for ${job.title}`}
                      hidden={!isExpanded}
                    >
                      {isExpanded && (
                        <>
                          <div className="cc-mjp-applicants-header">
                            <div className="cc-mjp-applicants-heading">
                              <div className="cc-mjp-applicants-icon">
                                <PostingIcon
                                  name="users"
                                  size={22}
                                />
                              </div>

                              <div>
                                <h3>Candidate Applications</h3>

                                <p>
                                  Review candidates and manage
                                  their application status.
                                </p>
                              </div>
                            </div>

                            <div className="cc-mjp-applicants-tools">
                              {!applicantsLoading &&
                                jobApplicants[job.id] && (
                                  <span className="cc-mjp-candidate-total">
                                    {applicants.length}
                                    {' '}
                                    {applicants.length === 1
                                      ? 'candidate'
                                      : 'candidates'}
                                  </span>
                                )}

                              <button
                                type="button"
                                className="cc-mjp-button cc-mjp-button-secondary"
                                onClick={() =>
                                  loadApplicants(job.id)
                                }
                                disabled={Boolean(applicantsLoading)}
                              >
                                <PostingIcon
                                  name="refresh"
                                  size={16}
                                />
                                Refresh
                              </button>
                            </div>
                          </div>

                          {applicantsError && (
                            <div
                              className="cc-mjp-alert cc-mjp-alert-error"
                              role="alert"
                            >
                              <PostingIcon name="alert" />
                              <span>{applicantsError}</span>
                            </div>
                          )}

                          {applicantsLoading ? (
                            <div
                              className="cc-mjp-applicants-state"
                              role="status"
                            >
                              <div
                                className="cc-mjp-spinner"
                                aria-hidden="true"
                              />

                              <p>Loading applicants...</p>
                            </div>
                          ) : applicantsError &&
                            !jobApplicants[job.id] ? (
                            <div className="cc-mjp-applicants-state">
                              <button
                                type="button"
                                className="cc-mjp-button cc-mjp-button-secondary"
                                onClick={() =>
                                  loadApplicants(job.id)
                                }
                              >
                                Try Again
                              </button>
                            </div>
                          ) : applicants.length === 0 ? (
                            <div className="cc-mjp-applicants-state">
                              <div className="cc-mjp-state-icon">
                                <PostingIcon
                                  name="users"
                                  size={26}
                                />
                              </div>

                              <h4>No applicants yet</h4>

                              <p>
                                No applications have been
                                submitted for this job.
                              </p>
                            </div>
                          ) : (
                            <div className="cc-mjp-candidate-list">
                              {applicants.map(applicant => {
                                const updating =
                                  updatingApplicants[applicant.id];

                                const statusClass =
                                  String(applicant.status || '')
                                    .toLowerCase();

                                return (
                                  <div
                                    key={applicant.id}
                                    className="cc-mjp-candidate"
                                  >
                                    <div className="cc-mjp-candidate-identity">
                                      <div
                                        className="cc-mjp-candidate-avatar"
                                        aria-hidden="true"
                                      >
                                        {getInitials(
                                          applicant.applicantName
                                        )}
                                      </div>

                                      <div className="cc-mjp-candidate-info">
                                        <strong>
                                          {applicant.applicantName ||
                                            'Applicant'}
                                        </strong>

                                        <span>
                                          {applicant.applicantEmail ||
                                            'Email unavailable'}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="cc-mjp-candidate-detail">
                                      <span className="cc-mjp-detail-label">
                                        Date Applied
                                      </span>

                                      <span>
                                        {applicant.created_at
                                          ? formatDate(applicant.created_at)
                                          : 'Recent'}
                                      </span>
                                    </div>

                                    <div className="cc-mjp-candidate-detail">
                                      <span className="cc-mjp-detail-label">
                                        Resume
                                      </span>

                                      {applicant.resumeUrl ? (
                                        <span className="cc-mjp-resume-available">
                                          <PostingIcon
                                            name="check"
                                            size={15}
                                          />
                                          Resume on file
                                        </span>
                                      ) : (
                                        <span className="cc-mjp-resume-none">
                                          Not provided
                                        </span>
                                      )}
                                    </div>

                                    <div className="cc-mjp-candidate-status">
                                      <label
                                        htmlFor={`status-${job.id}-${applicant.id}`}
                                        className="cc-mjp-detail-label"
                                      >
                                        Application Status
                                      </label>

                                      <select
                                        id={`status-${job.id}-${applicant.id}`}
                                        className={[
                                          'cc-mjp-status-select',
                                          `cc-mjp-select-${statusClass}`
                                        ].join(' ')}
                                        value={applicant.status || ''}
                                        onChange={event =>
                                          handleStatusChange(
                                            job.id,
                                            applicant.id,
                                            event.target.value
                                          )
                                        }
                                        disabled={Boolean(updating)}
                                      >
                                        {!APPLICATION_STATUSES.includes(
                                          applicant.status
                                        ) && (
                                          <option
                                            value={applicant.status || ''}
                                            disabled
                                          >
                                            {applicant.status ||
                                              'Select status'}
                                          </option>
                                        )}

                                        {APPLICATION_STATUSES.map(status => (
                                          <option
                                            key={status}
                                            value={status}
                                          >
                                            {status}
                                          </option>
                                        ))}
                                      </select>

                                      {updating && (
                                        <span
                                          className="cc-mjp-updating"
                                          role="status"
                                        >
                                          Updating...
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}
                    </section>
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}
    </main>
  );
}

