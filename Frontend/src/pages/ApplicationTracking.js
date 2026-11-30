
import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ApplicationTracker from '../components/ApplicationTracker';

export default function ApplicationTracking() {
  const { user } = useAuth();

  if (!user || user.role !== 'Job Seeker') {
    return null;
  }

  return (
    <div className="cc-page">
      <div className="cc-container">

        {/* Page navigation */}

        <div style={{ marginBottom: '24px' }}>
          <Link
            to="/dashboard"
            className="cc-button cc-button-secondary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              textDecoration: 'none'
            }}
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
              <path d="m12 19-7-7 7-7" />
              <path d="M5 12h14" />
            </svg>

            Back to Dashboard
          </Link>
        </div>

        {/* Application Tracker */}

        <section
          className="cc-card"
          aria-label="Application Status Tracking"
          style={{
            width: '100%',
            maxWidth: '100%',
            minWidth: 0,
            boxSizing: 'border-box'
          }}
        >
          <ApplicationTracker />
        </section>

      </div>
    </div>
  );
}
