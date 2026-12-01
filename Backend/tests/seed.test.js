const test = require('node:test');
const assert = require('node:assert/strict');
const { seedDatabase, collectionsToClear } = require('../scripts/seed');
const db = require('../config/db');
const {
  UserModel,
  CompanyModel,
  JobPostingModel,
  ApplicationModel
} = require('../models');

test('Database Cleanup & Seeding Utility', async (t) => {
  // Isolate seeding tests to the in-memory mock Firestore so local .env
  // Firebase credentials are never wiped during `npm test`.
  const originalProvider = process.env.DB_PROVIDER;
  process.env.DB_PROVIDER = 'mock';
  t.after(() => {
    if (originalProvider === undefined) delete process.env.DB_PROVIDER;
    else process.env.DB_PROVIDER = originalProvider;
  });

  // Ensure database initialization
  await db.initDb();

  await t.test(
    'blocks execution when NODE_ENV is set to production',
    async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        await assert.rejects(
          async () => {
            await seedDatabase();
          },
          {
            message:
              'Database cleanup & seeding is strictly forbidden in production (NODE_ENV=production).'
          }
        );
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    }
  );

  await t.test(
    'teardown order includes all target relational collections',
    () => {
      assert.ok(Array.isArray(collectionsToClear));
      assert.ok(collectionsToClear.includes('company_reviews'));
      assert.ok(collectionsToClear.includes('company_review_locks'));
      assert.ok(collectionsToClear.includes('applications'));
      assert.ok(collectionsToClear.includes('jobPostings'));
      assert.ok(collectionsToClear.includes('companies'));
      assert.ok(collectionsToClear.includes('users'));
    }
  );

  await t.test(
    'seedDatabase populates exact expected numbers of recruiters, seekers, companies and jobs',
    async () => {
      const result = await seedDatabase();

      assert.equal(result.counts.companies, 3);
      assert.equal(result.counts.recruiters, 3);
      assert.equal(result.counts.jobSeekers, 5);
      assert.ok(result.counts.jobPostings >= 5);
      assert.ok(result.counts.applications >= 5);

      // Verify credentials returned for testing
      assert.equal(result.credentials.recruiters.length, 3);
      assert.equal(result.credentials.jobSeekers.length, 5);
      assert.ok(result.credentials.recruiters[0].email);
      assert.ok(result.credentials.recruiters[0].password);
    }
  );

  await t.test(
    'enforces strict relational and referential integrity',
    async () => {
      const result = await seedDatabase();
      const currentFirestore = db.getFirestore();

      // Verify all recruiters are bound to a valid company
      for (const rec of result.credentials.recruiters) {
        const user = await UserModel.findByEmail(rec.email);
        assert.ok(user, `User ${rec.email} should exist`);
        assert.equal(user.role, 'Recruiter');
        const companyId = user.companyId || user.recruiterProfile?.companyId;
        assert.ok(companyId, `Recruiter ${rec.email} should have companyId`);

        const companyDoc = await currentFirestore
          .collection(CompanyModel.COLLECTION)
          .doc(companyId)
          .get();
        assert.ok(
          companyDoc.exists,
          `Company ${companyId} should exist in database`
        );
      }

      // Verify all job postings reference an existing company and recruiter
      const jobsSnapshot = await currentFirestore
        .collection(JobPostingModel.COLLECTION)
        .get();
      assert.ok(jobsSnapshot.docs.length >= 5);
      for (const doc of jobsSnapshot.docs) {
        const job = doc.data();
        assert.ok(job.companyId);
        assert.ok(job.recruiterId);

        const recruiterDoc = await currentFirestore
          .collection(UserModel.COLLECTION)
          .doc(job.recruiterId)
          .get();
        assert.ok(
          recruiterDoc.exists,
          `Job ${doc.id} must link to a valid recruiter`
        );
      }

      // Verify all applications reference existing candidate and job posting
      const appsSnapshot = await currentFirestore
        .collection(ApplicationModel.COLLECTION)
        .get();
      assert.ok(appsSnapshot.docs.length >= 5);
      for (const doc of appsSnapshot.docs) {
        const app = doc.data();
        const userDoc = await currentFirestore
          .collection(UserModel.COLLECTION)
          .doc(app.userId)
          .get();
        assert.ok(
          userDoc.exists,
          `Application ${doc.id} must link to a valid candidate`
        );

        const jobDoc = await currentFirestore
          .collection(JobPostingModel.COLLECTION)
          .doc(app.jobId)
          .get();
        assert.ok(
          jobDoc.exists,
          `Application ${doc.id} must link to a valid job`
        );
      }
    }
  );

  await t.test(
    'is idempotent: running multiple times leaves clean, duplicate-free state',
    async () => {
      await seedDatabase();
      const secondRun = await seedDatabase();

      // Counts remain exact, without duplicates
      assert.equal(secondRun.counts.companies, 3);
      assert.equal(secondRun.counts.recruiters, 3);
      assert.equal(secondRun.counts.jobSeekers, 5);

      const currentFirestore = db.getFirestore();
      const usersSnapshot = await currentFirestore
        .collection(UserModel.COLLECTION)
        .get();
      assert.equal(usersSnapshot.docs.length, 8); // 3 recruiters + 5 job seekers
    }
  );
});
