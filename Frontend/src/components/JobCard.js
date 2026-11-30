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
    ),

    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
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

function parseDate(value) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(date) {
  if (!date) return 'Date unavailable';

  return date.toLocaleDateString('en-CA', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

/**
 * US-25: Standardized job posting card.
 *
 * Preserves:
 * - Apply and Save actions
 * - AI Match and Skill Gap Analysis
 * - Mock Interview
 * - Application Deadline from main
 * - Responsive job card styling
 *
 * Used in Job Listings, Saved Jobs and Company Pages.
 */
export default function JobCard({
  job,
  actions = null,
  initialMatch = null,
  missingProfile = false,
  rank = null
}) {
  if (!job) return null;

  const resolvedMatch = initialMatch || job.match || null;
  const resolvedScore =
    typeof resolvedMatch?.matchScore === 'number'
      ? resolvedMatch.matchScore
      : typeof job.matchScore === 'number'
        ? job.matchScore
        : null;

  const publishedDate = parseDate(job.publishedAt);
  const formattedDate = formatDate(publishedDate);

  const deadlineDate = parseDate(job.deadline);

  const deadlinePassed = Boolean(
    deadlineDate && Date.now() > deadlineDate.getTime()
  );

  const deadlineLabel = deadlineDate ? formatDate(deadlineDate) : null;

  const companyInitials =
    (job.companyName || 'Company')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join('') || 'C';

  const requirements = Array.isArray(job.requirements)
    ? job.requirements.map((item) => String(item).trim()).filter(Boolean)
    : typeof job.requirements === 'string'
      ? job.requirements
          .split(/[,;\n]+/)
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

  const requirementsText = Array.isArray(job.requirements)
    ? requirements.join(', ')
    : typeof job.requirements === 'string'
      ? job.requirements
      : '';

  return (
    <article className="cc-jc-card">
      {/* Header */}

      <header className="cc-jc-header">
        <div className="cc-jc-identity">
          <div className="cc-jc-company-icon" aria-hidden="true">
            {companyInitials}
          </div>

          <div className="cc-jc-heading">
            <h3 className="cc-jc-title">
              {job.title}
              {typeof rank === 'number' && resolvedScore !== null && (
                <span
                  className={`cc-jc-rank-badge ${
                    rank <= 3 && resolvedScore >= 75
                      ? 'cc-jc-rank-top'
                      : 'cc-jc-rank-default'
                  }`}
                >
                  {rank <= 3 && resolvedScore >= 75
                    ? `#${rank} Top Match`
                    : `#${rank} Match`}
                </span>
              )}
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

            {/* Department and location */}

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

            {/* Job type, work mode and deadline */}

            {(job.jobType || job.workMode || deadlineLabel) && (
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

                {deadlineLabel && (
                  <span
                    className="cc-jc-tag"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      backgroundColor: deadlinePassed ? '#fef2f2' : '#fffbeb',
                      color: deadlinePassed ? '#991b1b' : '#92400e',
                      border: deadlinePassed
                        ? '1px solid #fecaca'
                        : '1px solid #fde68a'
                    }}
                    title={`Application deadline: ${deadlineLabel}`}
                  >
                    <JobIcon name="clock" size={14} />

                    {deadlinePassed ? (
                      'Deadline passed'
                    ) : (
                      <>
                        Apply by{' '}
                        <time dateTime={deadlineDate.toISOString()}>
                          {deadlineLabel}
                        </time>
                      </>
                    )}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Apply and Save actions */}

        {actions && <div className="cc-jc-actions">{actions}</div>}

        {/* AI Match and Skill Gap Analysis */}

        {job.id && (
          <JobMatchWidget
            jobId={job.id}
            initialMatch={resolvedMatch}
            missingProfileHint={missingProfile}
          />
        )}
      </header>

      {/* Main content */}

      {(job.description || requirementsText) && (
        <div className="cc-jc-body">
          {job.description && (
            <section className="cc-jc-section">
              <h4 className="cc-jc-section-title">
                <JobIcon name="description" />
                Job Description
              </h4>

              <p className="cc-jc-description">{job.description}</p>
            </section>
          )}

          {/* Requirements */}

          {requirementsText && (
            <section className="cc-jc-section">
              <h4 className="cc-jc-section-title">
                <JobIcon name="requirements" />
                Requirements
              </h4>

              <div className="cc-jc-requirements">
                <p>{requirementsText}</p>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Footer */}

      <footer className="cc-jc-footer">
        <div className="cc-jc-date">
          <div className="cc-jc-date-icon" aria-hidden="true">
            <JobIcon name="calendar" size={20} />
          </div>

          <div className="cc-jc-date-info">
            <span className="cc-jc-date-label">Date posted</span>

            {publishedDate ? (
              <time
                className="cc-jc-date-value"
                dateTime={publishedDate.toISOString()}
              >
                {formattedDate}
              </time>
            ) : (
              <span className="cc-jc-date-value">Date unavailable</span>
            )}
          </div>
        </div>

        {/* Mock Interview */}

        <MockInterviewWidget job={job} />
      </footer>
    </article>
  );
}
