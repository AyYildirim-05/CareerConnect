
import React, {
  useState,
  useEffect,
  useCallback
} from 'react';

import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  fetchMyApplications,
  cancelApplication
} from '../services/applicationService';

import './ApplicationTracker.css';

const STATUS_CONFIG = {
  Applied: 'applied',
  Interview: 'interview',
  Offered: 'offered',
  Rejected: 'rejected'
};

function TrackerIcon({ name, size = 20 }) {
  const paths = {
    clipboard: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <rect x="9" y="2" width="6" height="4" rx="1" />
        <path d="M9 11h6M9 15h6" />
      </>
    ),
    applied: (
      <>
        <path d="m22 2-7 20-4-9-9-4 20-7Z" />
        <path d="M22 2 11 13" />
      </>
    ),
    interview: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
        <path d="m9 15 2 2 4-4" />
      </>
    ),
    offered: (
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
    refresh: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M6 7a7 7 0 0 1 12-1l2 6M4 12l2 6a7 7 0 0 0 12-1" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
    briefcase: (
      <>
        <rect x="3" y="7" width="18" height="14" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" />
      </>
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
      className="cc-tracker-icon"
    >
      {paths[name]}
    </svg>
  );
}

function StatusBadge({ status }) {
  const displayStatus = status || 'Applied';

  const statusClass =
    STATUS_CONFIG[displayStatus] || 'unknown';

  return (
    <span
      className={
        `cc-tracker-status cc-tracker-status-${statusClass}`
      }
    >
      <span
        className="cc-tracker-status-dot"
        aria-hidden="true"
      />

      {displayStatus}
    </span>
  );
}

function StatCard({
  label,
  value,
  variant,
  icon
}) {
  return (
    <div
      className={
        `cc-tracker-stat cc-tracker-stat-${variant}`
      }
    >
      <div className="cc-tracker-stat-header">
        <span>{label}</span>

        <TrackerIcon name={icon} size={20} />
      </div>

      <strong className="cc-tracker-stat-value">
        {value}
      </strong>
    </div>
  );
}

function formatApplicationDate(value) {
  if (!value) return 'Recent';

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

export default function ApplicationTracker() {
  const { token } = useAuth();

  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [canceling, setCanceling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const loadApplications = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    setError('');

    try {
      const res = await fetchMyApplications(token);

      setApplications(res.applications || []);
    } catch (err) {
      setError(
        err.message || 'Failed to load your applications.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  useEffect(() => {
    if (!cancelTarget) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !canceling) {
        setCancelTarget(null);
        setCancelError('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cancelTarget, canceling]);

  const openCancelDialog = (application) => {
    setCancelError('');
    setCancelTarget(application);
  };

  const closeCancelDialog = () => {
    if (canceling) return;
    setCancelTarget(null);
    setCancelError('');
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || canceling) return;

    setCanceling(true);
    setCancelError('');
    try {
      await cancelApplication(token, cancelTarget.id);
      setApplications(prev =>
        prev.filter(item => item.id !== cancelTarget.id)
      );
      setCancelTarget(null);
    } catch (err) {
      setCancelError(
        err.message || 'Failed to cancel application.'
      );
    } finally {
      setCanceling(false);
    }
  };

  const stats = {
    total: applications.length,

    applied: applications.filter(
      app => (app.status || 'Applied') === 'Applied'
    ).length,

    interview: applications.filter(
      app => app.status === 'Interview'
    ).length,

    offered: applications.filter(
      app => app.status === 'Offered'
    ).length,

    rejected: applications.filter(
      app => app.status === 'Rejected'
    ).length
  };

  return (
    <div
      className="cc-application-tracker"
      aria-busy={loading}
    >

      {/* Page header */}

      <header className="cc-tracker-header">
        <div className="cc-tracker-heading">
          <div className="cc-tracker-heading-icon">
            <TrackerIcon name="clipboard" size={26} />
          </div>

          <div>
            <h1>Application Status Tracking</h1>

            <p>
              Monitor and manage your submitted job
              applications.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="cc-tracker-refresh"
          onClick={loadApplications}
          disabled={loading}
        >
          <span
            className={
              loading
                ? 'cc-tracker-refresh-icon is-spinning'
                : 'cc-tracker-refresh-icon'
            }
          >
            <TrackerIcon name="refresh" size={17} />
          </span>

          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </header>

      {/* Error state */}

      {error && (
        <div
          className="cc-tracker-error"
          role="alert"
        >
          <TrackerIcon name="alert" size={22} />

          <div className="cc-tracker-error-content">
            <strong>Unable to load applications</strong>

            <p>{error}</p>

            <button
              type="button"
              className="cc-tracker-retry"
              onClick={loadApplications}
            >
              Try Again
            </button>
          </div>
        </div>
      )}

      {/* Loading state */}

      {loading && (
        <div
          className="cc-tracker-loading"
          role="status"
        >
          <span
            className="cc-tracker-spinner"
            aria-hidden="true"
          />

          <div>
            <strong>Loading applications</strong>

            <p>
              Retrieving your submitted job applications...
            </p>
          </div>
        </div>
      )}

      {/* Application overview */}

      {!loading && !error && (
        <>
          <section
            className="cc-tracker-stats"
            aria-label="Application statistics"
          >
            <StatCard
              label="Total Applications"
              value={stats.total}
              variant="total"
              icon="clipboard"
            />

            <StatCard
              label="Applied"
              value={stats.applied}
              variant="applied"
              icon="applied"
            />

            <StatCard
              label="Interview"
              value={stats.interview}
              variant="interview"
              icon="interview"
            />

            <StatCard
              label="Offered"
              value={stats.offered}
              variant="offered"
              icon="offered"
            />

            <StatCard
              label="Rejected"
              value={stats.rejected}
              variant="rejected"
              icon="rejected"
            />
          </section>

          {/* Applications list */}

          <section
            className="cc-tracker-list-section"
            aria-labelledby="cc-tracker-list-title"
          >
            <div className="cc-tracker-list-header">
              <div>
                <h2 id="cc-tracker-list-title">
                  My Applications
                </h2>

                <p>
                  View the latest status of your
                  applications.
                </p>
              </div>

              <span className="cc-tracker-count">
                {applications.length}{' '}
                {applications.length === 1
                  ? 'application'
                  : 'applications'}
              </span>
            </div>

            {/* Empty state */}

            {applications.length === 0 ? (
              <div className="cc-tracker-empty">
                <div className="cc-tracker-empty-icon">
                  <TrackerIcon
                    name="briefcase"
                    size={34}
                  />
                </div>

                <h3>No applications yet</h3>

                <p>
                  You have not submitted any job
                  applications. Explore available
                  opportunities and start applying.
                </p>

                <Link
                  to="/jobs"
                  className="cc-tracker-browse"
                >
                  <TrackerIcon
                    name="briefcase"
                    size={18}
                  />

                  Browse Job Listings
                </Link>
              </div>
            ) : (
              <>
                {/* Desktop and tablet table */}

                <div className="cc-tracker-table-wrapper">
                  <table className="cc-tracker-table">
                    <thead>
                      <tr>
                        <th scope="col">Job Title</th>
                        <th scope="col">Company</th>
                        <th scope="col">Date Applied</th>
                        <th scope="col">Status</th>
                        <th scope="col">Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {applications.map(app => (
                        <tr key={app.id}>
                          <td>
                            <strong className="cc-tracker-job-title">
                              {app.jobTitle ||
                                'Job Application'}
                            </strong>
                          </td>

                          <td className="cc-tracker-company">
                            {app.companyName || 'N/A'}
                          </td>

                          <td>
                            <span className="cc-tracker-date">
                              <TrackerIcon
                                name="calendar"
                                size={16}
                              />

                              {formatApplicationDate(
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
                              className="cc-tracker-cancel-btn"
                              onClick={() =>
                                openCancelDialog(app)
                              }
                            >
                              Cancel Application
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile application cards */}

                <div className="cc-tracker-mobile-list">
                  {applications.map(app => (
                    <article
                      key={app.id}
                      className="cc-tracker-mobile-card"
                    >
                      <div className="cc-tracker-mobile-header">
                        <div className="cc-tracker-mobile-identity">
                          <h3>
                            {app.jobTitle ||
                              'Job Application'}
                          </h3>

                          <p>
                            {app.companyName || 'N/A'}
                          </p>
                        </div>

                        <StatusBadge
                          status={app.status}
                        />
                      </div>

                      <div className="cc-tracker-mobile-footer">
                        <span>Date Applied</span>

                        <span className="cc-tracker-date">
                          <TrackerIcon
                            name="calendar"
                            size={16}
                          />

                          {formatApplicationDate(
                            app.created_at
                          )}
                        </span>
                      </div>

                      <div className="cc-tracker-mobile-actions">
                        <button
                          type="button"
                          className="cc-tracker-cancel-btn"
                          onClick={() =>
                            openCancelDialog(app)
                          }
                        >
                          Cancel Application
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
        </>
      )}

      {cancelTarget && createPortal(
        <div
          className="cc-tracker-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cc-tracker-cancel-title"
          onClick={event => {
            if (event.target === event.currentTarget) {
              closeCancelDialog();
            }
          }}
        >
          <div className="cc-tracker-modal">
            <h3 id="cc-tracker-cancel-title">
              Cancel Application?
            </h3>

            <p>
              Are you sure you want to withdraw your application for{' '}
              <strong>
                {cancelTarget.jobTitle || 'this position'}
              </strong>
              {cancelTarget.companyName ? (
                <>
                  {' '}at{' '}
                  <strong>{cancelTarget.companyName}</strong>
                </>
              ) : null}
              ? This will remove your submission from your active applications and from the recruiter&apos;s view.
            </p>

            {cancelError && (
              <p
                className="cc-tracker-modal-error"
                role="alert"
              >
                {cancelError}
              </p>
            )}

            <div className="cc-tracker-modal-actions">
              <button
                type="button"
                className="cc-tracker-modal-keep"
                onClick={closeCancelDialog}
                disabled={canceling}
              >
                No, Keep Application
              </button>

              <button
                type="button"
                className="cc-tracker-modal-confirm"
                onClick={handleConfirmCancel}
                disabled={canceling}
              >
                {canceling
                  ? 'Canceling...'
                  : 'Yes, Cancel Application'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
