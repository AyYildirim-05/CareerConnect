const bcrypt = require('bcryptjs');
const db = require('../config/db');
const {
  UserModel,
  JobSeekerModel,
  RecruiterModel,
  CompanyModel,
  JobPostingModel,
  ApplicationModel,
  NotificationModel
} = require('../models');

// Mock data for seeding: 3 recruiters/companies, 5 job seekers, plus jobs & applications

const seedCompanies = [
  {
    name: 'TechNova Solutions',
    industry: 'Software Development',
    description:
      'Next-generation cloud infrastructure and SaaS platform engineering company.',
    size: '51-200',
    website: 'https://technova.io',
    location: 'Montreal, QC'
  },
  {
    name: 'Apex HealthTech',
    industry: 'Healthcare Technology',
    description:
      'Transforming patient outcomes through secure digital health applications and data pipelines.',
    size: '11-50',
    website: 'https://apexhealth.org',
    location: 'Toronto, ON'
  },
  {
    name: 'Quantum Logic Systems',
    industry: 'Artificial Intelligence & Analytics',
    description:
      'Building high-throughput real-time AI analytics engines for modern enterprises.',
    size: '201-500',
    website: 'https://quantumlogic.ai',
    location: 'Vancouver, BC'
  }
];

const seedRecruiters = [
  {
    email: 'sarah.connor@technova.io',
    password: 'Password123!',
    companyIndex: 0,
    profile: {
      firstName: 'Sarah',
      lastName: 'Connor',
      phone: '514-555-0101',
      companyName: 'TechNova Solutions',
      position: 'Senior Talent Acquisition Partner',
      department: 'Engineering Recruitment',
      location: 'Montreal, QC'
    }
  },
  {
    email: 'marcus.vance@apexhealth.org',
    password: 'Password123!',
    companyIndex: 1,
    profile: {
      firstName: 'Marcus',
      lastName: 'Vance',
      phone: '416-555-0144',
      companyName: 'Apex HealthTech',
      position: 'Technical Recruiter',
      department: 'People Operations',
      location: 'Toronto, ON'
    }
  },
  {
    email: 'elena.rostova@quantumlogic.ai',
    password: 'Password123!',
    companyIndex: 2,
    profile: {
      firstName: 'Elena',
      lastName: 'Rostova',
      phone: '604-555-0189',
      companyName: 'Quantum Logic Systems',
      position: 'Lead Talent Strategist',
      department: 'Global Hiring',
      location: 'Vancouver, BC'
    }
  }
];

const seedSeekers = [
  {
    email: 'alex.chen@gmail.com',
    password: 'Password123!',
    profile: {
      firstName: 'Alex',
      lastName: 'Chen',
      phone: '514-555-0211',
      headline: 'Full-Stack Software Engineer | React, Node.js, Cloud',
      bio: 'Versatile developer with 4 years building scalable web services, microservices, and React frontends.',
      location: 'Montreal, QC',
      skills: ['React', 'Node.js', 'JavaScript', 'PostgreSQL', 'Docker', 'AWS'],
      education: [
        {
          institution: 'Concordia University',
          degree: 'B.Comp.Sc. Software Systems',
          graduationYear: '2022'
        }
      ],
      workExperience: [
        {
          title: 'Full Stack Developer',
          company: 'CloudWorks Tech',
          startDate: '2022-06',
          endDate: 'Present',
          description:
            'Architected responsive UI components and optimized REST APIs.'
        },
        {
          title: 'Junior Web Developer',
          company: 'InnoApp Labs',
          startDate: '2020-05',
          endDate: '2022-05',
          description:
            'Built frontend pages in React and automated integration tests.'
        }
      ],
      resumeUrl:
        'https://storage.googleapis.com/careerconnect-resumes/alex_chen_resume.pdf'
    }
  },
  {
    email: 'maya.patel@gmail.com',
    password: 'Password123!',
    profile: {
      firstName: 'Maya',
      lastName: 'Patel',
      phone: '416-555-0233',
      headline: 'Senior Backend Engineer | Distributed Systems & Node.js',
      bio: 'Backend specialist with 6+ years designing high-throughput APIs, caching layers, and database migrations.',
      location: 'Toronto, ON',
      skills: [
        'Node.js',
        'Express',
        'Python',
        'Redis',
        'PostgreSQL',
        'Docker',
        'Kubernetes'
      ],
      education: [
        {
          institution: 'University of Toronto',
          degree: 'B.Sc. Computer Science',
          graduationYear: '2019'
        }
      ],
      workExperience: [
        {
          title: 'Senior Backend Engineer',
          company: 'Fintech Stream',
          startDate: '2021-01',
          endDate: 'Present',
          description:
            'Built resilient microservices handling millions of transactions daily.'
        },
        {
          title: 'Software Developer',
          company: 'DataFlow Inc',
          startDate: '2019-06',
          endDate: '2020-12',
          description:
            'Maintained core REST services and streamlined CI/CD test coverage.'
        }
      ],
      resumeUrl:
        'https://storage.googleapis.com/careerconnect-resumes/maya_patel_resume.pdf'
    }
  },
  {
    email: 'jordan.taylor@gmail.com',
    password: 'Password123!',
    profile: {
      firstName: 'Jordan',
      lastName: 'Taylor',
      phone: '604-555-0255',
      headline: 'Frontend Developer & UI/UX Craftsman',
      bio: 'Passionate UI engineer dedicated to responsive layouts, accessibility, and modern React architectures.',
      location: 'Vancouver, BC',
      skills: [
        'React',
        'JavaScript',
        'TypeScript',
        'Tailwind CSS',
        'Next.js',
        'Figma'
      ],
      education: [
        {
          institution: 'University of British Columbia',
          degree: 'B.Sc. Cognitive Systems & CS',
          graduationYear: '2023'
        }
      ],
      workExperience: [
        {
          title: 'Frontend Developer',
          company: 'PixelCraft Studio',
          startDate: '2023-05',
          endDate: 'Present',
          description:
            'Designed component design systems and enhanced web performance scores.'
        }
      ],
      resumeUrl:
        'https://storage.googleapis.com/careerconnect-resumes/jordan_taylor_resume.pdf'
    }
  },
  {
    email: 'samira.khan@gmail.com',
    password: 'Password123!',
    profile: {
      firstName: 'Samira',
      lastName: 'Khan',
      phone: '514-555-0277',
      headline: 'DevOps & Cloud Engineer | AWS, Terraform, CI/CD',
      bio: 'Infrastructure and automation engineer focused on zero-downtime deployments and container orchestration.',
      location: 'Montreal, QC',
      skills: [
        'Docker',
        'Kubernetes',
        'AWS',
        'Terraform',
        'Linux',
        'Python',
        'CI/CD'
      ],
      education: [
        {
          institution: 'McGill University',
          degree: 'B.Eng. Computer Engineering',
          graduationYear: '2021'
        }
      ],
      workExperience: [
        {
          title: 'DevOps Engineer',
          company: 'Skyline Cloud Systems',
          startDate: '2021-08',
          endDate: 'Present',
          description:
            'Automated infrastructure with Terraform and maintained Kubernetes clusters.'
        }
      ],
      resumeUrl:
        'https://storage.googleapis.com/careerconnect-resumes/samira_khan_resume.pdf'
    }
  },
  {
    email: 'liam.dubois@gmail.com',
    password: 'Password123!',
    profile: {
      firstName: 'Liam',
      lastName: 'Dubois',
      phone: '416-555-0299',
      headline: 'Junior Software Developer | Quick Learner & Problem Solver',
      bio: 'Recent computer science graduate eager to apply strong algorithmic and JavaScript foundations in web development.',
      location: 'Ottawa, ON',
      skills: ['JavaScript', 'React', 'Node.js', 'SQL', 'Git'],
      education: [
        {
          institution: 'University of Ottawa',
          degree: 'B.Sc. Software Engineering',
          graduationYear: '2024'
        }
      ],
      workExperience: [
        {
          title: 'Software Development Intern',
          company: 'GovTech Solutions',
          startDate: '2023-05',
          endDate: '2023-12',
          description:
            'Contributed to internal dashboard features and wrote regression test suites.'
        }
      ],
      resumeUrl:
        'https://storage.googleapis.com/careerconnect-resumes/liam_dubois_resume.pdf'
    }
  }
];

const seedJobs = [
  // TechNova (Company 0, Recruiter 0)
  {
    companyIndex: 0,
    recruiterIndex: 0,
    publish: true,
    fields: {
      title: 'Senior Full-Stack Engineer',
      department: 'Platform Engineering',
      location: 'Montreal, QC',
      jobType: 'Full-time',
      workMode: 'Hybrid',
      description:
        'Join TechNova to build mission-critical cloud management services and developer-centric APIs.',
      requirements:
        '4+ years of React and Node.js experience. Solid understanding of PostgreSQL and Docker containers.'
    }
  },
  {
    companyIndex: 0,
    recruiterIndex: 0,
    publish: true,
    fields: {
      title: 'DevOps / Cloud Infrastructure Specialist',
      department: 'SRE & Cloud Ops',
      location: 'Montreal, QC',
      jobType: 'Full-time',
      workMode: 'Remote',
      description:
        'Lead containerized deployments, manage our AWS VPC architecture, and maintain CI/CD pipelines.',
      requirements:
        'Experience with Kubernetes, AWS, Terraform, and automated deployment pipelines.'
    }
  },
  // Apex HealthTech (Company 1, Recruiter 1)
  {
    companyIndex: 1,
    recruiterIndex: 1,
    publish: true,
    fields: {
      title: 'Lead Backend Developer (Health Data)',
      department: 'Data Platform',
      location: 'Toronto, ON',
      jobType: 'Full-time',
      workMode: 'Hybrid',
      description:
        'Develop secure, HIPAA-compliant patient communication and telemetry intake microservices.',
      requirements:
        '5+ years Node.js or Python backend experience. Mastery of relational databases and caching systems.'
    }
  },
  {
    companyIndex: 1,
    recruiterIndex: 1,
    publish: true,
    fields: {
      title: 'Junior Frontend Developer',
      department: 'Clinical UI',
      location: 'Toronto, ON',
      jobType: 'Full-time',
      workMode: 'On-site',
      description:
        'Work alongside clinical UX specialists to create clean, accessible patient and doctor portals.',
      requirements:
        'Proficiency in JavaScript and React. Eager to learn responsive layout patterns and web accessibility.'
    }
  },
  // Quantum Logic (Company 2, Recruiter 2)
  {
    companyIndex: 2,
    recruiterIndex: 2,
    publish: true,
    fields: {
      title: 'AI Platform Systems Engineer',
      department: 'Core Analytics',
      location: 'Vancouver, BC',
      jobType: 'Full-time',
      workMode: 'Hybrid',
      description:
        'Scale streaming data ingestion pipelines feeding our machine-learning model serving clusters.',
      requirements:
        'Experience in Python or Node.js with distributed queue architectures and container technologies.'
    }
  },
  {
    companyIndex: 2,
    recruiterIndex: 2,
    publish: false, // Draft posting
    fields: {
      title: 'Senior Product Designer & Frontend Lead',
      department: 'Product Design',
      location: 'Vancouver, BC',
      jobType: 'Contract',
      workMode: 'Remote',
      description:
        'Draft opening: Lead product design sprints and architect our customer analytics design system.',
      requirements:
        '5+ years experience building modern design systems in React and TypeScript.'
    }
  }
];

// Ordered collections for clean, deterministic teardown
const collectionsToClear = [
  'notifications',
  'application_notes',
  'company_reviews',
  'company_review_locks',
  'messages',
  'conversations',
  'mock_interviews',
  'savedJobs',
  'applications',
  'jobPostings',
  'companies',
  'users'
];

/**
 * Clean up existing database collections deterministically.
 */
async function cleanDatabase(firestore) {
  if (!firestore) throw new Error('Firestore instance not available.');

  const purgeStats = {};

  for (const collectionName of collectionsToClear) {
    const colRef = firestore.collection(collectionName);
    const snapshot = await colRef.get();
    let count = 0;

    for (const doc of snapshot.docs) {
      await colRef.doc(doc.id).delete();
      count++;
    }

    purgeStats[collectionName] = count;
  }

  return purgeStats;
}

// Seed the database with linked test records
async function seedDatabase(options = {}) {
  if (process.env.NODE_ENV === 'production' && !options.forceProduction) {
    throw new Error(
      'Database cleanup & seeding is strictly forbidden in production (NODE_ENV=production).'
    );
  }

  await db.initDb();
  const firestore = db.getFirestore();
  if (!firestore) {
    throw new Error('Could not establish database connection.');
  }

  const purged = await cleanDatabase(firestore);

  // 1. Create Companies
  const createdCompanies = [];
  for (const comp of seedCompanies) {
    const docRef = firestore.collection(CompanyModel.COLLECTION).doc();
    const now = new Date().toISOString();
    const companyData = {
      id: docRef.id,
      name: comp.name,
      description: comp.description,
      industry: comp.industry,
      size: comp.size,
      website: comp.website,
      location: comp.location,
      nameLower: comp.name.trim().toLowerCase(),
      created_at: now,
      updated_at: now
    };
    await docRef.set(companyData);
    createdCompanies.push(companyData);
  }

  // 2. Create Recruiters
  const createdRecruiters = [];
  for (let i = 0; i < seedRecruiters.length; i++) {
    const rec = seedRecruiters[i];
    const company = createdCompanies[rec.companyIndex];
    const passwordHash = await bcrypt.hash(rec.password, 10);

    const recruiter = await RecruiterModel.create({
      email: rec.email,
      passwordHash,
      companyProfile: {
        ...rec.profile,
        companyId: company.id
      }
    });

    await firestore
      .collection(CompanyModel.COLLECTION)
      .doc(company.id)
      .update({
        ownerId: String(recruiter.id)
      });
    company.ownerId = String(recruiter.id);

    await firestore
      .collection(UserModel.COLLECTION)
      .doc(String(recruiter.id))
      .update({
        companyId: String(company.id)
      });

    createdRecruiters.push({
      ...recruiter,
      plainPassword: rec.password,
      companyId: company.id
    });
  }

  // 3. Create Job Seekers
  const createdSeekers = [];
  for (const seekerData of seedSeekers) {
    const passwordHash = await bcrypt.hash(seekerData.password, 10);
    const seeker = await JobSeekerModel.create({
      email: seekerData.email,
      passwordHash,
      profile: seekerData.profile
    });

    createdSeekers.push({
      ...seeker,
      plainPassword: seekerData.password
    });
  }

  // 4. Create Job Postings
  const createdJobs = [];
  for (const template of seedJobs) {
    const company = createdCompanies[template.companyIndex];
    const recruiter = createdRecruiters[template.recruiterIndex];

    const job = await JobPostingModel.create({
      recruiterId: recruiter.id,
      company,
      fields: template.fields,
      publish: template.publish
    });

    createdJobs.push(job);
  }

  // 5. Create Applications
  const applicationMatrix = [
    { seekerIdx: 0, jobIdx: 0, status: 'Applied' },
    { seekerIdx: 1, jobIdx: 2, status: 'Interview' },
    { seekerIdx: 2, jobIdx: 3, status: 'Offered' },
    { seekerIdx: 3, jobIdx: 1, status: 'Interview' },
    { seekerIdx: 4, jobIdx: 3, status: 'Rejected' }
  ];

  const createdApplications = [];
  for (const item of applicationMatrix) {
    const seeker = createdSeekers[item.seekerIdx];
    const job = createdJobs[item.jobIdx];

    const app = await ApplicationModel.create(
      {
        userId: seeker.id,
        jobId: job.id,
        resumeUrl:
          seeker.profile?.resumeUrl ||
          'https://storage.googleapis.com/resumes/default.pdf',
        companyId: job.companyId || '',
        jobTitle: job.title || '',
        companyName: job.companyName || '',
        applicantName: `${seeker.profile.firstName} ${seeker.profile.lastName}`,
        applicantEmail: seeker.email
      },
      { recruiterId: job.recruiterId, deadline: job.deadline }
    );

    if (item.status !== 'Applied') {
      await ApplicationModel.updateStatus(app.id, item.status);
      app.status = item.status;
    }

    await NotificationModel.create({
      userId: seeker.id,
      jobId: job.id,
      jobTitle: job.title || 'Software Role',
      message: `Your application status for ${job.title} at ${job.companyName} is now ${item.status}.`,
      type: 'status_update'
    });

    createdApplications.push(app);
  }

  // 6. Validation check for broken references
  const validationErrors = [];

  for (const rec of createdRecruiters) {
    const compDoc = await firestore
      .collection(CompanyModel.COLLECTION)
      .doc(rec.companyId)
      .get();
    if (!compDoc.exists)
      validationErrors.push(
        `Recruiter ${rec.id} links to missing company ${rec.companyId}`
      );
  }

  for (const job of createdJobs) {
    const recDoc = await firestore
      .collection(UserModel.COLLECTION)
      .doc(job.recruiterId)
      .get();
    const compDoc = await firestore
      .collection(CompanyModel.COLLECTION)
      .doc(job.companyId)
      .get();
    if (!recDoc.exists)
      validationErrors.push(
        `Job ${job.id} links to missing recruiter ${job.recruiterId}`
      );
    if (!compDoc.exists)
      validationErrors.push(
        `Job ${job.id} links to missing company ${job.companyId}`
      );
  }

  for (const app of createdApplications) {
    const userDoc = await firestore
      .collection(UserModel.COLLECTION)
      .doc(app.userId)
      .get();
    const jobDoc = await firestore
      .collection(JobPostingModel.COLLECTION)
      .doc(app.jobId)
      .get();
    if (!userDoc.exists)
      validationErrors.push(
        `Application ${app.id} links to missing user ${app.userId}`
      );
    if (!jobDoc.exists)
      validationErrors.push(
        `Application ${app.id} links to missing job ${app.jobId}`
      );
  }

  if (validationErrors.length > 0) {
    throw new Error(`Validation failed:\n${validationErrors.join('\n')}`);
  }

  return {
    purged,
    counts: {
      companies: createdCompanies.length,
      recruiters: createdRecruiters.length,
      jobSeekers: createdSeekers.length,
      jobPostings: createdJobs.length,
      applications: createdApplications.length,
      notifications: createdApplications.length
    },
    credentials: {
      recruiters: createdRecruiters.map((r) => ({
        email: r.email,
        password: r.plainPassword,
        company: r.recruiterProfile?.companyName
      })),
      jobSeekers: createdSeekers.map((s) => ({
        email: s.email,
        password: s.plainPassword,
        name: `${s.profile.firstName} ${s.profile.lastName}`
      }))
    }
  };
}

module.exports = {
  seedDatabase,
  cleanDatabase,
  collectionsToClear
};
