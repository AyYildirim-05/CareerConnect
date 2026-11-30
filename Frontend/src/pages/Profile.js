import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getProfile, updateProfile } from '../services/profileService';
import ResumeProfileEditor from '../components/ResumeProfileEditor';
import ProfileResumeManager from '../components/ProfileResumeManager';
import './Profile.css';

const emptySeekerProfile = {
  firstName: '',
  lastName: '',
  phone: '',
  headline: '',
  bio: ''
};

const emptyRecruiterProfile = {
  firstName: '',
  lastName: '',
  phone: '',
  position: '',
  department: '',
  location: '',
  bio: ''
};

const seekerProfileFields = [
  ['firstName', 'First Name', 'given-name'],
  ['lastName', 'Last Name', 'family-name'],
  ['phone', 'Phone Number', 'tel'],
  ['headline', 'Professional Headline', 'off']
];

const recruiterProfileFields = [
  ['firstName', 'First Name', 'given-name'],
  ['lastName', 'Last Name', 'family-name'],
  ['phone', 'Phone Number', 'tel'],
  ['position', 'Job Title / Position', 'organization-title'],
  ['department', 'Department', 'off'],
  ['location', 'Location', 'address-level2']
];

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const isRecruiter = user?.role === 'Recruiter';
  const [profile, setProfile] = useState(
    isRecruiter ? emptyRecruiterProfile : emptySeekerProfile
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      setLoading(true);
      setError('');

      try {
        const result = await getProfile();
        const data = result.profile || result.data || result;

        if (!active) return;

        if (isRecruiter) {
          setProfile({
            firstName: data.firstName || '',
            lastName: data.lastName || '',
            phone: data.phone || '',
            position: data.position || '',
            department: data.department || '',
            location: data.location || '',
            bio: data.bio || ''
          });
        } else {
          setProfile({
            firstName: data.firstName || '',
            lastName: data.lastName || '',
            phone: data.phone || '',
            headline: data.headline || '',
            bio: data.bio || ''
          });
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Unable to load profile.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [isRecruiter]);

  function handleChange(event) {
    const { name, value } = event.target;

    setProfile((prev) => ({
      ...prev,
      [name]: value
    }));

    setMessage('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');

    const payload = isRecruiter
      ? {
          firstName: profile.firstName || '',
          lastName: profile.lastName || '',
          phone: profile.phone || '',
          position: profile.position || '',
          department: profile.department || '',
          location: profile.location || '',
          bio: profile.bio || ''
        }
      : {
          firstName: profile.firstName || '',
          lastName: profile.lastName || '',
          phone: profile.phone || '',
          headline: profile.headline || '',
          bio: profile.bio || ''
        };

    try {
      await updateProfile(payload);
      await refreshUser();
      setMessage('Profile updated successfully!');
    } catch (err) {
      setError(err.message || 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  const profileFields = isRecruiter
    ? recruiterProfileFields
    : seekerProfileFields;

  const initials =
    `${(profile.firstName || '').charAt(0)}${(profile.lastName || '').charAt(0)}`.toUpperCase();

  return (
    <div className="cc-page cc-profile-page">
      <div className="cc-profile-layout">
        <header className="cc-profile-header">
          <div className="cc-profile-avatar">
            {initials || (
              <svg
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
              </svg>
            )}
          </div>

          <div className="cc-profile-heading">
            <h1>My Profile</h1>
            <p>
              {isRecruiter
                ? 'Manage your personal recruiter information and role details.'
                : 'Manage your professional information and resume.'}
            </p>
          </div>

          <span className="cc-profile-role">
            {isRecruiter ? 'Recruiter' : 'Job Seeker'}
          </span>
        </header>

        {loading ? (
          <div className="cc-profile-panel" role="status">
            Loading your profile...
          </div>
        ) : (
          <>
            <section
              className="cc-profile-panel"
              aria-labelledby="personal-profile-heading"
            >
              <header className="cc-profile-panel-header">
                <div className="cc-profile-section-icon">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
                  </svg>
                </div>

                <div>
                  <h2 id="personal-profile-heading">
                    {isRecruiter ? 'Recruiter Profile' : 'Personal Profile'}
                  </h2>
                  <p>Update your contact and professional details.</p>
                </div>
              </header>

              {error && (
                <p role="alert" className="cc-alert cc-alert-error">
                  {error}
                </p>
              )}

              {message && (
                <p role="status" className="cc-alert cc-alert-success">
                  {message}
                </p>
              )}

              <form onSubmit={handleSubmit}>
                <div className="cc-profile-grid">
                  {profileFields.map(([name, label, autocomplete]) => (
                    <div className="cc-form-group" key={name}>
                      <label className="cc-label" htmlFor={name}>
                        {label}
                      </label>

                      <input
                        className="cc-input"
                        id={name}
                        name={name}
                        type={name === 'phone' ? 'tel' : 'text'}
                        autoComplete={autocomplete}
                        value={profile[name] || ''}
                        onChange={handleChange}
                        disabled={saving}
                      />
                    </div>
                  ))}
                </div>

                <div className="cc-form-group cc-profile-bio">
                  <label className="cc-label" htmlFor="bio">
                    About Me
                  </label>

                  <textarea
                    className="cc-textarea"
                    id="bio"
                    name="bio"
                    value={profile.bio || ''}
                    onChange={handleChange}
                    rows={4}
                    disabled={saving}
                    placeholder={
                      isRecruiter
                        ? 'Share your recruiting focus, teams you hire for, or how candidates can reach you...'
                        : 'Tell employers about yourself...'
                    }
                  />
                </div>

                <div className="cc-profile-actions">
                  <button
                    type="submit"
                    className="cc-profile-primary-button"
                    disabled={saving}
                  >
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>

                  {isRecruiter && (
                    <Link
                      to="/recruiter/company"
                      className="cc-button cc-button-secondary"
                    >
                      Manage Company Profile
                    </Link>
                  )}
                </div>
              </form>
            </section>

            {!isRecruiter && (
              <>
                <section
                  className="cc-profile-panel cc-profile-pdf-panel"
                  aria-label="PDF Resume Management"
                >
                  <ProfileResumeManager />
                </section>

                <section
                  className="cc-profile-panel cc-profile-editor-panel"
                  aria-label="Resume Information"
                >
                  <ResumeProfileEditor />
                </section>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
