import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchSavedEvaluations, setEvaluationSaved } from '../services/mockInterviewService';
import MockInterviewScorecard, { getLetterGrade } from './MockInterviewScorecard';
import './MockInterview.css';

function getGradeClass(score) {
  if (score >= 75) return 'cc-mi-grade-high';
  if (score >= 45) return 'cc-mi-grade-mid';
  return 'cc-mi-grade-low';
}

/**
 * Dashboard card listing mock interview critiques the job seeker saved.
 */
export default function SavedCritiques() {
  const { token } = useAuth();
  const [items, setItems] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    fetchSavedEvaluations(token)
      .then((res) => { if (alive) setItems(res.interviews || []); })
      .catch((err) => { if (alive) setError(err.error || err.message || 'Failed to load saved critiques.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [token]);

  const remove = async (id) => {
    try {
      await setEvaluationSaved(id, false, token);
      setItems((prev) => prev.filter((i) => i.id !== id));
      if (openId === id) setOpenId(null);
    } catch (err) {
      setError(err.error || err.message || 'Failed to remove critique.');
    }
  };

  if (loading) return null;
  if (!error && items.length === 0) return null;

  return (
    <div className="cc-mi-saved">
      <div className="cc-mi-saved-header">
        <div className="cc-mi-saved-icon" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z" />
            <path d="M8 11h8M8 15h5" />
          </svg>
        </div>
        <div>
          <h3>Saved Mock Interview Critiques</h3>
          <p>Review your saved AI scorecards, rubric breakdowns, and model answers.</p>
        </div>
      </div>

      {error && (
        <div className="cc-mi-error" role="alert">
          {error}
        </div>
      )}

      <div className="cc-mi-saved-list">
        {items.map((i) => {
          const score = i.evaluation?.overallScore ?? 0;
          const letter = getLetterGrade(score);
          const isOpen = openId === i.id;

          return (
            <div key={i.id} className="cc-mi-saved-item">
              <div className="cc-mi-saved-row">
                <div className="cc-mi-saved-info">
                  <div className="cc-mi-saved-title">
                    {i.jobTitle || 'Mock Interview'}
                    {i.companyName ? ` — ${i.companyName}` : ''}
                  </div>
                  <div className="cc-mi-saved-meta">
                    <span className={`cc-mi-grade-pill ${getGradeClass(score)}`}>
                      Grade {letter} · {score}/100
                    </span>
                    {i.evaluatedAt && (
                      <span>Evaluated {new Date(i.evaluatedAt).toLocaleDateString()}</span>
                    )}
                  </div>
                </div>

                <div className="cc-mi-saved-actions">
                  <button
                    type="button"
                    className={`cc-mi-btn cc-mi-btn-sm ${isOpen ? 'cc-mi-btn-secondary' : 'cc-mi-btn-soft-blue'}`}
                    onClick={() => setOpenId(isOpen ? null : i.id)}
                  >
                    {isOpen ? 'Hide Scorecard' : 'View Scorecard'}
                  </button>
                  <button
                    type="button"
                    className="cc-mi-btn cc-mi-btn-sm cc-mi-btn-danger-outline"
                    onClick={() => remove(i.id)}
                  >
                    Remove
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="cc-mi-saved-detail">
                  <MockInterviewScorecard interview={i} evaluation={i.evaluation} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
