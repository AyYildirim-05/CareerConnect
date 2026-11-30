
import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchSavedJobs } from '../services/jobService';
import { fetchMyApplications } from '../services/applicationService';
import JobCard from './JobCard';
import BookmarkButton from './BookmarkButton';
import ApplyButton from './ApplyButton';
import './SavedJobs.css';

/**
 * US-25: Modern Saved Jobs page.
 * Consistent layout with Job Listings.
 */
export default function SavedJobs() {
  const { token, user } = useAuth();

  const [jobs, setJobs] = useState([]);
  const [appliedIds, setAppliedIds] = useState(new Set());
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadSaved = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    setError('');

    try {
      const res = await fetchSavedJobs(token);
      setJobs(res.jobs || []);
    } catch (err) {
      setError(
        err.error ||
        err.message ||
        'Failed to load saved jobs.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadSaved();
  }, [loadSaved]);

  useEffect(() => {
    let active = true;

    async function loadApplications() {
      if (!token || user?.role !== 'Job Seeker') return;

      try {
        const res = await fetchMyApplications(token);

        if (active) {
          setAppliedIds(
            new Set(
              (res.applications || []).map(
                application => application.jobId
              )
            )
          );
        }
      } catch (err) {
        console.error(
          'Failed to load applications:',
          err
        );
      }
    }

    loadApplications();

    return () => {
      active = false;
    };
  }, [token, user?.role]);

  function removeFromList(id) {
    setJobs(prev =>
      prev.filter(job => job.id !== id)
    );
  }

  function handleApplied(id) {
    setAppliedIds(prev => {
      const updated = new Set(prev);
      updated.add(id);
      return updated;
    });
  }

  function handleWithdrawn(id) {
    setAppliedIds(prev => {
      const updated = new Set(prev);
      updated.delete(id);
      return updated;
    });
  }

  return (
    <main className="cc-saved-page">

      {/* Page header */}
      <header className="cc-saved-header">
        <div className="cc-saved-header-content">
          <h1 className="cc-saved-title">
            Saved Jobs
          </h1>

          <p className="cc-saved-subtitle">
            Manage your saved opportunities and apply
            when you're ready.
          </p>
        </div>

        <Link
          to="/jobs"
          className="cc-saved-browse-button"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>

          Browse Jobs
        </Link>
      </header>

      {/* Saved jobs summary */}
      {!loading && !error && (
        <section
          className="cc-saved-summary"
          aria-label="Saved jobs summary"
        >
          <div className="cc-saved-summary-icon">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
          </div>

          <div className="cc-saved-summary-info">
            <span className="cc-saved-summary-label">
              Saved opportunities
            </span>

            <div
              className="cc-saved-summary-value"
              aria-live="polite"
            >
              {jobs.length}

              <span>
                {jobs.length === 1 ? ' job' : ' jobs'}
              </span>
            </div>
          </div>

          <span className="cc-saved-summary-note">
            Your personal job shortlist
          </span>
        </section>
      )}

      {/* Error state */}
      {error && (
        <div
          className="cc-saved-error"
          role="alert"
        >
          <div>
            <strong>Unable to load saved jobs</strong>
            <p>{error}</p>
          </div>

          <button
            type="button"
            className="cc-saved-retry-button"
            onClick={loadSaved}
          >
            Try Again
          </button>
        </div>
      )}

      {/* Loading state */}
      {loading ? (
        <section
          className="cc-saved-state"
          role="status"
        >
          <div
            className="cc-saved-spinner"
            aria-hidden="true"
          />

          <h2>Loading saved jobs...</h2>

          <p>
            Retrieving your saved opportunities.
          </p>
        </section>
      ) : !error && jobs.length === 0 ? (

        /* Empty state */
        <section className="cc-saved-state">
          <div className="cc-saved-empty-icon">
            <svg
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
          </div>

          <h2>No saved jobs yet</h2>

          <p>
            Save interesting job opportunities to
            review and apply for them later.
          </p>

          <Link
            to="/jobs"
            className="cc-saved-primary-button"
          >
            Explore Job Opportunities
          </Link>
        </section>
      ) : !error ? (

        /* Saved job list */
        <section
          className="cc-saved-list"
          aria-label="Saved job opportunities"
        >
          {jobs.map(job => (
            <div
              key={job.id}
              className="cc-saved-job"
            >
              {/* Integrated job actions */}
              <div className="cc-saved-job-toolbar">

                <div className="cc-saved-job-indicator">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M6 2h12a2 2 0 0 1 2 2v18l-8-5-8 5V4a2 2 0 0 1 2-2z" />
                  </svg>

                  Saved opportunity
                </div>

                <div className="cc-saved-job-actions">
                  <div className="cc-saved-apply-action">
                    <ApplyButton
                      jobId={job.id}
                      initiallyApplied={
                        appliedIds.has(job.id)
                      }
                      onApplied={handleApplied}
                      onWithdrawn={handleWithdrawn}
                    />
                  </div>

                  <div className="cc-saved-bookmark-action">
                    <BookmarkButton
                      jobId={job.id}
                      initiallySaved
                      onChange={saved => {
                        if (!saved) {
                          removeFromList(job.id);
                        }
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Existing job card */}
              <JobCard job={job} />
            </div>
          ))}
        </section>
      ) : null}
    </main>
  );
}
