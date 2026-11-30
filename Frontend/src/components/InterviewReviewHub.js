
import React, {
  useState,
  useEffect,
  useCallback,
  useRef
} from 'react';

import { useAuth } from '../context/AuthContext';

import {
  fetchCompanyReviews,
  fetchReviewEligibility,
  createCompanyReview,
  updateCompanyReview,
  deleteCompanyReview
} from '../services/companyReviewService';

import './InterviewReviewHub.css';

const DIFFICULTY_LABELS = {
  1: 'Very Easy',
  2: 'Easy',
  3: 'Moderate',
  4: 'Difficult',
  5: 'Very Difficult'
};

const EMPTY_SUMMARY = {
  total: 0,
  averageDifficulty: null,
  averageRounds: null,
  distribution: {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0
  }
};

const EMPTY_FORM = {
  applicationId: '',
  difficulty: 3,
  roundCount: 1,
  notes: ''
};

function getErrorMessage(error, fallback) {
  return error?.error || error?.message || fallback;
}

function formatDate(value) {
  if (!value) return '';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleDateString('en-CA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

export default function InterviewReviewHub({ companyId }) {
  const { user, token } = useAuth();

  const isJobSeeker =
    Boolean(token) && user?.role === 'Job Seeker';

  const [reviews, setReviews] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);

  const [eligibility, setEligibility] = useState({
    eligible: false,
    applications: [],
    myReviews: []
  });

  const [loading, setLoading] = useState(true);
  const [eligibilityLoading, setEligibilityLoading] =
    useState(false);

  const [error, setError] = useState('');
  const [eligibilityError, setEligibilityError] =
    useState('');

  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    ...EMPTY_FORM
  });

  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const formRef = useRef(null);
  const requestVersion = useRef(0);

  const invalidateRequests = useCallback(() => {
    requestVersion.current += 1;
  }, []);

  const loadData = useCallback(async () => {
    const version = ++requestVersion.current;

    setLoading(true);
    setError('');
    setEligibilityError('');

    setEligibility({
      eligible: false,
      applications: [],
      myReviews: []
    });

    setEligibilityLoading(isJobSeeker);

    const publicRequest = (async () => {
      try {
        const data = await fetchCompanyReviews(
          companyId,
          token
        );

        if (version !== requestVersion.current) {
          return;
        }

        setReviews(data.reviews || []);
        setSummary(data.summary || EMPTY_SUMMARY);
      } catch (err) {
        if (version !== requestVersion.current) {
          return;
        }

        setReviews([]);
        setSummary(EMPTY_SUMMARY);

        setError(
          getErrorMessage(
            err,
            'Failed to load interview reviews.'
          )
        );
      } finally {
        if (version === requestVersion.current) {
          setLoading(false);
        }
      }
    })();

    const privateRequest = (async () => {
      if (!isJobSeeker) return;

      try {
        const data = await fetchReviewEligibility(
          companyId,
          token
        );

        if (version !== requestVersion.current) {
          return;
        }

        setEligibility({
          eligible: Boolean(data.eligible),
          applications: data.applications || [],
          myReviews: data.myReviews || []
        });
      } catch (err) {
        if (version !== requestVersion.current) {
          return;
        }

        setEligibilityError(
          getErrorMessage(
            err,
            'Unable to check review eligibility.'
          )
        );
      } finally {
        if (version === requestVersion.current) {
          setEligibilityLoading(false);
        }
      }
    })();

    await Promise.all([
      publicRequest,
      privateRequest
    ]);
  }, [companyId, token, isJobSeeker]);

  useEffect(() => {
    setShowForm(false);
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setFormError('');
    setSuccess('');

    loadData();

    return () => {
      invalidateRequests();
    };
  }, [loadData, invalidateRequests]);

  const ownedReviewIds = new Set(
    eligibility.myReviews.map(review => review.id)
  );

  function updateField(name, value) {
    setForm(previous => ({
      ...previous,
      [name]: value
    }));

    setFormError('');
  }

  function openCreateForm() {
    if (!eligibility.eligible) return;

    setEditingId(null);
    setSuccess('');
    setFormError('');

    setForm({
      ...EMPTY_FORM,
      applicationId:
        eligibility.applications[0]?.id || ''
    });

    setShowForm(true);
  }

  function openEditForm(review) {
    setEditingId(review.id);
    setSuccess('');
    setFormError('');

    setForm({
      applicationId: '',
      difficulty: review.difficulty,
      roundCount: review.roundCount,
      notes: review.notes || ''
    });

    setShowForm(true);
  }

  useEffect(() => {
    if (showForm && formRef.current) {
      formRef.current.focus();
      formRef.current.scrollIntoView({
        block: 'nearest'
      });
    }
  }, [showForm, editingId]);

  function closeForm() {
    if (submitting) return;

    setShowForm(false);
    setEditingId(null);
    setFormError('');
    setForm({ ...EMPTY_FORM });
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (submitting || !isJobSeeker) return;

    setFormError('');
    setSuccess('');

    const difficulty = Number(form.difficulty);
    const roundCount = Number(form.roundCount);
    const notes = form.notes.trim();

    if (!editingId && !form.applicationId) {
      setFormError('Please select an interview.');
      return;
    }

    if (
      !Number.isInteger(difficulty) ||
      difficulty < 1 ||
      difficulty > 5
    ) {
      setFormError(
        'Difficulty must be between 1 and 5.'
      );
      return;
    }

    if (
      !Number.isInteger(roundCount) ||
      roundCount < 1 ||
      roundCount > 50
    ) {
      setFormError(
        'Round count must be between 1 and 50.'
      );
      return;
    }

    if (!notes || notes.length > 3000) {
      setFormError(
        'Please enter interview notes of up to 3000 characters.'
      );
      return;
    }

    setSubmitting(true);

    try {
      const reviewData = {
        difficulty,
        roundCount,
        notes
      };

      if (editingId) {
        await updateCompanyReview(
          editingId,
          reviewData,
          token
        );

        setSuccess(
          'Your interview review has been updated.'
        );
      } else {
        await createCompanyReview(
          {
            ...reviewData,
            companyId,
            applicationId: form.applicationId
          },
          token
        );

        setSuccess(
          'Your anonymous interview review has been published.'
        );
      }

      setShowForm(false);
      setEditingId(null);
      setForm({ ...EMPTY_FORM });

      await loadData();
    } catch (err) {
      setFormError(
        getErrorMessage(
          err,
          'Unable to save your review.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(reviewId) {
    if (deletingId || submitting) return;

    const confirmed = window.confirm(
      'Are you sure you want to delete this interview review?'
    );

    if (!confirmed) return;

    setDeletingId(reviewId);
    setError('');
    setSuccess('');

    try {
      await deleteCompanyReview(
        reviewId,
        token
      );

      if (editingId === reviewId) {
        setShowForm(false);
        setEditingId(null);
        setForm({ ...EMPTY_FORM });
      }

      setSuccess(
        'Your interview review has been deleted.'
      );

      await loadData();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          'Unable to delete your review.'
        )
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section
      className="cc-company-profile-section cc-irh"
      aria-labelledby="cc-irh-title"
    >
      <div className="cc-irh-header">
        <div className="cc-irh-heading">
          <div
            className="cc-irh-icon"
            aria-hidden="true"
          >
            <svg
              width="25"
              height="25"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.8-4.5A8.5 8.5 0 1 1 21 11.5Z" />
              <path d="M8 10h9M8 14h6" />
            </svg>
          </div>

          <div>
            <h2 id="cc-irh-title">
              Interview Review Hub
            </h2>

            <p className="cc-irh-subtitle">
              Anonymous insights from real interview
              experiences.
            </p>
          </div>
        </div>

        {isJobSeeker &&
          eligibility.eligible &&
          !showForm && (
            <button
              type="button"
              className="cc-irh-button cc-irh-primary"
              onClick={openCreateForm}
              disabled={submitting || Boolean(deletingId)}
            >
              + Write a Review
            </button>
          )}
      </div>

      {success && (
        <div
          className="cc-irh-alert cc-irh-success"
          role="status"
        >
          {success}
        </div>
      )}

      {error && (
        <div
          className="cc-irh-alert cc-irh-error"
          role="alert"
        >
          <span>{error}</span>

          <button
            type="button"
            className="cc-irh-button cc-irh-secondary"
            onClick={loadData}
            disabled={loading}
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div
          className="cc-irh-state"
          role="status"
        >
          Loading interview reviews...
        </div>
      ) : (
        <>
          <div className="cc-irh-stats">
            <div className="cc-irh-stat">
              <span className="cc-irh-stat-label">
                Average Difficulty
              </span>

              <strong className="cc-irh-stat-value">
                {summary.averageDifficulty == null
                  ? 'â€”'
                  : `${Number(
                      summary.averageDifficulty
                    ).toFixed(1)}/5`}
              </strong>

              <span className="cc-irh-stat-caption">
                Interview difficulty rating
              </span>
            </div>

            <div className="cc-irh-stat">
              <span className="cc-irh-stat-label">
                Average Rounds
              </span>

              <strong className="cc-irh-stat-value">
                {summary.averageRounds == null
                  ? 'â€”'
                  : Number(
                      summary.averageRounds
                    ).toFixed(1)}
              </strong>

              <span className="cc-irh-stat-caption">
                Interview rounds
              </span>
            </div>

            <div className="cc-irh-stat">
              <span className="cc-irh-stat-label">
                Total Reviews
              </span>

              <strong className="cc-irh-stat-value">
                {summary.total || 0}
              </strong>

              <span className="cc-irh-stat-caption">
                Anonymous submissions
              </span>
            </div>
          </div>

          {summary.total > 0 && (
            <div className="cc-irh-distribution">
              <h3>Difficulty Distribution</h3>

              {[5, 4, 3, 2, 1].map(rating => {
                const count =
                  summary.distribution?.[rating] || 0;

                const percentage = summary.total
                  ? (count / summary.total) * 100
                  : 0;

                return (
                  <div
                    className="cc-irh-bar-row"
                    key={rating}
                  >
                    <span className="cc-irh-bar-label">
                      {rating}/5
                    </span>

                    <div
                      className="cc-irh-bar-track"
                      role="img"
                      aria-label={`${DIFFICULTY_LABELS[rating]}: ${count} reviews`}
                    >
                      <div
                        className="cc-irh-bar-fill"
                        style={{
                          width: `${percentage}%`
                        }}
                      />
                    </div>

                    <span className="cc-irh-bar-count">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {isJobSeeker && eligibilityLoading && (
        <div
          className="cc-irh-notice"
          role="status"
        >
          Checking your interview eligibility...
        </div>
      )}

      {isJobSeeker && eligibilityError && (
        <div
          className="cc-irh-alert cc-irh-error"
          role="alert"
        >
          {eligibilityError}
        </div>
      )}

      {isJobSeeker &&
        !eligibilityLoading &&
        !eligibilityError &&
        !eligibility.eligible &&
        !showForm && (
          <div className="cc-irh-notice">
            {eligibility.myReviews.length > 0
              ? 'You have already reviewed your eligible interviews. You can manage your reviews below.'
              : 'You can submit a review when you have an application with Interview status at this company.'}
          </div>
        )}

      {!isJobSeeker && (
        <div className="cc-irh-notice">
          Only eligible job seekers can submit
          anonymous interview reviews.
        </div>
      )}

      {showForm && isJobSeeker && (
        <form
          className="cc-irh-form"
          onSubmit={handleSubmit}
          ref={formRef}
          tabIndex={-1}
        >
          <h3>
            {editingId
              ? 'Edit Your Interview Review'
              : 'Write an Anonymous Review'}
          </h3>

          <p className="cc-irh-form-description">
            Help other job seekers prepare for
            their interviews.
          </p>

          {!editingId && (
            <div className="cc-irh-field">
              <label htmlFor="cc-irh-application">
                Select Interview
              </label>

              <select
                id="cc-irh-application"
                value={form.applicationId}
                onChange={event =>
                  updateField(
                    'applicationId',
                    event.target.value
                  )
                }
                required
                disabled={submitting}
              >
                <option value="">
                  Select an interview
                </option>

                {eligibility.applications.map(
                  application => (
                    <option
                      key={application.id}
                      value={application.id}
                    >
                      {application.jobTitle}
                    </option>
                  )
                )}
              </select>
            </div>
          )}

          <fieldset className="cc-irh-rating-field">
            <legend>Interview Difficulty</legend>

            <div className="cc-irh-rating-options">
              {[1, 2, 3, 4, 5].map(rating => (
                <label
                  key={rating}
                  className={`cc-irh-rating-option${
                    Number(form.difficulty) === rating
                      ? ' cc-irh-rating-selected'
                      : ''
                  }`}
                >
                  <input
                    type="radio"
                    name="interview-difficulty"
                    value={rating}
                    checked={
                      Number(form.difficulty) === rating
                    }
                    onChange={() =>
                      updateField('difficulty', rating)
                    }
                    disabled={submitting}
                  />

                  <span className="cc-irh-rating-number">
                    {rating}
                  </span>

                  <span className="cc-irh-rating-label">
                    {DIFFICULTY_LABELS[rating]}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="cc-irh-field">
            <label htmlFor="cc-irh-rounds">
              Number of Interview Rounds
            </label>

            <input
              id="cc-irh-rounds"
              type="number"
              min="1"
              max="50"
              step="1"
              value={form.roundCount}
              onChange={event =>
                updateField(
                  'roundCount',
                  event.target.value
                )
              }
              required
              disabled={submitting}
            />
          </div>

          <div className="cc-irh-field">
            <label htmlFor="cc-irh-notes">
              Interview Process Notes
            </label>

            <textarea
              id="cc-irh-notes"
              rows={5}
              maxLength={3000}
              placeholder="Describe the interview stages, questions, preparation and overall experience..."
              value={form.notes}
              onChange={event =>
                updateField(
                  'notes',
                  event.target.value
                )
              }
              required
              disabled={submitting}
            />

            <span className="cc-irh-character-count">
              {form.notes.length}/3000 characters
            </span>
          </div>

          <div className="cc-irh-privacy">
            <strong>Your review is anonymous.</strong>

            <p>
              Your name and account information will
              not appear on the company page. Please
              avoid including names, email addresses
              or other identifying details in your
              review.
            </p>
          </div>

          {formError && (
            <div
              className="cc-irh-alert cc-irh-error"
              role="alert"
            >
              {formError}
            </div>
          )}

          <div className="cc-irh-form-actions">
            <button
              type="button"
              className="cc-irh-button cc-irh-secondary"
              onClick={closeForm}
              disabled={submitting}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="cc-irh-button cc-irh-primary"
              disabled={submitting || Boolean(deletingId)}
            >
              {submitting
                ? 'Saving...'
                : editingId
                  ? 'Save Changes'
                  : 'Submit Anonymous Review'}
            </button>
          </div>
        </form>
      )}

      {!loading && !error && (
        <div className="cc-irh-review-section">
          <h3>
            Interview Experiences
            <span className="cc-irh-count">
              {reviews.length}
            </span>
          </h3>

          {reviews.length === 0 ? (
            <div className="cc-irh-empty">
              <strong>No interview reviews yet</strong>

              <p>
                Be the first eligible candidate to
                share an interview experience.
              </p>
            </div>
          ) : (
            <div className="cc-irh-review-list">
              {reviews.map(review => {
                const isOwnReview =
                  isJobSeeker &&
                  ownedReviewIds.has(review.id);

                return (
                  <article
                    className="cc-irh-review-card"
                    key={review.id}
                  >
                    <div className="cc-irh-review-header">
                      <div className="cc-irh-author">
                        <div
                          className="cc-irh-avatar"
                          aria-hidden="true"
                        >
                          <svg
                            width="22"
                            height="22"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          >
                            <circle cx="12" cy="8" r="4" />
                            <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
                          </svg>
                        </div>

                        <div>
                          <strong>
                            Anonymous Candidate
                          </strong>

                          <div className="cc-irh-review-date">
                            {formatDate(review.created_at)}
                          </div>
                        </div>
                      </div>

                      <div className="cc-irh-difficulty">
                        <strong>
                          {review.difficulty}/5
                        </strong>

                        <span>
                          {DIFFICULTY_LABELS[
                            review.difficulty
                          ]}
                        </span>
                      </div>
                    </div>

                    <div className="cc-irh-rounds">
                      {review.roundCount}{' '}
                      {review.roundCount === 1
                        ? 'interview round'
                        : 'interview rounds'}
                    </div>

                    <p className="cc-irh-review-notes">
                      {review.notes}
                    </p>

                    {isOwnReview && (
                      <div className="cc-irh-review-actions">
                        <span className="cc-irh-own-label">
                          Your review
                        </span>

                        <button
                          type="button"
                          className="cc-irh-button cc-irh-secondary"
                          onClick={() =>
                            openEditForm(review)
                          }
                          disabled={
                            submitting ||
                            Boolean(deletingId)
                          }
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="cc-irh-button cc-irh-danger"
                          onClick={() =>
                            handleDelete(review.id)
                          }
                          disabled={
                            submitting ||
                            Boolean(deletingId)
                          }
                        >
                          {deletingId === review.id
                            ? 'Deleting...'
                            : 'Delete'}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
