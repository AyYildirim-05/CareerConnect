const test = require('node:test');
const assert = require('node:assert');
const ApplicationModel = require('../models/applicationModel');
const JobPostingModel = require('../models/jobPostingModel');
const JobSeekerModel = require('../models/jobSeekerModel');
const ApplicationController = require('../controllers/applicationController');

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

// Experience calculator tests
test('ApplicationModel.estimateExperienceYears calculates years from work history dates', () => {
  const profileWithDates = {
    workExperience: [{ dates: '2020 - 2022' }, { dates: '2022 - 2024' }]
  };
  const years = ApplicationModel.estimateExperienceYears(profileWithDates);
  assert.strictEqual(years, 4);

  const profileExplicit = {
    yearsOfExperience: 5
  };
  assert.strictEqual(
    ApplicationModel.estimateExperienceYears(profileExplicit),
    5
  );

  const emptyProfile = {};
  assert.strictEqual(ApplicationModel.estimateExperienceYears(emptyProfile), 0);
});

// Candidate filtering tests
test('ApplicationModel.filterByJob filters applicants by technical skill', async () => {
  const origFindByJob = ApplicationModel.findByJob;
  const origFindSeeker = JobSeekerModel.findById;

  ApplicationModel.findByJob = async () => [
    {
      id: 'app1',
      userId: 'user1',
      jobId: 'job1',
      created_at: '2026-10-01T10:00:00Z'
    },
    {
      id: 'app2',
      userId: 'user2',
      jobId: 'job1',
      created_at: '2026-10-02T10:00:00Z'
    }
  ];

  JobSeekerModel.findById = async (userId) => {
    if (userId === 'user1') {
      return {
        id: 'user1',
        email: 'alice@test.com',
        profile: {
          firstName: 'Alice',
          skills: ['React', 'TypeScript', 'Node.js']
        }
      };
    }
    return {
      id: 'user2',
      email: 'bob@test.com',
      profile: { firstName: 'Bob', skills: ['Python', 'Django'] }
    };
  };

  try {
    const results = await ApplicationModel.filterByJob('job1', {
      skill: 'React'
    });
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].applicantName, 'Alice');

    const pythonResults = await ApplicationModel.filterByJob('job1', {
      skill: 'Python'
    });
    assert.strictEqual(pythonResults.length, 1);
    assert.strictEqual(pythonResults[0].applicantName, 'Bob');
  } finally {
    ApplicationModel.findByJob = origFindByJob;
    JobSeekerModel.findById = origFindSeeker;
  }
});

test('ApplicationModel.filterByJob filters applicants by minimum years of experience', async () => {
  const origFindByJob = ApplicationModel.findByJob;
  const origFindSeeker = JobSeekerModel.findById;

  ApplicationModel.findByJob = async () => [
    {
      id: 'app1',
      userId: 'user1',
      jobId: 'job1',
      created_at: '2026-10-01T10:00:00Z'
    },
    {
      id: 'app2',
      userId: 'user2',
      jobId: 'job1',
      created_at: '2026-10-02T10:00:00Z'
    }
  ];

  JobSeekerModel.findById = async (userId) => {
    if (userId === 'user1') {
      return {
        id: 'user1',
        profile: { firstName: 'Junior Dev', yearsOfExperience: 1 }
      };
    }
    return {
      id: 'user2',
      profile: { firstName: 'Senior Dev', yearsOfExperience: 5 }
    };
  };

  try {
    const results = await ApplicationModel.filterByJob('job1', {
      experience: '3'
    });
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].applicantName, 'Senior Dev');
    assert.strictEqual(results[0].experienceYears, 5);
  } finally {
    ApplicationModel.findByJob = origFindByJob;
    JobSeekerModel.findById = origFindSeeker;
  }
});

test('ApplicationModel.filterByJob filters applicants by location and keyword', async () => {
  const origFindByJob = ApplicationModel.findByJob;
  const origFindSeeker = JobSeekerModel.findById;

  ApplicationModel.findByJob = async () => [
    {
      id: 'app1',
      userId: 'user1',
      jobId: 'job1',
      created_at: '2026-10-01T10:00:00Z'
    },
    {
      id: 'app2',
      userId: 'user2',
      jobId: 'job1',
      created_at: '2026-10-02T10:00:00Z'
    }
  ];

  JobSeekerModel.findById = async (userId) => {
    if (userId === 'user1') {
      return {
        id: 'user1',
        profile: {
          firstName: 'Sarah',
          location: 'Montreal, QC',
          headline: 'Full Stack Engineer'
        }
      };
    }
    return {
      id: 'user2',
      profile: {
        firstName: 'David',
        location: 'Toronto, ON',
        headline: 'Data Scientist'
      }
    };
  };

  try {
    const locResults = await ApplicationModel.filterByJob('job1', {
      location: 'Montreal'
    });
    assert.strictEqual(locResults.length, 1);
    assert.strictEqual(locResults[0].applicantName, 'Sarah');

    const kwResults = await ApplicationModel.filterByJob('job1', {
      keyword: 'Scientist'
    });
    assert.strictEqual(kwResults.length, 1);
    assert.strictEqual(kwResults[0].applicantName, 'David');
  } finally {
    ApplicationModel.findByJob = origFindByJob;
    JobSeekerModel.findById = origFindSeeker;
  }
});

test('ApplicationModel.filterByJob sorts applicants by submission date and name', async () => {
  const origFindByJob = ApplicationModel.findByJob;
  const origFindSeeker = JobSeekerModel.findById;

  ApplicationModel.findByJob = async () => [
    {
      id: 'app1',
      userId: 'user1',
      jobId: 'job1',
      created_at: '2026-10-01T10:00:00Z'
    },
    {
      id: 'app2',
      userId: 'user2',
      jobId: 'job1',
      created_at: '2026-10-05T10:00:00Z'
    }
  ];

  JobSeekerModel.findById = async (userId) => {
    if (userId === 'user1') {
      return { id: 'user1', profile: { firstName: 'Zoe' } };
    }
    return { id: 'user2', profile: { firstName: 'Adam' } };
  };

  try {
    // Sort by name ascending
    const nameAsc = await ApplicationModel.filterByJob('job1', {
      sortBy: 'name',
      order: 'asc'
    });
    assert.strictEqual(nameAsc[0].applicantName, 'Adam');
    assert.strictEqual(nameAsc[1].applicantName, 'Zoe');

    // Sort by date ascending (oldest first)
    const dateAsc = await ApplicationModel.filterByJob('job1', {
      sortBy: 'date',
      order: 'asc'
    });
    assert.strictEqual(dateAsc[0].applicantName, 'Zoe');
    assert.strictEqual(dateAsc[1].applicantName, 'Adam');
  } finally {
    ApplicationModel.findByJob = origFindByJob;
    JobSeekerModel.findById = origFindSeeker;
  }
});

test('ApplicationController.listByJob handles query parameters and rejects unauthorized recruiters', async () => {
  const origFindJob = JobPostingModel.findById;
  const origFilter = ApplicationModel.filterByJob;

  JobPostingModel.findById = async (id) => ({
    id,
    recruiterId: 'recruiter1'
  });

  let capturedJobId = null;
  let capturedFilters = null;

  ApplicationModel.filterByJob = async (jobId, filters) => {
    capturedJobId = jobId;
    capturedFilters = filters;
    return [{ id: 'app1', applicantName: 'Candidate One', skills: ['React'] }];
  };

  try {
    const req = {
      user: { id: 'recruiter1', role: 'Recruiter' },
      params: { id: 'job100' },
      query: { skill: 'React', experience: '2' }
    };
    const res = createMockRes();

    await ApplicationController.listByJob(req, res);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(capturedJobId, 'job100');
    assert.strictEqual(capturedFilters.skill, 'React');
    assert.strictEqual(capturedFilters.experience, '2');
    assert.strictEqual(res.data.applications.length, 1);
    assert.strictEqual(res.data.total, 1);

    // Reject different recruiter
    const forbiddenReq = {
      user: { id: 'other_recruiter', role: 'Recruiter' },
      params: { id: 'job100' },
      query: {}
    };
    const forbiddenRes = createMockRes();
    await ApplicationController.listByJob(forbiddenReq, forbiddenRes);
    assert.strictEqual(forbiddenRes.statusCode, 403);
  } finally {
    JobPostingModel.findById = origFindJob;
    ApplicationModel.filterByJob = origFilter;
  }
});

test('ApplicationModel.filterByJob filters applicants by status (including Under Review) and date range', async () => {
  const origFindByJob = ApplicationModel.findByJob;
  const origFindSeeker = JobSeekerModel.findById;

  ApplicationModel.findByJob = async () => [
    {
      id: 'app1',
      userId: 'user1',
      jobId: 'job1',
      status: 'Applied',
      created_at: '2026-10-01T10:00:00.000Z'
    },
    {
      id: 'app2',
      userId: 'user2',
      jobId: 'job1',
      status: 'Under Review',
      created_at: '2026-10-15T12:00:00.000Z'
    },
    {
      id: 'app3',
      userId: 'user3',
      jobId: 'job1',
      status: 'Interview',
      created_at: '2026-11-05T14:00:00.000Z'
    }
  ];

  JobSeekerModel.findById = async (userId) => ({
    id: userId,
    profile: { firstName: `Candidate ${userId}` }
  });

  try {
    assert.ok(ApplicationModel.VALID_STATUSES.includes('Under Review'));

    const underReview = await ApplicationModel.filterByJob('job1', {
      status: 'Under Review'
    });
    assert.strictEqual(underReview.length, 1);
    assert.strictEqual(underReview[0].id, 'app2');

    const dateFiltered = await ApplicationModel.filterByJob('job1', {
      startDate: '2026-10-10',
      endDate: '2026-10-31'
    });
    assert.strictEqual(dateFiltered.length, 1);
    assert.strictEqual(dateFiltered[0].id, 'app2');
  } finally {
    ApplicationModel.findByJob = origFindByJob;
    JobSeekerModel.findById = origFindSeeker;
  }
});
