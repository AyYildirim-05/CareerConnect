
const test = require('node:test');
const assert = require('node:assert/strict');

const CompanyReviewModel = require('../models/companyReviewModel');
const CompanyModel = require('../models/companyModel');
const ApplicationModel = require('../models/applicationModel');
const JobPostingModel = require('../models/jobPostingModel');

const Controller = require('../controllers/companyReviewController');

const {
  authenticateToken,
  authorizeRoles
} = require('../middleware/authMiddleware');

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

function validFields() {
  return {
    difficulty: 4,
    roundCount: 3,
    notes: 'Technical interview and final discussion.'
  };
}

function createReview(overrides = {}) {
  return {
    id: 'review-1',
    companyId: 'co1',
    userId: 'seeker1',
    applicationId: 'app1',
    ...validFields(),
    created_at: '2026-11-30T12:00:00.000Z',
    updated_at: '2026-11-30T12:00:00.000Z',
    ...overrides
  };
}

function createApplication(overrides = {}) {
  return {
    id: 'app1',
    userId: 'seeker1',
    companyId: 'co1',
    jobId: 'job1',
    jobTitle: 'Frontend Developer',
    status: 'Interview',
    ...overrides
  };
}

function createRequest(overrides = {}) {
  return {
    user: {
      id: 'seeker1',
      role: 'Job Seeker'
    },
    params: {
      companyId: 'co1',
      id: 'review-1'
    },
    body: {
      companyId: 'co1',
      applicationId: 'app1',
      ...validFields()
    },
    ...overrides
  };
}

function mockCompany(t) {
  t.mock.method(
    CompanyModel,
    'findById',
    async () => ({
      id: 'co1',
      name: 'Test Company'
    })
  );
}

function mockApplication(t, overrides = {}) {
  t.mock.method(
    ApplicationModel,
    'findById',
    async () => createApplication(overrides)
  );
}

// ========================================
// MODEL VALIDATION
// ========================================

test('US-19: valid review fields are accepted', () => {
  const result = CompanyReviewModel.validate(
    validFields()
  );

  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, {});
});

test('US-19: difficulty outside 1-5 is rejected', () => {
  for (const difficulty of [0, 6, -1, 2.5, '4']) {
    const result = CompanyReviewModel.validate({
      ...validFields(),
      difficulty
    });

    assert.equal(result.valid, false);
    assert.ok(result.errors.difficulty);
  }
});

test('US-19: invalid interview round counts are rejected', () => {
  for (const roundCount of [0, -1, 51, 1.5, '3']) {
    const result = CompanyReviewModel.validate({
      ...validFields(),
      roundCount
    });

    assert.equal(result.valid, false);
    assert.ok(result.errors.roundCount);
  }
});

test('US-19: empty or oversized notes are rejected', () => {
  for (const notes of [
    '',
    '   ',
    undefined,
    'x'.repeat(3001)
  ]) {
    const result = CompanyReviewModel.validate({
      ...validFields(),
      notes
    });

    assert.equal(result.valid, false);
    assert.ok(result.errors.notes);
  }
});

test('US-19: boundary values are accepted', () => {
  const minimum = CompanyReviewModel.validate({
    difficulty: 1,
    roundCount: 1,
    notes: 'x'
  });

  const maximum = CompanyReviewModel.validate({
    difficulty: 5,
    roundCount: 50,
    notes: 'x'.repeat(3000)
  });

  assert.equal(minimum.valid, true);
  assert.equal(maximum.valid, true);
});

test('US-19: review notes are trimmed', () => {
  const result = CompanyReviewModel.validate({
    ...validFields(),
    notes: '  Good interview experience.  '
  });

  assert.equal(result.valid, true);
  assert.equal(
    result.fields.notes,
    'Good interview experience.'
  );
});

// ========================================
// ANONYMITY AND REVIEW ID
// ========================================

test('US-19: public reviews hide author information', () => {
  const review = createReview({
    applicantName: 'Test Candidate',
    applicantEmail: 'candidate@example.com'
  });

  const result = CompanyReviewModel.toPublic(review);

  assert.equal(result.id, review.id);
  assert.equal(result.difficulty, 4);
  assert.equal(result.roundCount, 3);

  assert.equal('userId' in result, false);
  assert.equal('applicationId' in result, false);
  assert.equal('applicantName' in result, false);
  assert.equal('applicantEmail' in result, false);
});

test('US-19: public review IDs are random UUIDs', () => {
  const first = CompanyReviewModel.generateId();
  const second = CompanyReviewModel.generateId();

  assert.notEqual(first, second);

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  assert.match(first, uuidPattern);
  assert.match(second, uuidPattern);
});

test('US-19: duplicate prevention keys are stable', () => {
  const first =
    CompanyReviewModel.generateLockId('app1');

  const second =
    CompanyReviewModel.generateLockId('app1');

  const different =
    CompanyReviewModel.generateLockId('app2');

  assert.equal(first, second);
  assert.notEqual(first, different);
});

// ========================================
// PUBLIC REVIEW LIST
// ========================================

test('US-19: public reviews return anonymous data and correct statistics', async (t) => {
  mockCompany(t);

  t.mock.method(
    CompanyReviewModel,
    'findByCompany',
    async () => [
      createReview({
        difficulty: 4,
        roundCount: 3
      }),
      createReview({
        id: 'review-2',
        difficulty: 2,
        roundCount: 1
      })
    ]
  );

  const res = createMockRes();

  await Controller.listByCompany(
    createRequest(),
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.data.reviews.length, 2);

  assert.equal(res.data.summary.total, 2);
  assert.equal(res.data.summary.averageDifficulty, 3);
  assert.equal(res.data.summary.averageRounds, 2);

  assert.deepEqual(
    res.data.summary.distribution,
    {
      1: 0,
      2: 1,
      3: 0,
      4: 1,
      5: 0
    }
  );

  for (const review of res.data.reviews) {
    assert.equal('userId' in review, false);
    assert.equal('applicationId' in review, false);
  }
});

test('US-19: company with no reviews returns empty statistics', async (t) => {
  mockCompany(t);

  t.mock.method(
    CompanyReviewModel,
    'findByCompany',
    async () => []
  );

  const res = createMockRes();

  await Controller.listByCompany(
    createRequest(),
    res
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.data.reviews, []);
  assert.equal(res.data.summary.total, 0);
  assert.equal(res.data.summary.averageDifficulty, null);
  assert.equal(res.data.summary.averageRounds, null);
});

test('US-19: nonexistent company returns 404', async (t) => {
  t.mock.method(
    CompanyModel,
    'findById',
    async () => null
  );

  const res = createMockRes();

  await Controller.listByCompany(
    createRequest(),
    res
  );

  assert.equal(res.statusCode, 404);
});

// ========================================
// INTERVIEW ELIGIBILITY
// ========================================

test('US-19: eligible interview applications are returned', async (t) => {
  mockCompany(t);

  t.mock.method(
    ApplicationModel,
    'findByUser',
    async () => [
      createApplication(),
      createApplication({
        id: 'app2',
        status: 'Applied'
      }),
      createApplication({
        id: 'app3',
        companyId: 'co2'
      }),
      createApplication({
        id: 'app4',
        userId: 'another-user'
      })
    ]
  );

  t.mock.method(
    CompanyReviewModel,
    'findByUser',
    async () => []
  );

  const res = createMockRes();

  await Controller.checkEligibility(
    createRequest(),
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.data.eligible, true);
  assert.equal(res.data.applications.length, 1);
  assert.equal(res.data.applications[0].id, 'app1');
});

test('US-19: already reviewed applications are excluded', async (t) => {
  mockCompany(t);

  t.mock.method(
    ApplicationModel,
    'findByUser',
    async () => [createApplication()]
  );

  t.mock.method(
    CompanyReviewModel,
    'findByUser',
    async () => [createReview()]
  );

  const res = createMockRes();

  await Controller.checkEligibility(
    createRequest(),
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.data.eligible, false);
  assert.equal(res.data.applications.length, 0);
  assert.equal(res.data.myReviews.length, 1);

  assert.equal(
    'userId' in res.data.myReviews[0],
    false
  );
});

// ========================================
// CREATE REVIEW
// ========================================

test('US-19: eligible candidate can submit a review', async (t) => {
  mockCompany(t);
  mockApplication(t);

  const createMock = t.mock.method(
    CompanyReviewModel,
    'create',
    async (data) => {
      assert.equal(data.userId, 'seeker1');
      assert.equal(data.applicationId, 'app1');
      assert.equal(data.companyId, 'co1');

      return createReview(data.fields);
    }
  );

  const res = createMockRes();

  await Controller.create(createRequest(), res);

  assert.equal(res.statusCode, 201);
  assert.equal(createMock.mock.callCount(), 1);
  assert.equal(res.data.review.difficulty, 4);
  assert.equal('userId' in res.data.review, false);
  assert.equal('applicationId' in res.data.review, false);
});

test('US-19: application without Interview status is rejected', async (t) => {
  mockCompany(t);
  mockApplication(t, {
    status: 'Applied'
  });

  const createMock = t.mock.method(
    CompanyReviewModel,
    'create',
    async () => createReview()
  );

  const res = createMockRes();

  await Controller.create(createRequest(), res);

  assert.equal(res.statusCode, 403);
  assert.equal(createMock.mock.callCount(), 0);
});

test('US-19: another users application cannot be reviewed', async (t) => {
  mockCompany(t);
  mockApplication(t, {
    userId: 'seeker2'
  });

  const createMock = t.mock.method(
    CompanyReviewModel,
    'create',
    async () => createReview()
  );

  const res = createMockRes();

  await Controller.create(createRequest(), res);

  assert.equal(res.statusCode, 404);
  assert.equal(createMock.mock.callCount(), 0);
});

test('US-19: incorrect company association is rejected', async (t) => {
  mockCompany(t);
  mockApplication(t, {
    companyId: 'co2'
  });

  const res = createMockRes();

  await Controller.create(createRequest(), res);

  assert.equal(res.statusCode, 403);
});

test('US-19: older applications resolve company through job posting', async (t) => {
  mockCompany(t);
  mockApplication(t, {
    companyId: null
  });

  t.mock.method(
    JobPostingModel,
    'findById',
    async () => ({
      id: 'job1',
      companyId: 'co1'
    })
  );

  t.mock.method(
    CompanyReviewModel,
    'create',
    async () => createReview()
  );

  const res = createMockRes();

  await Controller.create(createRequest(), res);

  assert.equal(res.statusCode, 201);
});

test('US-19: duplicate review error returns 409', async (t) => {
  mockCompany(t);
  mockApplication(t);

  t.mock.method(
    CompanyReviewModel,
    'create',
    async () => {
      throw CompanyReviewModel.createError(
        'DUPLICATE_REVIEW',
        'You have already reviewed this interview.'
      );
    }
  );

  const res = createMockRes();

  await Controller.create(createRequest(), res);

  assert.equal(res.statusCode, 409);
});

test('US-19: invalid review information returns 400', async (t) => {
  mockCompany(t);
  mockApplication(t);

  t.mock.method(
    CompanyReviewModel,
    'create',
    async ({ fields }) => {
      CompanyReviewModel.validateOrThrow(fields);
      return createReview();
    }
  );

  const req = createRequest({
    body: {
      companyId: 'co1',
      applicationId: 'app1',
      ...validFields(),
      difficulty: 6
    }
  });

  const res = createMockRes();

  await Controller.create(req, res);

  assert.equal(res.statusCode, 400);
  assert.ok(res.data.errors.difficulty);
});

// ========================================
// UPDATE REVIEW
// ========================================

test('US-19: owner can update a review', async (t) => {
  t.mock.method(
    CompanyReviewModel,
    'update',
    async (id, userId, fields) => {
      assert.equal(id, 'review-1');
      assert.equal(userId, 'seeker1');

      return createReview(fields);
    }
  );

  const req = createRequest({
    body: {
      difficulty: 5,
      roundCount: 4,
      notes: 'Updated interview experience.'
    }
  });

  const res = createMockRes();

  await Controller.update(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.data.review.difficulty, 5);
  assert.equal(res.data.review.roundCount, 4);
  assert.equal('userId' in res.data.review, false);
});

test('US-19: forbidden update returns 403', async (t) => {
  t.mock.method(
    CompanyReviewModel,
    'update',
    async () => {
      throw CompanyReviewModel.createError(
        'FORBIDDEN',
        'You can only edit your own reviews.'
      );
    }
  );

  const res = createMockRes();

  await Controller.update(
    createRequest({
      user: {
        id: 'seeker2',
        role: 'Job Seeker'
      }
    }),
    res
  );

  assert.equal(res.statusCode, 403);
});

// ========================================
// DELETE REVIEW
// ========================================

test('US-19: owner can delete a review', async (t) => {
  const deleteMock = t.mock.method(
    CompanyReviewModel,
    'delete',
    async (id, userId) => {
      assert.equal(id, 'review-1');
      assert.equal(userId, 'seeker1');
      return true;
    }
  );

  const res = createMockRes();

  await Controller.delete(createRequest(), res);

  assert.equal(res.statusCode, 200);
  assert.equal(deleteMock.mock.callCount(), 1);
});

test('US-19: forbidden deletion returns 403', async (t) => {
  t.mock.method(
    CompanyReviewModel,
    'delete',
    async () => {
      throw CompanyReviewModel.createError(
        'FORBIDDEN',
        'You can only delete your own reviews.'
      );
    }
  );

  const res = createMockRes();

  await Controller.delete(
    createRequest({
      user: {
        id: 'seeker2',
        role: 'Job Seeker'
      }
    }),
    res
  );

  assert.equal(res.statusCode, 403);
});

test('US-19: deleting a nonexistent review returns 404', async (t) => {
  t.mock.method(
    CompanyReviewModel,
    'delete',
    async () => {
      throw CompanyReviewModel.createError(
        'NOT_FOUND',
        'Review not found.'
      );
    }
  );

  const res = createMockRes();

  await Controller.delete(createRequest(), res);

  assert.equal(res.statusCode, 404);
});

// ========================================
// AUTHENTICATION AND ROLE AUTHORIZATION
// ========================================

test('US-19: missing authentication token returns 401', () => {
  const res = createMockRes();

  let nextCalled = false;

  authenticateToken(
    { headers: {} },
    res,
    () => {
      nextCalled = true;
    }
  );

  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test('US-19: recruiter cannot manage interview reviews', () => {
  const middleware = authorizeRoles('Job Seeker');

  const res = createMockRes();

  let nextCalled = false;

  middleware(
    {
      user: {
        id: 'rec1',
        role: 'Recruiter'
      }
    },
    res,
    () => {
      nextCalled = true;
    }
  );

  assert.equal(res.statusCode, 403);
  assert.equal(nextCalled, false);
});

test('US-19: job seeker passes role authorization', () => {
  const middleware = authorizeRoles('Job Seeker');

  const res = createMockRes();

  let nextCalled = false;

  middleware(
    {
      user: {
        id: 'seeker1',
        role: 'Job Seeker'
      }
    },
    res,
    () => {
      nextCalled = true;
    }
  );

  assert.equal(nextCalled, true);
});
