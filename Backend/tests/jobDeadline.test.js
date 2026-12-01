const test = require('node:test');
const assert = require('node:assert');
const {
  JobPostingModel,
  CompanyModel,
  RecruiterModel,
  ApplicationModel
} = require('../models');
const JobController = require('../controllers/jobController');
const ApplicationController = require('../controllers/applicationController');

function createMockRes() {
  return {
    statusCode: 200,
    data: null,
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(p) {
      this.data = p;
      return this;
    }
  };
}

const DAY = 24 * 60 * 60 * 1000;
const baseFields = {
  title: 'Dev',
  description: 'Build things',
  department: 'Eng',
  location: 'Montreal',
  jobType: 'Full-time',
  workMode: 'Remote',
  requirements: 'JS'
};

function mockCreate(t) {
  t.mock.method(CompanyModel, 'findForUser', async () => ({
    id: 'co1',
    name: 'Acme'
  }));
  t.mock.method(RecruiterModel, 'findById', async () => ({ id: 'rec1' }));
  t.mock.method(RecruiterModel, 'addJobPosting', async () => {});
  t.mock.method(JobPostingModel, 'create', async ({ fields }) => ({
    id: 'job1',
    ...fields
  }));
}

const create = async (body) => {
  const res = createMockRes();
  await JobController.create(
    { user: { id: 'rec1' }, body: { ...baseFields, ...body } },
    res
  );
  return res;
};

test('create accepts a future deadline and stores it as ISO', async (t) => {
  mockCreate(t);
  const future = new Date(Date.now() + 5 * DAY).toISOString();
  const res = await create({ deadline: future });
  assert.strictEqual(res.statusCode, 201);
  assert.strictEqual(
    JobPostingModel.create.mock.calls[0].arguments[0].fields.deadline,
    future
  );
});

test('create rejects past or invalid deadlines, and allows none', async (t) => {
  mockCreate(t);
  assert.strictEqual(
    (await create({ deadline: new Date(Date.now() - DAY).toISOString() }))
      .statusCode,
    400
  );
  assert.strictEqual(
    (await create({ deadline: 'not a date' })).statusCode,
    400
  );
  assert.strictEqual((await create({})).statusCode, 201);
  assert.strictEqual((await create({ deadline: '' })).statusCode, 201);
});

test('update allows resending an unchanged past deadline but not a new past one', async (t) => {
  const past = new Date(Date.now() - DAY).toISOString();
  t.mock.method(JobPostingModel, 'findById', async () => ({
    id: 'job1',
    recruiterId: 'rec1',
    deadline: past
  }));
  t.mock.method(CompanyModel, 'findForUser', async () => ({
    id: 'co1',
    name: 'Acme'
  }));
  t.mock.method(JobPostingModel, 'update', async (id, f) => ({ id, ...f }));

  let res = createMockRes();
  await JobController.update(
    {
      user: { id: 'rec1' },
      params: { id: 'job1' },
      body: { ...baseFields, deadline: past }
    },
    res
  );
  assert.strictEqual(res.statusCode, 200);

  res = createMockRes();
  await JobController.update(
    {
      user: { id: 'rec1' },
      params: { id: 'job1' },
      body: {
        ...baseFields,
        deadline: new Date(Date.now() - 2 * DAY).toISOString()
      }
    },
    res
  );
  assert.strictEqual(res.statusCode, 400);
});

test('applying after the deadline is refused', async (t) => {
  t.mock.method(JobPostingModel, 'findById', async () => ({
    id: 'job1',
    status: JobPostingModel.STATUS_PUBLISHED,
    deadline: new Date(Date.now() - DAY).toISOString()
  }));
  t.mock.method(ApplicationModel, 'create', async () => {
    throw new Error('should not be called');
  });
  const res = createMockRes();
  await ApplicationController.submit(
    { user: { id: 'seeker1' }, body: { jobId: 'job1' } },
    res
  );
  assert.strictEqual(res.statusCode, 400);
  assert.match(res.data.error, /deadline/i);
});

test('published listings hide postings whose deadline has passed', async (t) => {
  const db = require('../config/db');
  const jobs = [
    {
      id: 'open',
      status: 'published',
      companyId: 'co1',
      deadline: new Date(Date.now() + DAY).toISOString()
    },
    {
      id: 'expired',
      status: 'published',
      companyId: 'co1',
      deadline: new Date(Date.now() - DAY).toISOString()
    },
    { id: 'none', status: 'published', companyId: 'co1', deadline: null }
  ];
  const snapshot = { docs: jobs.map((j) => ({ id: j.id, data: () => j })) };
  const query = { where: () => query, get: async () => snapshot };
  t.mock.method(db, 'getFirestore', () => ({ collection: () => query }));

  const ids = (list) => list.map((j) => j.id).sort();
  assert.deepStrictEqual(ids(await JobPostingModel.findPublished()), [
    'none',
    'open'
  ]);
  assert.deepStrictEqual(
    ids(await JobPostingModel.findPublishedByCompany('co1')),
    ['none', 'open']
  );
});

test('saved jobs hide past-deadline postings and refuse new saves of them', async (t) => {
  const SavedJobModel = require('../models/savedJobModel');
  const SavedJobController = require('../controllers/savedJobController');
  const byId = {
    open: {
      id: 'open',
      status: 'published',
      deadline: new Date(Date.now() + DAY).toISOString()
    },
    expired: {
      id: 'expired',
      status: 'published',
      deadline: new Date(Date.now() - DAY).toISOString()
    }
  };
  t.mock.method(JobPostingModel, 'findById', async (id) => byId[id]);
  t.mock.method(SavedJobModel, 'findByUser', async () => [
    { jobId: 'open' },
    { jobId: 'expired' }
  ]);
  t.mock.method(SavedJobModel, 'save', async () => {});

  const res = createMockRes();
  await SavedJobController.listMine({ user: { id: 'u1' } }, res);
  assert.deepStrictEqual(
    res.data.jobs.map((j) => j.id),
    ['open']
  );

  const saveRes = createMockRes();
  await SavedJobController.save(
    { user: { id: 'u1' }, params: { id: 'expired' } },
    saveRes
  );
  assert.strictEqual(saveRes.statusCode, 404);
  assert.strictEqual(SavedJobModel.save.mock.calls.length, 0);
});

test('clearing a deadline on update resets expiresAt to the 30-day default window', async (t) => {
  const db = require('../config/db');
  const soon = new Date(Date.now() + DAY).toISOString();
  let stored = {
    id: 'job-clear',
    title: 'Dev',
    deadline: soon,
    expiresAt: soon
  };

  const docRef = {
    update: async (patch) => {
      stored = { ...stored, ...patch };
    },
    get: async () => ({ id: stored.id, exists: true, data: () => stored })
  };

  t.mock.method(db, 'getFirestore', () => ({
    collection: () => ({ doc: () => docRef })
  }));

  const before = Date.now();
  const updated = await JobPostingModel.update('job-clear', { deadline: null });
  assert.strictEqual(updated.deadline, null);
  const newExpiresMs = Date.parse(updated.expiresAt);
  assert.ok(
    newExpiresMs >= before + 29 * DAY,
    'expiresAt should reset to ~30 days from now when deadline is cleared'
  );
});
