import React, { useEffect, useState } from 'react';
import { fetchApplicantDetails, fetchApplicationNotes, addApplicationNote } from '../services/applicationService';

const SOURCE_LABELS = { manual: 'written by applicant', 'ai-enhanced': 'AI-enhanced', 'ai-generated': 'AI-generated' };

/** Cover letter, applicant details and private team notes for one applicant. */
export default function ApplicantReviewPanel({ token, applicant }) {
  const [details, setDetails] = useState(null);
  const [detailsError, setDetailsError] = useState('');
  const [notes, setNotes] = useState([]);
  const [notesError, setNotesError] = useState('');
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchApplicantDetails(token, applicant.id)
      .then((data) => !cancelled && setDetails(data))
      .catch((err) => !cancelled && setDetailsError(err.message));
    fetchApplicationNotes(token, applicant.id)
      .then((list) => !cancelled && setNotes(list))
      .catch((err) => !cancelled && setNotesError(err.message));
    return () => {
      cancelled = true;
    };
  }, [token, applicant.id]);

  const submitNote = async (e) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setSaving(true);
    setNotesError('');
    try {
      const note = await addApplicationNote(token, applicant.id, draft);
      setNotes((prev) => [...prev, note]);
      setDraft('');
    } catch (err) {
      setNotesError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
      <div style={{ flex: '2 1 400px' }}>
        <h5 style={{ margin: '0 0 0.5rem 0' }}>
          Cover Letter{applicant.coverLetterSource && <small style={{ color: '#64748b' }}> ({SOURCE_LABELS[applicant.coverLetterSource] || applicant.coverLetterSource})</small>}
        </h5>
        {applicant.coverLetter ? (
          <div style={{ whiteSpace: 'pre-wrap', maxHeight: '400px', overflowY: 'auto', border: '1px solid #cbd5e1', padding: '0.75rem', background: '#fff', marginBottom: '1rem' }}>
            {applicant.coverLetter}
          </div>
        ) : (
          <p style={{ color: '#64748b' }}>No cover letter was submitted with this application.</p>
        )}

        <h5 style={{ margin: '0 0 0.5rem 0' }}>Applicant Information</h5>
        {detailsError ? (
          <p style={{ color: '#dc2626' }}>{detailsError}</p>
        ) : !details ? (
          <p>Loading applicant information...</p>
        ) : (
          <div>
            <p style={{ margin: '0 0 0.25rem 0' }}><strong>{details.applicant.name || 'Applicant'}</strong>{details.applicant.headline && ` · ${details.applicant.headline}`}</p>
            <p style={{ margin: '0 0 0.75rem 0', color: '#64748b' }}>
              {details.applicant.email}{details.applicant.phone && ` · ${details.applicant.phone}`}
            </p>
            {details.resumeText ? (
              <div style={{ whiteSpace: 'pre-wrap', maxHeight: '500px', overflowY: 'auto', border: '1px solid #cbd5e1', padding: '0.75rem', background: '#fff' }}>
                {details.resumeText}
              </div>
            ) : (
              <p style={{ color: '#64748b' }}>This applicant has no resume details on their profile.</p>
            )}
          </div>
        )}
      </div>

      <div style={{ flex: '1 1 250px' }}>
        <h5 style={{ margin: '0 0 0.5rem 0' }}>Internal Notes <small style={{ color: '#64748b' }}>(only your company team can see these)</small></h5>
        {notes.length === 0 ? (
          <p style={{ color: '#64748b' }}>No notes yet.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, maxHeight: '420px', overflowY: 'auto' }}>
            {notes.map((n) => (
              <li key={n.id} style={{ borderBottom: '1px solid #e2e8f0', padding: '0.4rem 0' }}>
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  {n.authorName} · {new Date(n.created_at).toLocaleString()}
                </div>
                <div style={{ whiteSpace: 'pre-wrap' }}>{n.text}</div>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={submitNote}>
          <label htmlFor={`note-${applicant.id}`} style={{ display: 'block' }}>Add a note</label>
          <textarea
            id={`note-${applicant.id}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={2000}
            rows={3}
            style={{ width: '100%' }}
          />
          <button type="submit" disabled={saving || !draft.trim()}>{saving ? 'Saving...' : 'Save Note'}</button>
        </form>
        {notesError && <p style={{ color: '#dc2626' }}>{notesError}</p>}
      </div>
    </div>
  );
}
