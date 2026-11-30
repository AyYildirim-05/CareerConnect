import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchPublishedJobs, fetchSavedJobs } from '../services/jobService';
import { fetchRecommendedJobs } from '../services/jobMatchService';
import { fetchMyApplications } from '../services/applicationService';
import JobCard from './JobCard';
import BookmarkButton from './BookmarkButton';
import ApplyButton from './ApplyButton';
import JobSearchFilter from './JobSearchFilter';
import useDebounce from '../hooks/useDebounce';
import './JobRecommendations.css';

const DEFAULT_LOCATIONS = [
  'Montreal, QC',
  'Toronto, ON',
  'Vancouver, BC',
  'Ottawa, ON',
  'Calgary, AB',
  'Remote'
];

const DEFAULT_CATEGORIES = [
  'Engineering',
  'Product',
  'Design',
  'Data & Analytics',
  'Infrastructure',
  'Security'
];

export function sortJobsForDisplay(jobs, sortMode, isRanked) {
  const list = Array.isArray(jobs) ? [...jobs] : [];
  if (sortMode === 'match' && isRanked) {
    return list.sort((a, b) => {
      const scoreA =
        typeof a.matchScore === 'number'
          ? a.matchScore
          : typeof a.match?.matchScore === 'number'
            ? a.match.matchScore
            : -1;
      const scoreB =
        typeof b.matchScore === 'number'
          ? b.matchScore
          : typeof b.match?.matchScore === 'number'
            ? b.match.matchScore
            : -1;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return (b.publishedAt || '').localeCompare(a.publishedAt || '');
    });
  }

  return list.sort((a, b) =>
    (b.publishedAt || '').localeCompare(a.publishedAt || '')
  );
}

export default function JobListings() {
  const { token, user } = useAuth();
  const isJobSeeker = user?.role === 'Job Seeker';

  const [jobs, setJobs] = useState([]);
  const [allLocations, setAllLocations] = useState(DEFAULT_LOCATIONS);
  const [allCategories, setAllCategories] = useState(DEFAULT_CATEGORIES);
  const [isRanked, setIsRanked] = useState(false);
  const [missingProfile, setMissingProfile] = useState(false);
  const [sortMode, setSortMode] = useState('match'); // 'match' (100 -> 0) | 'newest'

  const [savedIds, setSavedIds] = useState(new Set());
  const [appliedIds, setAppliedIds] = useState(new Set());

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filterLoading, setFilterLoading] = useState(false);

  const [keyword, setKeyword] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState('');
  const [jobType, setJobType] = useState('');
  const [workMode, setWorkMode] = useState('');

  const debouncedKeyword = useDebounce(keyword, 350);

  // Load applications for Job Seekers.
  useEffect(() => {
    async function loadApplications() {
      if (!token || !isJobSeeker) {
        return;
      }

      try {
        const res = await fetchMyApplications(token);

        setAppliedIds(
          new Set(
            (res.applications || []).map((application) => application.jobId)
          )
        );
      } catch (err) {
        console.error('Failed to load applications:', err);
      }
    }

    loadApplications();
  }, [token, isJobSeeker]);

  // Load saved jobs.
  useEffect(() => {
    async function loadSavedJobs() {
      if (!token) return;

      try {
        const saved = await fetchSavedJobs(token);

        setSavedIds(new Set((saved.jobs || []).map((job) => job.id)));
      } catch (err) {
        console.error('Failed to load saved jobs:', err);
      }
    }

    loadSavedJobs();
  }, [token]);

  // Load published jobs (AI-ranked 100 -> 0 for Job Seekers, newest first for Recruiters).
  const loadJobs = useCallback(
    async (isInitial = false) => {
      if (!token) return;

      if (isInitial) {
        setLoading(true);
      } else {
        setFilterLoading(true);
      }

      const filters = {
        keyword: debouncedKeyword,
        location,
        category,
        type: jobType,
        workMode
      };

      try {
        let fetchedJobs = [];

        if (isJobSeeker) {
          const res = await fetchRecommendedJobs(token, filters);
          fetchedJobs = res.jobs || [];
          setIsRanked(Boolean(res.ranked));
          setMissingProfile(Boolean(res.missingProfile));
        } else {
          const res = await fetchPublishedJobs(token, filters);
          fetchedJobs = res.jobs || [];
          setIsRanked(false);
          setMissingProfile(false);
        }

        setJobs(fetchedJobs);
        setError('');

        if (fetchedJobs.length > 0) {
          setAllLocations((prev) => {
            const discovered = fetchedJobs
              .map((job) => job.location)
              .filter(Boolean);

            return Array.from(new Set([...prev, ...discovered])).sort();
          });

          setAllCategories((prev) => {
            const discovered = fetchedJobs
              .map((job) => job.department)
              .filter(Boolean);

            return Array.from(new Set([...prev, ...discovered])).sort();
          });
        }
      } catch (err) {
        setError(err.error || err.message || 'Failed to load job listings.');
      } finally {
        if (isInitial) {
          setLoading(false);
        } else {
          setFilterLoading(false);
        }
      }
    },
    [
      token,
      isJobSeeker,
      debouncedKeyword,
      location,
      category,
      jobType,
      workMode
    ]
  );

  useEffect(() => {
    loadJobs(true);
  }, [loadJobs]);

  const displayedJobs = useMemo(
    () => sortJobsForDisplay(jobs, sortMode, isRanked),
    [jobs, sortMode, isRanked]
  );

  function handleResetFilters() {
    setKeyword('');
    setLocation('');
    setCategory('');
    setJobType('');
    setWorkMode('');
  }

  function handleApplied(id) {
    setAppliedIds((prev) => {
      const updated = new Set(prev);
      updated.add(id);
      return updated;
    });
  }

  function handleWithdrawn(id) {
    setAppliedIds((prev) => {
      const updated = new Set(prev);
      updated.delete(id);
      return updated;
    });
  }

  const hasActiveFilters = Boolean(
    keyword.trim() || location || category || jobType || workMode
  );

  return (
    <main className="cc-page cc-jobs-page">
      {/* Page header */}
      <header className="cc-jobs-header">
        <h1 className="cc-page-title">Explore Job Opportunities</h1>

        <p className="cc-muted">
          {isJobSeeker
            ? 'Jobs are automatically scored and ranked from 100% down to 0% based on your resume and profile.'
            : 'Search by keywords and filter by location, category, or employment type to explore active listings.'}
        </p>
      </header>

      {/* Search and filters */}
      <section
        className="cc-jobs-filters cc-section"
        aria-label="Search and filter jobs"
      >
        <JobSearchFilter
          keyword={keyword}
          onKeywordChange={setKeyword}
          location={location}
          onLocationChange={setLocation}
          category={category}
          onCategoryChange={setCategory}
          jobType={jobType}
          onJobTypeChange={setJobType}
          workMode={workMode}
          onWorkModeChange={setWorkMode}
          availableLocations={allLocations}
          availableCategories={allCategories}
          onReset={handleResetFilters}
          totalResults={displayedJobs.length}
          loading={filterLoading}
        />
      </section>

      {/* AI Recommendations & Sort Bar (Job Seekers) */}
      {isJobSeeker && !loading && !error && displayedJobs.length > 0 && (
        <section
          className="cc-rec-bar"
          aria-label="AI job recommendations sorting"
        >
          <div className="cc-rec-bar-info">
            <span className="cc-rec-pill">AI Job Matching</span>
            {isRanked ? (
              <p className="cc-rec-bar-text">
                {sortMode === 'match'
                  ? 'Displaying recommendations ranked from highest to lowest compatibility (100% → 0%).'
                  : 'Displaying jobs by most recently posted. Switch to Best Match to rank 100% → 0%.'}
              </p>
            ) : missingProfile ? (
              <p className="cc-rec-bar-text">
                <Link to="/resume-management">Upload your resume</Link> or add
                skills to your profile to rank jobs from 100% to 0% by AI
                compatibility.
              </p>
            ) : null}
          </div>

          {isRanked && (
            <div
              className="cc-rec-sort-group"
              role="group"
              aria-label="Sort job listings"
            >
              <button
                type="button"
                className={`cc-rec-sort-btn${
                  sortMode === 'match' ? ' is-active' : ''
                }`}
                aria-pressed={sortMode === 'match'}
                onClick={() => setSortMode('match')}
              >
                Best Match (100% → 0%)
              </button>
              <button
                type="button"
                className={`cc-rec-sort-btn${
                  sortMode === 'newest' ? ' is-active' : ''
                }`}
                aria-pressed={sortMode === 'newest'}
                onClick={() => setSortMode('newest')}
              >
                Newest First
              </button>
            </div>
          )}
        </section>
      )}

      {/* Error */}
      {error && (
        <div role="alert" className="cc-alert cc-alert-error">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading ? (
        <div className="cc-jobs-state" role="status">
          <p>
            {isJobSeeker
              ? 'Scoring and ranking job recommendations...'
              : 'Loading job listings...'}
          </p>
        </div>
      ) : displayedJobs.length === 0 ? (
        /* Empty state */
        <section className="cc-jobs-empty">
          <h2>
            {hasActiveFilters
              ? 'No jobs match your search criteria.'
              : 'No open roles right now. Check back soon!'}
          </h2>

          {hasActiveFilters && (
            <>
              <p>
                Try adjusting your keywords, selecting a different location, or
                resetting the filters.
              </p>

              <button
                type="button"
                onClick={handleResetFilters}
                className="cc-button cc-button-primary"
              >
                Reset All Filters
              </button>
            </>
          )}
        </section>
      ) : (
        /* Job cards */
        <section
          className="cc-jc-list"
          aria-label="Available job opportunities"
          aria-busy={filterLoading}
        >
          {displayedJobs.map((job, index) => (
            <JobCard
              key={job.id}
              job={job}
              initialMatch={job.match || null}
              missingProfile={missingProfile}
              rank={isRanked && sortMode === 'match' ? index + 1 : null}
              actions={
                <>
                  <ApplyButton
                    jobId={job.id}
                    initiallyApplied={appliedIds.has(job.id)}
                    onApplied={handleApplied}
                    onWithdrawn={handleWithdrawn}
                  />

                  <BookmarkButton
                    jobId={job.id}
                    initiallySaved={savedIds.has(job.id)}
                  />
                </>
              }
            />
          ))}
        </section>
      )}
    </main>
  );
}
