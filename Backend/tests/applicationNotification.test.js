const test = require('node:test');
const assert = require('node:assert');
const ApplicationModel = require('../models/applicationModel');
const JobPostingModel = require('../models/jobPostingModel');
const NotificationModel = require('../models/notificationModel');
const Service = require('../services/applicationNotificationService');
const Controller = require('../controllers/applicationController');

function createMockRes() {
  return { statusCode: 200, data: null, status(c) { this.statusCode = c; return this; }, json(p) { this.data = p; return this; } };
}

const app = (id, status) => ({ id, userId: `u_${id}`, jobId: 'job1', status, jobTitle: 'Dev', companyName: 'Acme', applicantName: `Cand ${id}`, applicantEmail: `${id}@x.com` });

test('render fills placeholders per candidate', () => {
  assert.strictEqual(Service.render('Hi {{candidateName}} / {{jobTitle}}', { candidateName: 'Sam', jobTitle: 'Dev' }), 'Hi Sam / Dev');
});

test('updateStatus creates an in-app notification only when status changes', async (t) => {
  const created = [];
  t.mock.method(ApplicationModel, 'findById', async () => app('a1', 'Applied'));
  t.mock.method(JobPostingModel, 'findById', async () => ({ id: 'job1', recruiterId: 'rec1' }));
  t.mock.method(ApplicationModel, 'updateStatus', async (id, status) => ({ ...app(id, status) }));
  t.mock.method(NotificationModel, 'create', async (p) => { created.push(p); return p; });

  const res = createMockRes();
  await Controller.updateStatus({ user: { id: 'rec1' }, params: { id: 'a1' }, body: { status: 'Rejected' } }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(created.length, 1);
  assert.strictEqual(created[0].userId, 'u_a1');

  // Same status again -> no duplicate notification
  ApplicationModel.findById.mock.mockImplementation(async () => app('a1', 'Rejected'));
  await Controller.updateStatus({ user: { id: 'rec1' }, params: { id: 'a1' }, body: { status: 'Rejected' } }, createMockRes());
  assert.strictEqual(created.length, 1);
});

test('closeJob closes, rejects and notifies only Applied/Interview candidates', async (t) => {
  const created = [];
  let bulkIds = null;
  t.mock.method(JobPostingModel, 'findById', async () => ({ id: 'job1', recruiterId: 'rec1', status: 'published' }));
  t.mock.method(JobPostingModel, 'close', async () => ({ id: 'job1', status: 'closed' }));
  t.mock.method(ApplicationModel, 'findByJob', async () => [app('a1', 'Applied'), app('a2', 'Interview'), app('a3', 'Offered'), app('a4', 'Rejected')]);
  t.mock.method(ApplicationModel, 'bulkUpdateStatus', async (ids) => { bulkIds = ids; });
  t.mock.method(NotificationModel, 'create', async (p) => { created.push(p); return p; });

  const res = createMockRes();
  await Controller.closeJob({ user: { id: 'rec1' }, params: { jobId: 'job1' }, body: { notify: true, markRejected: true, sendEmail: false } }, res);

  assert.strictEqual(res.statusCode, 200);
  assert.deepStrictEqual(bulkIds, ['a1', 'a2']);
  assert.strictEqual(created.length, 2);
  assert.strictEqual(res.data.rejected, 2);
});

test('closeJob forbids another recruiter and non-published jobs', async (t) => {
  t.mock.method(JobPostingModel, 'findById', async () => ({ id: 'job1', recruiterId: 'rec1', status: 'published' }));
  let res = createMockRes();
  await Controller.closeJob({ user: { id: 'other' }, params: { jobId: 'job1' }, body: {} }, res);
  assert.strictEqual(res.statusCode, 403);

  JobPostingModel.findById.mock.mockImplementation(async () => ({ id: 'job1', recruiterId: 'rec1', status: 'draft' }));
  res = createMockRes();
  await Controller.closeJob({ user: { id: 'rec1' }, params: { jobId: 'job1' }, body: {} }, res);
  assert.strictEqual(res.statusCode, 400);
});