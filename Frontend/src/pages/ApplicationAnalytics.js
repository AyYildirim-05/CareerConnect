
import React, {
  useState,
  useEffect,
  useCallback,
  useRef
} from 'react';

import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

import {
  fetchApplicationStats,
  fetchArchivedJobDetails
} from '../services/applicationService';

import ApplicationCharts from '../components/ApplicationCharts';

import './ApplicationAnalytics.css';

const INITIAL_STATS = {
  metrics: {
    totalSubmitted: 0,
    interviewInvites: 0,
    offers: 0,
    rejections: 0,
    responseRate: 0,
    interviewRate: 0,
    offerConversionRate: 0
  },
  statusCounts: {
    Applied: 0,
    Interview: 0,
    Offered: 0,
    Rejected: 0
  },
  monthlyActivity: [],
  applications: []
};

const DATE_PRESETS = [
  { label: 'Last 30 Days', value: '30D', days: 30 },
  { label: 'Last 6 Months', value: '6M', days: 180 },
  { label: 'All Time', value: 'ALL', days: null },
  { label: 'Custom Range', value: 'CUSTOM' }
];

const STATUS_OPTIONS = [
  'Applied',
  'Interview',
  'Offered',
  'Rejected'
];

function toLocalDateInput(date) {
  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1
  ).padStart(2, '0');

  const day = String(
    date.getDate()
  ).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function formatDisplayDate(value) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return date.toLocaleDateString('en-CA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

function formatRangeDate(value) {
  if (!value) return '';

  const [year, month, day] =
    value.split('-').map(Number);

  return formatDisplayDate(
    new Date(year, month - 1, day)
  );
}

function toISOStringBoundary(value, isEnd = false) {
  if (!value) return '';

  const [year, month, day] =
    value.split('-').map(Number);

  return new Date(
    year,
    month - 1,
    day,
    isEnd ? 23 : 0,
    isEnd ? 59 : 0,
    isEnd ? 59 : 0,
    isEnd ? 999 : 0
  ).toISOString();
}

function AnalyticsIcon({ name, size = 20 }) {
  const paths = {
    arrow: (
      <>
        <path d="m12 19-7-7 7-7" />
        <path d="M5 12h14" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
    chart: (
      <>
        <path d="M3 3v18h18" />
        <path d="M8 16v-3M13 16V8M18 16V5" />
      </>
    ),
    clipboard: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <rect x="9" y="2" width="6" height="4" rx="1" />
        <path d="M9 11h6M9 15h6" />
      </>
    ),
    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    rejected: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m9 9 6 6M15 9l-6 6" />
      </>
    ),
    document: (
      <>
        <path d="M6 3h8l5 5v13H6z" />
        <path d="M14 3v6h5M9 13h7M9 17h7" />
      </>
    ),
    close: (
      <path d="m6 6 12 12M18 6 6 18" />
    ),
    alert: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v6M12 17h.01" />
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
      className="cc-analytics-icon"
    >
      {paths[name]}
    </svg>
  );
}

function SummaryCard({
  title,
  value,
  subtitle,
  variant,
  icon
}) {
  return (
    <article
      className={
        `cc-analytics-stat cc-analytics-stat-${variant}`
      }
    >
      <div className="cc-analytics-stat-header">
        <span>{title}</span>

        <AnalyticsIcon name={icon} size={22} />
      </div>

      <strong className="cc-analytics-stat-value">
        {value}
      </strong>

      <span className="cc-analytics-stat-subtitle">
        {subtitle}
      </span>
    </article>
  );
}

function StatusBadge({ status }) {
  const displayStatus = status || 'Applied';

  const variant = STATUS_OPTIONS.includes(displayStatus)
    ? displayStatus.toLowerCase()
    : 'unknown';

  return (
    <span
      className={
        `cc-analytics-status cc-analytics-status-${variant}`
      }
    >
      <span
        className="cc-analytics-status-dot"
        aria-hidden="true"
      />

      {displayStatus}
    </span>
  );
}

function PostingModal({ posting, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open) {
        dialog.close();
      }
    };
  }, []);

  const job = posting.job || {};

  return (
    <dialog
      ref={dialogRef}
      className="cc-analytics-modal"
      aria-labelledby="cc-analytics-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="cc-analytics-modal-content">
        <header className="cc-analytics-modal-header">
          <div>
            <h2 id="cc-analytics-modal-title">
              {job.title || 'Job Posting'}
            </h2>

            <p>
              {job.companyName || 'Company unavailable'}

              {job.location
                ? ` · ${job.location}`
                : ''}
            </p>
          </div>

          <button
            type="button"
            className="cc-analytics-modal-close"
            onClick={onClose}
            aria-label="Close posting details"
            autoFocus
          >
            <AnalyticsIcon name="close" />
          </button>
        </header>

        {posting.archived && (
          <div className="cc-analytics-archived">
            <AnalyticsIcon name="alert" />

            <div>
              <strong>Archived Posting</strong>

              <p>
                This listing is no longer active on
                the public job board.
              </p>
            </div>
          </div>
        )}

        <div className="cc-analytics-modal-body">
          <div className="cc-analytics-job-meta">
            {job.department && (
              <div>
                <span>Department</span>
                <strong>{job.department}</strong>
              </div>
            )}

            {job.jobType && (
              <div>
                <span>Job Type</span>

                <strong>
                  {job.jobType}

                  {job.workMode
                    ? ` · ${job.workMode}`
                    : ''}
                </strong>
              </div>
            )}
          </div>

          <section className="cc-analytics-job-section">
            <h3>Description</h3>

            <p>
              {job.description ||
                'No description available.'}
            </p>
          </section>

          {job.requirements && (
            <section className="cc-analytics-job-section">
              <h3>Requirements</h3>
              <p>{job.requirements}</p>
            </section>
          )}
        </div>

        <footer className="cc-analytics-modal-footer">
          <button
            type="button"
            className="cc-analytics-button"
            onClick={onClose}
          >
            Close
          </button>
        </footer>
      </div>
    </dialog>
  );
}

export default function ApplicationAnalytics() {
  const { token } = useAuth();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [activePreset, setActivePreset] = useState('ALL');

  const [statusFilter, setStatusFilter] =
    useState('ALL');

  const [stats, setStats] = useState(INITIAL_STATS);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedPosting, setSelectedPosting] =
    useState(null);

  const [loadingPosting, setLoadingPosting] =
    useState(null);

  const [postingError, setPostingError] =
    useState('');

  const requestId = useRef(0);

  const invalidRange = Boolean(
    startDate &&
    endDate &&
    startDate > endDate
  );

  const loadStats = useCallback(async () => {
    if (!token || invalidRange) return;

    const currentRequest = ++requestId.current;

    setLoading(true);
    setError('');

    try {
      const data = await fetchApplicationStats(token, {
        startDate: toISOStringBoundary(startDate),
        endDate: toISOStringBoundary(endDate, true)
      });

      if (currentRequest !== requestId.current) {
        return;
      }

      setStats({
        ...INITIAL_STATS,
        ...data,
        metrics: {
          ...INITIAL_STATS.metrics,
          ...data.metrics
        },
        statusCounts: {
          ...INITIAL_STATS.statusCounts,
          ...data.statusCounts
        },
        monthlyActivity: data.monthlyActivity || [],
        applications: data.applications || []
      });
    } catch (err) {
      if (currentRequest === requestId.current) {
        setError(
          err.message || 'Failed to load analytics.'
        );
      }
    } finally {
      if (currentRequest === requestId.current) {
        setLoading(false);
      }
    }
  }, [
    token,
    startDate,
    endDate,
    invalidRange
  ]);

  useEffect(() => {
    loadStats();

    return () => {
      requestId.current += 1;
    };
  }, [loadStats]);

  const applyPresetRange = (preset) => {
    setActivePreset(preset.value);

    if (preset.value === 'CUSTOM') {
      return;
    }

    if (preset.value === 'ALL') {
      setStartDate('');
      setEndDate('');
      return;
    }

    const end = new Date();
    const start = new Date(end);

    start.setDate(
      end.getDate() - (preset.days - 1)
    );

    setStartDate(toLocalDateInput(start));
    setEndDate(toLocalDateInput(end));
  };

  const handleStartDateChange = (event) => {
    setStartDate(event.target.value);
    setActivePreset('CUSTOM');
  };

  const handleEndDateChange = (event) => {
    setEndDate(event.target.value);
    setActivePreset('CUSTOM');
  };

  const handleViewPosting = async (applicationId) => {
    if (loadingPosting !== null) return;

    setLoadingPosting(applicationId);
    setPostingError('');

    try {
      const details = await fetchArchivedJobDetails(
        applicationId,
        token
      );

      setSelectedPosting(details);
    } catch (err) {
      setPostingError(
        err.message || 'Unable to load posting details.'
      );
    } finally {
      setLoadingPosting(null);
    }
  };

  const filteredApplications =
    stats.applications.filter(app =>
      statusFilter === 'ALL'
        ? true
        : (app.status || 'Applied') === statusFilter
    );

  const { metrics } = stats;

  const rangeLabel =
    !startDate && !endDate
      ? 'Showing applications from all time'
      : `${
          startDate
            ? formatRangeDate(startDate)
            : 'Any date'
        } — ${
          endDate
            ? formatRangeDate(endDate)
            : 'Present'
        }`;

  return (
    <div className="cc-page">
      <div className="cc-container cc-analytics">

        {/* Back navigation */}

        <Link
          to="/dashboard"
          className="cc-analytics-back"
        >
          <AnalyticsIcon name="arrow" size={18} />
          Back to Dashboard
        </Link>

        {/* Page title - no extra message */}

        <header className="cc-analytics-header">
          <div className="cc-analytics-heading-icon">
            <AnalyticsIcon name="chart" size={26} />
          </div>

          <h1>Application Analytics &amp; History</h1>
        </header>

        {/* Date range filters */}

        <section
          className="cc-analytics-filter"
          aria-labelledby="cc-analytics-filter-title"
        >
          <div className="cc-analytics-filter-header">
            <AnalyticsIcon name="calendar" size={22} />

            <h2 id="cc-analytics-filter-title">
              Date Range
            </h2>
          </div>

          <div
            className="cc-analytics-presets"
            role="group"
            aria-label="Date range presets"
          >
            {DATE_PRESETS.map(preset => (
              <button
                key={preset.value}
                type="button"
                className={
                  `cc-analytics-preset${
                    activePreset === preset.value
                      ? ' is-active'
                      : ''
                  }`
                }
                aria-pressed={
                  activePreset === preset.value
                }
                onClick={() => applyPresetRange(preset)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="cc-analytics-date-grid">
            <div className="cc-analytics-field">
              <label htmlFor="analytics-start-date">
                Start Date
              </label>

              <input
                id="analytics-start-date"
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={handleStartDateChange}
                aria-invalid={invalidRange}
                aria-describedby="analytics-range-info"
              />
            </div>

            <div className="cc-analytics-field">
              <label htmlFor="analytics-end-date">
                End Date
              </label>

              <input
                id="analytics-end-date"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={handleEndDateChange}
                aria-invalid={invalidRange}
                aria-describedby="analytics-range-info"
              />
            </div>

            <button
              type="button"
              className="cc-analytics-reset"
              onClick={() =>
                applyPresetRange({
                  value: 'ALL',
                  days: null
                })
              }
              disabled={
                !startDate &&
                !endDate &&
                activePreset === 'ALL'
              }
            >
              Reset Dates
            </button>
          </div>

          <div id="analytics-range-info">
            {invalidRange ? (
              <p
                className="cc-analytics-range-error"
                role="alert"
              >
                Start date must be before or equal
                to end date.
              </p>
            ) : (
              <p
                className="cc-analytics-range-label"
                aria-live="polite"
              >
                {rangeLabel}
              </p>
            )}
          </div>
        </section>

        {/* Analytics loading and error states */}

        {!invalidRange && error && (
          <div
            className="cc-analytics-error"
            role="alert"
          >
            <AnalyticsIcon name="alert" />

            <div>
              <strong>Unable to load analytics</strong>
              <p>{error}</p>

              <button
                type="button"
                className="cc-analytics-button"
                onClick={loadStats}
              >
                Try Again
              </button>
            </div>
          </div>
        )}

        {!invalidRange && loading && (
          <div
            className="cc-analytics-loading"
            role="status"
          >
            <span
              className="cc-analytics-spinner"
              aria-hidden="true"
            />

            <div>
              <strong>Loading analytics</strong>

              <p>
                Retrieving your application statistics...
              </p>
            </div>
          </div>
        )}

        {!invalidRange && !loading && !error && (
          <>
            {/* Summary statistics */}

            <section
              className="cc-analytics-stats"
              aria-label="Application statistics"
            >
              <SummaryCard
                title="Total Submitted"
                value={metrics.totalSubmitted}
                subtitle={
                  `Response Rate: ${metrics.responseRate}%`
                }
                variant="submitted"
                icon="clipboard"
              />

              <SummaryCard
                title="Interview Invites"
                value={metrics.interviewInvites}
                subtitle={
                  `Interview Rate: ${metrics.interviewRate}%`
                }
                variant="interview"
                icon="calendar"
              />

              <SummaryCard
                title="Offers Received"
                value={metrics.offers}
                subtitle={
                  `Offer Conversion: ${metrics.offerConversionRate}%`
                }
                variant="offered"
                icon="check"
              />

              <SummaryCard
                title="Rejections"
                value={metrics.rejections}
                subtitle="Closed outcomes"
                variant="rejected"
                icon="rejected"
              />
            </section>

            {/* Existing interactive charts */}

            <section
              className="cc-analytics-charts"
              aria-label="Application analytics charts"
            >
              <ApplicationCharts
                statusCounts={stats.statusCounts}
                monthlyActivity={stats.monthlyActivity}
              />
            </section>

            {/* Application history */}

            <section
              className="cc-analytics-history"
              aria-labelledby="cc-analytics-history-title"
            >
              <div className="cc-analytics-history-header">
                <div>
                  <h2 id="cc-analytics-history-title">
                    Application History
                  </h2>

                  <span className="cc-analytics-count">
                    {filteredApplications.length}{' '}
                    {filteredApplications.length === 1
                      ? 'application'
                      : 'applications'}
                  </span>
                </div>

                <div className="cc-analytics-status-filter">
                  <label htmlFor="analytics-status-filter">
                    Filter by Status
                  </label>

                  <select
                    id="analytics-status-filter"
                    value={statusFilter}
                    onChange={(event) =>
                      setStatusFilter(event.target.value)
                    }
                  >
                    <option value="ALL">
                      All Statuses
                    </option>

                    {STATUS_OPTIONS.map(status => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {postingError && (
                <div
                  className="cc-analytics-error"
                  role="alert"
                >
                  <AnalyticsIcon name="alert" />
                  <span>{postingError}</span>
                </div>
              )}

              {filteredApplications.length === 0 ? (
                <div className="cc-analytics-empty">
                  <div className="cc-analytics-empty-icon">
                    <AnalyticsIcon
                      name="document"
                      size={32}
                    />
                  </div>

                  <h3>No applications found</h3>

                  <p>
                    No applications match the selected
                    date range or status.
                  </p>

                  <button
                    type="button"
                    className="cc-analytics-button"
                    onClick={() => {
                      setStatusFilter('ALL');

                      applyPresetRange({
                        value: 'ALL',
                        days: null
                      });
                    }}
                  >
                    Clear Filters
                  </button>
                </div>
              ) : (
                <>
                  {/* Desktop and tablet table */}

                  <div className="cc-analytics-table-wrapper">
                    <table className="cc-analytics-table">
                      <thead>
                        <tr>
                          <th scope="col">Job Title</th>
                          <th scope="col">Company</th>
                          <th scope="col">Applied On</th>
                          <th scope="col">Status</th>
                          <th scope="col">
                            Posting Details
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {filteredApplications.map(app => (
                          <tr key={app.id}>
                            <td>
                              <strong>
                                {app.jobTitle ||
                                  'Untitled Role'}
                              </strong>
                            </td>

                            <td>
                              {app.companyName || '—'}
                            </td>

                            <td>
                              <span className="cc-analytics-date">
                                <AnalyticsIcon
                                  name="calendar"
                                  size={15}
                                />

                                {formatDisplayDate(
                                  app.created_at
                                )}
                              </span>
                            </td>

                            <td>
                              <StatusBadge
                                status={app.status}
                              />
                            </td>

                            <td>
                              <button
                                type="button"
                                className="cc-analytics-view"
                                onClick={() =>
                                  handleViewPosting(app.id)
                                }
                                disabled={
                                  loadingPosting !== null
                                }
                              >
                                {loadingPosting === app.id
                                  ? 'Loading...'
                                  : 'View Posting'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile cards */}

                  <div className="cc-analytics-mobile-list">
                    {filteredApplications.map(app => (
                      <article
                        key={app.id}
                        className="cc-analytics-mobile-card"
                      >
                        <div className="cc-analytics-mobile-header">
                          <div>
                            <h3>
                              {app.jobTitle ||
                                'Untitled Role'}
                            </h3>

                            <p>
                              {app.companyName || '—'}
                            </p>
                          </div>

                          <StatusBadge
                            status={app.status}
                          />
                        </div>

                        <div className="cc-analytics-mobile-date">
                          <span>Applied On</span>

                          <span className="cc-analytics-date">
                            <AnalyticsIcon
                              name="calendar"
                              size={16}
                            />

                            {formatDisplayDate(
                              app.created_at
                            )}
                          </span>
                        </div>

                        <button
                          type="button"
                          className="cc-analytics-view"
                          onClick={() =>
                            handleViewPosting(app.id)
                          }
                          disabled={
                            loadingPosting !== null
                          }
                        >
                          {loadingPosting === app.id
                            ? 'Loading...'
                            : 'View Posting'}
                        </button>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </section>
          </>
        )}

        {/* Archived posting details modal */}

        {selectedPosting && (
          <PostingModal
            posting={selectedPosting}
            onClose={() => setSelectedPosting(null)}
          />
        )}

      </div>
    </div>
  );
}
