import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';
import {
  submitApplication,
  cancelApplicationByJob
} from '../services/applicationService';
import { fetchJob } from '../services/jobService';
import { generateCoverLetter } from '../services/aiService';
import apiRequest from '../services/apiRequest';

// Button for job seekers to apply: opens a pop-up with an editable cover letter and AI assistance.
// Once applied, shows a grey "Applied" button with a checkmark alongside a "Remove" button with confirmation.
export default function ApplyButton({
  jobId,
  initiallyApplied = false,
  onApplied,
  onWithdrawn
}) {
  const [applied, setApplied] = useState(initiallyApplied);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [open, setOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [source, setSource] = useState('manual'); // manual | ai-enhanced | ai-generated
  const [aiBusy, setAiBusy] = useState(''); // '' | 'generate' | 'enhance'
  const [notice, setNotice] = useState('');
  const [tone, setTone] = useState('professional');
  const [toastMessage, setToastMessage] = useState('');

  const { user, token } = useAuth();

  useEffect(() => {
    setApplied(initiallyApplied);
  }, [initiallyApplied]);

  useEffect(() => {
    if (!toastMessage) return undefined;
    const timer = setTimeout(() => {
      setToastMessage('');
    }, 4500);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!confirmOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !removing) {
        setConfirmOpen(false);
        setRemoveError('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmOpen, removing]);

  // Only job seekers can apply
  if (!user || user.role !== 'Job Seeker') {
    return null;
  }

  const handleApply = async () => {
    if (applied || busy) return;

    setBusy(true);
    setErrorMessage('');
    try {
      const text = coverLetter.trim();
      const res = await submitApplication(token, jobId, {
        coverLetter: text,
        coverLetterSource: text ? source : 'manual'
      });
      setApplied(true);
      setOpen(false);
      setToastMessage(res?.message || 'Application submitted successfully!');
      if (onApplied) {
        onApplied(jobId);
      }
    } catch (err) {
      setErrorMessage(err.message || 'Failed to apply.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveConfirm = async () => {
    if (removing) return;

    setRemoving(true);
    setRemoveError('');
    try {
      const res = await cancelApplicationByJob(token, jobId);
      setApplied(false);
      setConfirmOpen(false);
      setToastMessage(res?.message || 'Application canceled successfully.');
      if (onWithdrawn) {
        onWithdrawn(jobId);
      }
    } catch (err) {
      setRemoveError(err.message || 'Failed to remove application.');
    } finally {
      setRemoving(false);
    }
  };

  const closeConfirmModal = () => {
    if (removing) return;
    setConfirmOpen(false);
    setRemoveError('');
  };

  // mode: 'generate' writes a new letter; 'enhance' improves the current text
  const handleAi = async (mode) => {
    setAiBusy(mode);
    setErrorMessage('');
    setNotice('');
    try {
      const [{ job }, resumeProfile] = await Promise.all([
        fetchJob(jobId, token),
        apiRequest('/resumes/profile', token)
      ]);
      const res = await generateCoverLetter(
        {
          resumeProfile,
          tone,
          job: {
            title: job.title,
            company: job.companyName,
            description: job.description,
            requirements: job.requirements
          },
          ...(mode === 'enhance' ? { draft: coverLetter } : {})
        },
        token
      );

      if (mode === 'enhance' && res.source === 'template') {
        setNotice(
          'AI is not available right now, so your draft was left unchanged.'
        );
        return;
      }
      setCoverLetter(res.coverLetter);
      setSource(mode === 'enhance' ? 'ai-enhanced' : 'ai-generated');
    } catch (err) {
      setErrorMessage(
        err.error || err.message || 'AI assistance failed. Please try again.'
      );
    } finally {
      setAiBusy('');
    }
  };

  const closeModal = () => {
    if (busy || aiBusy) return;
    setOpen(false);
    setErrorMessage('');
    setNotice('');
  };

  const confirmationToast = toastMessage
    ? createPortal(
        <div
          role="status"
          aria-live="polite"
          className="cc-apply-toast"
          style={{
            position: 'fixed',
            right: '1.25rem',
            bottom: '1.25rem',
            zIndex: 1200,
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            maxWidth: 380,
            padding: '0.85rem 1rem',
            backgroundColor: '#f0fdf4',
            color: '#166534',
            border: '1px solid #86efac',
            borderRadius: 10,
            boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.18)',
            fontSize: '0.9rem',
            fontWeight: 500
          }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={{ flexShrink: 0 }}
          >
            <circle cx="12" cy="12" r="9" />
            <path d="m8 12 3 3 5-6" />
          </svg>
          <span style={{ flex: 1 }}>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage('')}
            aria-label="Dismiss confirmation"
            style={{
              background: 'transparent',
              border: 'none',
              color: '#166534',
              fontSize: '1.1rem',
              lineHeight: 1,
              cursor: 'pointer',
              padding: '0.15rem 0.25rem'
            }}
          >
            ×
          </button>
        </div>,
        document.body
      )
    : null;

  if (applied) {
    return (
      <>
        {confirmationToast}
        <button
          type="button"
          disabled
          className="cc-apply-applied-btn"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            backgroundColor: '#e2e8f0',
            color: '#475569',
            border: '1px solid #cbd5e1',
            borderRadius: '4px',
            padding: '0.35rem 0.65rem',
            fontSize: '0.85rem',
            fontWeight: '500',
            cursor: 'default'
          }}
          title="You have already applied for this position"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
          Applied
        </button>

        <button
          type="button"
          className="cc-apply-remove-btn"
          onClick={() => {
            setRemoveError('');
            setConfirmOpen(true);
          }}
          aria-label="Cancel application"
          title="Remove your application for this position"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#fef2f2',
            color: '#b91c1c',
            border: '1px solid #fecaca',
            borderRadius: '4px',
            padding: '0.35rem 0.65rem',
            fontSize: '0.85rem',
            fontWeight: '500',
            cursor: 'pointer'
          }}
        >
          Remove
        </button>

        {confirmOpen &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={`withdraw-title-${jobId}`}
              onClick={(e) => {
                if (e.target === e.currentTarget) closeConfirmModal();
              }}
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(15, 23, 42, 0.55)',
                zIndex: 1100,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem'
              }}
            >
              <div
                style={{
                  background: '#ffffff',
                  borderRadius: 12,
                  width: '100%',
                  maxWidth: 420,
                  padding: '1.5rem',
                  boxShadow: '0 20px 25px -5px rgba(15, 23, 42, 0.2)'
                }}
              >
                <h3
                  id={`withdraw-title-${jobId}`}
                  style={{
                    margin: '0 0 0.5rem',
                    color: '#0f172a',
                    fontSize: '1.125rem'
                  }}
                >
                  Cancel Application?
                </h3>
                <p
                  style={{
                    margin: '0 0 1.25rem',
                    color: '#475569',
                    fontSize: '0.9rem',
                    lineHeight: 1.5
                  }}
                >
                  Are you sure you want to remove your application for this
                  position? This will withdraw your submission from the
                  employer.
                </p>

                {removeError && (
                  <p
                    role="alert"
                    style={{
                      margin: '0 0 1rem',
                      color: '#dc2626',
                      fontSize: '0.875rem'
                    }}
                  >
                    {removeError}
                  </p>
                )}

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                    gap: '0.5rem'
                  }}
                >
                  <button
                    type="button"
                    onClick={closeConfirmModal}
                    disabled={removing}
                    style={{
                      backgroundColor: '#f1f5f9',
                      color: '#334155',
                      border: '1px solid #cbd5e1',
                      borderRadius: 6,
                      padding: '0.5rem 0.9rem',
                      fontSize: '0.875rem',
                      fontWeight: 600,
                      cursor: removing ? 'not-allowed' : 'pointer'
                    }}
                  >
                    No, Keep
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveConfirm}
                    disabled={removing}
                    style={{
                      backgroundColor: '#dc2626',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 6,
                      padding: '0.5rem 0.9rem',
                      fontSize: '0.875rem',
                      fontWeight: 600,
                      cursor: removing ? 'wait' : 'pointer'
                    }}
                  >
                    {removing ? 'Removing...' : 'Yes, Remove'}
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}
      </>
    );
  }

  return (
    <>
      {confirmationToast}
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Apply with your profile resume and a cover letter"
        style={{
          backgroundColor: '#2563eb',
          color: '#ffffff',
          border: 'none',
          borderRadius: '4px',
          padding: '0.35rem 0.65rem',
          fontSize: '0.85rem',
          fontWeight: '500',
          cursor: 'pointer'
        }}
      >
        Apply
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={`apply-title-${jobId}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.6)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 12,
              width: '100%',
              maxWidth: 640,
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '1.25rem 1.5rem'
            }}
          >
            <h3 id={`apply-title-${jobId}`} style={{ marginTop: 0 }}>
              Apply for this position
            </h3>
            <p style={{ color: '#475569', marginTop: 0 }}>
              Your profile resume is attached automatically. Add a cover letter
              below (optional).
            </p>

            <label
              htmlFor={`cover-letter-${jobId}`}
              style={{ display: 'block', fontWeight: 600 }}
            >
              Cover letter
              {coverLetter.trim() && source !== 'manual' && (
                <small style={{ color: '#64748b', fontWeight: 400 }}>
                  {' '}
                  ({source === 'ai-enhanced' ? 'AI-enhanced' : 'AI-generated'})
                </small>
              )}
            </label>
            <textarea
              id={`cover-letter-${jobId}`}
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              maxLength={6000}
              rows={12}
              placeholder="Write your cover letter here, or let AI generate one from the job description and your resume."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                marginTop: '0.25rem'
              }}
            />

            <div
              style={{
                display: 'flex',
                gap: '0.5rem',
                flexWrap: 'wrap',
                alignItems: 'center',
                margin: '0.5rem 0'
              }}
            >
              <label htmlFor={`tone-${jobId}`}>Tone</label>
              <select
                id={`tone-${jobId}`}
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                disabled={Boolean(aiBusy) || busy}
              >
                <option value="professional">Professional</option>
                <option value="enthusiastic">Enthusiastic</option>
                <option value="concise">Concise</option>
              </select>
              <button
                type="button"
                onClick={() => handleAi('generate')}
                disabled={Boolean(aiBusy) || busy}
              >
                {aiBusy === 'generate' ? 'Generating...' : 'Generate with AI'}
              </button>
              <button
                type="button"
                onClick={() => handleAi('enhance')}
                disabled={Boolean(aiBusy) || busy || !coverLetter.trim()}
                title={
                  coverLetter.trim()
                    ? 'Improve your draft for this job'
                    : 'Write a draft first'
                }
              >
                {aiBusy === 'enhance' ? 'Enhancing...' : 'Enhance with AI'}
              </button>
            </div>

            {notice && <p style={{ color: '#475569' }}>{notice}</p>}
            {errorMessage && (
              <p role="alert" style={{ color: '#dc2626' }}>
                {errorMessage}
              </p>
            )}

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '0.5rem',
                marginTop: '0.75rem'
              }}
            >
              <button
                type="button"
                onClick={closeModal}
                disabled={busy || Boolean(aiBusy)}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={busy || Boolean(aiBusy)}
                style={{
                  backgroundColor: '#2563eb',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 4,
                  padding: '0.4rem 0.9rem',
                  cursor: busy ? 'wait' : 'pointer'
                }}
              >
                {busy ? 'Submitting...' : 'Submit Application'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
