import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getProfile, updateProfile } from '../services/profileService';
import ResumeProfileEditor from '../components/ResumeProfileEditor';
import ProfileResumeManager from '../components/ProfileResumeManager';
import './Profile.css';

const emptyProfile = {
  firstName: '',
  lastName: '',
  phone: '',
  headline: '',
  bio: ''
};

const profileFields = [
  ['firstName', 'First Name', 'given-name'],
  ['lastName', 'Last Name', 'family-name'],
  ['phone', 'Phone Number', 'tel'],
  ['headline', 'Professional Headline', 'off']
];

export default function Profile() {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadProfile() {
      try {
        const result = await getProfile();
        const data = result.profile || result.data || result;

        setProfile({
          firstName: data.firstName || '',
          lastName: data.lastName || '',
          phone: data.phone || '',
          headline: data.headline || '',
          bio: data.bio || ''
        });
      } catch (err) {
        setError(err.message || 'Unable to load profile.');
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;

    setProfile(prev => ({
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

    try {
      await updateProfile(profile);
      await refreshUser();
      setMessage('Profile updated successfully!');
    } catch (err) {
      setError(err.message || 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  const initials = (
    `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`
  ).toUpperCase();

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
            <p>Manage your professional information and resume.</p>
          </div>

          <span className="cc-profile-role">
            Job Seeker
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
                    Personal Profile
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
                        value={profile[name]}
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
                    value={profile.bio}
                    onChange={handleChange}
                    rows={4}
                    disabled={saving}
                    placeholder="Tell employers about yourself..."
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
                </div>
              </form>
            </section>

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
      </div>
    </div>
  );
}