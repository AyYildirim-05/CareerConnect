// let transporter = null; // null = not initialised, false = unavailable

// function getTransporter() {
//   if (transporter !== null) return transporter;
//   if (!process.env.SMTP_HOST) return (transporter = false);
//   try {
//     const nodemailer = require('nodemailer');
//     transporter = nodemailer.createTransport({
//       host: process.env.SMTP_HOST,
//       port: Number(process.env.SMTP_PORT || 587),
//       secure: process.env.SMTP_SECURE === 'true',
//       auth: process.env.SMTP_USER
//         ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
//         : undefined
//     });
//   } catch (err) {
//     console.warn('nodemailer unavailable, emails will be logged only:', err.message);
//     transporter = false;
//   }
//   return transporter;
// }

// /** Never throws: email problems must not block a hiring decision. */
// async function sendEmail({ to, subject, text }) {
//   if (!to) return { sent: false, reason: 'no-recipient' };
//   const t = getTransporter();
//   if (!t) {
//     console.log(`[email:dry-run] to=${to} subject="${subject}"`);
//     return { sent: false, dryRun: true };
//   }
//   try {
//     await t.sendMail({
//       from: process.env.EMAIL_FROM || 'CareerConnect <no-reply@careerconnect.local>',
//       to, subject, text
//     });
//     return { sent: true };
//   } catch (err) {
//     console.error('Email send failed:', err.message);
//     return { sent: false, reason: err.message };
//   }
// }

// module.exports = { sendEmail }; 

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