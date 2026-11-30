
import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function formatNameParts(firstName, lastName) {
  return [firstName, lastName]
    .map(part => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ');
}

function getDisplayName(user) {
  const profileName = formatNameParts(
    user.profile?.firstName,
    user.profile?.lastName
  );
  if (profileName) return profileName;

  const recruiterName = formatNameParts(
    user.recruiterProfile?.firstName,
    user.recruiterProfile?.lastName
  );
  if (recruiterName) return recruiterName;

  const topLevelName = formatNameParts(user.firstName, user.lastName) ||
    (typeof user.name === 'string' ? user.name.trim() : '');
  if (topLevelName) return topLevelName;

  const resumePersonal = user.profile?.resumeJson?.personalInfo;
  const resumeName = formatNameParts(
    resumePersonal?.firstName,
    resumePersonal?.lastName
  ) || (typeof resumePersonal?.fullName === 'string' ? resumePersonal.fullName.trim() : '');
  if (resumeName) return resumeName;

  return user.email;
}

const seekerTools = [
  {
    title: 'Browse Job Listings',
    description: 'Explore available job opportunities.',
    path: '/jobs'
  },
  {
    title: 'Browse Companies',
    description: 'Discover companies and employers.',
    path: '/companies'
  },
  {
    title: 'My Profile',
    description: 'Manage your personal information.',
    path: '/profile'
  },
  {
    title: 'Application Analytics & History',
    description: 'Review your application history.',
    path: '/application-analytics'
  },
  {
    title: 'Resume Management & Parsing',
    description: 'Upload and manage your resume.',
    path: '/resume-management'
  },
  {
    title: 'Application Status Tracking',
    description: 'Track and manage your job applications.',
    path: '/application-tracking'
  },

  {
  title: 'AI Cover Letter Generator',
  description: 'Draft a tailored cover letter for a job.',
  path: '/cover-letter'
},
  {
    title: 'Saved Favorite Jobs',
    description: 'View your saved job listings.',
    path: '/saved-jobs'
  }
];

export default function Dashboard() {
  const { user, company, refreshUser } = useAuth();

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  if (!user) return null;

  const isSeeker = user.role === 'Job Seeker';
  const displayName = getDisplayName(user);

  const displayName =
    (user.profile && [user.profile.firstName, user.profile.lastName].filter(Boolean).join(' ')) ||
    (user.recruiterProfile && [user.recruiterProfile.firstName, user.recruiterProfile.lastName].filter(Boolean).join(' ')) ||
    user.fullName ||
    user.email;

  return (
    <div className="cc-container cc-dashboard">

      {/* Dashboard header */}

      <header className="cc-dashboard-header">
        <div>
          <h1>Welcome, {displayName}</h1>

          <p className="cc-muted">
            Manage your CareerConnect activities.
          </p>
        </div>

        <span className="cc-role-badge">
          {user.role}
        </span>
      </header>

      {/* Dashboard tools */}

      <section aria-labelledby="dashboard-tools-heading">
        <h2 id="dashboard-tools-heading">
          {isSeeker ? 'Job Seeker Tools' : 'Recruiter Tools'}
        </h2>

        {isSeeker ? (
          <div className="cc-grid">

            {seekerTools.map(tool => (
              <Link
                key={tool.title}
                to={tool.path}
                className="cc-tool-card"
              >
                <h3>{tool.title}</h3>
                <p>{tool.description}</p>
              </Link>
            ))}

          </div>
        ) : (
          <div className="cc-grid">

            {company && (
              <Link
                to={`/companies/${company.id}`}
                className="cc-tool-card"
              >
                <h3>View My Company Page</h3>
                <p>{company.name}</p>
              </Link>
            )}

            <Link
              to="/recruiter/company"
              className="cc-tool-card"
            >
              <h3>Edit Company Profile</h3>
              <p>Update company information.</p>
            </Link>

            <Link
              to="/recruiter/jobs/new"
              className="cc-tool-card"
            >
              <h3>Post New Job Listings</h3>
              <p>Create a new job posting.</p>
            </Link>

            <Link
              to="/recruiter/jobs"
              className="cc-tool-card"
            >
              <h3>Manage My Job Postings</h3>
              <p>Review and edit your job listings.</p>
            </Link>

            <Link
              to="/jobs"
              className="cc-tool-card"
            >
              <h3>View Active Job Listings</h3>
              <p>Browse currently available jobs.</p>
            </Link>

            <div className="cc-tool-card">
              <h3>Screening Question Library</h3>
              <p>Manage screening questions.</p>
            </div>

          </div>
        )}
      </section>

    </div>
  );
}
