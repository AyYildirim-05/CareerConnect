
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchCompanies } from '../services/companyService';

/**
 * Responsive company directory.
 * Visible to all logged-in users.
 */
export default function Companies() {
  const [companies, setCompanies] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const { token } = useAuth();

  useEffect(() => {
    let cancelled = false;

    async function loadCompanies() {
      setLoading(true);
      setError('');

      try {
        const res = await fetchCompanies(token);

        if (!cancelled) {
          setCompanies(res.companies || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.error ||
            err.message ||
            'Failed to load companies.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadCompanies();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const searchTerm = search.trim().toLowerCase();

  const filteredCompanies = companies
    .filter(company =>
      [
        company.name,
        company.industry,
        company.location
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(searchTerm)
    )
    .sort((a, b) =>
      (a.name || '').localeCompare(b.name || '')
    );

  const getInitials = (name) =>
    (name || 'Company')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(word => word.charAt(0).toUpperCase())
      .join('');

  return (
    <main className="cc-companies-page">
      <div className="cc-companies-container">

        {/* Page header */}
        <header className="cc-companies-header">
          <div>
            <h1>Explore Companies</h1>

            <p>
              Discover companies and explore career
              opportunities.
            </p>
          </div>

          {!loading && !error && (
            <span className="cc-companies-total">
              {companies.length}{' '}
              {companies.length === 1
                ? 'Company'
                : 'Companies'}
            </span>
          )}
        </header>

        {/* Search */}
        {!loading && !error && (
          <div className="cc-companies-toolbar">
            <div className="cc-companies-search">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
              </svg>

              <input
                type="search"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by company, industry or location..."
                aria-label="Search companies"
              />
            </div>

            <span
              className="cc-companies-results"
              role="status"
            >
              Showing {filteredCompanies.length} of{' '}
              {companies.length} companies
            </span>
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <div
            className="cc-companies-state"
            role="status"
          >
            Loading companies...
          </div>
        )}

        {/* Error state */}
        {!loading && error && (
          <div
            className="cc-companies-error"
            role="alert"
          >
            {error}
          </div>
        )}

        {/* Empty state */}
        {!loading &&
          !error &&
          filteredCompanies.length === 0 && (
            <div className="cc-companies-state">
              <h3>
                {searchTerm
                  ? 'No matching companies'
                  : 'No companies yet'}
              </h3>

              <p>
                {searchTerm
                  ? 'Try a different search term.'
                  : 'Companies will appear here once available.'}
              </p>

              {searchTerm && (
                <button
                  type="button"
                  className="cc-button cc-button-secondary"
                  onClick={() => setSearch('')}
                >
                  Clear Search
                </button>
              )}
            </div>
          )}

        {/* Company directory */}
        {!loading && !error && (
          <div className="cc-companies-grid">
            {filteredCompanies.map(company => (
              <article
                key={company.id}
                className="cc-directory-card"
              >
                <div className="cc-directory-card-header">

                  {/* Company logo */}
                  {company.logo ? (
                    <img
                      src={company.logo}
                      alt=""
                      className="cc-directory-logo"
                    />
                  ) : (
                    <div
                      className="cc-directory-logo-placeholder"
                      aria-hidden="true"
                    >
                      {getInitials(company.name)}
                    </div>
                  )}

                  <div className="cc-directory-identity">
                    <h2>
                      <Link
                        to={`/companies/${company.id}`}
                      >
                        {company.name}
                      </Link>
                    </h2>

                    <span className="cc-directory-industry">
                      {company.industry ||
                        'Industry not specified'}
                    </span>
                  </div>
                </div>

                {/* Company location */}
                <div className="cc-directory-details">
                  <div className="cc-directory-detail">
                    <svg
                      width="17"
                      height="17"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
                      <circle cx="12" cy="10" r="2.5" />
                    </svg>

                    <span>
                      {company.location ||
                        'Location not specified'}
                    </span>
                  </div>

                  {company.size && (
                    <div className="cc-directory-detail">
                      <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                        <circle cx="9" cy="7" r="4" />
                        <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                      </svg>

                      <span>
                        {company.size} employees
                      </span>
                    </div>
                  )}
                </div>

                {/* View company */}
                <div className="cc-directory-footer">
                  <Link
                    to={`/companies/${company.id}`}
                    className="cc-directory-view"
                    aria-label={`View ${company.name}`}
                  >
                    View Company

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
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}

      </div>
    </main>
  );
}
