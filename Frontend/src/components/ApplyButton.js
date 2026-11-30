import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { submitApplication } from '../services/applicationService';
import { fetchJob } from '../services/jobService';
import { generateCoverLetter } from '../services/aiService';
import apiRequest from '../services/apiRequest';

// Button for job seekers to apply: opens a pop-up with an editable cover letter and AI assistance
export default function ApplyButton({ jobId, initiallyApplied = false, onApplied }) {
  const [applied, setApplied] = useState(initiallyApplied);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [open, setOpen] = useState(false);
  const [coverLetter, setCoverLetter] = useState('');
  const [source, setSource] = useState('manual'); // manual | ai-enhanced | ai-generated
  const [aiBusy, setAiBusy] = useState('');       // '' | 'generate' | 'enhance'
  const [notice, setNotice] = useState('');
  const [tone, setTone] = useState('professional');

  const { user, token } = useAuth();

  useEffect(() => {
    setApplied(initiallyApplied);
  }, [initiallyApplied]);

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
      await submitApplication(token, jobId, { coverLetter: text, coverLetterSource: text ? source : 'manual' });
      setApplied(true);
      setOpen(false);
      if (onApplied) {
        onApplied(jobId);
      }
    } catch (err) {
      setErrorMessage(err.message || 'Failed to apply.');
    } finally {
      setBusy(false);
    }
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
      const res = await generateCoverLetter({
        resumeProfile,
        tone,
        job: { title: job.title, company: job.companyName, description: job.description, requirements: job.requirements },
        ...(mode === 'enhance' ? { draft: coverLetter } : {})
      }, token);

      if (mode === 'enhance' && res.source === 'template') {
        setNotice('AI is not available right now, so your draft was left unchanged.');
        return;
      }
      setCoverLetter(res.coverLetter);
      setSource(mode === 'enhance' ? 'ai-enhanced' : 'ai-generated');
    } catch (err) {
      setErrorMessage(err.error || err.message || 'AI assistance failed. Please try again.');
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

  if (applied) {
    return (
      <button
        type="button"
        disabled
        style={{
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
        Applied ✓
      </button>
    );
  }

  return (
    <>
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
        onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}
        style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
      >
        <div style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', padding: '1.25rem 1.5rem' }}>
          <h3 id={`apply-title-${jobId}`} style={{ marginTop: 0 }}>Apply for this position</h3>
          <p style={{ color: '#475569', marginTop: 0 }}>Your profile resume is attached automatically. Add a cover letter below (optional).</p>

          <label htmlFor={`cover-letter-${jobId}`} style={{ display: 'block', fontWeight: 600 }}>
            Cover letter{coverLetter.trim() && source !== 'manual' && (
              <small style={{ color: '#64748b', fontWeight: 400 }}> ({source === 'ai-enhanced' ? 'AI-enhanced' : 'AI-generated'})</small>
            )}
          </label>
          <textarea
            id={`cover-letter-${jobId}`}
            value={coverLetter}
            onChange={(e) => setCoverLetter(e.target.value)}
            maxLength={6000}
            rows={12}
            placeholder="Write your cover letter here, or let AI generate one from the job description and your resume."
            style={{ width: '100%', boxSizing: 'border-box', marginTop: '0.25rem' }}
          />

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', margin: '0.5rem 0' }}>
            <label htmlFor={`tone-${jobId}`}>Tone</label>
            <select id={`tone-${jobId}`} value={tone} onChange={(e) => setTone(e.target.value)} disabled={Boolean(aiBusy) || busy}>
              <option value="professional">Professional</option>
              <option value="enthusiastic">Enthusiastic</option>
              <option value="concise">Concise</option>
            </select>
            <button type="button" onClick={() => handleAi('generate')} disabled={Boolean(aiBusy) || busy}>
              {aiBusy === 'generate' ? 'Generating...' : 'Generate with AI'}
            </button>
            <button type="button" onClick={() => handleAi('enhance')} disabled={Boolean(aiBusy) || busy || !coverLetter.trim()}
              title={coverLetter.trim() ? 'Improve your draft for this job' : 'Write a draft first'}>
              {aiBusy === 'enhance' ? 'Enhancing...' : 'Enhance with AI'}
            </button>
          </div>

          {notice && <p style={{ color: '#475569' }}>{notice}</p>}
          {errorMessage && <p role="alert" style={{ color: '#dc2626' }}>{errorMessage}</p>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.75rem' }}>
            <button type="button" onClick={closeModal} disabled={busy || Boolean(aiBusy)}>Cancel</button>
            <button type="button" onClick={handleApply} disabled={busy || Boolean(aiBusy)}
              style={{ backgroundColor: '#2563eb', color: '#fff', border: 'none', borderRadius: 4, padding: '0.4rem 0.9rem', cursor: busy ? 'wait' : 'pointer' }}>
              {busy ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
