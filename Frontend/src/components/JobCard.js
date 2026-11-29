
import React from 'react';
import { Link } from 'react-router-dom';
import JobMatchWidget from './JobMatchWidget';
import MockInterviewWidget from './MockInterviewWidget';
import './JobCard.css';

function JobIcon({ name, size = 18 }) {
  const icons = {
    briefcase: (
      <>
        <rect x="3" y="7" width="18" height="14" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        <path d="M3 13h18" />
      </>
    ),
    location: (
      <>
        <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
    description: (
      <>
        <path d="M6 3h8l5 5v13H6z" />
        <path d="M14 3v6h5M9 13h7M9 17h7" />
      </>
    ),
    requirements: (
      <>
        <path d="m3 6 2 2 4-4M11 6h10" />
        <path d="m3 12 2 2 4-4M11 12h10" />
        <path d="m3 18 2 2 4-4M11 18h10" />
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

/**
 * US-25: Standardized job posting card.
 *
 * Supports optional Apply and Save actions.
 * Compatible with Job Listings and Company Pages.
 */
export default function JobCard({ job, actions = null }) {
  if (!job) return null;

  const publishedDate = job.publishedAt
    ? new Date(job.publishedAt)
    : null;

  const validDate =
    publishedDate &&
    !Number.isNaN(publishedDate.getTime());

  const formattedDate = validDate
    ? publishedDate.toLocaleDateString('en-CA', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      })
    : 'Date unavailable';

  const companyInitials =
    (job.companyName || 'Company')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(word => word.charAt(0).toUpperCase())
      .join('') || 'C';

  return (
    <article className="cc-jc-card">

      {/* Header */}

      <header className="cc-jc-header">

        <div className="cc-jc-identity">

          <div
            className="cc-jc-company-icon"
            aria-hidden="true"
          >
            {companyInitials}
          </div>

          <div className="cc-jc-heading">

            <h3 className="cc-jc-title">
              {job.title}
            </h3>

            <div className="cc-jc-company">
              {job.companyId ? (
                <Link to={`/companies/${job.companyId}`}>
                  {job.companyName || 'View Company'}
                </Link>
              ) : (
                job.companyName || 'Company not specified'
              )}
            </div>

            {(job.department || job.location) && (
              <div className="cc-jc-meta">

                {job.department && (
                  <span className="cc-jc-meta-item">
                    <JobIcon name="briefcase" size={16} />
                    {job.department}
                  </span>
                )}

                {job.location && (
                  <span className="cc-jc-meta-item">
                    <JobIcon name="location" size={16} />
                    {job.location}
                  </span>
                )}

              </div>
            )}

            {(job.jobType || job.workMode) && (
              <div className="cc-jc-tags">

                {job.jobType && (
                  <span className="cc-jc-tag cc-jc-tag-type">
                    {job.jobType}
                  </span>
                )}

                {job.workMode && (
                  <span className="cc-jc-tag cc-jc-tag-mode">
                    {job.workMode}
                  </span>
                )}

              </div>
            )}

          </div>
        </div>

        {/* Apply and Save */}

        {actions && (
          <div className="cc-jc-actions">
            {actions}
          </div>
        )}

        {/* AI Match and Skill Gap Analysis */}

        {job.id && (
          <JobMatchWidget jobId={job.id} />
        )}

      </header>

      {/* Main content */}

      {(job.description || job.requirements) && (
        <div className="cc-jc-body">

          {job.description && (
            <section className="cc-jc-section">

              <h4 className="cc-jc-section-title">
                <JobIcon name="description" />
                Job Description
              </h4>

              <p className="cc-jc-description">
                {job.description}
              </p>

            </section>
          )}

          {job.requirements && (
            <section className="cc-jc-section">

              <h4 className="cc-jc-section-title">
                <JobIcon name="requirements" />
                Requirements
              </h4>

              <div className="cc-jc-requirements">
                <p>{job.requirements}</p>
              </div>

            </section>
          )}

        </div>
      )}

      {/* Footer */}

      <footer className="cc-jc-footer">

        <div className="cc-jc-date">

          <div
            className="cc-jc-date-icon"
            aria-hidden="true"
          >
            <JobIcon name="calendar" size={20} />
          </div>

          <div className="cc-jc-date-info">

            <span className="cc-jc-date-label">
              Date posted
            </span>

            {validDate ? (
              <time
                className="cc-jc-date-value"
                dateTime={publishedDate.toISOString()}
              >
                {formattedDate}
              </time>
            ) : (
              <span className="cc-jc-date-value">
                Date unavailable
              </span>
            )}

          </div>
        </div>

        <MockInterviewWidget job={job} />

      </footer>

    </article>
  );
}
