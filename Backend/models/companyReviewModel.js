
const db = require('../config/db');
const crypto = require('crypto');

const ApplicationModel = require('./applicationModel');
const JobPostingModel = require('./jobPostingModel');
const CompanyModel = require('./companyModel');

class CompanyReviewModel {
  static COLLECTION = 'company_reviews';
  static LOCK_COLLECTION = 'company_review_locks';

  static MIN_DIFFICULTY = 1;
  static MAX_DIFFICULTY = 5;
  static MAX_ROUNDS = 50;
  static MAX_NOTES_LENGTH = 3000;

  static getFirestore() {
    const firestore = db.getFirestore();

    if (!firestore) {
      throw new Error(
        'Firestore database is not initialized'
      );
    }

    return firestore;
  }

  static getCollection() {
    return this.getFirestore().collection(
      this.COLLECTION
    );
  }

  static createError(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
  }

  /**
   * Return only fields permitted in public responses.
   */
  static toPublic(review) {
    return {
      id: review.id,
      companyId: review.companyId,
      difficulty: review.difficulty,
      roundCount: review.roundCount,
      notes: review.notes,
      created_at: review.created_at,
      updated_at: review.updated_at
    };
  }

  /**
   * Validate review fields.
   */
  static validate(fields = {}) {
    const errors = {};

    const difficulty = fields.difficulty;
    const roundCount = fields.roundCount;

    const notes =
      typeof fields.notes === 'string'
        ? fields.notes.trim()
        : '';

    if (
      !Number.isInteger(difficulty) ||
      difficulty < this.MIN_DIFFICULTY ||
      difficulty > this.MAX_DIFFICULTY
    ) {
      errors.difficulty =
        'Difficulty must be an integer between 1 and 5.';
    }

    if (
      !Number.isInteger(roundCount) ||
      roundCount < 1 ||
      roundCount > this.MAX_ROUNDS
    ) {
      errors.roundCount =
        `Round count must be between 1 and ${this.MAX_ROUNDS}.`;
    }

    if (!notes) {
      errors.notes =
        'Interview process notes are required.';
    } else if (
      notes.length > this.MAX_NOTES_LENGTH
    ) {
      errors.notes =
        `Notes must not exceed ${this.MAX_NOTES_LENGTH} characters.`;
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors,
      fields: {
        difficulty,
        roundCount,
        notes
      }
    };
  }

  static validateOrThrow(fields) {
    const validation = this.validate(fields);

    if (!validation.valid) {
      const error = this.createError(
        'VALIDATION_ERROR',
        'Invalid review information.'
      );

      error.errors = validation.errors;
      throw error;
    }

    return validation.fields;
  }

  /**
   * Generate an opaque public review ID.
   */
  static generateId() {
    return crypto.randomUUID();
  }

  /**
   * Generate a private duplicate-prevention key.
   * Never expose this key through public endpoints.
   */
  static generateLockId(applicationId) {
    return crypto
      .createHash('sha256')
      .update(String(applicationId))
      .digest('hex');
  }

  /**
   * Support duplicate detection for reviews created
   * before the random-ID implementation.
   */
  static generateLegacyId(userId, applicationId) {
    return crypto
      .createHash('sha256')
      .update(
        JSON.stringify([
          String(userId),
          String(applicationId)
        ])
      )
      .digest('hex');
  }

  static getLockRef(applicationId) {
    return this.getFirestore()
      .collection(this.LOCK_COLLECTION)
      .doc(this.generateLockId(applicationId));
  }

  /**
   * Create an anonymous interview review.
   *
   * Application ownership, interview status,
   * company association and duplicate prevention
   * are checked within the same transaction.
   */
  static async create({
    companyId,
    userId,
    applicationId,
    fields
  }) {
    const validatedFields =
      this.validateOrThrow(fields);

    if (!companyId || !userId || !applicationId) {
      throw this.createError(
        'VALIDATION_ERROR',
        'Company, user and application are required.'
      );
    }

    const firestore = this.getFirestore();

    const id = this.generateId();

    const docRef = this.getCollection().doc(id);

    const lockRef = this.getLockRef(applicationId);

    const legacyRef = this.getCollection().doc(
      this.generateLegacyId(userId, applicationId)
    );

    const applicationRef = firestore
      .collection(ApplicationModel.COLLECTION)
      .doc(String(applicationId));

    const companyRef = firestore
      .collection(CompanyModel.COLLECTION)
      .doc(String(companyId));

    const now = new Date().toISOString();

    const review = {
      id,
      companyId: String(companyId),
      userId: String(userId),
      applicationId: String(applicationId),
      ...validatedFields,
      created_at: now,
      updated_at: now
    };

    await firestore.runTransaction(
      async transaction => {
        const applicationDoc =
          await transaction.get(applicationRef);

        const companyDoc =
          await transaction.get(companyRef);

        const existingLock =
          await transaction.get(lockRef);

        const legacyReview =
          await transaction.get(legacyRef);

        if (!applicationDoc.exists) {
          throw this.createError(
            'NOT_FOUND',
            'Application not found.'
          );
        }

        if (!companyDoc.exists) {
          throw this.createError(
            'NOT_FOUND',
            'Company not found.'
          );
        }

        const application = applicationDoc.data();

        if (
          String(application.userId) !==
          String(userId)
        ) {
          throw this.createError(
            'FORBIDDEN',
            'You can only review your own interviews.'
          );
        }

        if (application.status !== 'Interview') {
          throw this.createError(
            'FORBIDDEN',
            'Only applications with Interview status can be reviewed.'
          );
        }

        let applicationCompanyId =
          application.companyId;

        // Support older applications without companyId.
        if (!applicationCompanyId && application.jobId) {
          const jobRef = firestore
            .collection(JobPostingModel.COLLECTION)
            .doc(String(application.jobId));

          const jobDoc =
            await transaction.get(jobRef);

          if (jobDoc.exists) {
            applicationCompanyId =
              jobDoc.data().companyId;
          }
        }

        if (
          !applicationCompanyId ||
          String(applicationCompanyId) !==
            String(companyId)
        ) {
          throw this.createError(
            'FORBIDDEN',
            'This application does not belong to the selected company.'
          );
        }

        if (
          existingLock.exists ||
          legacyReview.exists
        ) {
          throw this.createError(
            'DUPLICATE_REVIEW',
            'You have already reviewed this interview.'
          );
        }

        transaction.set(docRef, review);

        transaction.set(lockRef, {
          reviewId: id,
          created_at: now
        });
      }
    );

    return review;
  }

  /**
   * Find a review by ID.
   * Internal use only.
   */
  static async findById(id) {
    if (!id) return null;

    const doc = await this.getCollection()
      .doc(String(id))
      .get();

    if (!doc.exists) return null;

    return {
      ...doc.data(),
      id: doc.id
    };
  }

  /**
   * Find reviews for a company.
   */
  static async findByCompany(companyId) {
    const snapshot = await this.getCollection()
      .where(
        'companyId',
        '==',
        String(companyId)
      )
      .get();

    return snapshot.docs
      .map(doc => ({
        ...doc.data(),
        id: doc.id
      }))
      .sort((a, b) =>
        (b.created_at || '').localeCompare(
          a.created_at || ''
        )
      );
  }

  /**
   * Find reviews owned by a user.
   * Internal or authenticated owner use only.
   */
  static async findByUser(userId) {
    const snapshot = await this.getCollection()
      .where(
        'userId',
        '==',
        String(userId)
      )
      .get();

    return snapshot.docs.map(doc => ({
      ...doc.data(),
      id: doc.id
    }));
  }

  /**
   * Update an existing review.
   */
  static async update(id, userId, fields) {
    const validatedFields =
      this.validateOrThrow(fields);

    const firestore = this.getFirestore();

    const docRef = this.getCollection().doc(
      String(id)
    );

    return firestore.runTransaction(
      async transaction => {
        const doc = await transaction.get(docRef);

        if (!doc.exists) {
          throw this.createError(
            'NOT_FOUND',
            'Review not found.'
          );
        }

        const review = doc.data();

        if (
          String(review.userId) !== String(userId)
        ) {
          throw this.createError(
            'FORBIDDEN',
            'You can only edit your own reviews.'
          );
        }

        const updates = {
          ...validatedFields,
          updated_at: new Date().toISOString()
        };

        transaction.update(docRef, updates);

        return {
          ...review,
          ...updates,
          id: doc.id
        };
      }
    );
  }

  /**
   * Delete an existing review and release its lock.
   */
  static async delete(id, userId) {
    const firestore = this.getFirestore();

    const docRef = this.getCollection().doc(
      String(id)
    );

    await firestore.runTransaction(
      async transaction => {
        const doc = await transaction.get(docRef);

        if (!doc.exists) {
          throw this.createError(
            'NOT_FOUND',
            'Review not found.'
          );
        }

        const review = doc.data();

        if (
          String(review.userId) !== String(userId)
        ) {
          throw this.createError(
            'FORBIDDEN',
            'You can only delete your own reviews.'
          );
        }

        let lockRef = null;
        let lockDoc = null;

        if (review.applicationId) {
          lockRef = this.getLockRef(
            review.applicationId
          );

          lockDoc =
            await transaction.get(lockRef);
        }

        transaction.delete(docRef);

        if (
          lockDoc &&
          lockDoc.exists &&
          String(lockDoc.data().reviewId) ===
            String(id)
        ) {
          transaction.delete(lockRef);
        }
      }
    );

    return true;
  }
}

module.exports = CompanyReviewModel;
