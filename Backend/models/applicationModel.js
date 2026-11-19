const db = require('../config/db');

/**
 * ApplicationModel
 * Tracks job seeker applications and status (Applied, Interview, Offered, Rejected)
 */
class ApplicationModel {
  static COLLECTION = 'applications';

  static STATUS = {
    APPLIED: 'Applied',
    INTERVIEW: 'Interview',
    OFFERED: 'Offered',
    REJECTED: 'Rejected'
  };

  static VALID_STATUSES = ['Applied', 'Interview', 'Offered', 'Rejected'];

  // Compound key so a user can't apply to the same job twice
  static docId(userId, jobId) {
    return `${String(userId)}_${String(jobId)}`;
  }

  // Create a new application
  static async create({
    userId,
    jobId,
    resumeUrl = null,
    companyId = null,
    jobTitle = '',
    companyName = '',
    applicantName = '',
    applicantEmail = ''
  }) {
    const firestore = db.getFirestore();
    if (!firestore) throw new Error('Firestore database is not initialized');

    const id = this.docId(userId, jobId);
    const docRef = firestore.collection(this.COLLECTION).doc(id);

    const existing = await docRef.get();
    if (existing.exists) {
      const error = new Error('You have already applied for this job.');
      error.code = 'DUPLICATE_APPLICATION';
      throw error;
    }

    const now = new Date().toISOString();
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
      created_at: now,
      updated_at: now
    };

    await docRef.set(data);
    return data;
  }

  static async findById(id) {
    const firestore = db.getFirestore();
    if (!firestore) return null;

    const doc = await firestore.collection(this.COLLECTION).doc(String(id)).get();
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
    if (profile?.yearsOfExperience && !isNaN(Number(profile.yearsOfExperience))) {
      return Number(profile.yearsOfExperience);
    }

    const exps = Array.isArray(profile?.workExperience) ? profile.workExperience : [];
    if (exps.length === 0) return 0;

    let total = 0;
    const currentYear = new Date().getFullYear();

    for (const exp of exps) {
      if (typeof exp.years === 'number') {
        total += exp.years;
        continue;
      }
      const text = exp.dates || exp.duration || exp.date || '';
      const match = text.match(/(\d{4})\s*[-–—]\s*(Present|Current|Ongoing|\d{4})/i);
      if (match) {
        const start = parseInt(match[1], 10);
        const end = /present|current|ongoing/i.test(match[2]) ? currentYear : parseInt(match[2], 10);
        if (end >= start) {
          total += (end - start) || 1;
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
        const skills = Array.isArray(profile.skills) && profile.skills.length > 0
          ? profile.skills
          : (profile.resumeJson?.skills?.all || []);
        const experienceYears = this.estimateExperienceYears(profile);
        const location = profile.location || profile.city || '';

        return {
          ...app,
          applicantName: app.applicantName || [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Applicant',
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

    // Filter by technical skills
    if (filters.skill) {
      const skillsArray = (Array.isArray(filters.skill) ? filters.skill : String(filters.skill).split(','))
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      if (skillsArray.length > 0) {
        results = results.filter((app) => {
          const candidateSkills = (app.skills || []).map((s) => s.toLowerCase());
          return skillsArray.every((reqSkill) =>
            candidateSkills.some((candSkill) => candSkill.includes(reqSkill))
          );
        });
      }
    }

    // Filter by minimum years of experience
    if (filters.experience !== undefined && filters.experience !== '' && !isNaN(Number(filters.experience))) {
      const minExp = Number(filters.experience);
      results = results.filter((app) => (app.experienceYears || 0) >= minExp);
    }

    // Filter by location
    if (filters.location && filters.location.trim()) {
      const loc = filters.location.trim().toLowerCase();
      results = results.filter((app) => (app.location || '').toLowerCase().includes(loc));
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
        ].filter(Boolean).join(' ').toLowerCase();

        return text.includes(kw);
      });
    }

    // Sort candidates
    const sortBy = (filters.sortBy || 'date').toLowerCase();
    const order = (filters.order || 'desc').toLowerCase();
    const modifier = order === 'asc' ? 1 : -1;

    results.sort((a, b) => {
      if (sortBy === 'name') {
        return modifier * (a.applicantName || '').localeCompare(b.applicantName || '');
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
      const error = new Error(`Invalid status "${status}". Allowed values: ${this.VALID_STATUSES.join(', ')}`);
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
}

module.exports = ApplicationModel;
