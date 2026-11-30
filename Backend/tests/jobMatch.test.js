const test = require('node:test');
const assert = require('node:assert');
const db = require('../config/db');
const MatchPromptBuilder = require('../services/matchPromptBuilder');
const LocalCompatibilityAnalyzer = require('../services/localCompatibilityAnalyzer');
const CompatibilityService = require('../services/compatibilityService');
const JobMatchController = require('../controllers/jobMatchController');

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

test('MatchPromptBuilder.buildCompatibilityPrompt includes candidate skills and job requirements', () => {
  const prompt = MatchPromptBuilder.buildCompatibilityPrompt({
    candidateText: 'Experienced with React, Node.js, and PostgreSQL.',
    candidateSkills: ['React', 'Node.js', 'PostgreSQL'],
    job: {
      title: 'Senior Full Stack Developer',
      companyName: 'CloudScale Technologies',
      department: 'Engineering',
      description: 'Build full-stack cloud portals.',
      requirements: 'React, Node.js, PostgreSQL, Docker, Kubernetes'
    }
  });

  assert.ok(prompt.includes('Senior Full Stack Developer'));
  assert.ok(prompt.includes('CloudScale Technologies'));
  assert.ok(prompt.includes('React, Node.js, PostgreSQL'));
  assert.ok(prompt.includes('Docker, Kubernetes'));
});

test('MatchPromptBuilder.normalizeMatchPayload clamps score to 0-100 and enforces 2-3 summary bullets', () => {
  const normalized = MatchPromptBuilder.normalizeMatchPayload({
    matchScore: 112.4,
    matchedSkills: ['React', 'Node.js'],
    missingSkills: ['Docker'],
    summaryBullets: [
      'Matched core frontend and backend JS skills.',
      'Missing containerization experience with Docker.',
      'Good overall fit for the team.',
      'Extra fourth bullet that should be trimmed.'
    ]
  });

  assert.strictEqual(normalized.matchScore, 100);
  assert.strictEqual(normalized.summaryBullets.length, 3);
  assert.deepStrictEqual(normalized.matchedSkills, ['React', 'Node.js']);
  assert.deepStrictEqual(normalized.missingSkills, ['Docker']);
});

test('LocalCompatibilityAnalyzer.analyze computes 0-100% score and 2-3 bullet summary', () => {
  const sampleJob = {
    id: 'job_test_1',
    title: 'Full Stack Developer',
    companyName: 'CloudScale Technologies',
    description: 'Develop modern web services.',
    requirements: 'JavaScript, React, Node.js, PostgreSQL, Docker'
  };

  const result = LocalCompatibilityAnalyzer.analyze({
    candidateSkills: ['JavaScript', 'React', 'Node.js', 'PostgreSQL'],
    candidateText:
      'Full stack developer skilled in JavaScript, React, Node.js, and PostgreSQL.',
    job: sampleJob
  });

  assert.strictEqual(result.matchScore, 80);
  assert.ok(result.matchedSkills.includes('React'));
  assert.ok(result.matchedSkills.includes('Node.js'));
  assert.ok(result.missingSkills.includes('Docker'));
  assert.ok(
    result.summaryBullets.length >= 2 && result.summaryBullets.length <= 3
  );
});

test('CompatibilityService.analyzeCompatibility returns structured match score and gap analysis', async () => {
  CompatibilityService.clearCache();

  const sampleJob = {
    id: 'job_test_2',
    title: 'Backend Engineer',
    companyName: 'FinMetrics Global',
    description: 'Build financial APIs.',
    requirements: 'Node.js, Express, PostgreSQL, Docker'
  };

  const match = await CompatibilityService.analyzeCompatibility({
    candidateSkills: ['Node.js', 'Express'],
    resumeText: 'Backend developer with Node.js and Express experience.',
    job: sampleJob,
    useLlm: false
  });

  assert.strictEqual(match.jobId, 'job_test_2');
  assert.strictEqual(match.matchScore, 50);
  assert.deepStrictEqual(match.matchedSkills, ['Node.js', 'Express']);
  assert.deepStrictEqual(match.missingSkills, ['PostgreSQL', 'Docker']);
  assert.ok(
    match.summaryBullets.length >= 2 && match.summaryBullets.length <= 3
  );
});

test('JobMatchController.getMatchAnalysis handles GET/POST /api/jobs/:id/match', async () => {
  process.env.DB_PROVIDER = 'mock';
  await db.initDb();
  const firestore = db.getFirestore();
  await firestore.collection('jobPostings').doc('job_post_1').set({
    id: 'job_post_1',
    title: 'Senior Full Stack Developer',
    companyName: 'CloudScale Technologies',
    department: 'Core Platform Engineering',
    description:
      'Build high-performance APIs and dashboards with Node.js, Express, and React.',
    requirements:
      '3+ years experience with JavaScript, Express, React, and PostgreSQL.',
    status: 'published'
  });
  await firestore
    .collection('jobSeekers')
    .doc('user_seeker_1')
    .set({
      id: 'user_seeker_1',
      fullName: 'Alex Mercer',
      bio: 'Software engineer with JavaScript, React, Node.js, and PostgreSQL experience.',
      skills: ['JavaScript', 'React', 'Node.js', 'PostgreSQL']
    });
  CompatibilityService.clearCache();

  const req = {
    params: { id: 'job_post_1' },
    query: { mode: 'local' },
    user: { id: 'user_seeker_1', role: 'Job Seeker' },
    body: {}
  };
  const res = createMockRes();

  await JobMatchController.getMatchAnalysis(req, res);

  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.data.success, true);
  assert.ok(typeof res.data.match.matchScore === 'number');
  assert.ok(res.data.match.matchScore >= 0 && res.data.match.matchScore <= 100);
  assert.ok(Array.isArray(res.data.match.summaryBullets));
  assert.ok(
    res.data.match.summaryBullets.length >= 2 &&
      res.data.match.summaryBullets.length <= 3
  );
});

test('CompatibilityService.rankJobsForCandidate ranks jobs strictly descending from 100 to 0', async () => {
  CompatibilityService.clearCache();

  const jobs = [
    {
      id: 'job_low',
      title: 'iOS Swift Engineer',
      companyName: 'MobileCo',
      description: 'Build native iOS apps.',
      requirements: 'Swift, Objective-C, Xcode, CoreData',
      publishedAt: '2026-11-28T10:00:00.000Z'
    },
    {
      id: 'job_mid',
      title: 'Backend Platform Engineer',
      companyName: 'DataCorp',
      description: 'Build APIs and cloud infrastructure.',
      requirements: 'Node.js, PostgreSQL, Docker, Kubernetes',
      publishedAt: '2026-11-27T10:00:00.000Z'
    },
    {
      id: 'job_high',
      title: 'Full Stack JavaScript Developer',
      companyName: 'WebScale',
      description: 'Build full-stack React and Node.js applications.',
      requirements: 'JavaScript, React, Node.js, PostgreSQL',
      publishedAt: '2026-11-26T10:00:00.000Z'
    }
  ];

  const ranked = await CompatibilityService.rankJobsForCandidate({
    candidateSkills: ['JavaScript', 'React', 'Node.js', 'PostgreSQL'],
    resumeText:
      'Full stack engineer experienced with JavaScript, React, Node.js, and PostgreSQL.',
    jobs,
    useLlm: false
  });

  assert.strictEqual(ranked.length, 3);
  assert.strictEqual(ranked[0].id, 'job_high');
  assert.strictEqual(ranked[0].matchScore, 100);
  assert.strictEqual(ranked[1].id, 'job_mid');
  assert.strictEqual(ranked[1].matchScore, 50);
  assert.strictEqual(ranked[2].id, 'job_low');
  assert.strictEqual(ranked[2].matchScore, 0);

  for (let i = 0; i < ranked.length - 1; i += 1) {
    assert.ok(ranked[i].matchScore >= ranked[i + 1].matchScore);
    assert.ok(
      ranked[i].match && ranked[i].match.matchScore === ranked[i].matchScore
    );
  }
});

test('JobMatchController.getRecommendedJobs returns open published jobs ranked 100 to 0 with filter and limit support', async () => {
  process.env.DB_PROVIDER = 'mock';
  await db.initDb();
  const firestore = db.getFirestore();

  await firestore.collection('jobPostings').doc('rec_job_zero').set({
    id: 'rec_job_zero',
    title: 'Rust Systems Engineer',
    companyName: 'SysCore',
    location: 'Montreal, QC',
    jobType: 'Full-time',
    workMode: 'Remote',
    description: 'Low-level embedded firmware.',
    requirements: 'Rust, C++, Embedded Linux, FPGA',
    status: 'published',
    publishedAt: '2026-11-29T12:00:00.000Z'
  });

  await firestore.collection('jobPostings').doc('rec_job_perfect').set({
    id: 'rec_job_perfect',
    title: 'Senior React & Node Engineer',
    companyName: 'CloudScale Technologies',
    location: 'Montreal, QC',
    jobType: 'Full-time',
    workMode: 'Remote',
    description: 'Full-stack JS web platform.',
    requirements: 'JavaScript, React, Node.js, PostgreSQL',
    status: 'published',
    publishedAt: '2026-11-25T12:00:00.000Z'
  });

  await firestore.collection('jobPostings').doc('rec_job_partial').set({
    id: 'rec_job_partial',
    title: 'Full Stack Cloud Engineer',
    companyName: 'SkyNetics',
    location: 'Montreal, QC',
    jobType: 'Full-time',
    workMode: 'Remote',
    description: 'Web and container services.',
    requirements: 'React, Node.js, Docker, Kubernetes',
    status: 'published',
    publishedAt: '2026-11-26T12:00:00.000Z'
  });

  await firestore
    .collection('jobSeekers')
    .doc('user_rec_seeker')
    .set({
      id: 'user_rec_seeker',
      fullName: 'Jordan Lee',
      bio: 'Software engineer building JavaScript, React, Node.js, and PostgreSQL apps.',
      skills: ['JavaScript', 'React', 'Node.js', 'PostgreSQL']
    });

  CompatibilityService.clearCache();

  const req = {
    query: { location: 'Montreal, QC', mode: 'local' },
    user: { id: 'user_rec_seeker', role: 'Job Seeker' }
  };
  const res = createMockRes();

  await JobMatchController.getRecommendedJobs(req, res);

  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.data.success, true);
  assert.strictEqual(res.data.ranked, true);
  assert.strictEqual(res.data.missingProfile, false);
  assert.ok(res.data.jobs.length >= 3);

  for (let i = 0; i < res.data.jobs.length - 1; i += 1) {
    assert.ok(res.data.jobs[i].matchScore >= res.data.jobs[i + 1].matchScore);
  }

  const perfectIdx = res.data.jobs.findIndex((j) => j.id === 'rec_job_perfect');
  const partialIdx = res.data.jobs.findIndex((j) => j.id === 'rec_job_partial');
  const zeroIdx = res.data.jobs.findIndex((j) => j.id === 'rec_job_zero');
  assert.ok(perfectIdx < partialIdx && partialIdx < zeroIdx);

  // Test limit returns only the highest-ranked top N jobs
  const limitedRes = createMockRes();
  await JobMatchController.getRecommendedJobs(
    {
      query: { location: 'Montreal, QC', mode: 'local', limit: '2' },
      user: { id: 'user_rec_seeker', role: 'Job Seeker' }
    },
    limitedRes
  );
  assert.strictEqual(limitedRes.statusCode, 200);
  assert.strictEqual(limitedRes.data.jobs.length, 2);
  assert.strictEqual(limitedRes.data.jobs[0].id, 'rec_job_perfect');
});

test('JobMatchController.getRecommendedJobs falls back cleanly when seeker has no profile or resume', async () => {
  process.env.DB_PROVIDER = 'mock';
  await db.initDb();
  CompatibilityService.clearCache();

  const req = {
    query: { mode: 'local' },
    user: { id: 'user_without_profile_xyz', role: 'Job Seeker' }
  };
  const res = createMockRes();

  await JobMatchController.getRecommendedJobs(req, res);

  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.data.success, true);
  assert.strictEqual(res.data.ranked, false);
  assert.strictEqual(res.data.missingProfile, true);
  assert.ok(Array.isArray(res.data.jobs));
});
