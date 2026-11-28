const test = require('node:test');
const assert = require('node:assert');
const ApplicationModel = require('../models/applicationModel');
const JobPostingModel = require('../models/jobPostingModel');
const CompanyModel = require('../models/companyModel');
const ApplicationNoteModel = require('../models/applicationNoteModel');
const Controller = require('../controllers/applicationController');

function createMockRes() {
  return { statusCode: 200, data: null, status(c) { this.statusCode = c; return this; }, json(p) { this.data = p; return this; } };
}

function mockPipeline(t, userCompanyId) {
  const saved = [];
  t.mock.method(ApplicationModel, 'findById', async () => ({ id: 'a1', userId: 'seeker1', jobId: 'job1' }));
  t.mock.method(JobPostingModel, 'findById', async () => ({ id: 'job1', recruiterId: 'rec1', companyId: 'co1' }));
  t.mock.method(CompanyModel, 'findForUser', async () => (userCompanyId ? { id: userCompanyId } : null));
  t.mock.method(ApplicationNoteModel, 'create', async (n) => { saved.push(n); return { id: 'n1', ...n }; });
  t.mock.method(ApplicationNoteModel, 'findByApplication', async () => saved);
  return saved;
}

test('a teammate from the same company can add and read notes', async (t) => {
  const saved = mockPipeline(t, 'co1');
  const res = createMockRes();
  await Controller.addNote({ user: { id: 'rec2', email: 'r2@co.com' }, params: { id: 'a1' }, body: { text: '  Strong React skills ' } }, res);
  assert.strictEqual(res.statusCode, 201);
  assert.strictEqual(saved[0].text, 'Strong React skills');
  assert.strictEqual(saved[0].companyId, 'co1');

  const listRes = createMockRes();
  await Controller.listNotes({ user: { id: 'rec2' }, params: { id: 'a1' } }, listRes);
  assert.strictEqual(listRes.statusCode, 200);
  assert.strictEqual(listRes.data.notes.length, 1);
});

test('a recruiter from another company is forbidden from notes and applicant details', async (t) => {
  mockPipeline(t, 'co2');
  for (const handler of ['listNotes', 'addNote', 'viewApplicant']) {
    const res = createMockRes();
    await Controller[handler]({ user: { id: 'rec9' }, params: { id: 'a1' }, body: { text: 'x' } }, res);
    assert.strictEqual(res.statusCode, 403, handler);
  }
});

test('empty or oversized notes are rejected', async (t) => {
  mockPipeline(t, 'co1');
  for (const text of ['   ', 'x'.repeat(2001), undefined]) {
    const res = createMockRes();
    await Controller.addNote({ user: { id: 'rec1' }, params: { id: 'a1' }, body: { text } }, res);
    assert.strictEqual(res.statusCode, 400);
  }
});
