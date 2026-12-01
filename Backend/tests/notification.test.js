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

test('DeadlineService.checkExpiringSavedJobs notifies users only for published saved jobs expiring within 48 hours', async (t) => {
  const mockFs = createMockFirestore();
  t.mock.method(db, 'getFirestore', () => mockFs);

  const now = Date.parse('2026-11-30T12:00:00.000Z');
  const in2Days = new Date(now + 2 * 24 * 60 * 60 * 1000).toISOString();
  const outsideWindow = new Date(Date.parse(in2Days) + 1).toISOString();
  const expiredAt = new Date(now).toISOString();

  await mockFs.collection('jobPostings').doc('job-soon').set({
    title: 'Cloud Engineer',
    status: 'published',
    expiresAt: in2Days
  });
  await mockFs.collection('jobPostings').doc('job-closed').set({
    title: 'Closed Role',
    status: 'closed',
    expiresAt: in2Days
  });
  await mockFs.collection('jobPostings').doc('job-far').set({
    title: 'Far Deadline Role',
    status: 'published',
    expiresAt: outsideWindow
  });
  await mockFs.collection('jobPostings').doc('job-past').set({
    title: 'Expired Role',
    status: 'published',
    expiresAt: expiredAt
  });

  await mockFs.collection('savedJobs').doc('s1').set({
    userId: 'seeker-1',
    jobId: 'job-soon'
  });
  await mockFs.collection('savedJobs').doc('s2').set({
    userId: 'seeker-2',
    jobId: 'job-far'
  });
  await mockFs.collection('savedJobs').doc('s3').set({
    userId: 'seeker-3',
    jobId: 'job-past'
  });
  await mockFs.collection('savedJobs').doc('s4').set({
    userId: 'seeker-4',
    jobId: 'job-closed'
  });

  const summary = await DeadlineService.checkExpiringSavedJobs({
    now: new Date(now)
  });

  assert.strictEqual(summary.notificationsCreated, 1);

  const seeker1Notifs = await NotificationModel.findByUser('seeker-1');
  assert.strictEqual(seeker1Notifs.length, 1);
  assert.strictEqual(seeker1Notifs[0].jobId, 'job-soon');
  assert.strictEqual(seeker1Notifs[0].type, 'deadline_reminder');
  assert.strictEqual(seeker1Notifs[0].read, false);
  assert.strictEqual(seeker1Notifs[0].expiresAt, in2Days);
  assert.match(seeker1Notifs[0].message, /Cloud Engineer/);
  assert.match(seeker1Notifs[0].message, /2 days/);

  assert.strictEqual(
    (await NotificationModel.findByUser('seeker-2')).length,
    0
  );
  assert.strictEqual(
    (await NotificationModel.findByUser('seeker-3')).length,
    0
  );
  assert.strictEqual(
    (await NotificationModel.findByUser('seeker-4')).length,
    0
  );
});

test('DeadlineService.checkExpiringSavedJobs deduplicates reminders across repeated runs', async (t) => {
  const mockFs = createMockFirestore();
  t.mock.method(db, 'getFirestore', () => mockFs);

  const now = Date.now();
  const in12Hours = new Date(now + 12 * 60 * 60 * 1000).toISOString();

  await mockFs.collection('jobPostings').doc('job-urgent').set({
    title: 'Urgent DevOps Role',
    status: 'published',
    expiresAt: in12Hours
  });
  await mockFs.collection('savedJobs').doc('s-urgent').set({
    userId: 'seeker-dedup',
    jobId: 'job-urgent'
  });

  const firstRun = await DeadlineService.checkExpiringSavedJobs({
    now: new Date(now)
  });
  const secondRun = await DeadlineService.checkExpiringSavedJobs({
    now: new Date(now + 60 * 1000)
  });

  assert.strictEqual(firstRun.notificationsCreated, 1);
  assert.strictEqual(secondRun.notificationsCreated, 0);

  const notifs = await NotificationModel.findByUser('seeker-dedup');
  assert.strictEqual(notifs.length, 1);
  assert.match(notifs[0].message, /12 hours/);
});

test('DeadlineService.checkExpiringSavedJobs exits safely when Firestore is uninitialized', async (t) => {
  t.mock.method(db, 'getFirestore', () => null);
  await assert.doesNotReject(() => DeadlineService.checkExpiringSavedJobs());
});
