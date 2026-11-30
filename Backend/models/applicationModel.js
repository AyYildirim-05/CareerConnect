const db = require('../config/db');
const NotificationModel = require('./notificationModel');

const DEADLINE_ALERT_WINDOW_MS = 48 * 60 * 60 * 1000;

/**
 * ApplicationModel
 * Tracks job seeker applications and status (Applied, Under Review, Interview, Offered, Rejected)
 */
class ApplicationModel {
  static COLLECTION = 'applications';

  static STATUS = {
    APPLIED: 'Applied',
    UNDER_REVIEW: 'Under Review',
    INTERVIEW: 'Interview',
    OFFERED: 'Offered',
    REJECTED: 'Rejected'
  };

  static VALID_STATUSES = [
    'Applied',
    'Under Review',
    'Interview',
    'Offered',
    'Rejected'
  ];

  // How the submitted cover letter was written
  static COVER_LETTER_SOURCES = ['manual', 'ai-enhanced', 'ai-generated'];
  static COVER_LETTER_MAX = 6000;

  // Compound key so a user can't apply to the same job twice
  static docId(userId, jobId) {
    return `${String(userId)}_${String(jobId)}`;
  }

  // Create a new application
  static async create(
    {
      userId,
      jobId,
      resumeUrl = null,
      companyId = null,
      jobTitle = '',
      companyName = '',
      applicantName = '',
      applicantEmail = '',
      coverLetter = '',
      coverLetterSource = null
    },
    { recruiterId, deadline } = {}
  ) {
    const firestore = db.getFirestore();
    if (!firestore) throw new Error('Firestore database is not initialized');

    const id = this.docId(userId, jobId);
    const docRef = firestore.collection(this.COLLECTION).doc(id);

    const now = new Date().toISOString();
    const timeUntilDeadline = Date.parse(deadline) - Date.parse(now);
    const notificationJobTitle = jobTitle || 'the position';
    const data = {
      id,
      userId: String(userId),
      jobId: String(jobId),
      companyId: companyId ? String(companyId) : null,
      resumeUrl: resumeUrl || null,
      status: this.STATUS.APPLIED,
      jobTitle: jobTitle || '',
      companyName: companyName || '',
      applicantName: applicantName || '',
      applicantEmail: applicantEmail || '',
      coverLetter: coverLetter || '',
      coverLetterSource: coverLetter ? coverLetterSource : null,
      created_at: now,
      updated_at: now
    };

    await firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(docRef);
      if (existing.exists) {
        const error = new Error('You have already applied for this job.');
        error.code = 'DUPLICATE_APPLICATION';
        throw error;
      }

      const jobRef = firestore.collection('jobPostings').doc(String(jobId));
      const jobDoc = await transaction.get(jobRef);

      transaction.set(docRef, data);
      if (jobDoc.exists && typeof transaction.update === 'function') {
        const currentCount = Number(jobDoc.data()?.applicantCount) || 0;
        transaction.update(jobRef, {
          applicantCount: currentCount + 1,
          updated_at: now
        });
      }
      if (recruiterId) {
        await NotificationModel.create(
          {
            userId: recruiterId,
            jobId: data.jobId,
            jobTitle: notificationJobTitle,
            message: `${data.applicantName || 'A candidate'} applied for "${notificationJobTitle}".`,
            type: 'application_submitted',
            applicationId: id,
            createdAt: data.created_at
          },
          transaction
        );
      }
      await NotificationModel.create(
        {
          userId: data.userId,
          jobId: data.jobId,
          jobTitle: notificationJobTitle,
          message: `Your application for "${notificationJobTitle}" was submitted successfully.`,
          type: 'application_confirmation',
          expiresAt:
            timeUntilDeadline >= 0 &&
            timeUntilDeadline <= DEADLINE_ALERT_WINDOW_MS
              ? deadline
              : null,
          applicationId: id,
          createdAt: now
        },
        transaction
      );
    });
    return data;
  }

  // Withdraw / cancel an application owned by a job seeker in a Firestore transaction
  static async withdraw({ applicationId = null, jobId = null, userId }) {
    const firestore = db.getFirestore();
    if (!firestore) throw new Error('Firestore database is not initialized');

    const resolvedId = applicationId
      ? String(applicationId)
      : jobId && userId
        ? this.docId(userId, jobId)
        : null;

    if (!resolvedId) {
      const error = new Error('Application ID or Job ID is required.');
      error.code = 'INVALID_ID';
      throw error;
    }

    const docRef = firestore.collection(this.COLLECTION).doc(resolvedId);
    const now = new Date().toISOString();
    let removedApplication = null;

    await firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(docRef);
      if (!existing.exists) {
        const error = new Error('Application not found.');
        error.code = 'NOT_FOUND';
        throw error;
      }

      const appData = { id: existing.id, ...existing.data() };
      if (String(appData.userId) !== String(userId)) {
        const error = new Error(
          'Forbidden: You can only cancel your own applications.'
        );
        error.code = 'FORBIDDEN';
        throw error;
      }

      const jobRef = appData.jobId
        ? firestore.collection('jobPostings').doc(String(appData.jobId))
        : null;
      const jobDoc = jobRef ? await transaction.get(jobRef) : null;

      const jobData = jobDoc && jobDoc.exists ? jobDoc.data() || {} : null;

      transaction.delete(docRef);

      if (jobData && typeof transaction.update === 'function') {
        const currentCount =
          typeof jobData.applicantCount === 'number'
            ? jobData.applicantCount
            : null;
        if (currentCount !== null) {
          transaction.update(jobRef, {
            applicantCount: Math.max(0, currentCount - 1),
            updated_at: now
          });
        }
      }

      const notificationJobTitle =
        appData.jobTitle || jobData?.title || 'the position';
      const recruiterId = jobData?.recruiterId || null;

      if (recruiterId) {
        await NotificationModel.create(
          {
            userId: recruiterId,
            jobId: appData.jobId || '',
            jobTitle: notificationJobTitle,
            message: `${appData.applicantName || 'A candidate'} withdrew their application for "${notificationJobTitle}".`,
            type: 'application_withdrawn',
            applicationId: resolvedId,
            createdAt: now
          },
          transaction
        );
      }

      await NotificationModel.create(
        {
          userId: appData.userId,
          jobId: appData.jobId || '',
          jobTitle: notificationJobTitle,
          message: `Your application for "${notificationJobTitle}" was withdrawn.`,
          type: 'application_withdrawn_confirmation',
          applicationId: resolvedId,
          createdAt: now
        },
        transaction
      );

      removedApplication = appData;
    });

    // Clean up private screening notes so orphaned notes don't persist if the user re-applies later
    try {
      const ApplicationNoteModel = require('./applicationNoteModel');
      await ApplicationNoteModel.deleteByApplication(resolvedId);
    } catch (err) {
      // Non-blocking cleanup
    }

    return removedApplication;
  }

  static async findById(id) {
    const firestore = db.getFirestore();
    if (!firestore) return null;

    const doc = await firestore
      .collection(this.COLLECTION)
      .doc(String(id))
      .get();
    if (!doc.exists) return null;
    return { id: doc.id, ...doc.data() };
  }

  // Check if candidate already applied
  static async hasUserApplied(userId, jobId) {
    const app = await this.findById(this.docId(userId, jobId));
    return Boolean(app);
  }

  // Find all applications submitted by a user, newest first
  static async findByUser(userId) {
    const firestore = db.getFirestore();
    if (!firestore) return [];

    const snapshot = await firestore
      .collection(this.COLLECTION)
      .where('userId', '==', String(userId))
      .get();

    return snapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  }

  // Find all applicants for a job
  static async findByJob(jobId) {
    const firestore = db.getFirestore();
    if (!firestore) return [];

    const snapshot = await firestore
      .collection(this.COLLECTION)
      .where('jobId', '==', String(jobId))
      .get();

    return snapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  }

  // Estimate total years of experience from profile
  static estimateExperienceYears(profile) {
    if (typeof profile?.yearsOfExperience === 'number') {
      return profile.yearsOfExperience;
    }
    if (
      profile?.yearsOfExperience &&
      !isNaN(Number(profile.yearsOfExperience))
    ) {
      return Number(profile.yearsOfExperience);
    }

    const exps = Array.isArray(profile?.workExperience)
      ? profile.workExperience
      : [];
    if (exps.length === 0) return 0;

    let total = 0;
    const currentYear = new Date().getFullYear();

    for (const exp of exps) {
      if (typeof exp.years === 'number') {
        total += exp.years;
        continue;
      }
      const text = exp.dates || exp.duration || exp.date || '';
      const match = text.match(
        /(\d{4})\s*[-–—]\s*(Present|Current|Ongoing|\d{4})/i
      );
      if (match) {
        const start = parseInt(match[1], 10);
        const end = /present|current|ongoing/i.test(match[2])
          ? currentYear
          : parseInt(match[2], 10);
        if (end >= start) {
          total += end - start || 1;
          continue;
        }
      }
      total += 1;
    }

    return total;
  }

  // Filter and sort applicants for a job posting
  static async filterByJob(jobId, filters = {}) {
    const rawApps = await this.findByJob(jobId);
    if (!rawApps || rawApps.length === 0) return [];

    // Lazy load JobSeekerModel to avoid circular dependency
    const JobSeekerModel = require('./jobSeekerModel');

    // Enrich applications with candidate profile info
    const enriched = await Promise.all(
      rawApps.map(async (app) => {
        let seeker = null;
        try {
          seeker = await JobSeekerModel.findById(app.userId);
        } catch (err) {
          // ignore error if profile fetch fails
        }
        const profile = seeker?.profile || {};
        const skills =
          Array.isArray(profile.skills) && profile.skills.length > 0
            ? profile.skills
            : profile.resumeJson?.skills?.all || [];
        const experienceYears = this.estimateExperienceYears(profile);
        const location = profile.location || profile.city || '';

        return {
          ...app,
          applicantName:
            app.applicantName ||
            [profile.firstName, profile.lastName].filter(Boolean).join(' ') ||
            'Applicant',
          applicantEmail: app.applicantEmail || seeker?.email || '',
          skills,
          experienceYears,
          location,
          headline: profile.headline || '',
          bio: profile.bio || '',
          notes: app.notes || ''
        };
      })
    );

    let results = enriched;

    // Filter by application status
    if (
      filters.status &&
      String(filters.status).trim() &&
      String(filters.status).trim().toLowerCase() !== 'all'
    ) {
      const targetStatus = String(filters.status).trim().toLowerCase();
      results = results.filter(
        (app) => (app.status || 'Applied').toLowerCase() === targetStatus
      );
    }

    // Filter by submission date range (startDate / endDate)
    if (filters.startDate && String(filters.startDate).trim()) {
      const rawStart = String(filters.startDate).trim();
      const startIso = rawStart.includes('T')
        ? new Date(rawStart).toISOString()
        : new Date(`${rawStart}T00:00:00.000Z`).toISOString();
      if (!Number.isNaN(Date.parse(startIso))) {
        results = results.filter((app) => (app.created_at || '') >= startIso);
      }
    }
    if (filters.endDate && String(filters.endDate).trim()) {
      const rawEnd = String(filters.endDate).trim();
      const endIso = rawEnd.includes('T')
        ? new Date(rawEnd).toISOString()
        : new Date(`${rawEnd}T23:59:59.999Z`).toISOString();
      if (!Number.isNaN(Date.parse(endIso))) {
        results = results.filter((app) => (app.created_at || '') <= endIso);
      }
    }

    // Filter by technical skills
    if (filters.skill) {
      const skillsArray = (
        Array.isArray(filters.skill)
          ? filters.skill
          : String(filters.skill).split(',')
      )
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      if (skillsArray.length > 0) {
        results = results.filter((app) => {
          const candidateSkills = (app.skills || []).map((s) =>
            s.toLowerCase()
          );
          return skillsArray.every((reqSkill) =>
            candidateSkills.some((candSkill) => candSkill.includes(reqSkill))
          );
        });
      }
    }

    // Filter by minimum years of experience
    if (
      filters.experience !== undefined &&
      filters.experience !== '' &&
      !isNaN(Number(filters.experience))
    ) {
      const minExp = Number(filters.experience);
      results = results.filter((app) => (app.experienceYears || 0) >= minExp);
    }

    // Filter by location
    if (filters.location && filters.location.trim()) {
      const loc = filters.location.trim().toLowerCase();
      results = results.filter((app) =>
        (app.location || '').toLowerCase().includes(loc)
      );
    }

    // Keyword search matching name, email, headline, bio, or skills
    if (filters.keyword && filters.keyword.trim()) {
      const kw = filters.keyword.trim().toLowerCase();
      results = results.filter((app) => {
        const text = [
          app.applicantName,
          app.applicantEmail,
          app.headline,
          app.bio,
          app.notes,
          app.location,
          (app.skills || []).join(' ')
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        return text.includes(kw);
      });
    }

    // Sort candidates
    const sortBy = (filters.sortBy || 'date').toLowerCase();
    const order = (filters.order || 'desc').toLowerCase();
    const modifier = order === 'asc' ? 1 : -1;

    results.sort((a, b) => {
      if (sortBy === 'name') {
        return (
          modifier *
          (a.applicantName || '').localeCompare(b.applicantName || '')
        );
      }
      if (sortBy === 'experience') {
        return modifier * ((a.experienceYears || 0) - (b.experienceYears || 0));
      }
      return modifier * (a.created_at || '').localeCompare(b.created_at || '');
    });

    return results;
  }

  // Update pipeline status
  static async updateStatus(id, status) {
    if (!this.VALID_STATUSES.includes(status)) {
      const error = new Error(
        `Invalid status "${status}". Allowed values: ${this.VALID_STATUSES.join(', ')}`
      );
      error.code = 'INVALID_STATUS';
      throw error;
    }

    const firestore = db.getFirestore();
    if (!firestore) throw new Error('Firestore database is not initialized');

    const docRef = firestore.collection(this.COLLECTION).doc(String(id));
    const doc = await docRef.get();
    if (!doc.exists) {
      const error = new Error('Application not found.');
      error.code = 'NOT_FOUND';
      throw error;
    }

    const updates = {
      status,
      updated_at: new Date().toISOString()
    };

    await docRef.update(updates);
    return { ...doc.data(), ...updates, id: doc.id };
  }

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
        batch.update(firestore.collection(this.COLLECTION).doc(String(id)), {
          status,
          updated_at: now
        });
      });
      await batch.commit();
    }
  }
  // Aggregate application analytics for a Job Seeker
  // Supports optional ISO date range filtering (startDate, endDate)
  static async getStatsByUser(userId, { startDate, endDate } = {}) {
    let applications = await this.findByUser(userId);

    // Filter by date range if provided
    if (startDate) {
      const start = startDate.includes('T')
        ? new Date(startDate).toISOString()
        : new Date(`${startDate}T00:00:00.000Z`).toISOString();
      applications = applications.filter(
        (app) => (app.created_at || '') >= start
      );
    }
    if (endDate) {
      const end = endDate.includes('T')
        ? new Date(endDate).toISOString()
        : new Date(`${endDate}T23:59:59.999Z`).toISOString();
      applications = applications.filter(
        (app) => (app.created_at || '') <= end
      );
    }

    // Initialize counts grouped by status
    const statusCounts = {
      Applied: 0,
      'Under Review': 0,
      Interview: 0,
      Offered: 0,
      Rejected: 0
    };

    const monthlyMap = {};

    applications.forEach((app) => {
      const status = this.VALID_STATUSES.includes(app.status)
        ? app.status
        : 'Applied';
      statusCounts[status] += 1;

      // Group by YYYY-MM for monthly timeline chart
      if (app.created_at) {
        const monthKey = app.created_at.slice(0, 7); // e.g., "2026-09"
        if (!monthlyMap[monthKey]) {
          monthlyMap[monthKey] = {
            month: monthKey,
            total: 0,
            Applied: 0,
            'Under Review': 0,
            Interview: 0,
            Offered: 0,
            Rejected: 0
          };
        }
        monthlyMap[monthKey].total += 1;
        monthlyMap[monthKey][status] += 1;
      }
    });

    const total = applications.length;
    // Responses = any application that moved past initial 'Applied' state
    const respondedCount =
      statusCounts['Under Review'] +
      statusCounts.Interview +
      statusCounts.Offered +
      statusCounts.Rejected;
    const interviewStageCount = statusCounts.Interview + statusCounts.Offered;

    const metrics = {
      totalSubmitted: total,
      appliedCount: statusCounts.Applied,
      underReviewCount: statusCounts['Under Review'],
      interviewInvites: statusCounts.Interview,
      offers: statusCounts.Offered,
      rejections: statusCounts.Rejected,
      responseRate:
        total > 0 ? Number(((respondedCount / total) * 100).toFixed(1)) : 0,
      interviewRate:
        total > 0
          ? Number(((interviewStageCount / total) * 100).toFixed(1))
          : 0,
      offerConversionRate:
        interviewStageCount > 0
          ? Number(
              ((statusCounts.Offered / interviewStageCount) * 100).toFixed(1)
            )
          : 0
    };

    const monthlyActivity = Object.values(monthlyMap).sort((a, b) =>
      a.month.localeCompare(b.month)
    );

    return {
      metrics,
      statusCounts,
      monthlyActivity,
      applications
    };
  }
}

module.exports = ApplicationModel;
