const test = require('node:test');
const assert = require('node:assert');
const db = require('../config/db');
const createMockFirestore = require('../config/mockFirestore');
const NotificationModel = require('../models/notificationModel');
const NotificationController = require('../controllers/notificationController');
const DeadlineService = require('../services/deadlineService');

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

test('NotificationController lists, marks read, marks all read, and clears notifications', async (t) => {
  t.mock.method(NotificationModel, 'findByUser', async (userId) => [
    { id: 'n1', userId, message: 'Status updated', isRead: false }
  ]);
  t.mock.method(NotificationModel, 'markAsRead', async (id, userId) =>
    id === 'n1' ? { id, userId, isRead: true } : null
  );
  t.mock.method(NotificationModel, 'markAllAsRead', async () => {});
  t.mock.method(NotificationModel, 'clearAllForUser', async () => {});

  const listRes = createMockRes();
  await NotificationController.list({ user: { id: 'u1' } }, listRes);
  assert.strictEqual(listRes.statusCode, 200);
  assert.strictEqual(listRes.data.notifications.length, 1);

  const readRes = createMockRes();
  await NotificationController.markRead(
    { user: { id: 'u1' }, params: { id: 'n1' } },
    readRes
  );
  assert.strictEqual(readRes.statusCode, 200);
  assert.strictEqual(readRes.data.notification.isRead, true);

  const notFoundRes = createMockRes();
  await NotificationController.markRead(
    { user: { id: 'u1' }, params: { id: 'missing' } },
    notFoundRes
  );
  assert.strictEqual(notFoundRes.statusCode, 404);

  const allReadRes = createMockRes();
  await NotificationController.markAllRead({ user: { id: 'u1' } }, allReadRes);
  assert.strictEqual(allReadRes.statusCode, 200);

  const clearRes = createMockRes();
  await NotificationController.clearAll({ user: { id: 'u1' } }, clearRes);
  assert.strictEqual(clearRes.statusCode, 200);
});

test('NotificationController returns 500 when NotificationModel throws', async (t) => {
  t.mock.method(NotificationModel, 'findByUser', async () => {
    throw new Error('DB down');
  });

  const res = createMockRes();
  await NotificationController.list({ user: { id: 'u1' } }, res);
  assert.strictEqual(res.statusCode, 500);
});

test('DeadlineService.checkExpiringSavedJobs notifies users who saved jobs expiring in window', async (t) => {
  const mockFs = createMockFirestore();
  t.mock.method(db, 'getFirestore', () => mockFs);

  const created = [];
  t.mock.method(NotificationModel, 'create', async (payload) => {
    created.push(payload);
    return payload;
  });

  const in30Days = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000
  ).toISOString();
  const in5Days = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();

  await mockFs.collection('jobPostings').doc('job-soon').set({
    title: 'Cloud Engineer',
    expiresAt: in30Days
  });
  await mockFs.collection('jobPostings').doc('job-other').set({
    title: 'Outside Window Role',
    expiresAt: in5Days
  });
  await mockFs.collection('savedJobs').doc('s1').set({
    userId: 'seeker-1',
    jobId: 'job-soon'
  });
  await mockFs.collection('savedJobs').doc('s2').set({
    userId: 'seeker-2',
    jobId: 'job-other'
  });

  await DeadlineService.checkExpiringSavedJobs();

  assert.strictEqual(created.length, 1);
  assert.strictEqual(created[0].userId, 'seeker-1');
  assert.strictEqual(created[0].jobId, 'job-soon');
  assert.match(created[0].message, /Cloud Engineer/);
});

test('DeadlineService.checkExpiringSavedJobs exits safely when Firestore is uninitialized', async (t) => {
  t.mock.method(db, 'getFirestore', () => null);
  await assert.doesNotReject(() => DeadlineService.checkExpiringSavedJobs());
});
