const db = require('../config/db');

/**
 * ApplicationNoteModel
 * Private recruiter notes on an application. Kept in their own collection so
 * applicant-facing endpoints that return application docs can never leak them.
 */
class ApplicationNoteModel {
  static COLLECTION = 'applicationNotes';
  static MAX_LENGTH = 2000;

  static async create({
    applicationId,
    companyId = null,
    authorId,
    authorName = '',
    text
  }) {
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

  static async deleteByApplication(applicationId) {
    const firestore = db.getFirestore();
    if (!firestore) return 0;

    const snapshot = await firestore
      .collection(this.COLLECTION)
      .where('applicationId', '==', String(applicationId))
      .get();

    if (snapshot.empty) return 0;

    let deleted = 0;
    for (let i = 0; i < snapshot.docs.length; i += 400) {
      const chunk = snapshot.docs.slice(i, i + 400);
      const batch = firestore.batch();
      chunk.forEach((doc) => {
        if (typeof batch.delete === 'function') {
          batch.delete(doc.ref);
        }
      });
      await batch.commit();
      deleted += chunk.length;
    }

    return deleted;
  }
}

module.exports = ApplicationNoteModel;
