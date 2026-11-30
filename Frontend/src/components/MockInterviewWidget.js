
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import MockInterviewModal from './MockInterviewModal';

/**
 * MockInterviewWidget - Task 11.3
 *
 * Launches the automated mock interview.
 * Available to Job Seekers.
 */
export default function MockInterviewWidget({ job }) {
  const { user, token } = useAuth();

  const [isModalOpen, setIsModalOpen] =
    useState(false);

  const isJobSeeker =
    !user || user.role === 'Job Seeker';

  if (
    !isJobSeeker ||
    !job ||
    !job.id
  ) {
    return null;
  }

  return (
    <div className="cc-jc-interview">

      <button
        type="button"
        className="cc-jc-interview-button"
        onClick={() => setIsModalOpen(true)}
        aria-haspopup="dialog"
      >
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
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z" />

          <path d="M8 11h8M8 15h5" />
        </svg>

        <span>
          Start Mock Interview
        </span>

      </button>

      <MockInterviewModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        job={job}
        token={token}
      />

    </div>
  );
}
