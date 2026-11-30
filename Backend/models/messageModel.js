const db = require('../config/db');
const ConversationModel = require('./conversationModel');

const BATCH_DELETE_LIMIT = 400;

/**
 * MessageModel
 * Firestore subcollection: `conversations/{conversationId}/messages`
 * Document shape: { id, conversationId, senderId, body, createdAt (ISO string) }
 */
class MessageModel {
  static messagesCol(conversationId) {
    const firestore = db.getFirestore();
    if (!firestore) throw new Error('Firestore database is not initialized');
    return firestore
      .collection(ConversationModel.COLLECTION)
      .doc(String(conversationId))
      .collection('messages');
  }

  static async create(conversationId, { senderId, body }) {
    const ref = this.messagesCol(conversationId).doc();
    const message = {
      id: ref.id,
      conversationId,
      senderId,
      body,
      createdAt: new Date().toISOString()
    };
    await ref.set(message);
    return message;
  }

  /**
   * Chronological history (oldest first).
   * @param {string} conversationId
   * @param {Object} [opts]
   * @param {string} [opts.after] - ISO timestamp; only return newer messages (used for polling)
   * @param {string} [opts.clearedAt] - ISO timestamp when this user last deleted/cleared the thread
   */
  static async list(conversationId, { after, clearedAt } = {}) {
    let since = after || null;
    if (clearedAt && (!since || clearedAt > since)) {
      since = clearedAt;
    }

    let query = this.messagesCol(conversationId).orderBy('createdAt', 'asc');
    if (since) query = query.where('createdAt', '>', since);
    const snap = await query.get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  /**
   * Permanently batch-delete all messages in a conversation's subcollection.
   * Respects Firestore's 500-operation WriteBatch limit by chunking deletes.
   * @param {string} conversationId
   * @returns {Promise<number>} Number of deleted message documents
   */
  static async deleteAllForConversation(conversationId) {
    const firestore = db.getFirestore();
    if (!firestore) throw new Error('Firestore database is not initialized');

    const col = this.messagesCol(conversationId);
    const snap = await col.get();
    if (snap.empty) return 0;

    let deletedCount = 0;
    for (let i = 0; i < snap.docs.length; i += BATCH_DELETE_LIMIT) {
      const chunk = snap.docs.slice(i, i + BATCH_DELETE_LIMIT);
      const batch = firestore.batch();
      chunk.forEach((doc) => {
        batch.delete(doc.ref || col.doc(doc.id));
      });
      await batch.commit();
      deletedCount += chunk.length;
    }

    return deletedCount;
  }
}

module.exports = MessageModel;
