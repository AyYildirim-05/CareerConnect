const test = require('node:test');
const assert = require('node:assert');
const db = require('../config/db');
const createMockFirestore = require('../config/mockFirestore');
const ConversationModel = require('../models/conversationModel');
const MessageModel = require('../models/messageModel');
const MessageController = require('../controllers/messageController');

function createMockRes() {
  return {
    statusCode: 200,
    data: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.data = payload;
      return this;
    }
  };
}

async function withMockFirestore(fn) {
  const firestore = createMockFirestore();
  const original = db.getFirestore;
  db.getFirestore = () => firestore;
  try {
    await fn(firestore);
  } finally {
    db.getFirestore = original;
  }
}

async function quietly(fn) {
  const original = console.error;
  console.error = () => {};
  try {
    await fn();
  } finally {
    console.error = original;
  }
}

const seeker = {
  id: 'user_seeker_1',
  email: 'jobseeker@careerconnect.com',
  role: 'Job Seeker'
};

const recruiter = {
  id: 'user_recruiter_1',
  email: 'recruiter@careerconnect.com',
  role: 'Recruiter'
};

const thirdUser = {
  id: 'user_other_1',
  email: 'other@careerconnect.com',
  role: 'Recruiter'
};

// ---------------------------------------------------------------------------
// ConversationModel & MessageModel — Per-User Soft Delete & Automatic Purge
// ---------------------------------------------------------------------------

test('deleteForUser soft-deletes a thread for User A while keeping conversation and messages intact for User B', async () => {
  await withMockFirestore(async () => {
    const conv = await ConversationModel.create(seeker, recruiter);
    const m1 = await MessageModel.create(conv.id, {
      senderId: seeker.id,
      body: 'Hello recruiter!'
    });
    await ConversationModel.recordMessage(conv, m1);

    const result = await ConversationModel.deleteForUser(conv.id, seeker.id);

    assert.strictEqual(result.purged, false);
    assert.strictEqual(result.deletedMessagesCount, 0);

    // Disappears immediately from User A's list
    const seekerThreads = await ConversationModel.listForUser(seeker.id);
    assert.strictEqual(seekerThreads.length, 0);

    // Remains visible with full message history for User B
    const recruiterThreads = await ConversationModel.listForUser(recruiter.id);
    assert.strictEqual(recruiterThreads.length, 1);
    assert.strictEqual(recruiterThreads[0].id, conv.id);

    const stored = await ConversationModel.findById(conv.id);
    assert.ok(stored);
    assert.deepStrictEqual(stored.deletedBy, [seeker.id]);
    assert.ok(stored.clearedAt[seeker.id]);
    assert.strictEqual(stored.unreadCounts[seeker.id], 0);

    const recruiterMessages = await MessageModel.list(conv.id);
    assert.strictEqual(recruiterMessages.length, 1);
    assert.strictEqual(recruiterMessages[0].body, 'Hello recruiter!');
  });
});

test('deleteForUser permanently purges conversation and all messages from Firestore once both participants delete it', async () => {
  await withMockFirestore(async (firestore) => {
    const conv = await ConversationModel.create(seeker, recruiter);
    await MessageModel.create(conv.id, {
      senderId: seeker.id,
      body: 'Message 1'
    });
    await MessageModel.create(conv.id, {
      senderId: recruiter.id,
      body: 'Message 2'
    });

    const first = await ConversationModel.deleteForUser(conv.id, seeker.id);
    assert.strictEqual(first.purged, false);

    const second = await ConversationModel.deleteForUser(conv.id, recruiter.id);
    assert.strictEqual(second.purged, true);
    assert.strictEqual(second.deletedMessagesCount, 2);

    // Conversation doc is permanently removed from Firestore
    const storedConv = await ConversationModel.findById(conv.id);
    assert.strictEqual(storedConv, null);

    // Messages subcollection is completely empty
    const remainingMsgs = await firestore
      .collection(ConversationModel.COLLECTION)
      .doc(conv.id)
      .collection('messages')
      .get();
    assert.strictEqual(remainingMsgs.empty, true);
  });
});

test('permanentlyDelete chunks batch deletions for threads with more than 400 messages', async () => {
  await withMockFirestore(async (firestore) => {
    const conv = await ConversationModel.create(seeker, recruiter);
    const messagesCol = firestore
      .collection(ConversationModel.COLLECTION)
      .doc(conv.id)
      .collection('messages');

    for (let i = 0; i < 425; i += 1) {
      const ref = messagesCol.doc(`msg_${i}`);
      await ref.set({
        id: `msg_${i}`,
        conversationId: conv.id,
        senderId: seeker.id,
        body: `Bulk message ${i}`,
        createdAt: new Date(Date.now() + i).toISOString()
      });
    }

    const result = await ConversationModel.permanentlyDelete(conv.id);
    assert.strictEqual(result.purged, true);
    assert.strictEqual(result.deletedMessagesCount, 425);

    const storedConv = await ConversationModel.findById(conv.id);
    assert.strictEqual(storedConv, null);

    const snap = await messagesCol.get();
    assert.strictEqual(snap.empty, true);
  });
});

test('new message after User A soft-deletes restores visibility for User A while keeping prior cleared messages hidden', async () => {
  await withMockFirestore(async (firestore) => {
    const conv = await ConversationModel.create(seeker, recruiter);
    const messagesCol = firestore
      .collection(ConversationModel.COLLECTION)
      .doc(conv.id)
      .collection('messages');

    const oldTime = '2026-01-01T10:00:00.000Z';
    await messagesCol.doc('msg_old').set({
      id: 'msg_old',
      conversationId: conv.id,
      senderId: seeker.id,
      body: 'Old message before delete',
      createdAt: oldTime
    });
    await ConversationModel.recordMessage(conv, {
      id: 'msg_old',
      senderId: seeker.id,
      body: 'Old message before delete',
      createdAt: oldTime
    });

    // User A deletes the thread
    await ConversationModel.deleteForUser(conv.id, seeker.id);
    const afterDelete = await ConversationModel.findById(conv.id);
    const clearedAt = afterDelete.clearedAt[seeker.id];

    // User B sends a brand new message strictly after User A's clearedAt
    const futureTime = new Date(Date.parse(clearedAt) + 5000).toISOString();
    const newMsg = {
      id: 'msg_new',
      conversationId: conv.id,
      senderId: recruiter.id,
      body: 'Follow-up after delete',
      createdAt: futureTime
    };
    await messagesCol.doc('msg_new').set(newMsg);
    await ConversationModel.recordMessage(afterDelete, newMsg);

    // Thread is visible again for User A
    const seekerThreads = await ConversationModel.listForUser(seeker.id);
    assert.strictEqual(seekerThreads.length, 1);

    // User A only sees the new message; User B sees both old and new messages
    const seekerMsgs = await MessageModel.list(conv.id, { clearedAt });
    assert.deepStrictEqual(
      seekerMsgs.map((m) => m.body),
      ['Follow-up after delete']
    );

    const recruiterMsgs = await MessageModel.list(conv.id);
    assert.deepStrictEqual(
      recruiterMsgs.map((m) => m.body),
      ['Old message before delete', 'Follow-up after delete']
    );
  });
});

test('clearHistoryForUser soft-deletes shared threads, permanently purges mutually deleted threads, and preserves unrelated users', async () => {
  await withMockFirestore(async () => {
    // Thread 1: seeker <-> recruiter (only seeker will clear -> soft delete)
    const conv1 = await ConversationModel.create(seeker, recruiter);
    await MessageModel.create(conv1.id, {
      senderId: seeker.id,
      body: 'Conv1 msg'
    });

    // Thread 2: seeker <-> thirdUser (thirdUser already deleted -> clearing by seeker permanently purges)
    const conv2 = await ConversationModel.create(seeker, thirdUser);
    await MessageModel.create(conv2.id, {
      senderId: thirdUser.id,
      body: 'Conv2 msg 1'
    });
    await MessageModel.create(conv2.id, {
      senderId: seeker.id,
      body: 'Conv2 msg 2'
    });
    await ConversationModel.deleteForUser(conv2.id, thirdUser.id);

    // Thread 3: recruiter <-> thirdUser (unrelated to seeker -> untouched)
    const conv3 = await ConversationModel.create(recruiter, thirdUser);

    const result = await ConversationModel.clearHistoryForUser(seeker.id);

    assert.strictEqual(result.clearedCount, 2);
    assert.strictEqual(result.softDeletedCount, 1);
    assert.strictEqual(result.purgedCount, 1);
    assert.strictEqual(result.deletedMessagesCount, 2);

    // Seeker now has 0 visible threads
    assert.strictEqual(
      (await ConversationModel.listForUser(seeker.id)).length,
      0
    );

    // Conv1 still exists for recruiter; Conv2 is permanently gone; Conv3 is untouched
    assert.ok(await ConversationModel.findById(conv1.id));
    assert.strictEqual(await ConversationModel.findById(conv2.id), null);
    assert.ok(await ConversationModel.findById(conv3.id));
    assert.strictEqual(
      (await ConversationModel.listForUser(recruiter.id)).length,
      2
    );
  });
});

// ---------------------------------------------------------------------------
// MessageController Endpoints — DELETE /api/conversations/:id & DELETE /api/conversations
// ---------------------------------------------------------------------------

test('MessageController.deleteConversation returns 404 when thread does not exist and 403 for non-participants', async () => {
  await withMockFirestore(async () => {
    const conv = await ConversationModel.create(seeker, recruiter);

    const res404 = createMockRes();
    await MessageController.deleteConversation(
      { user: { id: seeker.id }, params: { id: 'nonexistent_id' } },
      res404
    );
    assert.strictEqual(res404.statusCode, 404);

    const res403 = createMockRes();
    await MessageController.deleteConversation(
      { user: { id: thirdUser.id }, params: { id: conv.id } },
      res403
    );
    assert.strictEqual(res403.statusCode, 403);
  });
});

test('MessageController.deleteConversation returns 200 on soft delete, blocks subsequent access for caller, and purges when second user deletes', async () => {
  await withMockFirestore(async () => {
    const conv = await ConversationModel.create(seeker, recruiter);
    await MessageModel.create(conv.id, {
      senderId: seeker.id,
      body: 'Controller test message'
    });

    // User A deletes -> 200 soft delete
    const res1 = createMockRes();
    await MessageController.deleteConversation(
      { user: { id: seeker.id }, params: { id: conv.id } },
      res1
    );
    assert.strictEqual(res1.statusCode, 200);
    assert.strictEqual(res1.data.purged, false);
    assert.strictEqual(res1.data.conversationId, conv.id);

    // User A trying to read messages or delete again gets 404
    const resReadDeleted = createMockRes();
    await MessageController.getMessages(
      { user: { id: seeker.id }, params: { id: conv.id }, query: {} },
      resReadDeleted
    );
    assert.strictEqual(resReadDeleted.statusCode, 404);

    // User B can still read messages
    const resRecruiterRead = createMockRes();
    await MessageController.getMessages(
      { user: { id: recruiter.id }, params: { id: conv.id }, query: {} },
      resRecruiterRead
    );
    assert.strictEqual(resRecruiterRead.statusCode, 200);
    assert.strictEqual(resRecruiterRead.data.messages.length, 1);

    // User B deletes -> 200 permanent purge
    const res2 = createMockRes();
    await MessageController.deleteConversation(
      { user: { id: recruiter.id }, params: { id: conv.id } },
      res2
    );
    assert.strictEqual(res2.statusCode, 200);
    assert.strictEqual(res2.data.purged, true);
    assert.strictEqual(res2.data.deletedMessagesCount, 1);
  });
});

test('MessageController.startConversation restores a soft-deleted thread without leaking stale lastMessage preview', async () => {
  await withMockFirestore(async (firestore) => {
    await firestore.collection('users').doc(seeker.id).set(seeker);
    await firestore.collection('users').doc(recruiter.id).set(recruiter);

    const conv = await ConversationModel.create(seeker, recruiter);
    const oldTime = '2026-01-01T10:00:00.000Z';
    await firestore
      .collection(ConversationModel.COLLECTION)
      .doc(conv.id)
      .collection('messages')
      .doc('old_msg')
      .set({
        id: 'old_msg',
        conversationId: conv.id,
        senderId: seeker.id,
        body: 'Stale preview text',
        createdAt: oldTime
      });
    await ConversationModel.recordMessage(conv, {
      id: 'old_msg',
      senderId: seeker.id,
      body: 'Stale preview text',
      createdAt: oldTime
    });

    // Seeker deletes the thread
    await ConversationModel.deleteForUser(conv.id, seeker.id);

    // Seeker starts a fresh conversation with recruiter without a first message
    const res = createMockRes();
    await MessageController.startConversation(
      {
        user: { id: seeker.id },
        body: { recipientEmail: recruiter.email, message: '' }
      },
      res
    );

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.data.conversation.id, conv.id);
    assert.strictEqual(res.data.conversation.lastMessage, null);
  });
});

test('MessageController.clearHistory returns 200 for empty and populated histories and 500 on DB errors', async () => {
  await withMockFirestore(async () => {
    const emptyRes = createMockRes();
    await MessageController.clearHistory({ user: { id: seeker.id } }, emptyRes);
    assert.strictEqual(emptyRes.statusCode, 200);
    assert.strictEqual(emptyRes.data.clearedCount, 0);

    await ConversationModel.create(seeker, recruiter);
    const populatedRes = createMockRes();
    await MessageController.clearHistory(
      { user: { id: seeker.id } },
      populatedRes
    );
    assert.strictEqual(populatedRes.statusCode, 200);
    assert.strictEqual(populatedRes.data.clearedCount, 1);
  });

  const originalClear = ConversationModel.clearHistoryForUser;
  ConversationModel.clearHistoryForUser = async () => {
    throw new Error('Firestore unavailable');
  };
  try {
    await quietly(async () => {
      const errRes = createMockRes();
      await MessageController.clearHistory({ user: { id: seeker.id } }, errRes);
      assert.strictEqual(errRes.statusCode, 500);
      assert.strictEqual(
        errRes.data.error,
        'Failed to clear conversation history.'
      );
    });
  } finally {
    ConversationModel.clearHistoryForUser = originalClear;
  }
});
