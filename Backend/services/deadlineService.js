const db = require('../config/db');
const NotificationModel = require('../models/notificationModel');

const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const DEFAULT_REMINDER_WINDOW_DAYS = 3;

function formatTimeRemaining(expiresAtIso, nowMs) {
  const remainingMs = Math.max(0, Date.parse(expiresAtIso) - nowMs);
  const hoursLeft = Math.max(1, Math.ceil(remainingMs / MS_PER_HOUR));
  if (hoursLeft <= 24) {
    return `${hoursLeft} hour${hoursLeft === 1 ? '' : 's'}`;
  }
  const daysLeft = Math.ceil(remainingMs / MS_PER_DAY);
  return `${daysLeft} day${daysLeft === 1 ? '' : 's'}`;
}

class DeadlineService {
  static DEFAULT_WINDOW_DAYS = DEFAULT_REMINDER_WINDOW_DAYS;

  static async checkExpiringSavedJobs({
    windowDays = Number(process.env.DEADLINE_REMINDER_WINDOW_DAYS) ||
      DEFAULT_REMINDER_WINDOW_DAYS,
    now = new Date()
  } = {}) {
    console.log('--- Running deadline notification scheduled check ---');
    try {
      const firestore = db.getFirestore();
      if (!firestore) {
        console.log('Firestore database is not initialized.');
        return { checkedJobs: 0, notificationsCreated: 0 };
      }

      const safeWindowDays =
        Number.isFinite(windowDays) && windowDays > 0
          ? windowDays
          : DEFAULT_REMINDER_WINDOW_DAYS;

      const nowMs = now.getTime();
      const targetTimeStart = new Date(nowMs).toISOString();
      const targetTimeEnd = new Date(
        nowMs + safeWindowDays * MS_PER_DAY
      ).toISOString();

      console.log(
        `Checking jobs expiring between ${targetTimeStart} and ${targetTimeEnd}`
      );

      const jobsSnapshot = await firestore
        .collection('jobPostings')
        .where('expiresAt', '>=', targetTimeStart)
        .where('expiresAt', '<=', targetTimeEnd)
        .get();

      console.log(
        `Found ${jobsSnapshot.size} jobs matching the expiration window.`
      );

      if (jobsSnapshot.empty) {
        return { checkedJobs: 0, notificationsCreated: 0 };
      }

      // Cache existing user notifications during a run to avoid repeated lookups
      const existingByUser = new Map();
      let notificationsCreated = 0;

      for (const jobDoc of jobsSnapshot.docs) {
        const job = jobDoc.data();

        // Skip non-published postings (e.g., drafts or closed/archived jobs)
        if (job.status && job.status !== 'published') {
          continue;
        }

        console.log(
          `Checking saved mappings for job ID: ${jobDoc.id} (${job.title})`
        );

        const savedSnapshot = await firestore
          .collection('savedJobs')
          .where('jobId', '==', jobDoc.id)
          .get();

        console.log(`Found ${savedSnapshot.size} saved records for this job.`);

        for (const saveDoc of savedSnapshot.docs) {
          const { userId } = saveDoc.data();
          if (!userId) continue;

          const userKey = String(userId);
          if (!existingByUser.has(userKey)) {
            const userNotifs = await NotificationModel.findByUser(userKey);
            existingByUser.set(userKey, userNotifs);
          }

          const userNotifs = existingByUser.get(userKey);
          const alreadyNotified = userNotifs.some(
            (n) =>
              String(n.jobId) === String(jobDoc.id) &&
              n.type === 'deadline_reminder' &&
              n.expiresAt === job.expiresAt
          );

          if (alreadyNotified) {
            continue;
          }

          const remainingText = formatTimeRemaining(job.expiresAt, nowMs);
          console.log(`Creating notification for userId: ${userId}`);

          const created = await NotificationModel.create({
            userId: userKey,
            jobId: jobDoc.id,
            jobTitle: job.title,
            type: 'deadline_reminder',
            message: `Reminder: Saved job "${job.title}" expires in ${remainingText}!`,
            expiresAt: job.expiresAt
          });

          userNotifs.push(created);
          notificationsCreated += 1;
        }
      }

      console.log('--- Deadline notification check completed successfully ---');
      return {
        checkedJobs: jobsSnapshot.size,
        notificationsCreated
      };
    } catch (error) {
      console.error('Error checking job expiration deadlines:', error);
      return { checkedJobs: 0, notificationsCreated: 0 };
    }
  }
}

module.exports = DeadlineService;
