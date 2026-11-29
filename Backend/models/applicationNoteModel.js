const db = require('../config/db');

/**
 * ApplicationNoteModel
 * Private recruiter notes on an application. Kept in their own collection so
 * applicant-facing endpoints that return application docs can never leak them.
 */
class ApplicationNoteModel {
  static COLLECTION = 'applicationNotes';
  static MAX_LENGTH = 2000;

  static async create({ applicationId, companyId = null, authorId, authorName = '', text }) {
    const firestore = db.getFirestore();
    if (!firestore) throw new Error('Firestore database is not initialized');

    const docRef = firestore.collection(this.COLLECTION).doc();
    const note = {
      id: docRef.id,
      applicationId: String(applicationId),
      companyId: companyId ? String(companyId) : null,
      authorId: String(authorId),
      authorName,
      text,
      created_at: new Date().toISOString()
    };

    await docRef.set(note);
    return note;
  }

  // Oldest first so the notes read like a conversation
  static async findByApplication(applicationId) {
    const firestore = db.getFirestore();
    if (!firestore) return [];

    const snapshot = await firestore
      .collection(this.COLLECTION)
      .where('applicationId', '==', String(applicationId))
      .get();

    return snapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
  }
}

module.exports = ApplicationNoteModel;
