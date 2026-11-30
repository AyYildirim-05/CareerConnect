import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchRecommendedJobs } from '../services/jobMatchService';
import './JobRecommendations.css';

function formatNameParts(firstName, lastName) {
  return [firstName, lastName]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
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

  const topLevelName =
    formatNameParts(user.firstName, user.lastName) ||
    (typeof user.fullName === 'string' ? user.fullName.trim() : '') ||
    (typeof user.name === 'string' ? user.name.trim() : '');
  if (topLevelName) return topLevelName;

  const resumePersonal = user.profile?.resumeJson?.personalInfo;
  const resumeName =
    formatNameParts(resumePersonal?.firstName, resumePersonal?.lastName) ||
    (typeof resumePersonal?.fullName === 'string'
      ? resumePersonal.fullName.trim()
      : '');
  if (resumeName) return resumeName;

  return user.email;
}

function getScoreBadgeClass(score) {
  if (score >= 75) return 'cc-dash-rec-score cc-dash-rec-score-high';
  if (score >= 45) return 'cc-dash-rec-score cc-dash-rec-score-mid';
  return 'cc-dash-rec-score cc-dash-rec-score-low';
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
  const { user, token, company, refreshUser } = useAuth();
  const [recommendations, setRecommendations] = useState([]);
  const [recsRanked, setRecsRanked] = useState(false);
  const [recsMissingProfile, setRecsMissingProfile] = useState(false);
  const [recsLoading, setRecsLoading] = useState(false);

  const isSeeker = user?.role === 'Job Seeker';

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    if (!token || !isSeeker) return;

    let active = true;
    setRecsLoading(true);

    fetchRecommendedJobs(token, { limit: 3 })
      .then((res) => {
        if (!active) return;
        setRecommendations(res.jobs || []);
        setRecsRanked(Boolean(res.ranked));
        setRecsMissingProfile(Boolean(res.missingProfile));
      })
      .catch(() => {
        if (!active) return;
        setRecommendations([]);
      })
      .finally(() => {
        if (active) setRecsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, isSeeker]);

  if (!user) return null;

  const displayName = getDisplayName(user);

  return (
    <div className="cc-container cc-dashboard">
      {/* Dashboard header */}
      <header className="cc-dashboard-header">
        <div>
          <h1>Welcome, {displayName}</h1>

          <p className="cc-muted">Manage your CareerConnect activities.</p>
        </div>

        <span className="cc-role-badge">{user.role}</span>
      </header>

      {/* Dashboard tools */}
      <section aria-labelledby="dashboard-tools-heading">
        <h2 id="dashboard-tools-heading">
          {isSeeker ? 'Job Seeker Tools' : 'Recruiter Tools'}
        </h2>

        {isSeeker ? (
          <div className="cc-grid">
            {seekerTools.map((tool) => (
              <Link key={tool.title} to={tool.path} className="cc-tool-card">
                <h3>{tool.title}</h3>
                <p>{tool.description}</p>
              </Link>
            ))}
          </div>
        ) : (
          <div className="cc-grid">
            {company && (
              <Link to={`/companies/${company.id}`} className="cc-tool-card">
                <h3>View My Company Page</h3>
                <p>{company.name}</p>
              </Link>
            )}

            <Link to="/profile" className="cc-tool-card">
              <h3>My Profile</h3>
              <p>Update your personal recruiter details.</p>
            </Link>

            <Link to="/recruiter/company" className="cc-tool-card">
              <h3>Edit Company Profile</h3>
              <p>Update company information.</p>
            </Link>

            <Link to="/recruiter/jobs/new" className="cc-tool-card">
              <h3>Post New Job Listings</h3>
              <p>Create a new job posting.</p>
            </Link>

            <Link to="/recruiter/jobs" className="cc-tool-card">
              <h3>Manage My Job Postings</h3>
              <p>Review and edit your job listings.</p>
            </Link>

            <Link to="/jobs" className="cc-tool-card">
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

      {/* AI Recommended Jobs Preview for Job Seekers */}
      {isSeeker && (
        <section
          className="cc-dash-recs"
          aria-labelledby="dashboard-ai-recs-heading"
        >
          <div className="cc-dash-recs-header">
            <div>
              <h2 id="dashboard-ai-recs-heading">Top AI Recommended Jobs</h2>
              <p className="cc-muted">
                Highest-matching open roles ranked from 100% down to 0% based on
                your resume and profile.
              </p>
            </div>

            <Link to="/jobs" className="cc-button cc-button-secondary">
              View All Ranked Jobs →
            </Link>
          </div>

          {recsLoading ? (
            <p className="cc-muted" role="status">
              Analyzing your profile for top job matches...
            </p>
          ) : recsMissingProfile ? (
            <div className="cc-dash-rec-cta">
              <div>
                <strong>Unlock personalized AI job recommendations</strong>
                <p className="cc-muted">
                  Upload your resume or add skills to rank every open role from
                  100% to 0%.
                </p>
              </div>
              <Link
                to="/resume-management"
                className="cc-button cc-button-primary"
              >
                Upload Resume
              </Link>
            </div>
          ) : recommendations.length === 0 ? (
            <p className="cc-muted">
              No open job postings are available right now. Check back soon!
            </p>
          ) : (
            <div className="cc-dash-recs-grid">
              {recommendations.map((job, idx) => {
                const score =
                  typeof job.matchScore === 'number'
                    ? Math.round(job.matchScore)
                    : typeof job.match?.matchScore === 'number'
                      ? Math.round(job.match.matchScore)
                      : null;
                const matchedSkills = Array.isArray(job.match?.matchedSkills)
                  ? job.match.matchedSkills.slice(0, 4)
                  : [];

                return (
                  <article key={job.id} className="cc-dash-rec-card">
                    <div>
                      <div className="cc-dash-rec-top">
                        <span className="cc-dash-rec-rank">
                          #{idx + 1} Recommended
                        </span>
                        {recsRanked && score !== null && (
                          <span className={getScoreBadgeClass(score)}>
                            {score}% Match
                          </span>
                        )}
                      </div>

                      <h3 className="cc-dash-rec-title">{job.title}</h3>
                      <p className="cc-dash-rec-meta">
                        {job.companyName || 'Company'}
                        {job.location ? ` · ${job.location}` : ''}
                      </p>
                    </div>

                    {matchedSkills.length > 0 && (
                      <div
                        className="cc-dash-rec-skills"
                        aria-label="Matched skills"
                      >
                        {matchedSkills.map((skill) => (
                          <span key={skill} className="cc-dash-rec-skill">
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}

                    <Link to="/jobs" className="cc-button cc-button-secondary">
                      View Details &amp; Apply
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
