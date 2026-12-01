const test = require('node:test');
const assert = require('node:assert');
const db = require('../config/db');
const createMockFirestore = require('../config/mockFirestore');
const ApplicationModel = require('../models/applicationModel');
const ApplicationNoteModel = require('../models/applicationNoteModel');
const JobPostingModel = require('../models/jobPostingModel');
const JobSeekerModel = require('../models/jobSeekerModel');
const NotificationModel = require('../models/notificationModel');
const ApplicationController = require('../controllers/applicationController');

/**
 * Mock response helper for Express controller unit tests
 */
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

/**
 * In-memory Firestore fake supporting doc/collection/get/set/update/delete/where
 */
function createFakeFirestore() {
  const store = {};

  return {
    store,
    async runTransaction(callback) {
      const writes = [];
      await callback({
        get: (doc) => doc.get(),
        set: (doc, data) => {
          writes.push(() => doc.set(data));
        },
        update: (doc, data) => {
          writes.push(() => doc.update(data));
        },
        delete: (doc) => {
          writes.push(() => doc.delete());
        }
      });
      await Promise.all(writes.map((write) => write()));
    },
    batch() {
      const writes = [];
      return {
        update: (doc, data) => {
          writes.push(() => doc.update(data));
        },
        delete: (doc) => {
          writes.push(() => doc.delete());
        },
        commit: () => Promise.all(writes.map((write) => write()))
      };
    },
    collection(name) {
      store[name] = store[name] || {};
      return {
        doc(id) {
          const docId = id || `auto_${Date.now()}_${Math.random()}`;
          return {
            id: docId,
            async get() {
              const data = store[name][docId];
              return {
                id: docId,
                exists: Boolean(data),
                data: () => (data ? { ...data } : undefined)
              };
            },
            async set(data) {
              store[name][docId] = { ...data, id: docId };
            },
            async update(updates) {
              if (!store[name][docId]) {
                const err = new Error('Not found');
                err.code = 5;
                throw err;
              }
              store[name][docId] = { ...store[name][docId], ...updates };
            },
            async delete() {
              delete store[name][docId];
            }
          };
        },
        where(field, op, value) {
          const collection = this;
          return {
            async get() {
              const docs = Object.entries(store[name] || {})
                .filter(([, v]) => {
                  if (op === '==') return v[field] === value;
                  return false;
                })
                .map(([docId, v]) => ({
                  id: docId,
                  ref: collection.doc(docId),
                  data: () => ({ ...v })
                }));

              return {
                empty: docs.length === 0,
                docs
              };
            }
          };
        }
      };
    }
  };
}

// -----------------------------------------------------------------------------
// ApplicationModel tests
// -----------------------------------------------------------------------------

test('ApplicationModel.docId generates composite key from userId and jobId', () => {
  const id = ApplicationModel.docId('user123', 'job456');
  assert.strictEqual(id, 'user123_job456');
});

test('ApplicationModel.create creates an application with status "Applied"', async () => {
  const fakeDb = createFakeFirestore();
  const origGet = db.getFirestore;
  db.getFirestore = () => fakeDb;

  try {
    const app = await ApplicationModel.create({
      userId: 'user1',
      jobId: 'job1',
      resumeUrl: 'https://example.com/resume.pdf',
      companyId: 'comp1',
      jobTitle: 'Software Engineer',
      companyName: 'TechCorp',
      applicantName: 'Alice Seeker',
      applicantEmail: 'alice@example.com'
    });

    assert.strictEqual(app.id, 'user1_job1');
    assert.strictEqual(app.status, 'Applied');
    assert.strictEqual(app.resumeUrl, 'https://example.com/resume.pdf');
    assert.strictEqual(app.jobTitle, 'Software Engineer');
    assert.ok(app.created_at);
  } finally {
    db.getFirestore = origGet;
  }
});

test('ApplicationModel.create throws error on duplicate application', async () => {
  const fakeDb = createFakeFirestore();
  const origGet = db.getFirestore;
  db.getFirestore = () => fakeDb;

  try {
    await ApplicationModel.create({
      userId: 'user1',
      jobId: 'job1',
      resumeUrl: 'https://example.com/resume.pdf'
    });

    await assert.rejects(
      async () => {
        await ApplicationModel.create({
          userId: 'user1',
          jobId: 'job1',
          resumeUrl: 'https://example.com/resume.pdf'
        });
      },
      (err) => err.code === 'DUPLICATE_APPLICATION'
    );
  } finally {
    db.getFirestore = origGet;
  }
});

test('ApplicationModel.findByUser returns applications for user, sorted newest first', async () => {
  const fakeDb = createFakeFirestore();
  const origGet = db.getFirestore;
  db.getFirestore = () => fakeDb;

  try {
    fakeDb.store.applications = {
      user1_jobA: {
        id: 'user1_jobA',
        userId: 'user1',
        jobId: 'jobA',
        status: 'Applied',
        created_at: '2026-10-01T10:00:00Z'
      },
      user1_jobB: {
        id: 'user1_jobB',
        userId: 'user1',
        jobId: 'jobB',
        status: 'Interview',
        created_at: '2026-10-15T12:00:00Z'
      },
      user2_jobA: {
        id: 'user2_jobA',
        userId: 'user2',
        jobId: 'jobA',
        status: 'Applied',
        created_at: '2026-10-10T10:00:00Z'
      }
    };

    const apps = await ApplicationModel.findByUser('user1');
    assert.strictEqual(apps.length, 2);
    assert.strictEqual(apps[0].id, 'user1_jobB'); // newest first
    assert.strictEqual(apps[1].id, 'user1_jobA');
  } finally {
    db.getFirestore = origGet;
  }
});

test('ApplicationModel.updateStatus transitions status across pipeline', async () => {
  const fakeDb = createFakeFirestore();
  const origGet = db.getFirestore;
  db.getFirestore = () => fakeDb;

  try {
    fakeDb.store.applications = {
      user1_job1: {
        id: 'user1_job1',
        userId: 'user1',
        jobId: 'job1',
        status: 'Applied',
        created_at: '2026-10-01T10:00:00Z'
      }
    };

    const updated = await ApplicationModel.updateStatus(
      'user1_job1',
      'Interview'
    );
    assert.strictEqual(updated.status, 'Interview');
    assert.ok(updated.updated_at);
  } finally {
    db.getFirestore = origGet;
  }
});

test('ApplicationModel.updateStatus rejects invalid status not in enum', async () => {
  const fakeDb = createFakeFirestore();
  const origGet = db.getFirestore;
  db.getFirestore = () => fakeDb;

  try {
    await assert.rejects(
      async () => {
        await ApplicationModel.updateStatus('user1_job1', 'Hired');
      },
      (err) => err.code === 'INVALID_STATUS'
    );
  } finally {
    db.getFirestore = origGet;
  }
});

// -----------------------------------------------------------------------------
// ApplicationController tests
// -----------------------------------------------------------------------------

test('ApplicationController.submit notifies the owner and confirms each submission with only nearby deadlines', async () => {
  const origFindJob = JobPostingModel.findById;
  const origFindSeeker = JobSeekerModel.findById;
  const fakeDb = createFakeFirestore();
  const origGet = db.getFirestore;
  db.getFirestore = () => fakeDb;

  const nearDeadline = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const laterDeadline = new Date(
    Date.now() + 49 * 60 * 60 * 1000
  ).toISOString();
  JobPostingModel.findById = async (id) => ({
    id,
    title: 'Senior Developer',
    companyName: 'Acme Corp',
    companyId: 'acme1',
    recruiterId: 'recruiter1',
    deadline:
      id === 'job100' ? nearDeadline : id === 'job101' ? laterDeadline : null,
    status: JobPostingModel.STATUS_PUBLISHED
  });

  JobSeekerModel.findById = async (id) => ({
    id,
    email: 'seeker@test.com',
    profile: {
      firstName: 'John',
      lastName: 'Doe',
      resumeUrl: 'https://cloud.com/resume.pdf'
    }
  });

  JobPostingModel.STATUS_PUBLISHED = 'published';

  try {
    const req = {
      user: { id: 'seeker1', email: 'seeker@test.com', role: 'Job Seeker' },
      body: { jobId: 'job100' }
    };
    const res = createMockRes();

    await ApplicationController.submit(req, res);

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.data.application.status, 'Applied');
    assert.strictEqual(res.data.application.applicantName, 'John Doe');
    assert.strictEqual(
      res.data.application.resumeUrl,
      'https://cloud.com/resume.pdf'
    );

    const duplicate = createMockRes();
    await ApplicationController.submit(req, duplicate);
    assert.strictEqual(duplicate.statusCode, 409);

    const alerts = await NotificationModel.findByUser('recruiter1');
    assert.strictEqual(alerts.length, 1);
    assert.strictEqual(alerts[0].type, 'application_submitted');
    assert.strictEqual(alerts[0].applicationId, res.data.application.id);
    assert.strictEqual(alerts[0].jobId, 'job100');
    assert.strictEqual(alerts[0].created_at, res.data.application.created_at);
    assert.match(alerts[0].message, /John Doe.*Senior Developer/);
    assert.strictEqual(alerts[0].read, false);

    await NotificationModel.markAllAsRead('another-recruiter');
    assert.strictEqual(
      (await NotificationModel.findByUser('recruiter1'))[0].read,
      false
    );
    await NotificationModel.markAllAsRead('recruiter1');
    assert.strictEqual(
      (await NotificationModel.findByUser('recruiter1'))[0].read,
      true
    );

    for (const jobId of ['job101', 'job102']) {
      const otherSubmission = createMockRes();
      await ApplicationController.submit(
        { ...req, body: { jobId } },
        otherSubmission
      );
      assert.strictEqual(otherSubmission.statusCode, 201);
    }

    const seekerAlerts = await NotificationModel.findByUser('seeker1');
    assert.strictEqual(seekerAlerts.length, 3);
    assert.deepStrictEqual(
      Object.fromEntries(
        seekerAlerts.map((alert) => [alert.jobId, alert.expiresAt])
      ),
      { job100: nearDeadline, job101: null, job102: null }
    );
    for (const alert of seekerAlerts) {
      assert.strictEqual(alert.type, 'application_confirmation');
      assert.strictEqual(
        alert.applicationId,
        ApplicationModel.docId('seeker1', alert.jobId)
      );
      assert.strictEqual(alert.read, false);
      assert.match(alert.message, /Senior Developer.*submitted successfully/);
    }
  } finally {
    JobPostingModel.findById = origFindJob;
    JobSeekerModel.findById = origFindSeeker;
    db.getFirestore = origGet;
  }
});

test('ApplicationController.submit rejects missing jobId with 400', async () => {
  const req = {
    user: { id: 'seeker1', role: 'Job Seeker' },
    body: {}
  };
  const res = createMockRes();

  await ApplicationController.submit(req, res);
  assert.strictEqual(res.statusCode, 400);
  assert.strictEqual(res.data.error, 'Job ID is required.');
});

test('ApplicationController.submit returns 404 for unpublished or missing job', async () => {
  const origFindJob = JobPostingModel.findById;
  JobPostingModel.findById = async () => null;

  try {
    const req = {
      user: { id: 'seeker1', role: 'Job Seeker' },
      body: { jobId: 'nonexistent' }
    };
    const res = createMockRes();

    await ApplicationController.submit(req, res);
    assert.strictEqual(res.statusCode, 404);
  } finally {
    JobPostingModel.findById = origFindJob;
  }
});

test('ApplicationController.submit returns 409 when user already applied', async () => {
  const origFindJob = JobPostingModel.findById;
  const origHasApplied = ApplicationModel.hasUserApplied;

  JobPostingModel.findById = async (id) => ({
    id,
    status: JobPostingModel.STATUS_PUBLISHED
  });
  ApplicationModel.hasUserApplied = async () => true;

  try {
    const req = {
      user: { id: 'seeker1', role: 'Job Seeker' },
      body: { jobId: 'job1' }
    };
    const res = createMockRes();

    await ApplicationController.submit(req, res);
    assert.strictEqual(res.statusCode, 409);
    assert.match(res.data.error, /already applied/i);
  } finally {
    JobPostingModel.findById = origFindJob;
    ApplicationModel.hasUserApplied = origHasApplied;
  }
});

test('ApplicationController.submit returns 400 when applicant has no resume', async () => {
  const origFindJob = JobPostingModel.findById;
  const origFindSeeker = JobSeekerModel.findById;
  const origHasApplied = ApplicationModel.hasUserApplied;

  JobPostingModel.findById = async (id) => ({
    id,
    status: JobPostingModel.STATUS_PUBLISHED
  });
  JobSeekerModel.findById = async () => ({
    id: 'seeker1',
    profile: {} // No resume
  });
  ApplicationModel.hasUserApplied = async () => false;

  try {
    const req = {
      user: { id: 'seeker1', role: 'Job Seeker' },
      body: { jobId: 'job1' }
    };
    const res = createMockRes();

    await ApplicationController.submit(req, res);
    assert.strictEqual(res.statusCode, 400);
    assert.match(res.data.error, /No resume found/i);
  } finally {
    JobPostingModel.findById = origFindJob;
    JobSeekerModel.findById = origFindSeeker;
    ApplicationModel.hasUserApplied = origHasApplied;
  }
});

test('ApplicationController.updateStatus transitions status for owned job posting', async () => {
  const origFindApp = ApplicationModel.findById;
  const origFindJob = JobPostingModel.findById;
  const origUpdate = ApplicationModel.updateStatus;

  ApplicationModel.findById = async (id) => ({
    id,
    jobId: 'job1',
    status: 'Applied'
  });
  JobPostingModel.findById = async (id) => ({
    id,
    recruiterId: 'recruiter1' // Matches req.user.id
  });
  ApplicationModel.updateStatus = async (id, status) => ({
    id,
    status,
    updated_at: new Date().toISOString()
  });

  try {
    const req = {
      user: { id: 'recruiter1', role: 'Recruiter' },
      params: { id: 'app1' },
      body: { status: 'Offered' }
    };
    const res = createMockRes();

    await ApplicationController.updateStatus(req, res);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.data.application.status, 'Offered');
  } finally {
    ApplicationModel.findById = origFindApp;
    JobPostingModel.findById = origFindJob;
    ApplicationModel.updateStatus = origUpdate;
  }
});

test('ApplicationController.updateStatus rejects unauthorized recruiter with 403', async () => {
  const origFindApp = ApplicationModel.findById;
  const origFindJob = JobPostingModel.findById;

  ApplicationModel.findById = async (id) => ({
    id,
    jobId: 'job1',
    status: 'Applied'
  });
  JobPostingModel.findById = async (id) => ({
    id,
    recruiterId: 'other_recruiter' // Does not match req.user.id
  });

  try {
    const req = {
      user: { id: 'recruiter1', role: 'Recruiter' },
      params: { id: 'app1' },
      body: { status: 'Interview' }
    };
    const res = createMockRes();

    await ApplicationController.updateStatus(req, res);

    assert.strictEqual(res.statusCode, 403);
    assert.match(res.data.error, /Forbidden/i);
  } finally {
    ApplicationModel.findById = origFindApp;
    JobPostingModel.findById = origFindJob;
  }
});

test('ApplicationController.updateStatus rejects invalid status value with 400', async () => {
  const req = {
    user: { id: 'recruiter1', role: 'Recruiter' },
    params: { id: 'app1' },
    body: { status: 'NotValidStatus' }
  };
  const res = createMockRes();

  await ApplicationController.updateStatus(req, res);
  assert.strictEqual(res.statusCode, 400);
  assert.match(res.data.error, /Invalid status/i);
});

test('ApplicationController.listMine returns all applications for user', async () => {
  const origFindByUser = ApplicationModel.findByUser;
  ApplicationModel.findByUser = async (userId) => [
    { id: `${userId}_job1`, status: 'Applied' },
    { id: `${userId}_job2`, status: 'Interview' }
  ];

  try {
    const req = {
      user: { id: 'seeker1', role: 'Job Seeker' }
    };
    const res = createMockRes();

    await ApplicationController.listMine(req, res);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.data.applications.length, 2);
  } finally {
    ApplicationModel.findByUser = origFindByUser;
  }
});

// -----------------------------------------------------------------------------
// Application Withdrawal / Cancellation tests (Tasks 32.1 - 32.3)
// -----------------------------------------------------------------------------

test('ApplicationModel.withdraw deletes application in a transaction, decrements job applicantCount, and removes notes', async () => {
  const fakeDb = createFakeFirestore();
  const origGet = db.getFirestore;
  db.getFirestore = () => fakeDb;

  try {
    await fakeDb.collection('jobPostings').doc('job1').set({
      id: 'job1',
      title: 'Backend Engineer',
      recruiterId: 'recruiter1',
      status: 'published',
      applicantCount: 0
    });

    const created = await ApplicationModel.create({
      userId: 'seeker1',
      jobId: 'job1',
      resumeUrl: 'https://example.com/resume.pdf',
      jobTitle: 'Backend Engineer',
      companyName: 'Acme Corp',
      applicantName: 'Alice Seeker',
      applicantEmail: 'alice@example.com'
    });

    const jobAfterApply = await fakeDb
      .collection('jobPostings')
      .doc('job1')
      .get();
    assert.strictEqual(jobAfterApply.data().applicantCount, 1);

    await ApplicationNoteModel.create({
      applicationId: created.id,
      companyId: 'comp1',
      authorId: 'recruiter1',
      authorName: 'rec@acme.com',
      text: 'Initial screening note'
    });
    assert.strictEqual(
      (await ApplicationNoteModel.findByApplication(created.id)).length,
      1
    );

    const removed = await ApplicationModel.withdraw({
      applicationId: created.id,
      userId: 'seeker1'
    });

    assert.strictEqual(removed.id, created.id);
    assert.strictEqual(await ApplicationModel.findById(created.id), null);
    assert.strictEqual(
      await ApplicationModel.hasUserApplied('seeker1', 'job1'),
      false
    );

    const jobAfterWithdraw = await fakeDb
      .collection('jobPostings')
      .doc('job1')
      .get();
    assert.strictEqual(jobAfterWithdraw.data().applicantCount, 0);
    assert.strictEqual(
      (await ApplicationNoteModel.findByApplication(created.id)).length,
      0
    );

    const recruiterAlerts = await NotificationModel.findByUser('recruiter1');
    const withdrawalAlert = recruiterAlerts.find(
      (n) => n.type === 'application_withdrawn'
    );
    assert.ok(withdrawalAlert);
    assert.strictEqual(withdrawalAlert.jobId, 'job1');
    assert.strictEqual(withdrawalAlert.applicationId, created.id);
    assert.strictEqual(withdrawalAlert.read, false);
    assert.match(
      withdrawalAlert.message,
      /Alice Seeker.*withdrew.*Backend Engineer/
    );

    const seekerAlerts = await NotificationModel.findByUser('seeker1');
    const seekerWithdrawal = seekerAlerts.find(
      (n) => n.type === 'application_withdrawn_confirmation'
    );
    assert.ok(seekerWithdrawal);
    assert.strictEqual(seekerWithdrawal.jobId, 'job1');
    assert.strictEqual(seekerWithdrawal.applicationId, created.id);
    assert.strictEqual(seekerWithdrawal.read, false);
    assert.match(seekerWithdrawal.message, /Backend Engineer.*withdrawn/);
  } finally {
    db.getFirestore = origGet;
  }
});

test('ApplicationModel.withdraw rejects missing applications and unauthorized users', async () => {
  const fakeDb = createFakeFirestore();
  const origGet = db.getFirestore;
  db.getFirestore = () => fakeDb;

  try {
    await ApplicationModel.create({
      userId: 'seeker1',
      jobId: 'job1',
      resumeUrl: 'https://example.com/resume.pdf'
    });

    await assert.rejects(
      () =>
        ApplicationModel.withdraw({
          applicationId: 'nonexistent',
          userId: 'seeker1'
        }),
      (err) => err.code === 'NOT_FOUND'
    );

    await assert.rejects(
      () =>
        ApplicationModel.withdraw({
          applicationId: 'seeker1_job1',
          userId: 'other_seeker'
        }),
      (err) => err.code === 'FORBIDDEN'
    );

    // Application still exists after failed unauthorized attempt
    assert.ok(await ApplicationModel.findById('seeker1_job1'));
  } finally {
    db.getFirestore = origGet;
  }
});

test('ApplicationController.withdraw supports canceling by application ID or job ID and enforces ownership', async () => {
  const mockDb = createMockFirestore();
  const origGet = db.getFirestore;
  db.getFirestore = () => mockDb;

  try {
    await ApplicationModel.create({
      userId: 'seeker1',
      jobId: 'job1',
      resumeUrl: 'https://example.com/r1.pdf',
      jobTitle: 'Frontend Dev'
    });
    await ApplicationModel.create({
      userId: 'seeker1',
      jobId: 'job2',
      resumeUrl: 'https://example.com/r1.pdf',
      jobTitle: 'Backend Dev'
    });

    // Missing params -> 400
    const badRes = createMockRes();
    await ApplicationController.withdraw(
      { user: { id: 'seeker1' }, params: {} },
      badRes
    );
    assert.strictEqual(badRes.statusCode, 400);

    // Unauthorized user -> 403
    const forbiddenRes = createMockRes();
    await ApplicationController.withdraw(
      { user: { id: 'seeker2' }, params: { id: 'seeker1_job1' } },
      forbiddenRes
    );
    assert.strictEqual(forbiddenRes.statusCode, 403);

    // Cancel by application ID -> 200
    const byIdRes = createMockRes();
    await ApplicationController.withdraw(
      { user: { id: 'seeker1' }, params: { id: 'seeker1_job1' } },
      byIdRes
    );
    assert.strictEqual(byIdRes.statusCode, 200);
    assert.strictEqual(byIdRes.data.applicationId, 'seeker1_job1');
    assert.strictEqual(byIdRes.data.jobId, 'job1');

    // Cancel by job ID -> 200
    const byJobRes = createMockRes();
    await ApplicationController.withdraw(
      { user: { id: 'seeker1' }, params: { jobId: 'job2' } },
      byJobRes
    );
    assert.strictEqual(byJobRes.statusCode, 200);
    assert.strictEqual(byJobRes.data.applicationId, 'seeker1_job2');
    assert.strictEqual(byJobRes.data.jobId, 'job2');

    // Canceling again -> 404
    const notFoundRes = createMockRes();
    await ApplicationController.withdraw(
      { user: { id: 'seeker1' }, params: { jobId: 'job2' } },
      notFoundRes
    );
    assert.strictEqual(notFoundRes.statusCode, 404);
  } finally {
    db.getFirestore = origGet;
  }
});

test('Canceled application immediately disappears from recruiter pipeline, screening views, and seeker list (Task 32.3)', async () => {
  const mockDb = createMockFirestore();
  const origGet = db.getFirestore;
  const origFindSeeker = JobSeekerModel.findById;
  db.getFirestore = () => mockDb;

  JobSeekerModel.findById = async (userId) => ({
    id: userId,
    email: `${userId}@example.com`,
    profile: {
      firstName: userId === 'seeker1' ? 'Alice' : 'Bob',
      lastName: 'Candidate',
      resumeUrl: `https://example.com/${userId}.pdf`,
      skills: ['React', 'Node.js']
    }
  });

  try {
    await mockDb.collection('jobPostings').doc('job500').set({
      id: 'job500',
      title: 'Full Stack Developer',
      companyId: 'comp1',
      companyName: 'Acme Corp',
      recruiterId: 'recruiter1',
      status: JobPostingModel.STATUS_PUBLISHED,
      applicantCount: 0
    });

    // Two seekers submit applications
    for (const seekerId of ['seeker1', 'seeker2']) {
      const submitRes = createMockRes();
      await ApplicationController.submit(
        {
          user: {
            id: seekerId,
            email: `${seekerId}@example.com`,
            role: 'Job Seeker'
          },
          body: { jobId: 'job500' }
        },
        submitRes
      );
      assert.strictEqual(submitRes.statusCode, 201);
    }

    // Recruiter sees both candidates in applicant pipeline
    const beforeListRes = createMockRes();
    await ApplicationController.listByJob(
      {
        user: { id: 'recruiter1', role: 'Recruiter' },
        params: { id: 'job500' },
        query: {}
      },
      beforeListRes
    );
    assert.strictEqual(beforeListRes.statusCode, 200);
    assert.strictEqual(beforeListRes.data.total, 2);

    // Seeker1 withdraws their application
    const withdrawRes = createMockRes();
    await ApplicationController.withdraw(
      {
        user: { id: 'seeker1', role: 'Job Seeker' },
        params: { jobId: 'job500' }
      },
      withdrawRes
    );
    assert.strictEqual(withdrawRes.statusCode, 200);

    // Seeker1 active applications list and stats are now empty
    const mineRes = createMockRes();
    await ApplicationController.listMine(
      { user: { id: 'seeker1', role: 'Job Seeker' } },
      mineRes
    );
    assert.strictEqual(mineRes.statusCode, 200);
    assert.strictEqual(mineRes.data.applications.length, 0);

    const statsRes = createMockRes();
    await ApplicationController.getStats(
      { user: { id: 'seeker1', role: 'Job Seeker' }, query: {} },
      statsRes
    );
    assert.strictEqual(statsRes.data.metrics.totalSubmitted, 0);

    // Recruiter dashboard pipeline immediately excludes seeker1
    const afterListRes = createMockRes();
    await ApplicationController.listByJob(
      {
        user: { id: 'recruiter1', role: 'Recruiter' },
        params: { id: 'job500' },
        query: {}
      },
      afterListRes
    );
    assert.strictEqual(afterListRes.statusCode, 200);
    assert.strictEqual(afterListRes.data.total, 1);
    assert.strictEqual(afterListRes.data.applications[0].userId, 'seeker2');

    // Recruiter screening views return 404 for the withdrawn application
    const canceledId = ApplicationModel.docId('seeker1', 'job500');
    const viewRes = createMockRes();
    await ApplicationController.viewApplicant(
      {
        user: { id: 'recruiter1', role: 'Recruiter' },
        params: { id: canceledId }
      },
      viewRes
    );
    assert.strictEqual(viewRes.statusCode, 404);

    const notesRes = createMockRes();
    await ApplicationController.listNotes(
      {
        user: { id: 'recruiter1', role: 'Recruiter' },
        params: { id: canceledId }
      },
      notesRes
    );
    assert.strictEqual(notesRes.statusCode, 404);

    const statusRes = createMockRes();
    await ApplicationController.updateStatus(
      {
        user: { id: 'recruiter1', role: 'Recruiter' },
        params: { id: canceledId },
        body: { status: 'Interview' }
      },
      statusRes
    );
    assert.strictEqual(statusRes.statusCode, 404);

    // Seeker1 can re-apply cleanly after withdrawing
    const reapplyRes = createMockRes();
    await ApplicationController.submit(
      {
        user: {
          id: 'seeker1',
          email: 'seeker1@example.com',
          role: 'Job Seeker'
        },
        body: { jobId: 'job500' }
      },
      reapplyRes
    );
    assert.strictEqual(reapplyRes.statusCode, 201);
  } finally {
    db.getFirestore = origGet;
    JobSeekerModel.findById = origFindSeeker;
  }
});
test('application stats include status totals and monthly activity for the requested dates', async (t) => {
  t.mock.method(ApplicationModel, 'findByUser', async () => [
    { status: 'Rejected', created_at: '2026-09-30T23:59:59.999Z' },
    { status: 'Applied', created_at: '2026-10-01T00:00:00.000Z' },
    { status: 'Interview', created_at: '2026-10-12T12:00:00.000Z' },
    { status: 'Offered', created_at: '2026-11-06T12:00:00.000Z' },
    { status: 'Rejected', created_at: '2026-11-30T23:59:59.999Z' },
    { status: 'Applied', created_at: '2026-12-01T00:00:00.000Z' }
  ]);

  const res = createMockRes();
  await ApplicationController.getStats(
    {
      user: { id: 'seeker-1' },
      query: { startDate: '2026-10-01', endDate: '2026-11-30' }
    },
    res
  );

  assert.strictEqual(res.statusCode, 200);
  assert.deepStrictEqual(ApplicationModel.findByUser.mock.calls[0].arguments, [
    'seeker-1'
  ]);
  assert.deepStrictEqual(res.data.metrics, {
    totalSubmitted: 4,
    appliedCount: 1,
    underReviewCount: 0,
    interviewInvites: 1,
    offers: 1,
    rejections: 1,
    responseRate: 75,
    interviewRate: 50,
    offerConversionRate: 50
  });
  assert.deepStrictEqual(res.data.monthlyActivity, [
    {
      month: '2026-10',
      total: 2,
      Applied: 1,
      'Under Review': 0,
      Interview: 1,
      Offered: 0,
      Rejected: 0
    },
    {
      month: '2026-11',
      total: 2,
      Applied: 0,
      'Under Review': 0,
      Interview: 0,
      Offered: 1,
      Rejected: 1
    }
  ]);
});

test('application history returns closed posting details and falls back to an archived snapshot', async (t) => {
  const application = {
    id: 'app-1',
    userId: 'seeker-1',
    jobId: 'job-1',
    jobTitle: 'Developer',
    companyName: 'Acme'
  };
  const closedJob = {
    id: 'job-1',
    title: 'Developer',
    status: 'closed',
    description: 'Build web apps'
  };
  t.mock.method(ApplicationModel, 'findById', async () => application);
  const findJob = t.mock.method(
    JobPostingModel,
    'findById',
    async () => closedJob
  );
  const req = { user: { id: 'seeker-1' }, params: { id: 'app-1' } };

  const closedRes = createMockRes();
  await ApplicationController.getArchivedJobDetails(req, closedRes);
  assert.strictEqual(closedRes.statusCode, 200);
  assert.deepStrictEqual(closedRes.data, {
    archived: true,
    job: closedJob,
    application
  });

  findJob.mock.mockImplementation(async () => null);
  const removedRes = createMockRes();
  await ApplicationController.getArchivedJobDetails(req, removedRes);
  assert.strictEqual(removedRes.statusCode, 200);
  assert.strictEqual(removedRes.data.archived, true);
  assert.strictEqual(removedRes.data.job.title, 'Developer');
  assert.strictEqual(removedRes.data.job.companyName, 'Acme');
  assert.strictEqual(removedRes.data.job.status, 'Closed / Removed');

  const otherSeekerRes = createMockRes();
  await ApplicationController.getArchivedJobDetails(
    {
      ...req,
      user: { id: 'seeker-2' }
    },
    otherSeekerRes
  );
  assert.strictEqual(otherSeekerRes.statusCode, 404);
  assert.strictEqual(findJob.mock.callCount(), 2);
});
