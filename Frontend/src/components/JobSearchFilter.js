import React from 'react';
import './JobSearchFilter.css';

const JOB_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship'];
const WORK_MODES = ['On-site', 'Remote', 'Hybrid'];

function FilterIcon({ name, size = 16 }) {
  const icons = {
    search: (
      <>
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.35-4.35" />
      </>
    ),
    location: (
      <>
        <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    briefcase: (
      <>
        <rect x="3" y="7" width="18" height="14" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        <path d="M3 13h18" />
      </>
    ),
    building: (
      <>
        <path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
        <path d="M16 11h2a2 2 0 0 1 2 2v8" />
        <path d="M2 21h20" />
        <path d="M8 7h2M8 11h2M8 15h2M12 7h1M12 11h1M12 15h1" />
      </>
    ),
    tag: (
      <>
        <path d="M12 2H2v10l9.29 9.29a1 1 0 0 0 1.41 0l6.59-6.59a1 1 0 0 0 0-1.41L12 2Z" />
        <circle cx="7" cy="7" r="1.5" />
      </>
    ),
    chevronDown: <path d="m6 9 6 6 6-6" />,
    close: (
      <>
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
      </>
    ),
    reset: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5" />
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
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  );
}

/**
 * JobSearchFilter Component
 * Provides a debounced keyword search bar and multi-criteria dropdown filters
 * (Location, Employment Type, Work Mode) with quick reset actions.
 */
export default function JobSearchFilter({
  keyword,
  onKeywordChange,
  location,
  onLocationChange,
  category = '',
  onCategoryChange = () => {},
  jobType,
  onJobTypeChange,
  workMode,
  onWorkModeChange,
  availableLocations = [],
  availableCategories = [],
  onReset,
  totalResults = 0,
  loading = false
}) {
  const trimmedKeyword = keyword.trim();
  const hasActiveFilters = Boolean(
    trimmedKeyword || location || category || jobType || workMode
  );

  return (
    <div className="cc-jsf-card">
      {/* Search Bar Row */}
      <div className="cc-jsf-search-group">
        <label htmlFor="job-search-input" className="cc-jsf-label">
          Search Jobs
        </label>

        <div className="cc-jsf-search-box">
          <span className="cc-jsf-search-icon" aria-hidden="true">
            <FilterIcon name="search" size={19} />
          </span>

          <input
            id="job-search-input"
            type="text"
            className="cc-jsf-search-input"
            value={keyword}
            onChange={(e) => onKeywordChange(e.target.value)}
            placeholder="Search by job title, company name, or description keywords..."
          />

          {keyword && (
            <button
              type="button"
              onClick={() => onKeywordChange('')}
              aria-label="Clear search keyword"
              className="cc-jsf-search-clear"
            >
              <FilterIcon name="close" size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Multi-Criteria Dropdown Filters Row */}
      <div className="cc-jsf-filters">
        {/* Location Dropdown */}
        <div className="cc-jsf-field">
          <label htmlFor="location-filter-select" className="cc-jsf-label">
            <FilterIcon name="location" size={15} />
            Location
          </label>
          <div className="cc-jsf-select-wrap">
            <select
              id="location-filter-select"
              value={location}
              onChange={(e) => onLocationChange(e.target.value)}
              className={`cc-jsf-select${location ? ' is-active' : ''}`}
            >
              <option value="">All Locations</option>
              {availableLocations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
            <span className="cc-jsf-select-chevron" aria-hidden="true">
              <FilterIcon name="chevronDown" size={16} />
            </span>
          </div>
        </div>

        {/* Category / Department Dropdown */}
        <div className="cc-jsf-field">
          <label htmlFor="category-filter-select" className="cc-jsf-label">
            <FilterIcon name="tag" size={15} />
            Category
          </label>
          <div className="cc-jsf-select-wrap">
            <select
              id="category-filter-select"
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              className={`cc-jsf-select${category ? ' is-active' : ''}`}
            >
              <option value="">All Categories</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <span className="cc-jsf-select-chevron" aria-hidden="true">
              <FilterIcon name="chevronDown" size={16} />
            </span>
          </div>
        </div>

        {/* Employment Type Dropdown */}
        <div className="cc-jsf-field">
          <label htmlFor="job-type-filter-select" className="cc-jsf-label">
            <FilterIcon name="briefcase" size={15} />
            Employment Type
          </label>
          <div className="cc-jsf-select-wrap">
            <select
              id="job-type-filter-select"
              value={jobType}
              onChange={(e) => onJobTypeChange(e.target.value)}
              className={`cc-jsf-select${jobType ? ' is-active' : ''}`}
            >
              <option value="">All Employment Types</option>
              {JOB_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <span className="cc-jsf-select-chevron" aria-hidden="true">
              <FilterIcon name="chevronDown" size={16} />
            </span>
          </div>
        </div>

        {/* Work Mode Dropdown */}
        <div className="cc-jsf-field">
          <label htmlFor="work-mode-filter-select" className="cc-jsf-label">
            <FilterIcon name="building" size={15} />
            Work Mode
          </label>
          <div className="cc-jsf-select-wrap">
            <select
              id="work-mode-filter-select"
              value={workMode}
              onChange={(e) => onWorkModeChange(e.target.value)}
              className={`cc-jsf-select${workMode ? ' is-active' : ''}`}
            >
              <option value="">All Work Modes</option>
              {WORK_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
            <span className="cc-jsf-select-chevron" aria-hidden="true">
              <FilterIcon name="chevronDown" size={16} />
            </span>
          </div>
        </div>

        {/* Clear Filters Button */}
        <div className="cc-jsf-clear-action">
          <button
            type="button"
            id="clear-filters-btn"
            onClick={onReset}
            disabled={!hasActiveFilters}
            className="cc-jsf-clear-btn"
          >
            <FilterIcon name="reset" size={15} />
            Clear Filters
          </button>
        </div>
      </div>

      {/* Results Summary Bar & Active Filters */}
      <div className="cc-jsf-footer">
        <div className="cc-jsf-results" role="status" aria-live="polite">
          {loading ? (
            <>
              <span className="cc-jsf-loading-dot" aria-hidden="true" />
              <span>Filtering jobs...</span>
            </>
          ) : (
            <span>
              Showing <strong>{totalResults}</strong>{' '}
              {totalResults === 1 ? 'job opportunity' : 'job opportunities'}
            </span>
          )}
        </div>

        {/* Active Filter Pills */}
        {hasActiveFilters && (
          <div className="cc-jsf-pills" aria-label="Active filters">
            {trimmedKeyword && (
              <span className="cc-jsf-pill">
                <span>Keyword: &ldquo;{trimmedKeyword}&rdquo;</span>
                <button
                  type="button"
                  onClick={() => onKeywordChange('')}
                  aria-label="Remove keyword filter"
                  className="cc-jsf-pill-remove"
                >
                  <FilterIcon name="close" size={12} />
                </button>
              </span>
            )}
            {location && (
              <span className="cc-jsf-pill">
                <span>Location: {location}</span>
                <button
                  type="button"
                  onClick={() => onLocationChange('')}
                  aria-label="Remove location filter"
                  className="cc-jsf-pill-remove"
                >
                  <FilterIcon name="close" size={12} />
                </button>
              </span>
            )}
            {category && (
              <span className="cc-jsf-pill">
                <span>Category: {category}</span>
                <button
                  type="button"
                  onClick={() => onCategoryChange('')}
                  aria-label="Remove category filter"
                  className="cc-jsf-pill-remove"
                >
                  <FilterIcon name="close" size={12} />
                </button>
              </span>
            )}
            {jobType && (
              <span className="cc-jsf-pill">
                <span>Type: {jobType}</span>
                <button
                  type="button"
                  onClick={() => onJobTypeChange('')}
                  aria-label="Remove employment type filter"
                  className="cc-jsf-pill-remove"
                >
                  <FilterIcon name="close" size={12} />
                </button>
              </span>
            )}
            {workMode && (
              <span className="cc-jsf-pill">
                <span>Mode: {workMode}</span>
                <button
                  type="button"
                  onClick={() => onWorkModeChange('')}
                  aria-label="Remove work mode filter"
                  className="cc-jsf-pill-remove"
                >
                  <FilterIcon name="close" size={12} />
                </button>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
