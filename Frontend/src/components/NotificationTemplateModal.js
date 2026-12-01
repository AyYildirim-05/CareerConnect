import React, { useState, useEffect } from 'react';

const fillPreview = (text, vars) =>
  String(text || '').replace(
    /{{\s*(\w+)\s*}}/g,
    (_, k) => vars[k] ?? `{{${k}}}`
  );

/**
 * Recruiter confirmation modal with an editable notification template.
 * mode="reject": one applicant being rejected.
 * mode="close":  closing a posting, bulk-notifying active candidates.
 */
export default function NotificationTemplateModal({
  isOpen,
  mode,
  jobTitle,
  companyName,
  candidateName,
  recipientCount = 1,
  template,
  busy = false,
  onConfirm,
  onSkip,
  onCancel
}) {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [markRejected, setMarkRejected] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setSubject(template?.subject || '');
      setMessage(template?.message || '');
      setSendEmail(true);
      setMarkRejected(true);
    }
  }, [isOpen, template]);

  if (!isOpen) return null;

  const isClose = mode === 'close';
  const noRecipients = isClose && recipientCount === 0;
  const preview = fillPreview(message, {
    candidateName: candidateName || 'Alex',
    jobTitle: jobTitle || 'the position',
    companyName: companyName || 'your company'
  });

  const confirm = () =>
    onConfirm({ subject, message, sendEmail, markRejected });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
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
        <h3 id="notif-modal-title" style={{ marginTop: 0 }}>
          {isClose
            ? `Close "${jobTitle}"`
            : `Reject ${candidateName || 'applicant'}`}
        </h3>

        {isClose ? (
          <p style={{ color: '#475569' }}>
            {recipientCount === 0
              ? 'No active candidates (Applied / Under Review / Interview) to notify.'
              : `${recipientCount} active candidate${recipientCount === 1 ? '' : 's'} (Applied / Under Review / Interview) can be told the position has been filled.`}
          </p>
        ) : (
          <p style={{ color: '#475569' }}>
            The applicant gets an in-app notification either way. Send the
            message below to also email them.
          </p>
        )}

        {!noRecipients && (
          <>
            <label htmlFor="notif-subject">
              <strong>Subject</strong>
            </label>
            <input
              id="notif-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={200}
              style={{
                display: 'block',
                width: '100%',
                padding: 8,
                margin: '4px 0 12px',
                boxSizing: 'border-box'
              }}
            />

            <label htmlFor="notif-message">
              <strong>Message</strong>
            </label>
            <textarea
              id="notif-message"
              rows={9}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={2000}
              style={{
                display: 'block',
                width: '100%',
                padding: 8,
                margin: '4px 0',
                boxSizing: 'border-box',
                fontFamily: 'inherit'
              }}
            />
            <small style={{ color: '#64748b' }}>
              Placeholders: {'{{candidateName}}'}, {'{{jobTitle}}'},{' '}
              {'{{companyName}}'} (filled in per candidate)
            </small>

            <details style={{ margin: '12px 0' }}>
              <summary style={{ cursor: 'pointer' }}>Preview</summary>
              <p
                style={{
                  whiteSpace: 'pre-wrap',
                  background: '#f8fafc',
                  padding: 10,
                  borderRadius: 6
                }}
              >
                {preview}
              </p>
            </details>

            <label style={{ display: 'block', marginBottom: 6 }}>
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
              />{' '}
              Also log email notification (simulated in demo mode)
            </label>
            {isClose && (
              <label style={{ display: 'block', marginBottom: 6 }}>
                <input
                  type="checkbox"
                  checked={markRejected}
                  onChange={(e) => setMarkRejected(e.target.checked)}
                />{' '}
                Mark these candidates as Rejected
              </label>
            )}
          </>
        )}

        <div
          style={{
            display: 'flex',
            gap: 8,
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
            marginTop: 16
          }}
        >
          <button type="button" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" onClick={onSkip} disabled={busy}>
            {isClose ? 'Close without notifying' : 'Reject without email'}
          </button>
          {!noRecipients && (
            <button
              type="button"
              onClick={confirm}
              disabled={busy || !message.trim()}
              style={{
                background: '#2563eb',
                color: '#fff',
                border: 'none',
                borderRadius: 6,
                padding: '6px 14px',
                cursor: busy ? 'wait' : 'pointer'
              }}
            >
              {busy
                ? 'Sending...'
                : isClose
                  ? 'Close & notify'
                  : 'Reject & send'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
