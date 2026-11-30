const test = require('node:test');
const assert = require('node:assert');
const JobSeekerModel = require('../models/jobSeekerModel');
const RecruiterModel = require('../models/recruiterModel');
const {
  getProfile,
  updateProfile
} = require('../controllers/profileController');
const {
  uploadProfileResume,
  previewProfileResume,
  deleteProfileResume
} = require('../controllers/profileResumeController');

function createMockRes() {
  return {
    statusCode: 200,
    data: null,
    sentFile: null,
    sentOptions: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.data = payload;
      return this;
    },
    sendFile(filePath, options) {
      this.sentFile = filePath;
      this.sentOptions = options;
      return this;
    }
  };
}

test('profileController.getProfile returns profile for Job Seeker and 404 otherwise', async (t) => {
  t.mock.method(JobSeekerModel, 'findById', async (id) => {
    if (id === 'seeker-1') {
      return {
        id: 'seeker-1',
        role: JobSeekerModel.ROLE,
        profile: { firstName: 'Jane', lastName: 'Doe', headline: 'Developer' }
      };
    }
    if (id === 'recruiter-1') {
      return { id: 'recruiter-1', role: 'Recruiter', profile: {} };
    }
    return null;
  });

  const okRes = createMockRes();
  await getProfile({ user: { id: 'seeker-1' } }, okRes);
  assert.strictEqual(okRes.statusCode, 200);
  assert.strictEqual(okRes.data.profile.firstName, 'Jane');

  const recRes = createMockRes();
  await getProfile({ user: { id: 'recruiter-1' } }, recRes);
  assert.strictEqual(recRes.statusCode, 404);

  const missingRes = createMockRes();
  await getProfile({ user: { id: 'unknown' } }, missingRes);
  assert.strictEqual(missingRes.statusCode, 404);
});

test('profileController.updateProfile validates input fields and saves trimmed updates', async (t) => {
  let savedUpdates = null;
  t.mock.method(JobSeekerModel, 'findById', async (id) =>
    id === 'seeker-1'
      ? { id: 'seeker-1', role: JobSeekerModel.ROLE, profile: {} }
      : null
  );
  t.mock.method(JobSeekerModel, 'updateProfile', async (id, updates) => {
    savedUpdates = updates;
    return { id, profile: updates };
  });

  // Invalid body type
  const badBodyRes = createMockRes();
  await updateProfile({ user: { id: 'seeker-1' }, body: [] }, badBodyRes);
  assert.strictEqual(badBodyRes.statusCode, 400);

  // Field exceeds max length
  const longPhoneRes = createMockRes();
  await updateProfile(
    { user: { id: 'seeker-1' }, body: { phone: '1'.repeat(35) } },
    longPhoneRes
  );
  assert.strictEqual(longPhoneRes.statusCode, 400);

  // No valid fields provided
  const emptyRes = createMockRes();
  await updateProfile(
    { user: { id: 'seeker-1' }, body: { unknownField: 'abc' } },
    emptyRes
  );
  assert.strictEqual(emptyRes.statusCode, 400);

  // Valid update trims whitespace
  const okRes = createMockRes();
  await updateProfile(
    {
      user: { id: 'seeker-1' },
      body: {
        firstName: '  Jane  ',
        lastName: ' Doe ',
        headline: ' Full-Stack Engineer '
      }
    },
    okRes
  );
  assert.strictEqual(okRes.statusCode, 200);
  assert.deepStrictEqual(savedUpdates, {
    firstName: 'Jane',
    lastName: 'Doe',
    headline: 'Full-Stack Engineer'
  });
});

test('profileController supports fetching and updating Recruiter profiles', async (t) => {
  let savedRecruiterUpdates = null;

  t.mock.method(RecruiterModel, 'findById', async (id) => {
    if (id === 'rec-1') {
      return {
        id: 'rec-1',
        role: RecruiterModel.ROLE,
        recruiterProfile: {
          firstName: 'Sarah',
          lastName: 'Connor',
          position: 'Talent Lead',
          department: 'Engineering',
          location: 'Montreal, QC',
          bio: 'Hiring engineers'
        }
      };
    }
    return null;
  });

  t.mock.method(RecruiterModel, 'updateCompanyProfile', async (id, updates) => {
    savedRecruiterUpdates = updates;
    return { id, recruiterProfile: updates };
  });

  // GET recruiter profile
  const getRes = createMockRes();
  await getProfile({ user: { id: 'rec-1', role: 'Recruiter' } }, getRes);
  assert.strictEqual(getRes.statusCode, 200);
  assert.strictEqual(getRes.data.profile.firstName, 'Sarah');
  assert.strictEqual(getRes.data.profile.position, 'Talent Lead');

  // Missing recruiter -> 404
  const missingRes = createMockRes();
  await getProfile({ user: { id: 'missing', role: 'Recruiter' } }, missingRes);
  assert.strictEqual(missingRes.statusCode, 404);

  // Invalid recruiter field length -> 400
  const badRes = createMockRes();
  await updateProfile(
    {
      user: { id: 'rec-1', role: 'Recruiter' },
      body: { position: 'x'.repeat(130) }
    },
    badRes
  );
  assert.strictEqual(badRes.statusCode, 400);

  // Valid recruiter update
  const okRes = createMockRes();
  await updateProfile(
    {
      user: { id: 'rec-1', role: 'Recruiter' },
      body: {
        firstName: '  Sarah  ',
        lastName: ' Connor ',
        position: ' Senior Recruiter ',
        department: ' Engineering ',
        location: ' Montreal, QC ',
        bio: ' Hiring full-stack developers '
      }
    },
    okRes
  );
  assert.strictEqual(okRes.statusCode, 200);
  assert.deepStrictEqual(savedRecruiterUpdates, {
    firstName: 'Sarah',
    lastName: 'Connor',
    position: 'Senior Recruiter',
    department: 'Engineering',
    location: 'Montreal, QC',
    bio: 'Hiring full-stack developers'
  });
});

test('profileResumeController uploads, previews, deletes PDF and handles errors', async () => {
  const testUserId = `test-profile-resume-${Date.now()}`;

  // Unauthorized
  const unauthRes = createMockRes();
  await uploadProfileResume({ user: null, file: null }, unauthRes);
  assert.strictEqual(unauthRes.statusCode, 401);

  // Missing file
  const noFileRes = createMockRes();
  await uploadProfileResume(
    { user: { id: testUserId }, file: null },
    noFileRes
  );
  assert.strictEqual(noFileRes.statusCode, 400);

  // Preview before upload -> 404
  const missingPreviewRes = createMockRes();
  await previewProfileResume({ user: { id: testUserId } }, missingPreviewRes);
  assert.strictEqual(missingPreviewRes.statusCode, 404);

  try {
    // Upload PDF
    const uploadRes = createMockRes();
    await uploadProfileResume(
      {
        user: { id: testUserId },
        file: {
          originalname: 'resume.pdf',
          buffer: Buffer.from('%PDF-1.4 sample resume')
        }
      },
      uploadRes
    );
    assert.strictEqual(uploadRes.statusCode, 200);
    assert.strictEqual(uploadRes.data.success, true);
    assert.strictEqual(uploadRes.data.filename, 'resume.pdf');

    // Preview PDF
    const previewRes = createMockRes();
    await previewProfileResume({ user: { id: testUserId } }, previewRes);
    assert.ok(previewRes.sentFile.endsWith('.pdf'));
    assert.strictEqual(
      previewRes.sentOptions.headers['Content-Type'],
      'application/pdf'
    );

    // Delete PDF
    const deleteRes = createMockRes();
    await deleteProfileResume({ user: { id: testUserId } }, deleteRes);
    assert.strictEqual(deleteRes.statusCode, 200);
    assert.strictEqual(deleteRes.data.success, true);

    // Delete again -> 404
    const deleteAgainRes = createMockRes();
    await deleteProfileResume({ user: { id: testUserId } }, deleteAgainRes);
    assert.strictEqual(deleteAgainRes.statusCode, 404);
  } finally {
    // Best-effort cleanup in case an assertion failed mid-test
    await deleteProfileResume({ user: { id: testUserId } }, createMockRes());
  }
});
