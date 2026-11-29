
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { requestResumeFeedback } from '../services/resumeService';

import './ResumeFeedbackCard.css';

const ROLE_OPTIONS = [
  'Frontend Developer',
  'Backend Engineer',
  'Full Stack Developer',
  'Data Scientist / ML Engineer',
  'DevOps / Cloud Engineer',
  'Mobile Developer',
  'Custom Role...'
];

function FeedbackIcon({ name, size = 20 }) {
  const paths = {
    sparkles: (
      <>
        <path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z" />
        <path d="M5 3v4M3 5h4M19 17v4M17 19h4" />
      </>
    ),
    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    keywords: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 5 5" />
      </>
    ),
    edit: (
      <>
        <path d="m15 5 4 4M4 20l5-1L21 7l-4-4L5 15l-1 5Z" />
      </>
    ),
    document: (
      <>
        <path d="M6 3h8l5 5v13H6z" />
        <path d="M14 3v6h5M9 13h7M9 17h7" />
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
      className="cc-ai-feedback-icon"
    >
      {paths[name]}
    </svg>
  );
}

export default function ResumeFeedbackCard() {
  const { token } = useAuth();

  const [selectedCategory, setSelectedCategory] =
    useState(ROLE_OPTIONS[0]);

  const [customRole, setCustomRole] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);

  const isCustomRole =
    selectedCategory === 'Custom Role...';

  const effectiveRole = isCustomRole
    ? customRole.trim()
    : selectedCategory;

  const handleAnalyze = async (e) => {
    e.preventDefault();

    if (loading) return;

    setError('');

    if (!effectiveRole || effectiveRole.length < 2) {
      setError(
        'Please enter or select a valid target job role.'
      );
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      const response = await requestResumeFeedback({
        targetRole: effectiveRole,
        token
      });

      setFeedback(response.feedback);
    } catch (err) {
      setError(
        err.message ||
          'Could not generate feedback. Make sure you have saved a resume to your profile first.'
      );
    } finally {
      setLoading(false);
    }
  };

  const providerLabel =
    feedback?.provider === 'gemini'
      ? 'Powered by Google Gemini'
      : feedback?.provider === 'heuristic-analyzer'
      ? 'Local Heuristic Analyzer'
      : feedback
      ? 'Resume Analysis'
      : 'AI Resume Analyzer';

  const strengths = feedback?.strengths || [];
  const missingKeywords = feedback?.missingKeywords || [];
  const revisions = feedback?.actionableRevisions || [];

  return (
    <section
      className="cc-ai-feedback"
      aria-labelledby="cc-ai-feedback-title"
      aria-busy={loading}
    >
      {/* Header */}

      <header className="cc-ai-feedback-header">
        <div className="cc-ai-feedback-heading">
          <div className="cc-ai-feedback-header-icon">
            <FeedbackIcon name="sparkles" size={25} />
          </div>

          <div className="cc-ai-feedback-heading-text">
            <h2 id="cc-ai-feedback-title">
              AI Resume Feedback
            </h2>

            <p>Resume &amp; Keyword Analyzer</p>
          </div>
        </div>

        <span className="cc-ai-feedback-provider">
          <FeedbackIcon name="sparkles" size={14} />
          {providerLabel}
        </span>
      </header>

      <p className="cc-ai-feedback-description">
        Evaluate your resume against target roles to
        uncover strengths, missing ATS keywords, and
        actionable revisions.
      </p>

      {/* Analysis form */}

      <form
        className="cc-ai-feedback-form"
        onSubmit={handleAnalyze}
      >
        <div className="cc-ai-feedback-field">
          <label htmlFor="target-role-select">
            Target Job Role / Category
          </label>

          <select
            id="target-role-select"
            value={selectedCategory}
            disabled={loading}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setError('');
            }}
          >
            {ROLE_OPTIONS.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>

          {isCustomRole && (
            <div className="cc-ai-feedback-custom-role">
              <label htmlFor="custom-target-role">
                Custom Job Role
              </label>

              <input
                id="custom-target-role"
                type="text"
                placeholder="e.g., Cybersecurity Analyst, QA Engineer"
                value={customRole}
                onChange={(e) =>
                  setCustomRole(e.target.value)
                }
                maxLength={100}
                disabled={loading}
                required
              />

              <small>
                Enter the position you want to apply for.
              </small>
            </div>
          )}
        </div>

        <button
          type="submit"
          className="cc-ai-feedback-submit"
          disabled={loading}
        >
          {loading ? (
            <>
              <span
                className="cc-ai-feedback-spinner"
                aria-hidden="true"
              />
              Analyzing Resume...
            </>
          ) : (
            <>
              <FeedbackIcon name="sparkles" size={18} />
              Get AI Feedback
            </>
          )}
        </button>
      </form>

      {/* Error state */}

      {error && (
        <div
          className="cc-ai-feedback-error"
          role="alert"
        >
          <FeedbackIcon name="alert" size={20} />
          <span>{error}</span>
        </div>
      )}

      {/* Initial empty state */}

      {!feedback && !loading && !error && (
        <div className="cc-ai-feedback-empty">
          <div className="cc-ai-feedback-empty-icon">
            <FeedbackIcon name="document" size={28} />
          </div>

          <div>
            <h3>Ready to analyze your resume</h3>
            <p>
              Select a target job role and generate
              personalized feedback to improve your resume.
            </p>
          </div>
        </div>
      )}

      {/* Loading state */}

      {loading && (
        <div
          className="cc-ai-feedback-loading"
          role="status"
        >
          <span
            className="cc-ai-feedback-spinner"
            aria-hidden="true"
          />

          <div>
            <strong>Analyzing your resume</strong>
            <p>
              Reviewing your skills, experience, and
              relevant keywords.
            </p>
          </div>
        </div>
      )}

      {/* Analysis results */}

      {feedback && (
        <div
          className="cc-ai-feedback-results"
          aria-live="polite"
        >
          <div className="cc-ai-feedback-results-header">
            <div>
              <h3>Analysis Results</h3>

              <p>
                Target role:{' '}
                <strong>
                  {feedback.targetRole || effectiveRole}
                </strong>
              </p>
            </div>

            <span className="cc-ai-feedback-completed">
              <FeedbackIcon name="check" size={16} />
              Analysis complete
            </span>
          </div>

          {/* Summary statistics */}

          <div className="cc-ai-feedback-stats">
            <div className="cc-ai-feedback-stat stat-strengths">
              <span className="cc-ai-feedback-stat-number">
                {strengths.length}
              </span>
              <span>Strengths</span>
            </div>

            <div className="cc-ai-feedback-stat stat-keywords">
              <span className="cc-ai-feedback-stat-number">
                {missingKeywords.length}
              </span>
              <span>Missing Keywords</span>
            </div>

            <div className="cc-ai-feedback-stat stat-revisions">
              <span className="cc-ai-feedback-stat-number">
                {revisions.length}
              </span>
              <span>Suggested Revisions</span>
            </div>
          </div>

          {/* Strengths */}

          <section className="cc-ai-feedback-section section-strengths">
            <div className="cc-ai-feedback-section-header">
              <span className="cc-ai-feedback-section-icon">
                <FeedbackIcon name="check" size={21} />
              </span>

              <div>
                <h4>Resume Strengths</h4>
                <p>What your resume already does well.</p>
              </div>
            </div>

            {strengths.length > 0 ? (
              <ul className="cc-ai-feedback-list">
                {strengths.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="cc-ai-feedback-muted">
                No specific strengths were returned.
              </p>
            )}
          </section>

          {/* Missing keywords */}

          <section className="cc-ai-feedback-section section-keywords">
            <div className="cc-ai-feedback-section-header">
              <span className="cc-ai-feedback-section-icon">
                <FeedbackIcon name="keywords" size={21} />
              </span>

              <div>
                <h4>Missing ATS Keywords</h4>
                <p>
                  Relevant keywords to consider adding.
                </p>
              </div>
            </div>

            {missingKeywords.length > 0 ? (
              <div className="cc-ai-feedback-keywords">
                {missingKeywords.map((kw, idx) => (
                  <span
                    key={idx}
                    className="cc-ai-feedback-keyword"
                  >
                    + {kw}
                  </span>
                ))}
              </div>
            ) : (
              <p className="cc-ai-feedback-muted">
                No missing keywords were identified.
              </p>
            )}
          </section>

          {/* Actionable revisions */}

          <section className="cc-ai-feedback-section section-revisions">
            <div className="cc-ai-feedback-section-header">
              <span className="cc-ai-feedback-section-icon">
                <FeedbackIcon name="edit" size={21} />
              </span>

              <div>
                <h4>Actionable Revisions</h4>
                <p>
                  Recommended changes to improve your resume.
                </p>
              </div>
            </div>

            {revisions.length > 0 ? (
              <ol className="cc-ai-feedback-revisions">
                {revisions.map((rev, idx) => (
                  <li key={idx}>
                    <span
                      className="cc-ai-feedback-step"
                      aria-hidden="true"
                    >
                      {idx + 1}
                    </span>

                    <span>{rev}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="cc-ai-feedback-muted">
                No specific revisions were returned.
              </p>
            )}
          </section>

          <p className="cc-ai-feedback-disclaimer">
            Review all suggestions before updating your
            resume. Only include skills and experience
            that accurately reflect your qualifications.
          </p>
        </div>
      )}
    </section>
  );
}
