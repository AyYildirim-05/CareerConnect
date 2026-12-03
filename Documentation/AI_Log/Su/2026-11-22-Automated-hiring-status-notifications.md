---
title: "Automated hiring status notifications"
created: 2026-11-22T01:37:47.399Z
updated: 2026-11-27T04:18:40.899Z
source: claude
messages: 22
tags: [ai-chat, claude]
---

# Automated hiring status notifications

## User _(2026-11-22 01:37 UTC)_

User Story (Ai generated feature)
As a recruiter,
I want to send automated email and in-app status notifications when closing a position or declining candidates,
So that applicants are promptly informed of hiring decisions without manual individual emailing.
Acceptance Criteria

* Transitioning an application to `Rejected` opens an optional notification template that can be sent in one click.
Closing a job posting gives an option to bulk-notify all active candidates that the position has been filled.
Job seekers receive an in-app notification badge instantly upon status change.

Child Tasks

* 
* Automated Notification Workflow
   * Task 20.1: Build transactional notification handler triggered on status change (`PATCH /api/applications/:id/status`).
   * Task 20.2: Implement bulk status update backend endpoint for closed job postings.
   * Task 20.3: Build recruiter confirmation modal with customizable notification templates.

## Assistant _(2026-11-22 01:39 UTC)_

I've mapped the three tasks to your existing structure. Nothing is run or tested yet. There's no mail transport in the codebase, so email goes through a small `emailService` that uses nodemailer when SMTP env vars are set and otherwise logs a dry run, like your Gemini fallbacks.

**Design decisions**
- **In-app notifications:** every status change creates one, and the `Navbar` badge already polls `/notifications`. The optional template only controls the custom message and the email.
- **Closing a job:** this adds a `closed` status, which hides the job from listings and keeps it visible via `getArchivedJobDetails`. Active candidates (`Applied` / `Interview`) can be bulk-notified, and optionally bulk-moved to `Rejected`.
- **Duplicates:** notifications only fire when the status actually changes.

---

## Backend

### `services/emailService.js` (new)
```js
let transporter = null; // null = not initialised, false = unavailable

function getTransporter() {
  if (transporter !== null) return transporter;
  if (!process.env.SMTP_HOST) return (transporter = false);
  try {
    const nodemailer = require('nodemailer');
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined
    });
  } catch (err) {
    console.warn('nodemailer unavailable, emails will be logged only:', err.message);
    transporter = false;
  }
  return transporter;
}

/** Never throws: email problems must not block a hiring decision. */
async function sendEmail({ to, subject, text }) {
  if (!to) return { sent: false, reason: 'no-recipient' };
  const t = getTransporter();
  if (!t) {
    console.log(`[email:dry-run] to=${to} subject="${subject}"`);
    return { sent: false, dryRun: true };
  }
  try {
    await t.sendMail({
      from: process.env.EMAIL_FROM || 'CareerConnect <no-reply@careerconnect.local>',
      to, subject, text
    });
    return { sent: true };
  } catch (err) {
    console.error('Email send failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

module.exports = { sendEmail };
```

### `services/applicationNotificationService.js` (new, Task 20.1 / 20.2)
```js
const NotificationModel = require('../models/notificationModel');
const { sendEmail } = require('./emailService');

const TEMPLATES = {
  rejected: {
    subject: 'Update on your application for {{jobTitle}}',
    message:
      'Hi {{candidateName}},\n\nThank you for your interest in the {{jobTitle}} role at {{companyName}} ' +
      'and for the time you invested in applying. After careful consideration, we have decided not to move ' +
      'forward with your application at this time.\n\nWe encourage you to apply for future openings.\n\n' +
      'Best regards,\n{{companyName}} Recruiting Team'
  },
  positionFilled: {
    subject: 'The {{jobTitle}} position has been filled',
    message:
      'Hi {{candidateName}},\n\nThank you for applying for the {{jobTitle}} role at {{companyName}}. ' +
      'We wanted to let you know that this position has now been filled and we are no longer accepting ' +
      'applications for it.\n\nWe appreciate your interest and hope you will consider our future openings.\n\n' +
      'Best regards,\n{{companyName}} Recruiting Team'
  }
};

const MAX_SUBJECT = 200;
const MAX_MESSAGE = 2000;

function render(template, vars) {
  return String(template || '').replace(/{{\s*(\w+)\s*}}/g, (_, key) => (vars[key] != null ? vars[key] : ''));
}

function varsFor(app) {
  return {
    candidateName: app.applicantName || 'there',
    jobTitle: app.jobTitle || 'the position',
    companyName: app.companyName || 'the company'
  };
}

/** Returns an error string, or null when the custom notification payload is valid. */
function validateCustom({ subject, message } = {}) {
  if (subject && String(subject).length > MAX_SUBJECT) return `Subject must be ${MAX_SUBJECT} characters or fewer.`;
  if (message && String(message).length > MAX_MESSAGE) return `Message must be ${MAX_MESSAGE} characters or fewer.`;
  return null;
}

class ApplicationNotificationService {
  static TEMPLATES = TEMPLATES;
  static render = render;
  static validateCustom = validateCustom;

  /**
   * Notify one applicant. Always creates the in-app notification (drives the navbar badge).
   * Sends an email only when `send` is true and `sendEmail` isn't false.
   */
  static async notifyApplicant(app, { status, templateKey = 'rejected', send = false, subject, message, sendEmail: wantEmail = true }) {
    const vars = varsFor(app);
    const tpl = TEMPLATES[templateKey] || TEMPLATES.rejected;
    const finalSubject = render(subject || tpl.subject, vars);
    const finalMessage = render(message || tpl.message, vars);

    const inAppMessage = send
      ? finalMessage
      : `Your application for "${vars.jobTitle}" at ${vars.companyName} is now: ${status}.`;

    const result = { inApp: false, email: { sent: false } };

    try {
      await NotificationModel.create({
        userId: app.userId,
        jobId: app.jobId,
        jobTitle: vars.jobTitle,
        message: inAppMessage,
        type: 'application_status',
        applicationId: app.id
      });
      result.inApp = true;
    } catch (err) {
      console.error('In-app notification failed:', err);
    }

    if (send && wantEmail) {
      result.email = await sendEmail({ to: app.applicantEmail, subject: finalSubject, text: finalMessage });
    }
    return result;
  }

  /** Bulk variant for closed postings (always a custom/templated message). */
  static async notifyBulk(apps, options) {
    const results = await Promise.all(
      apps.map((app) => this.notifyApplicant(app, { ...options, send: true }))
    );
    return {
      total: apps.length,
      inApp: results.filter((r) => r.inApp).length,
      emailed: results.filter((r) => r.email.sent).length
    };
  }
}

module.exports = ApplicationNotificationService;
```

### `models/notificationModel.js` (edit `create`)
Existing callers (the deadline reminders) keep working because the new fields are optional.
```js
static async create({ userId, jobId, jobTitle, message, expiresAt = null, type = 'deadline', applicationId = null }) {
  const firestore = db.getFirestore();
  if (!firestore) throw new Error('Firestore database is not initialized');

  const docRef = firestore.collection(this.COLLECTION).doc();
  const now = new Date().toISOString();

  const notification = {
    id: docRef.id,
    userId: String(userId),
    jobId: String(jobId),
    jobTitle,
    message,
    type,
    applicationId: applicationId ? String(applicationId) : null,
    expiresAt,
    read: false,
    created_at: now
  };

  await docRef.set(notification);
  return notification;
}
```

### `models/applicationModel.js` (add method)
```js
// Bulk status update (Task 20.2). Firestore batches are limited to 500 writes.
static async bulkUpdateStatus(ids, status) {
  if (!this.VALID_STATUSES.includes(status)) {
    const error = new Error(`Invalid status "${status}".`);
    error.code = 'INVALID_STATUS';
    throw error;
  }
  const firestore = db.getFirestore();
  if (!firestore) throw new Error('Firestore database is not initialized');

  const now = new Date().toISOString();
  for (let i = 0; i < ids.length; i += 400) {
    const batch = firestore.batch();
    ids.slice(i, i + 400).forEach((id) => {
      batch.update(firestore.collection(this.COLLECTION).doc(String(id)), { status, updated_at: now });
    });
    await batch.commit();
  }
}
```

### `models/jobPostingModel.js` (add status and method)
```js
static STATUS_CLOSED = 'closed';

/** Close a posting: it leaves the public listings but stays viewable by past applicants */
static async close(id) {
  return this.update(id, {
    status: this.STATUS_CLOSED,
    closedAt: new Date().toISOString()
  });
}
```

### `controllers/applicationController.js`
Add the imports at the top:
```js
const ApplicationNotificationService = require('../services/applicationNotificationService');
```

Replace `updateStatus` (Task 20.1):
```js
// PATCH /api/applications/:id/status
// Body: { status, notification?: { send, subject, message, sendEmail } }
static async updateStatus(req, res) {
  try {
    const { id } = req.params;
    const { status, notification } = req.body;

    if (!status) return res.status(400).json({ error: 'Status is required.' });
    if (!ApplicationModel.VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        error: `Invalid status "${status}". Allowed values: ${ApplicationModel.VALID_STATUSES.join(', ')}`
      });
    }

    const customError = ApplicationNotificationService.validateCustom(notification || {});
    if (customError) return res.status(400).json({ error: customError });

    const application = await ApplicationModel.findById(id);
    if (!application) return res.status(404).json({ error: 'Application not found.' });

    const job = await JobPostingModel.findById(application.jobId);
    if (!job) return res.status(404).json({ error: 'Associated job posting not found.' });

    if (String(job.recruiterId) !== String(req.user.id)) {
      return res.status(403).json({
        error: 'Forbidden: You can only transition applications for your own job postings.'
      });
    }

    const changed = application.status !== status;
    const updated = await ApplicationModel.updateStatus(id, status);

    let notificationResult = null;
    if (changed) {
      notificationResult = await ApplicationNotificationService.notifyApplicant(updated, {
        status,
        templateKey: 'rejected',
        send: Boolean(notification && notification.send),
        subject: notification && notification.subject,
        message: notification && notification.message,
        sendEmail: !notification || notification.sendEmail !== false
      });
    }

    return res.status(200).json({
      message: `Application status updated to ${status}.`,
      application: updated,
      notification: notificationResult
    });
  } catch (err) {
    if (err.code === 'INVALID_STATUS') return res.status(400).json({ error: err.message });
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    console.error('ApplicationController.updateStatus error:', err);
    return res.status(500).json({ error: 'Failed to update application status.' });
  }
}

// GET /api/applications/notification-templates
static async getNotificationTemplates(req, res) {
  return res.status(200).json({ templates: ApplicationNotificationService.TEMPLATES });
}
```

Add `closeJob` (Task 20.2):
```js
// POST /api/applications/job/:jobId/close
// Body: { notify?, markRejected?, subject?, message?, sendEmail? }
static async closeJob(req, res) {
  try {
    const { jobId } = req.params;
    const { notify = false, markRejected = false, subject, message, sendEmail = true } = req.body || {};

    const customError = ApplicationNotificationService.validateCustom({ subject, message });
    if (customError) return res.status(400).json({ error: customError });

    const job = await JobPostingModel.findById(jobId);
    if (!job) return res.status(404).json({ error: 'Job posting not found.' });
    if (String(job.recruiterId) !== String(req.user.id)) {
      return res.status(403).json({ error: 'Forbidden: You can only close your own job postings.' });
    }
    if (job.status !== JobPostingModel.STATUS_PUBLISHED) {
      return res.status(400).json({ error: 'Only published job postings can be closed.' });
    }

    const closedJob = await JobPostingModel.close(job.id);

    // "Active" = still in play. Offered and Rejected candidates already know their outcome.
    const applications = await ApplicationModel.findByJob(job.id);
    const active = applications.filter((a) => ['Applied', 'Interview'].includes(a.status));

    let rejectedCount = 0;
    if (markRejected && active.length > 0) {
      await ApplicationModel.bulkUpdateStatus(active.map((a) => a.id), 'Rejected');
      active.forEach((a) => { a.status = 'Rejected'; });
      rejectedCount = active.length;
    }

    let summary = { total: 0, inApp: 0, emailed: 0 };
    if (notify && active.length > 0) {
      summary = await ApplicationNotificationService.notifyBulk(active, {
        status: markRejected ? 'Rejected' : 'Position Filled',
        templateKey: 'positionFilled',
        subject,
        message,
        sendEmail: sendEmail !== false
      });
    }

    return res.status(200).json({
      message: `Job posting closed.${notify ? ` ${summary.total} candidate(s) notified.` : ''}`,
      job: closedJob,
      activeCandidates: active.length,
      rejected: rejectedCount,
      notified: summary
    });
  } catch (err) {
    console.error('ApplicationController.closeJob error:', err);
    return res.status(500).json({ error: 'Failed to close job posting.' });
  }
}
```

### `routes/applicationRoutes.js`
```js
// Recruiter pipeline endpoints
router.get('/notification-templates', authorizeRoles('Recruiter'), ApplicationController.getNotificationTemplates);
router.patch('/:id/status', authorizeRoles('Recruiter'), ApplicationController.updateStatus);
router.get('/job/:jobId', authorizeRoles('Recruiter'), ApplicationController.listByJob);
router.post('/job/:jobId/close', authorizeRoles('Recruiter'), ApplicationController.closeJob);
```

### `.env` (optional, for real emails)
```
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
EMAIL_FROM="CareerConnect <no-reply@yourdomain.com>"
```
Then run `npm i nodemailer` in the backend. Without these, emails are logged as `[email:dry-run]`.

---

## Frontend

### `services/applicationService.js`
Replace `updateApplicationStatus` and add two helpers:
```js
// Update applicant status. `notification` = { send, subject, message, sendEmail } (optional)
export async function updateApplicationStatus(token, applicationId, status, notification) {
  const response = await fetch(`${API_BASE_URL}/applications/${applicationId}/status`, {
    method: 'PATCH',
    headers: getAuthHeaders(token),
    body: JSON.stringify({ status, ...(notification ? { notification } : {}) })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Failed to update application status.');
  }
  return data;
}

export async function fetchNotificationTemplates(token) {
  const response = await fetch(`${API_BASE_URL}/applications/notification-templates`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Failed to load notification templates.');
  return data.templates;
}

// Close a posting, optionally rejecting + notifying all active candidates
export async function closeJobPosting(token, jobId, options = {}) {
  const response = await fetch(`${API_BASE_URL}/applications/job/${jobId}/close`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify(options)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || data.message || 'Failed to close job posting.');
  return data;
}
```

### `components/NotificationTemplateModal.js` (new, Task 20.3)
```jsx
import React, { useState, useEffect } from 'react';

const fillPreview = (text, vars) =>
  String(text || '').replace(/{{\s*(\w+)\s*}}/g, (_, k) => vars[k] ?? `{{${k}}}`);

/**
 * Recruiter confirmation modal with an editable notification template.
 * mode="reject": one applicant being rejected.
 * mode="close":  closing a posting, bulk-notifying active candidates.
 */
export default function NotificationTemplateModal({
  isOpen, mode, jobTitle, companyName, candidateName, recipientCount = 1,
  template, busy = false, onConfirm, onSkip, onCancel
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

  const confirm = () => onConfirm({ subject, message, sendEmail, markRejected });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-modal-title"
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}
      style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
    >
      <div style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', padding: '1.25rem 1.5rem' }}>
        <h3 id="notif-modal-title" style={{ marginTop: 0 }}>
          {isClose ? `Close "${jobTitle}"` : `Reject ${candidateName || 'applicant'}`}
        </h3>

        {isClose ? (
          <p style={{ color: '#475569' }}>
            {recipientCount === 0
              ? 'No active candidates (Applied / Interview) to notify.'
              : `${recipientCount} active candidate${recipientCount === 1 ? '' : 's'} (Applied / Interview) can be told the position has been filled.`}
          </p>
        ) : (
          <p style={{ color: '#475569' }}>
            The applicant gets an in-app notification either way. Send the message below to also email them.
          </p>
        )}

        {!noRecipients && (
          <>
            <label htmlFor="notif-subject"><strong>Subject</strong></label>
            <input
              id="notif-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={200}
              style={{ display: 'block', width: '100%', padding: 8, margin: '4px 0 12px', boxSizing: 'border-box' }}
            />

            <label htmlFor="notif-message"><strong>Message</strong></label>
            <textarea
              id="notif-message"
              rows={9}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={2000}
              style={{ display: 'block', width: '100%', padding: 8, margin: '4px 0', boxSizing: 'border-box', fontFamily: 'inherit' }}
            />
            <small style={{ color: '#64748b' }}>
              Placeholders: {'{{candidateName}}'}, {'{{jobTitle}}'}, {'{{companyName}}'} (filled in per candidate)
            </small>

            <details style={{ margin: '12px 0' }}>
              <summary style={{ cursor: 'pointer' }}>Preview</summary>
              <p style={{ whiteSpace: 'pre-wrap', background: '#f8fafc', padding: 10, borderRadius: 6 }}>{preview}</p>
            </details>

            <label style={{ display: 'block', marginBottom: 6 }}>
              <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} /> Also send by email
            </label>
            {isClose && (
              <label style={{ display: 'block', marginBottom: 6 }}>
                <input type="checkbox" checked={markRejected} onChange={(e) => setMarkRejected(e.target.checked)} /> Mark these candidates as Rejected
              </label>
            )}
          </>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: 16 }}>
          <button type="button" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" onClick={onSkip} disabled={busy}>
            {isClose ? 'Close without notifying' : 'Reject without email'}
          </button>
          {!noRecipients && (
            <button
              type="button"
              onClick={confirm}
              disabled={busy || !message.trim()}
              style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: 6, padding: '6px 14px', cursor: busy ? 'wait' : 'pointer' }}
            >
              {busy ? 'Sending...' : isClose ? 'Close & notify' : 'Reject & send'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
```

### `components/MyJobPostings.js`
Imports and state:
```jsx
import { fetchJobApplicants, updateApplicationStatus, fetchNotificationTemplates, closeJobPosting } from '../services/applicationService';
import NotificationTemplateModal from './NotificationTemplateModal';

// inside the component, next to the other useState calls:
const [templates, setTemplates] = useState(null);
const [modal, setModal] = useState(null); // { type: 'reject', jobId, applicant } | { type: 'close', job, activeCount }
const [modalBusy, setModalBusy] = useState(false);

useEffect(() => {
  fetchNotificationTemplates(token).then(setTemplates).catch(() => setTemplates(null));
}, [token]);
```

Replace `handleStatusChange` and add the modal handlers:
```jsx
const ACTIVE = ['Applied', 'Interview'];

const handleStatusChange = async (jobId, applicationId, newStatus, notification) => {
  try {
    await updateApplicationStatus(token, applicationId, newStatus, notification);
    setJobApplicants((prev) => ({
      ...prev,
      [jobId]: (prev[jobId] || []).map((app) => (app.id === applicationId ? { ...app, status: newStatus } : app))
    }));
  } catch (err) {
    alert(`Failed to update status: ${err.message}`);
  }
};

// Rejected opens the template modal; every other status applies immediately
const onStatusSelect = (jobId, applicant, newStatus) => {
  if (newStatus === 'Rejected' && applicant.status !== 'Rejected') {
    setModal({ type: 'reject', jobId, applicant });
  } else {
    handleStatusChange(jobId, applicant.id, newStatus);
  }
};

const openCloseModal = async (job) => {
  let list = jobApplicants[job.id];
  if (!list) {
    try {
      const res = await fetchJobApplicants(token, job.id);
      list = res.applications || [];
      setJobApplicants((prev) => ({ ...prev, [job.id]: list }));
    } catch (err) {
      alert(err.message || 'Failed to fetch applicants.');
      return;
    }
  }
  setModal({ type: 'close', job, activeCount: list.filter((a) => ACTIVE.includes(a.status)).length });
};

const confirmReject = async (opts) => {
  setModalBusy(true);
  await handleStatusChange(modal.jobId, modal.applicant.id, 'Rejected', {
    send: true, subject: opts.subject, message: opts.message, sendEmail: opts.sendEmail
  });
  setModalBusy(false);
  setModal(null);
};

const skipReject = async () => {
  setModalBusy(true);
  await handleStatusChange(modal.jobId, modal.applicant.id, 'Rejected');
  setModalBusy(false);
  setModal(null);
};

const submitClose = async (options) => {
  const { job } = modal;
  setModalBusy(true);
  try {
    const res = await closeJobPosting(token, job.id, options);
    setJobs((prev) => prev.map((j) => (j.id === job.id ? res.job : j)));
    setJobApplicants((prev) => { const next = { ...prev }; delete next[job.id]; return next; }); // reload fresh statuses
    setActiveJobId(null);
    setMessage(res.message);
    setModal(null);
  } catch (err) {
    setMessage(err.message || 'Failed to close job posting.');
  } finally {
    setModalBusy(false);
  }
};
```

Edit the actions cell, the applicants gate, and the status select:
```jsx
<td>{job.status === 'published' ? 'Published' : job.status === 'closed' ? 'Closed' : 'Draft'}</td>
<td>
  <Link to={`/recruiter/jobs/${job.id}/edit`}>Edit</Link>
  {job.status !== 'published' && (
    <>{' '}<button type="button" onClick={() => handlePublish(job.id)}>
      {job.status === 'closed' ? 'Reopen' : 'Publish'}
    </button></>
  )}
  {job.status === 'published' && (
    <>{' '}<button type="button" onClick={() => openCloseModal(job)}>Close Position</button></>
  )}
  {' '}
  <button type="button" onClick={() => handleDelete(job)}>Delete</button>
  {(job.status === 'published' || job.status === 'closed') && (
    <>{' '}<button type="button" onClick={() => toggleApplicants(job.id)}>
      {activeJobId === job.id ? 'Hide Applicants' : 'View Applicants'}
    </button></>
  )}
</td>
```
```jsx
<select
  value={applicant.status}
  onChange={(e) => onStatusSelect(job.id, applicant, e.target.value)}
  style={{ padding: '0.25rem 0.5rem', borderRadius: '4px' }}
>
```

Render the modal at the end of the component's returned `<div>`, just before its closing tag:
```jsx
<NotificationTemplateModal
  isOpen={Boolean(modal)}
  mode={modal?.type}
  busy={modalBusy}
  template={modal?.type === 'close' ? templates?.positionFilled : templates?.rejected}
  jobTitle={modal?.type === 'close' ? modal.job.title : jobs.find((j) => j.id === modal?.jobId)?.title}
  companyName={modal?.type === 'close' ? modal.job.companyName : jobs.find((j) => j.id === modal?.jobId)?.companyName}
  candidateName={modal?.type === 'reject' ? modal.applicant.applicantName : undefined}
  recipientCount={modal?.type === 'close' ? modal.activeCount : 1}
  onCancel={() => !modalBusy && setModal(null)}
  onSkip={modal?.type === 'close' ? () => submitClose({ notify: false }) : skipReject}
  onConfirm={(o) =>
    modal?.type === 'close'
      ? submitClose({ notify: true, markRejected: o.markRejected, subject: o.subject, message: o.message, sendEmail: o.sendEmail })
      : confirmReject(o)
  }
/>
```

### `components/Navbar.js` (cosmetic)
The dropdown now holds more than deadline alerts, so rename it:
```jsx
<strong style={{ fontSize: '13px' }}>Notifications</strong>
...
<p ...>No notifications yet.</p>
```

---

## Test: `tests/applicationNotification.test.js` (new)
```js
const test = require('node:test');
const assert = require('node:assert');
const ApplicationModel = require('../models/applicationModel');
const JobPostingModel = require('../models/jobPostingModel');
const NotificationModel = require('../models/notificationModel');
const Service = require('../services/applicationNotificationService');
const Controller = require('../controllers/applicationController');

function createMockRes() {
  return { statusCode: 200, data: null, status(c) { this.statusCode = c; return this; }, json(p) { this.data = p; return this; } };
}

const app = (id, status) => ({ id, userId: `u_${id}`, jobId: 'job1', status, jobTitle: 'Dev', companyName: 'Acme', applicantName: `Cand ${id}`, applicantEmail: `${id}@x.com` });

test('render fills placeholders per candidate', () => {
  assert.strictEqual(Service.render('Hi {{candidateName}} / {{jobTitle}}', { candidateName: 'Sam', jobTitle: 'Dev' }), 'Hi Sam / Dev');
});

test('updateStatus creates an in-app notification only when status changes', async (t) => {
  const created = [];
  t.mock.method(ApplicationModel, 'findById', async () => app('a1', 'Applied'));
  t.mock.method(JobPostingModel, 'findById', async () => ({ id: 'job1', recruiterId: 'rec1' }));
  t.mock.method(ApplicationModel, 'updateStatus', async (id, status) => ({ ...app(id, status) }));
  t.mock.method(NotificationModel, 'create', async (p) => { created.push(p); return p; });

  const res = createMockRes();
  await Controller.updateStatus({ user: { id: 'rec1' }, params: { id: 'a1' }, body: { status: 'Rejected' } }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(created.length, 1);
  assert.strictEqual(created[0].userId, 'u_a1');

  // Same status again -> no duplicate notification
  ApplicationModel.findById.mock.mockImplementation(async () => app('a1', 'Rejected'));
  await Controller.updateStatus({ user: { id: 'rec1' }, params: { id: 'a1' }, body: { status: 'Rejected' } }, createMockRes());
  assert.strictEqual(created.length, 1);
});

test('closeJob closes, rejects and notifies only Applied/Interview candidates', async (t) => {
  const created = [];
  let bulkIds = null;
  t.mock.method(JobPostingModel, 'findById', async () => ({ id: 'job1', recruiterId: 'rec1', status: 'published' }));
  t.mock.method(JobPostingModel, 'close', async () => ({ id: 'job1', status: 'closed' }));
  t.mock.method(ApplicationModel, 'findByJob', async () => [app('a1', 'Applied'), app('a2', 'Interview'), app('a3', 'Offered'), app('a4', 'Rejected')]);
  t.mock.method(ApplicationModel, 'bulkUpdateStatus', async (ids) => { bulkIds = ids; });
  t.mock.method(NotificationModel, 'create', async (p) => { created.push(p); return p; });

  const res = createMockRes();
  await Controller.closeJob({ user: { id: 'rec1' }, params: { jobId: 'job1' }, body: { notify: true, markRejected: true, sendEmail: false } }, res);

  assert.strictEqual(res.statusCode, 200);
  assert.deepStrictEqual(bulkIds, ['a1', 'a2']);
  assert.strictEqual(created.length, 2);
  assert.strictEqual(res.data.rejected, 2);
});

test('closeJob forbids another recruiter and non-published jobs', async (t) => {
  t.mock.method(JobPostingModel, 'findById', async () => ({ id: 'job1', recruiterId: 'rec1', status: 'published' }));
  let res = createMockRes();
  await Controller.closeJob({ user: { id: 'other' }, params: { jobId: 'job1' }, body: {} }, res);
  assert.strictEqual(res.statusCode, 403);

  JobPostingModel.findById.mock.mockImplementation(async () => ({ id: 'job1', recruiterId: 'rec1', status: 'draft' }));
  res = createMockRes();
  await Controller.closeJob({ user: { id: 'rec1' }, params: { jobId: 'job1' }, body: {} }, res);
  assert.strictEqual(res.statusCode, 400);
});
```

---

## Things to know
- **"Instantly" badge:** your `Navbar` already polls every 2 seconds, which satisfies it. For production I'd raise that to around 10 seconds or move to a Firestore snapshot listener.
- **Non-atomic close:** closing the job, rejecting candidates and notifying run as separate writes, so a mid-way failure can leave a closed job with some candidates untouched. The response reports counts so the UI can show what happened. A Firestore batch would make the status updates atomic if you need that.
- **`JobPostingForm`:** it labels any non-published job "Draft", so a closed job shows as Draft there. Change `isPublished ? 'Published' : 'Draft'` if you want a "Closed" label too.
- **Security:** `firebase-service-account.json` in your project files contains a live private key, and `authMiddleware` has a hardcoded JWT fallback secret. If that file is committed anywhere, rotate the key in the Firebase console and add it to `.gitignore`.

## User _(2026-11-22 01:55 UTC)_

For applicationmodel.js where do i add the code

## Assistant _(2026-11-22 01:55 UTC)_

Add `bulkUpdateStatus` inside the `ApplicationModel` class, as a new static method. A good spot is right after `updateStatus` and before `getStatsByUser`.

Here's where it sits in your file:

```js
  // Update pipeline status
  static async updateStatus(id, status) {
    ...
    await docRef.update(updates);
    return { ...doc.data(), ...updates, id: doc.id };
  }

  // 👇 ADD THE NEW METHOD HERE
  // Bulk status update (Task 20.2). Firestore batches are limited to 500 writes.
  static async bulkUpdateStatus(ids, status) {
    if (!this.VALID_STATUSES.includes(status)) {
      const error = new Error(`Invalid status "${status}".`);
      error.code = 'INVALID_STATUS';
      throw error;
    }
    const firestore = db.getFirestore();
    if (!firestore) throw new Error('Firestore database is not initialized');

    const now = new Date().toISOString();
    for (let i = 0; i < ids.length; i += 400) {
      const batch = firestore.batch();
      ids.slice(i, i + 400).forEach((id) => {
        batch.update(firestore.collection(this.COLLECTION).doc(String(id)), { status, updated_at: now });
      });
      await batch.commit();
    }
  }

   // Aggregate application analytics for a Job Seeker
   // Supports optional ISO date range filtering (startDate, endDate)
  static async getStatsByUser(userId, { startDate, endDate } = {}) {
    ...
  }
}

module.exports = ApplicationModel;
```

Two things to check:

- It must be **inside** the class braces (before the final `}` that precedes `module.exports`), not after them.
- No new imports are needed, since `db` is already required at the top of the file.

Your `mockFirestore.js` batch only supports `update`, and `batch.update(ref, data)` calls `ref.update(data)`, which works with the `doc()` refs I used, so this method will also run in demo mode.

## User _(2026-11-22 01:57 UTC)_

in jobpostingmodel where to add the new status and method

## Assistant _(2026-11-22 01:57 UTC)_

Both go inside the `JobPostingModel` class.

**1. The new status goes with the other constants at the top:**

```js
class JobPostingModel {
  static COLLECTION = 'jobPostings';
  static STATUS_DRAFT = 'draft';
  static STATUS_PUBLISHED = 'published';
  static STATUS_CLOSED = 'closed';   // 👈 ADD THIS
  static JOB_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship'];
  static WORK_MODES = ['On-site', 'Remote', 'Hybrid'];
```

**2. The `close` method goes at the bottom of the class, right after `publish`:**

```js
  /**
   * Publish a job posting so it appears in the active job listings
   */
  static async publish(id) {
    return this.update(id, {
      status: this.STATUS_PUBLISHED,
      publishedAt: new Date().toISOString()
    });
  }

  // 👇 ADD THIS
  /** Close a posting: it leaves the public listings but stays viewable by past applicants */
  static async close(id) {
    return this.update(id, {
      status: this.STATUS_CLOSED,
      closedAt: new Date().toISOString()
    });
  }
}

module.exports = JobPostingModel;
```

Make sure it's before the closing `}` of the class, not after it.

No other changes are needed in this file. `findPublished` and `findPublishedByCompany` already filter on `status === 'published'`, so closed jobs disappear from the public listings automatically. `getArchivedJobDetails` in `applicationController` already handles non-published jobs, so applicants can still view them (it sets `archived: true` for any status other than published).

## User _(2026-11-22 02:09 UTC)_

for myjobposting.js where do each edits go

## Assistant _(2026-11-22 02:10 UTC)_

Here are the edits in the order they appear in the file.

## 1. Imports (top of the file)

Replace the `applicationService` import line and add the modal import:

```jsx
import { fetchJobApplicants, updateApplicationStatus, fetchNotificationTemplates, closeJobPosting } from '../services/applicationService';
import NotificationTemplateModal from './NotificationTemplateModal';
```

## 2. State and effect (inside the component, after `const { token } = useAuth();`)

```jsx
  const [templates, setTemplates] = useState(null);
  const [modal, setModal] = useState(null); // { type: 'reject', jobId, applicant } | { type: 'close', job, activeCount }
  const [modalBusy, setModalBusy] = useState(false);

  useEffect(() => {
    fetchNotificationTemplates(token).then(setTemplates).catch(() => setTemplates(null));
  }, [token]);
```

This must stay above `if (loading) return ...`, so hooks always run in the same order.

## 3. Handlers (replace `handleStatusChange`, add the rest right below it)

Delete your current `handleStatusChange` and put this block in its place, before `if (loading) return ...`:

```jsx
  const ACTIVE = ['Applied', 'Interview'];

  const handleStatusChange = async (jobId, applicationId, newStatus, notification) => {
    try {
      await updateApplicationStatus(token, applicationId, newStatus, notification);
      setJobApplicants((prev) => ({
        ...prev,
        [jobId]: (prev[jobId] || []).map((app) => (app.id === applicationId ? { ...app, status: newStatus } : app))
      }));
    } catch (err) {
      alert(`Failed to update status: ${err.message}`);
    }
  };

  // Rejected opens the template modal; every other status applies immediately
  const onStatusSelect = (jobId, applicant, newStatus) => {
    if (newStatus === 'Rejected' && applicant.status !== 'Rejected') {
      setModal({ type: 'reject', jobId, applicant });
    } else {
      handleStatusChange(jobId, applicant.id, newStatus);
    }
  };

  const openCloseModal = async (job) => {
    let list = jobApplicants[job.id];
    if (!list) {
      try {
        const res = await fetchJobApplicants(token, job.id);
        list = res.applications || [];
        setJobApplicants((prev) => ({ ...prev, [job.id]: list }));
      } catch (err) {
        alert(err.message || 'Failed to fetch applicants.');
        return;
      }
    }
    setModal({ type: 'close', job, activeCount: list.filter((a) => ACTIVE.includes(a.status)).length });
  };

  const confirmReject = async (opts) => {
    setModalBusy(true);
    await handleStatusChange(modal.jobId, modal.applicant.id, 'Rejected', {
      send: true, subject: opts.subject, message: opts.message, sendEmail: opts.sendEmail
    });
    setModalBusy(false);
    setModal(null);
  };

  const skipReject = async () => {
    setModalBusy(true);
    await handleStatusChange(modal.jobId, modal.applicant.id, 'Rejected');
    setModalBusy(false);
    setModal(null);
  };

  const submitClose = async (options) => {
    const { job } = modal;
    setModalBusy(true);
    try {
      const res = await closeJobPosting(token, job.id, options);
      setJobs((prev) => prev.map((j) => (j.id === job.id ? res.job : j)));
      setJobApplicants((prev) => { const next = { ...prev }; delete next[job.id]; return next; });
      setActiveJobId(null);
      setMessage(res.message);
      setModal(null);
    } catch (err) {
      setMessage(err.message || 'Failed to close job posting.');
    } finally {
      setModalBusy(false);
    }
  };
```

## 4. The table row (inside `jobs.map`)

**Status cell:** replace

```jsx
<td>{job.status === 'published' ? 'Published' : 'Draft'}</td>
```
with
```jsx
<td>{job.status === 'published' ? 'Published' : job.status === 'closed' ? 'Closed' : 'Draft'}</td>
```

**Actions cell:** replace the whole `<td>` containing Edit / Publish / Delete / View Applicants with:

```jsx
<td>
  <Link to={`/recruiter/jobs/${job.id}/edit`}>Edit</Link>
  {job.status !== 'published' && (
    <>{' '}<button type="button" onClick={() => handlePublish(job.id)}>
      {job.status === 'closed' ? 'Reopen' : 'Publish'}
    </button></>
  )}
  {job.status === 'published' && (
    <>{' '}<button type="button" onClick={() => openCloseModal(job)}>Close Position</button></>
  )}
  {' '}
  <button type="button" onClick={() => handleDelete(job)}>Delete</button>
  {(job.status === 'published' || job.status === 'closed') && (
    <>{' '}<button type="button" onClick={() => toggleApplicants(job.id)}>
      {activeJobId === job.id ? 'Hide Applicants' : 'View Applicants'}
    </button></>
  )}
</td>
```

## 5. The status dropdown (inside the applicants table)

Change only the `onChange` line of the `<select>`:

```jsx
<select
  value={applicant.status}
  onChange={(e) => onStatusSelect(job.id, applicant, e.target.value)}
  style={{ padding: '0.25rem 0.5rem', borderRadius: '4px' }}
>
```

## 6. The modal (end of the returned JSX)

Your component returns one outer `<div>`. Put the modal as the last child, just before its closing `</div>`, after the `{jobs.length === 0 ? ... : (<table>...</table>)}` block:

```jsx
      )}

      <NotificationTemplateModal
        isOpen={Boolean(modal)}
        mode={modal?.type}
        busy={modalBusy}
        template={modal?.type === 'close' ? templates?.positionFilled : templates?.rejected}
        jobTitle={modal?.type === 'close' ? modal.job.title : jobs.find((j) => j.id === modal?.jobId)?.title}
        companyName={modal?.type === 'close' ? modal.job.companyName : jobs.find((j) => j.id === modal?.jobId)?.companyName}
        candidateName={modal?.type === 'reject' ? modal.applicant.applicantName : undefined}
        recipientCount={modal?.type === 'close' ? modal.activeCount : 1}
        onCancel={() => !modalBusy && setModal(null)}
        onSkip={modal?.type === 'close' ? () => submitClose({ notify: false }) : skipReject}
        onConfirm={(o) =>
          modal?.type === 'close'
            ? submitClose({ notify: true, markRejected: o.markRejected, subject: o.subject, message: o.message, sendEmail: o.sendEmail })
            : confirmReject(o)
        }
      />
    </div>
  );
}
```

## Checklist

- `NotificationTemplateModal.js` must exist in `components/` (it's the new file from my first message), or the import will fail.
- `handlePublish`, `handleDelete`, and `toggleApplicants` stay unchanged.
- Backend order matters: the `/notification-templates` route must be registered in `applicationRoutes.js` before `/:id/status`, otherwise the templates fetch will fail and the modal opens with empty fields.

## User _(2026-11-22 02:13 UTC)_

ERROR in ./src/components/MyJobPostings.js 30:4-30
export 'fetchNotificationTemplates' (imported as 'fetchNotificationTemplates') was not found in '../services/applicationService' (possible exports: fetchApplicationStats, fetchArchivedJobDetails, fetchJobApplicants, fetchMyApplications, submitApplication, updateApplicationStatus)
ERROR in ./src/components/MyJobPostings.js 157:24-39
export 'closeJobPosting' (imported as 'closeJobPosting') was not found in '../services/applicationService' (possible exports: fetchApplicationStats, fetchArchivedJobDetails, fetchJobApplicants, fetchMyApplications, submitApplication, updateApplicationStatus)

## Assistant _(2026-11-22 02:13 UTC)_

The two functions I gave you for `services/applicationService.js` haven't been added yet. Your error lists only the original exports, so the file still has the old version.

Open `src/services/applicationService.js` and make two changes.

**1. Replace `updateApplicationStatus`** (the existing one) with this version, which accepts the optional notification payload:

```js
// Update applicant status. `notification` = { send, subject, message, sendEmail } (optional)
export async function updateApplicationStatus(token, applicationId, status, notification) {
  const response = await fetch(`${API_BASE_URL}/applications/${applicationId}/status`, {
    method: 'PATCH',
    headers: getAuthHeaders(token),
    body: JSON.stringify({ status, ...(notification ? { notification } : {}) })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Failed to update application status.');
  }

  return data;
}
```

**2. Add these two new functions** anywhere after it (for example at the bottom of the file):

```js
// Load the default notification templates (rejected / positionFilled)
export async function fetchNotificationTemplates(token) {
  const response = await fetch(`${API_BASE_URL}/applications/notification-templates`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to load notification templates.');
  }

  return data.templates;
}

// Close a posting, optionally rejecting + notifying all active candidates
export async function closeJobPosting(token, jobId, options = {}) {
  const response = await fetch(`${API_BASE_URL}/applications/job/${jobId}/close`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify(options)
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Failed to close job posting.');
  }

  return data;
}
```

Both use `API_BASE_URL` and `getAuthHeaders`, which are already defined at the top of that file, so no new imports are needed.

After saving, the dev server should recompile and both errors will disappear. If a new error mentions `NotificationTemplateModal`, that component file (`src/components/NotificationTemplateModal.js`) hasn't been created yet.

## User _(2026-11-22 02:20 UTC)_

when on a recruiter account, I cannot update an application?

## Assistant _(2026-11-22 02:20 UTC)_

"Application not found." comes from the backend: `ApplicationModel.findById(id)` returned nothing for the ID the page sent. The update code isn't the problem. The application the page is showing no longer exists in the database.

**Most likely cause: your in-memory demo database was reset.** Your `db.js` falls back to the in-memory mock Firestore when there are no Firebase credentials, and that store is wiped every time the backend restarts. Saving backend files (nodemon) restarts it. Your recruiter page still has the old applicants list cached in React state, so it sends IDs of applications that no longer exist.

**To confirm and fix:**
1. Check the backend terminal for `📦 Connected to In-Memory Firestore Provider (Demo Mode).` If you see it, this is the cause.
2. Hard refresh the recruiter page, then open **View Applicants** again. If the list is empty, the data is gone.
3. Log in as a job seeker, upload a resume, and apply to one of the recruiter's jobs again.
4. Go back to the recruiter account and change the status. It should work now.

Applications are only created by seekers applying, and the seeded jobs belong to `recruiter@careerconnect.com`. If you registered a new recruiter, they have no jobs from the seed, so make sure you're applying to a job posted by the same recruiter you're testing with.

**If you're using real Firebase** (no mock message in the terminal), the data wouldn't be wiped. In that case, in `applicationController.updateStatus`, add a temporary log right after `const { id } = req.params;`:

```js
console.log('updateStatus id:', id);
```

Then change a status and compare the logged ID with the document IDs in the `applications` collection in the Firebase console. They should look like `userId_jobId`. Tell me what you see and I'll narrow it down.

## User _(2026-11-26 18:21 UTC)_

"undefined"

## Assistant _(2026-11-26 18:21 UTC)_

If that's the output of the `console.log`, it means the frontend is sending `/api/applications/undefined/status`. The backend never receives a real ID, so "Application not found" is expected. The bug is in the page code, not the database, and my earlier reset theory was wrong.

The most likely cause is the `<select>` in `MyJobPostings.js` passing the wrong argument. `onStatusSelect` expects the **whole applicant object**, not the ID. If the line reads `applicant.id`, then `applicant.id.id` is `undefined`.

```jsx
// Correct
onChange={(e) => onStatusSelect(job.id, applicant, e.target.value)}

// Wrong (produces "undefined")
onChange={(e) => onStatusSelect(job.id, applicant.id, e.target.value)}
```

The same mistake can happen in the modal state: `setModal({ type: 'reject', jobId, applicant })` must store the full object, since `confirmReject` and `skipReject` read `modal.applicant.id`.

To confirm, open DevTools → Network, change a status, and click the `status` request. The URL should look like `/api/applications/<userId>_<jobId>/status`. If it ends in `/undefined/status`, the cause is in the code above.

If the select and modal both look right, add this at the top of `handleStatusChange` and tell me what it prints:

```js
console.log('handleStatusChange args:', { jobId, applicationId, newStatus });
```

If `applicationId` is `undefined` there, send me your current `onStatusSelect` and the `<select>` block and I'll find the mismatch.

## User _(2026-11-27 04:08 UTC)_

System freezes when it tries to send by email.
System doesn't send rejection when it's just in-app notification either.

## Assistant _(2026-11-27 04:09 UTC)_

The error has changed from "Application not found" to "Failed to update application status", so the ID problem is fixed. This message is the generic 500 from the `catch` in `updateStatus`. The "freeze" is partly the browser's `alert()` blocking the page while "Sending..." is showing.

## 1. Find the real error

The backend terminal prints the actual cause on this line:

```
ApplicationController.updateStatus error: ...
```

The in-app-only path fails too, so the error happens before any email logic. The most likely cause is a missing import in `controllers/applicationController.js`, which gives `ReferenceError: ApplicationNotificationService is not defined`. Check that this line is at the top, next to the other `require`s:

```js
const ApplicationNotificationService = require('../services/applicationNotificationService');
```

Also check that both files exist with these exact names:
- `services/applicationNotificationService.js`
- `services/emailService.js`

If the terminal shows something else, paste it here.

## 2. Stop the modal closing on failure

Right now `handleStatusChange` swallows the error, so `confirmReject` closes the modal even when the request failed. In `MyJobPostings.js`, make `handleStatusChange` return whether it succeeded:

```jsx
const handleStatusChange = async (jobId, applicationId, newStatus, notification) => {
  try {
    await updateApplicationStatus(token, applicationId, newStatus, notification);
    setJobApplicants((prev) => ({
      ...prev,
      [jobId]: (prev[jobId] || []).map((app) => (app.id === applicationId ? { ...app, status: newStatus } : app))
    }));
    return true;
  } catch (err) {
    alert(`Failed to update status: ${err.message}`);
    return false;
  }
};
```

Then update the two handlers so the modal only closes on success:

```jsx
const confirmReject = async (opts) => {
  setModalBusy(true);
  const ok = await handleStatusChange(modal.jobId, modal.applicant.id, 'Rejected', {
    send: true, subject: opts.subject, message: opts.message, sendEmail: opts.sendEmail
  });
  setModalBusy(false);
  if (ok) setModal(null);
};

const skipReject = async () => {
  setModalBusy(true);
  const ok = await handleStatusChange(modal.jobId, modal.applicant.id, 'Rejected');
  setModalBusy(false);
  if (ok) setModal(null);
};
```

## 3. Guard against a hanging SMTP connection

Once the backend works, a wrong `SMTP_HOST` or an unreachable port can make `sendMail` wait for a long time, which looks like a freeze. In `services/emailService.js`, add timeouts to `createTransport`:

```js
transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === 'true',
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
  auth: process.env.SMTP_USER
    ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    : undefined
});
```

If you haven't set any `SMTP_*` variables, you don't need SMTP at all. The backend logs `[email:dry-run] to=... subject=...` instantly and the request completes normally.

After fixing the cause from step 1, reject an applicant, then log in as that job seeker. The notification should appear in the 🔔 dropdown within a couple of seconds.

## User _(2026-11-27 04:10 UTC)_

[backend] In-app notification failed: ReferenceError: type is not defined
[backend]     at NotificationModel.create (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\models\notificationModel.js:19:7)
[backend]     at ApplicationNotificationService.notifyApplicant (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\services\applicationNotificationService.js:67:31)
[backend]     at updateStatus (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\controllers\applicationController.js:122:65)
[backend] [2026-11-27T04:07:50.953Z] GET /api/notifications
[backend] [2026-11-27T04:07:51.546Z] PATCH /api/applications/56gEnfRIOvNERM2xapPo_fdBxkwRKG2lH9LcHJDqU/status
[backend] In-app notification failed: ReferenceError: type is not defined
[backend]     at NotificationModel.create (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\models\notificationModel.js:19:7)
[backend]     at ApplicationNotificationService.notifyApplicant (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\services\applicationNotificationService.js:67:31)
[backend]     at updateStatus (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\controllers\applicationController.js:122:65)
[backend] [2026-11-27T04:07:52.947Z] GET /api/notifications
[backend] [2026-11-27T04:07:54.960Z] GET /api/notifications
[backend] [2026-11-27T04:07:55.422Z] PATCH /api/applications/56gEnfRIOvNERM2xapPo_fdBxkwRKG2lH9LcHJDqU/status
[backend] In-app notification failed: ReferenceError: type is not defined
[backend]     at NotificationModel.create (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\models\notificationModel.js:19:7)
[backend]     at ApplicationNotificationService.notifyApplicant (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\services\applicationNotificationService.js:67:31)
[backend]     at updateStatus (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\controllers\applicationController.js:122:65)
[backend] ApplicationController.updateStatus error: TypeError: sendEmail is not a function
[backend]     at ApplicationNotificationService.notifyApplicant (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\services\applicationNotificationService.js:81:28)
[backend]     at async updateStatus (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\controllers\applicationController.js:122:28)
[backend] [2026-11-27T04:08:59.462Z] GET /api/notifications

## Assistant _(2026-11-27 04:10 UTC)_

The log shows two separate bugs, one for each symptom.

## 1. `type is not defined` (no in-app notification)

In `models/notificationModel.js`, the body of `create` uses `type` and `applicationId`, but the function's parameter list wasn't updated. Change the signature line (line ~4) to:

```js
static async create({ userId, jobId, jobTitle, message, expiresAt = null, type = 'deadline', applicationId = null }) {
```

The rest of the method (the `notification` object with `type` and `applicationId`) stays as is.

## 2. `sendEmail is not a function` (the email freeze)

This is thrown at line 81 of `services/applicationNotificationService.js`, so one of these two things is true in your copy:

**a) The parameter is shadowing the imported function.** Check the signature of `notifyApplicant`. It must **rename** the option:

```js
static async notifyApplicant(app, { status, templateKey = 'rejected', send = false, subject, message, sendEmail: wantEmail = true }) {
```

If yours says `sendEmail = true` (no `: wantEmail`), the local variable becomes a boolean and hides the imported function. The call near line 81 must then use `wantEmail`:

```js
if (send && wantEmail) {
  result.email = await sendEmail({ to: app.applicantEmail, subject: finalSubject, text: finalMessage });
}
```

**b) `services/emailService.js` doesn't export it correctly.** The last line of that file must be:

```js
module.exports = { sendEmail };
```

Check that the file exists with that exact name and that the top of the notification service has:

```js
const { sendEmail } = require('./emailService');
```

## Retesting

Your earlier attempts already saved the status as `Rejected` in the database, and notifications only fire when the status actually changes. Before testing again, set that applicant back to **Applied** with the dropdown, then reject again. With no `SMTP_*` variables set, you should see `[email:dry-run] to=... subject=...` in the backend terminal and the 🔔 notification on the seeker account.

## User _(2026-11-27 04:11 UTC)_

email should be disabled and just be a placeholder

## Assistant _(2026-11-27 04:11 UTC)_

Simplest approach: keep the "Also send by email" checkbox and the whole flow, but make `emailService` a placeholder that never touches SMTP. That also removes the freeze risk and the nodemailer dependency.

## 1. Replace `services/emailService.js` entirely

```js
/**
 * Email placeholder.
 * Real email delivery is intentionally disabled. This only logs what WOULD be sent,
 * so the rest of the notification workflow (templates, modal, bulk close) keeps working.
 * To enable real email later, swap this body for a nodemailer/SendGrid call
 * with the same signature.
 */
async function sendEmail({ to, subject }) {
  if (!to) return { sent: false, reason: 'no-recipient' };
  console.log(`[email:placeholder] would send to=${to} subject="${subject}"`);
  return { sent: false, placeholder: true };
}

module.exports = { sendEmail };
```

Because `sent` is always `false`, the response's `emailed` count in the bulk close will be `0`, which is accurate.

## 2. Make sure the import and parameter naming are correct

Your last error (`sendEmail is not a function`) means the name is being shadowed. In `services/applicationNotificationService.js`, check these two spots:

```js
const { sendEmail } = require('./emailService');
```

```js
static async notifyApplicant(app, { status, templateKey = 'rejected', send = false, subject, message, sendEmail: wantEmail = true }) {
```

The `: wantEmail` part matters. Then the call must read:

```js
if (send && wantEmail) {
  result.email = await sendEmail({ to: app.applicantEmail, subject: finalSubject, text: finalMessage });
}
```

## 3. Fix the in-app notification bug if you haven't yet

In `models/notificationModel.js`, the signature of `create` must include the new fields:

```js
static async create({ userId, jobId, jobTitle, message, expiresAt = null, type = 'deadline', applicationId = null }) {
```

## 4. Optional: relabel the checkbox in the modal

In `components/NotificationTemplateModal.js`, so nobody expects real email:

```jsx
<label style={{ display: 'block', marginBottom: 6 }}>
  <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} /> Also send by email (placeholder, not actually sent)
</label>
```

## Retest

Set the applicant back to **Applied**, then reject again. You should see `[email:placeholder] would send to=... subject=...` in the backend terminal, the modal closes, and the seeker gets the 🔔 notification within a couple of seconds.

You can uninstall nodemailer if you added it (`npm uninstall nodemailer`), and the `SMTP_*` variables in `.env` are no longer used.

## User _(2026-11-27 04:18 UTC)_

When candidate status -> interview
[backend] In-app notification failed: ReferenceError: type is not defined
[backend]     at NotificationModel.create (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\models\notificationModel.js:19:7)
[backend]     at ApplicationNotificationService.notifyApplicant (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\services\applicationNotificationService.js:67:31)
[backend]     at updateStatus (C:\Users\asu16\OneDrive\Documents\GitHub\CareerConnect\Backend\controllers\applicationController.js:122:65)

## Assistant _(2026-11-27 04:18 UTC)_

This is the same `type is not defined` error as before, and it fires on any status change, not just Interview. It means `models/notificationModel.js` still has the old function signature, even though the body already uses `type`. Line 19 is where `type` is first used inside the object.

Open `models/notificationModel.js` and change the first line of `create` (around line 6):

```js
// Old
static async create({ userId, jobId, jobTitle, message, expiresAt }) {

// New
static async create({ userId, jobId, jobTitle, message, expiresAt = null, type = 'deadline', applicationId = null }) {
```

The whole method should then look like this:

```js
static async create({ userId, jobId, jobTitle, message, expiresAt = null, type = 'deadline', applicationId = null }) {
  const firestore = db.getFirestore();
  if (!firestore) throw new Error('Firestore database is not initialized');

  const docRef = firestore.collection(this.COLLECTION).doc();
  const now = new Date().toISOString();

  const notification = {
    id: docRef.id,
    userId: String(userId),
    jobId: String(jobId),
    jobTitle,
    message,
    type,
    applicationId: applicationId ? String(applicationId) : null,
    expiresAt,
    read: false,
    created_at: now
  };

  await docRef.set(notification);
  return notification;
}
```

Save the file and nodemon will restart the backend. Then change an application's status again, for example Applied to Interview. Notifications only fire when the status actually changes, so pick a different status than the current one. You should see no error in the terminal, and the seeker's 🔔 badge should show the new notification within a couple of seconds.

The `expiresAt = null` default also matters: Firestore rejects `undefined` field values, and status notifications don't pass an expiry.
