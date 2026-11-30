const admin = require('firebase-admin');
const db = require('../config/db');

const BATCH_OPERATION_LIMIT = 400;

/**
 * ConversationModel
 * Firestore collection: `conversations`
 * Messages live in the subcollection `conversations/{id}/messages` (see messageModel.js),
 * which lets us order by createdAt without needing a composite index.
 *
 * Document shape:
 * {
 *   id, participantIds: [userIdA, userIdB],
 *   participants: { [userId]: { email, role } },
 *   createdBy, lastMessage: { body, senderId, createdAt } | null,
 *   lastMessageAt: ISO string | null,
 *   unreadCounts: { [userId]: number },
 *   deletedBy: [userId],
 *   clearedAt: { [userId]: ISO string },
 *   created_at, updated_at
 * }
 */
class ConversationModel {
  static COLLECTION = 'conversations';

  static col() {
    const firestore = db.getFirestore();
    if (!firestore) throw new Error('Firestore database is not initialized');
    return firestore.collection(this.COLLECTION);
  }

  static isDeletedForUser(conversation, userId) {
    return (
      Array.isArray(conversation?.deletedBy) &&
      conversation.deletedBy.includes(userId)
    );
  }

  static async findById(id) {
    if (!id) return null;
    const doc = await this.col().doc(String(id)).get();
    return doc.exists ? { id: doc.id, ...doc.data() } : null;
  }

  /** Find the existing 1-to-1 thread between two users (if any). */
  static async findBetween(userIdA, userIdB) {
    const snap = await this.col()
      .where('participantIds', 'array-contains', userIdA)
      .get();
    const doc = snap.docs.find((d) =>
      d.data().participantIds.includes(userIdB)
    );
    return doc ? { id: doc.id, ...doc.data() } : null;
  }

  static async create(creator, recipient) {
    const ref = this.col().doc();
    const now = new Date().toISOString();
    const data = {
      id: ref.id,
      participantIds: [creator.id, recipient.id],
      participants: {
        [creator.id]: { email: creator.email, role: creator.role },
        [recipient.id]: { email: recipient.email, role: recipient.role }
      },
      createdBy: creator.id,
      lastMessage: null,
      lastMessageAt: null,
      unreadCounts: { [creator.id]: 0, [recipient.id]: 0 },
      deletedBy: [],
      clearedAt: {},
      created_at: now,
      updated_at: now
    };
    await ref.set(data);
    return data;
  }

  /** All visible threads for a user (excluding soft-deleted ones), most recent activity first. */
  static async listForUser(userId) {
    const snap = await this.col()
      .where('participantIds', 'array-contains', userId)
      .get();
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((c) => !this.isDeletedForUser(c, userId))
      .sort((a, b) =>
        (b.lastMessageAt || b.created_at).localeCompare(
          a.lastMessageAt || a.created_at
        )
      );
  }

  /**
   * Update preview, bump unread counter for everyone except the sender,
   * and restore visibility if a participant had previously soft-deleted the thread
   * (while preserving their `clearedAt` cutoff so prior deleted messages stay hidden).
   */
  static async recordMessage(conversation, message) {
    const updates = {
      lastMessage: {
        body: message.body,
        senderId: message.senderId,
        createdAt: message.createdAt
      },
      lastMessageAt: message.createdAt,
      updated_at: message.createdAt
    };
    if (
      Array.isArray(conversation.deletedBy) &&
      conversation.deletedBy.length > 0
    ) {
      updates.deletedBy = [];
    }
    conversation.participantIds
      .filter((id) => id !== message.senderId)
      .forEach((id) => {
        updates[`unreadCounts.${id}`] = admin.firestore.FieldValue.increment(1);
      });
    await this.col().doc(conversation.id).update(updates);
  }

  static async markRead(conversationId, userId) {
    await this.col()
      .doc(conversationId)
      .update({ [`unreadCounts.${userId}`]: 0 });
  }

  /**
   * Unhide a soft-deleted thread for a user who explicitly starts a new chat with the same recipient.
   * Keeps `clearedAt[userId]` intact so previously deleted messages remain hidden for that user.
   */
  static async restoreForUser(conversationId, userId) {
    const existing = await this.findById(conversationId);
    if (!existing || !this.isDeletedForUser(existing, userId)) {
      return existing;
    }

    const nextDeletedBy = existing.deletedBy.filter((id) => id !== userId);
    const now = new Date().toISOString();
    await this.col().doc(String(conversationId)).update({
      deletedBy: nextDeletedBy,
      updated_at: now
    });
    return this.findById(conversationId);
  }

  /**
   * Permanently remove a conversation document and all documents in its `messages` subcollection.
   * Uses Firestore WriteBatch chunked below the 500-operation limit.
   */
  static async permanentlyDelete(conversationId) {
    const firestore = db.getFirestore();
    if (!firestore) throw new Error('Firestore database is not initialized');

    const convRef = this.col().doc(String(conversationId));
    const messagesCol = convRef.collection('messages');
    const msgSnap = await messagesCol.get();
    const messageDocs = msgSnap.docs || [];

    let deletedMessagesCount = 0;

    if (messageDocs.length === 0) {
      const batch = firestore.batch();
      batch.delete(convRef);
      await batch.commit();
      return {
        conversationId: String(conversationId),
        purged: true,
        deletedMessagesCount: 0
      };
    }

    for (let i = 0; i < messageDocs.length; i += BATCH_OPERATION_LIMIT) {
      const chunk = messageDocs.slice(i, i + BATCH_OPERATION_LIMIT);
      const isLastChunk = i + BATCH_OPERATION_LIMIT >= messageDocs.length;
      const batch = firestore.batch();

      chunk.forEach((doc) => {
        batch.delete(doc.ref || messagesCol.doc(doc.id));
      });

      if (isLastChunk) {
        batch.delete(convRef);
      }

      await batch.commit();
      deletedMessagesCount += chunk.length;
    }

    return {
      conversationId: String(conversationId),
      purged: true,
      deletedMessagesCount
    };
  }

  /**
   * Delete a single conversation thread for a specific user (Task 31.1).
   * - Adds `userId` to `deletedBy` and records `clearedAt[userId]` so the thread disappears
   *   immediately for this user while preserving the other participant's conversation logs.
   * - When ALL participants have deleted the thread, permanently purges the conversation
   *   document and its entire `messages` subcollection from Firestore.
   */
  static async deleteForUser(conversationId, userId) {
    const conversation = await this.findById(conversationId);
    if (!conversation) return null;

    const existingDeletedBy = Array.isArray(conversation.deletedBy)
      ? conversation.deletedBy
      : [];
    const nextDeletedBy = Array.from(new Set([...existingDeletedBy, userId]));
    const participantIds = Array.isArray(conversation.participantIds)
      ? conversation.participantIds
      : [];

    const allParticipantsDeleted =
      participantIds.length > 0 &&
      participantIds.every((id) => nextDeletedBy.includes(id));

    if (allParticipantsDeleted) {
      return this.permanentlyDelete(conversation.id);
    }

    const now = new Date().toISOString();
    const nextClearedAt = {
      ...(conversation.clearedAt || {}),
      [userId]: now
    };
    const nextUnreadCounts = {
      ...(conversation.unreadCounts || {}),
      [userId]: 0
    };

    await this.col().doc(conversation.id).update({
      deletedBy: nextDeletedBy,
      clearedAt: nextClearedAt,
      unreadCounts: nextUnreadCounts,
      updated_at: now
    });

    return {
      conversationId: conversation.id,
      purged: false,
      deletedMessagesCount: 0
    };
  }

  /**
   * Batch-clear all visible conversations for a user (Task 31.1).
   * - Soft-deletes threads still active for another participant using chunked Firestore WriteBatches.
   * - Permanently purges threads (and their `messages` subcollections) where all participants
   *   have now deleted the thread.
   */
  static async clearHistoryForUser(userId) {
    const firestore = db.getFirestore();
    if (!firestore) throw new Error('Firestore database is not initialized');

    const visibleConversations = await this.listForUser(userId);
    if (visibleConversations.length === 0) {
      return {
        clearedCount: 0,
        softDeletedCount: 0,
        purgedCount: 0,
        deletedMessagesCount: 0,
        clearedIds: []
      };
    }

    const toSoftDelete = [];
    const toPurge = [];
    const now = new Date().toISOString();

    for (const conversation of visibleConversations) {
      const existingDeletedBy = Array.isArray(conversation.deletedBy)
        ? conversation.deletedBy
        : [];
      const nextDeletedBy = Array.from(new Set([...existingDeletedBy, userId]));
      const participantIds = Array.isArray(conversation.participantIds)
        ? conversation.participantIds
        : [];

      const allParticipantsDeleted =
        participantIds.length > 0 &&
        participantIds.every((id) => nextDeletedBy.includes(id));

      if (allParticipantsDeleted) {
        toPurge.push(conversation);
      } else {
        toSoftDelete.push({ conversation, nextDeletedBy });
      }
    }

    for (let i = 0; i < toSoftDelete.length; i += BATCH_OPERATION_LIMIT) {
      const chunk = toSoftDelete.slice(i, i + BATCH_OPERATION_LIMIT);
      const batch = firestore.batch();

      chunk.forEach(({ conversation, nextDeletedBy }) => {
        const ref = this.col().doc(conversation.id);
        batch.update(ref, {
          deletedBy: nextDeletedBy,
          clearedAt: {
            ...(conversation.clearedAt || {}),
            [userId]: now
          },
          unreadCounts: {
            ...(conversation.unreadCounts || {}),
            [userId]: 0
          },
          updated_at: now
        });
      });

      await batch.commit();
    }

    let deletedMessagesCount = 0;
    for (const conversation of toPurge) {
      const result = await this.permanentlyDelete(conversation.id);
      deletedMessagesCount += result.deletedMessagesCount;
    }

    return {
      clearedCount: visibleConversations.length,
      softDeletedCount: toSoftDelete.length,
      purgedCount: toPurge.length,
      deletedMessagesCount,
      clearedIds: visibleConversations.map((c) => c.id)
    };
  }
}

module.exports = ConversationModel;
