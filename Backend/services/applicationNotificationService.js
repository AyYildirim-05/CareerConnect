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

  static async notifyRecruiter(app, recruiterId, status) {
    const jobTitle = app.jobTitle || 'the position';
    const applicant = app.applicantName || app.applicantEmail || 'A candidate';

    try {
      await NotificationModel.create({
        userId: recruiterId,
        jobId: app.jobId,
        jobTitle,
        message: `${applicant}'s application for "${jobTitle}" changed from ${app.status} to ${status}.`,
        type: 'application_status',
        applicationId: app.id
      });
    } catch (err) {
      console.error('Recruiter in-app notification failed:', err);
    }
  }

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
