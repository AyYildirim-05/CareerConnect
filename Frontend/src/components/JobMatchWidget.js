import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchJobMatch } from '../services/jobMatchService';
import CompatibilityProgressBadge from './CompatibilityProgressBadge';
import SkillGapAnalysisPanel from './SkillGapAnalysisPanel';

/**
 * JobMatchWidget - Task 9.3
 * Displays compatibility score and skill gap analysis.
 * Accepts an optional precomputed `initialMatch` (from /api/jobs/recommendations)
 * to avoid redundant per-card requests and keep displayed scores in sync with ranking.
 */
export default function JobMatchWidget({
  jobId,
  initialMatch = null,
  missingProfileHint = false
}) {
  const { user, token } = useAuth();

  const [match, setMatch] = useState(initialMatch);
  const [loading, setLoading] = useState(false);
  const [missingProfile, setMissingProfile] = useState(missingProfileHint);
  const [expanded, setExpanded] = useState(false);

  const isJobSeeker = !user || user.role === 'Job Seeker';

  useEffect(() => {
    if (initialMatch) {
      setMatch(initialMatch);
      setMissingProfile(false);
      setLoading(false);
      return;
    }

    if (missingProfileHint) {
      setMatch(null);
      setMissingProfile(true);
      setLoading(false);
      return;
    }

    let isMounted = true;

    async function loadMatch() {
      if (!jobId || !token || !isJobSeeker) {
        return;
      }

      setLoading(true);
      setMissingProfile(false);
      setMatch(null);
      setExpanded(false);

      try {
        const res = await fetchJobMatch(jobId, token);

        if (isMounted && res && res.match) {
          setMatch(res.match);
        }
      } catch (err) {
        if (isMounted && err && err.status === 400) {
          setMissingProfile(true);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadMatch();

    return () => {
      isMounted = false;
    };
  }, [jobId, token, isJobSeeker, initialMatch, missingProfileHint]);

  if (!isJobSeeker) {
    return null;
  }

  if (missingProfile) {
    return (
      <div className="cc-jc-match-widget">
        <div className="cc-jc-match-summary">
          <div className="cc-jc-match-missing">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 3h8l5 5v13H6z" />
              <path d="M14 3v6h5" />
              <path d="M9 14h7M9 17h7" />
            </svg>

            <div>
              <Link to="/resume-management">Upload Resume</Link>
              <span>Get your AI compatibility score.</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="cc-jc-match-widget">
      <div className="cc-jc-match-summary">
        <CompatibilityProgressBadge
          score={match ? match.matchScore : undefined}
          loading={loading}
          expanded={expanded}
          onToggleDetails={
            match ? () => setExpanded((prev) => !prev) : undefined
          }
        />
      </div>

      {expanded && match && (
        <div className="cc-jc-match-details">
          <SkillGapAnalysisPanel
            summaryBullets={match.summaryBullets}
            matchedSkills={match.matchedSkills}
            missingSkills={match.missingSkills}
          />
        </div>
      )}
    </div>
  );
}
