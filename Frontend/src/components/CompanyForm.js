
import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  createCompany,
  updateMyCompany,
  joinCompany,
  fetchCompanies,
  uploadCompanyImage,
  removeCompanyImage
} from '../services/companyService';
import ImageCropper from './ImageCropper';
import './CompanyForm.css';

const BANNER_CROP = {
  width: 600,
  height: 150,
  outScale: 2,
  type: 'image/jpeg',
  name: 'banner',
  hint: 'Drag to position your banner and zoom to crop it.'
};

const COMPANY_SIZES = [
  '1-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1000+'
];

const EMPTY_FORM = {
  name: '',
  description: '',
  industry: '',
  size: '',
  website: '',
  location: ''
};

function getInitials(name) {
  return (name || 'Company')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(word => word.charAt(0).toUpperCase())
    .join('');
}

function CompanyLogo({ company }) {
  return (
    <div className="cc-cf-logo">
      {company.logo ? (
        <img src={company.logo} alt={`${company.name} logo`} />
      ) : (
        <span aria-hidden="true">
          {getInitials(company.name)}
        </span>
      )}
    </div>
  );
}

function CompanyIcon({ type }) {
  const paths = {
    building: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M9 21v-4h6v4M9 7h.01M15 7h.01M9 12h.01M15 12h.01" />
      </>
    ),
    shield: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    briefcase: (
      <>
        <rect x="3" y="7" width="18" height="14" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" />
      </>
    ),
    arrow: (
      <>
        <path d="m9 18 6-6-6-6" />
      </>
    ),
    plus: (
      <path d="M12 5v14M5 12h14" />
    ),
    back: (
      <path d="m12 19-7-7 7-7M5 12h14" />
    ),
    location: (
      <>
        <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    )
  };

  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[type] || paths.building}
    </svg>
  );
}

export default function CompanyForm() {
  const { token, user, company, setCompany } = useAuth();
  const isEditing = Boolean(company);

  const isOwner = Boolean(
    company &&
    user &&
    String(company.ownerId) === String(user.id)
  );

  const navigate = useNavigate();

  const [mode, setMode] = useState(
    isEditing ? 'create' : 'choose'
  );

  const [companies, setCompanies] = useState([]);
  const [joinError, setJoinError] = useState('');
  const [joining, setJoining] = useState(false);
  const [joiningId, setJoiningId] = useState(null);
  const [loadingCompanies, setLoadingCompanies] = useState(false);
  const [companySearch, setCompanySearch] = useState('');

  const [form, setForm] = useState(() => {
    if (!company) return { ...EMPTY_FORM };

    return {
      name: company.name || '',
      description: company.description || '',
      industry: company.industry || '',
      size: company.size || '',
      website: company.website || '',
      location: company.location || ''
    };
  });

  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const [imageError, setImageError] = useState('');
  const [imageSaving, setImageSaving] = useState(false);
  const [crop, setCrop] = useState(null);
  const [imageField, setImageField] = useState(null);

  useEffect(() => {
    if (mode !== 'join' || company) return;

    let active = true;

    async function loadCompanies() {
      setLoadingCompanies(true);
      setJoinError('');

      try {
        const res = await fetchCompanies(token);

        if (active) {
          setCompanies(res.companies || []);
        }
      } catch (err) {
        if (active) {
          setJoinError(
            err.error ||
            err.message ||
            'Failed to load companies.'
          );
        }
      } finally {
        if (active) {
          setLoadingCompanies(false);
        }
      }
    }

    loadCompanies();

    return () => {
      active = false;
    };
  }, [mode, token, company]);

  useEffect(() => {
    return () => {
      if (crop?.src) {
        URL.revokeObjectURL(crop.src);
      }
    };
  }, [crop]);

  function closeCropper() {
    setCrop(null);
  }

  function handleImagePick(field, file) {
    if (!file) return;

    setImageError('');
    setImageField(field);

    setCrop({
      field,
      src: URL.createObjectURL(file)
    });
  }

  async function handleImage(field, file) {
    if (crop) closeCropper();

    setImageField(field);
    setImageError('');
    setImageSaving(true);

    try {
      const res = file
        ? await uploadCompanyImage(field, file, token)
        : await removeCompanyImage(field, token);

      setCompany(res.company);
    } catch (err) {
      setImageError(
        err.error ||
        err.message ||
        `Failed to update ${field}.`
      );
    } finally {
      setImageSaving(false);
    }
  }

  async function handleJoin(id) {
    if (joining) return;

    setJoinError('');
    setJoining(true);
    setJoiningId(id);

    try {
      const res = await joinCompany(id, token);

      setCompany(res.company);
      navigate(`/companies/${res.company.id}`);
    } catch (err) {
      setJoinError(
        err.error ||
        err.message ||
        'Failed to join company.'
      );
    } finally {
      setJoining(false);
      setJoiningId(null);
    }
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setForm(prev => ({
      ...prev,
      [name]: value
    }));

    setErrors(prev => ({
      ...prev,
      [name]: undefined
    }));
  }

  function validateForm() {
    const newErrors = {};

    if (!form.name.trim()) {
      newErrors.name = 'Company name is required.';
    }

    if (!form.description.trim()) {
      newErrors.description = 'Description is required.';
    }

    if (
      form.website.trim() &&
      !/^https?:\/\/\S+$/i.test(form.website.trim())
    ) {
      newErrors.website =
        'Website must start with http:// or https://';
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    setServerError('');

    if (!validateForm()) return;

    setSaving(true);

    try {
      const res = isEditing
        ? await updateMyCompany(form, token)
        : await createCompany(form, token);

      setCompany(res.company);
      navigate(`/companies/${res.company.id}`);
    } catch (err) {
      if (err.errors) {
        setErrors(err.errors);
      }

      setServerError(
        err.message ||
        err.error ||
        'Failed to save company page.'
      );
    } finally {
      setSaving(false);
    }
  }

  function renderFieldError(name) {
    return errors[name] ? (
      <p
        id={`company-${name}-error`}
        className="cc-cf-field-error"
        role="alert"
      >
        {errors[name]}
      </p>
    ) : null;
  }

  function fieldProps(name) {
    return {
      id: `company-${name}`,
      name,
      value: form[name],
      onChange: handleChange,
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': errors[name]
        ? `company-${name}-error`
        : undefined
    };
  }

  function renderImageEditor(field, title, description) {
    return (
      <div className="cc-cf-image-editor">
        <div className="cc-cf-section-heading">
          <h3>{title}</h3>
          <p>{description}</p>
        </div>

        <div
          className={
            field === 'banner'
              ? 'cc-cf-banner-preview'
              : 'cc-cf-logo-preview'
          }
        >
          {company[field] ? (
            <img
              src={company[field]}
              alt={`${company.name} ${field}`}
            />
          ) : (
            <div className="cc-cf-image-placeholder">
              {field === 'logo' ? (
                <strong>{getInitials(company.name)}</strong>
              ) : (
                <>
                  <CompanyIcon type="building" />
                  <span>No banner uploaded</span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="cc-cf-image-actions">
          <label
            className="cc-cf-label"
            htmlFor={`company-${field}`}
          >
            Choose {field} image
          </label>

          <input
            className="cc-cf-file-input"
            id={`company-${field}`}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={imageSaving || Boolean(crop)}
            onChange={event => {
              const file = event.target.files[0];

              if (file) {
                handleImagePick(field, file);
              }

              event.target.value = '';
            }}
          />

          {company[field] && !crop && (
            <button
              type="button"
              className="cc-cf-button cc-cf-button-danger"
              onClick={() => handleImage(field, null)}
              disabled={imageSaving}
            >
              Remove {field === 'logo' ? 'Logo' : 'Banner'}
            </button>
          )}
        </div>

        {imageField === field && (
          <>
            {crop && crop.field === field && (
              <div className="cc-cf-cropper">
                <ImageCropper
                  {...(field === 'banner' ? BANNER_CROP : {})}
                  src={crop.src}
                  onCrop={file => handleImage(field, file)}
                  onCancel={closeCropper}
                />
              </div>
            )}

            {imageSaving && (
              <p className="cc-cf-muted" role="status">
                Saving image...
              </p>
            )}

            {imageError && (
              <div className="cc-cf-alert" role="alert">
                {imageError}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // COMPANY MEMBER
  // Members can recruit, but only owners can edit the company.

  if (company && !isOwner) {
    return (
      <main className="cc-cf-page">
        <header className="cc-cf-page-header">
          <h1>My Company</h1>
          <p>
            Manage your company workspace and recruitment activities.
          </p>
        </header>

        <section className="cc-cf-card cc-cf-member-card">
          {company.banner && (
            <div className="cc-cf-member-banner">
              <img
                src={company.banner}
                alt={`${company.name} banner`}
              />
            </div>
          )}

          <div className="cc-cf-member-content">
            <div className="cc-cf-identity">
              <CompanyLogo company={company} />

              <div className="cc-cf-identity-details">
                <h2>{company.name}</h2>

                <div className="cc-cf-company-meta">
                  {company.industry && (
                    <span>
                      <CompanyIcon type="building" />
                      {company.industry}
                    </span>
                  )}

                  {company.location && (
                    <span>
                      <CompanyIcon type="location" />
                      {company.location}
                    </span>
                  )}
                </div>

                <span className="cc-cf-role-badge">
                  Company Member
                </span>
              </div>
            </div>

            <div className="cc-cf-divider" />

            <div className="cc-cf-section-heading">
              <h3>Company Access</h3>
              <p>Your role and permissions in this organization.</p>
            </div>

            <div className="cc-cf-permission">
              <div className="cc-cf-permission-icon">
                <CompanyIcon type="shield" />
              </div>

              <div>
                <h4>Member permissions</h4>
                <p>
                  You are a member of this company.
                  You can post jobs and manage recruitment activities.
                  Only the company owner can edit the company profile.
                </p>
              </div>
            </div>

            <div className="cc-cf-actions">
              <Link
                to={`/companies/${company.id}`}
                className="cc-cf-button cc-cf-button-primary"
              >
                <CompanyIcon type="building" />
                View Company Page
              </Link>

              <Link
                to="/recruiter/jobs"
                className="cc-cf-button cc-cf-button-secondary"
              >
                <CompanyIcon type="briefcase" />
                My Job Postings
              </Link>
            </div>
          </div>
        </section>
      </main>
    );
  }

  // NEW RECRUITER: CHOOSE CREATE OR JOIN

  if (!company && mode === 'choose') {
    return (
      <main className="cc-cf-page">
        <header className="cc-cf-page-header">
          <h1>Set Up Your Company</h1>
          <p>
            Create a company or join an existing organization
            to start recruiting.
          </p>
        </header>

        <section className="cc-cf-card">
          <div className="cc-cf-section-heading">
            <h2>Choose how to get started</h2>
            <p>
              Every recruiter is associated with a company.
            </p>
          </div>

          <div className="cc-cf-choice-grid">
            <button
              type="button"
              className="cc-cf-choice"
              onClick={() => setMode('create')}
            >
              <span className="cc-cf-choice-icon">
                <CompanyIcon type="plus" />
              </span>

              <strong>Create New Company</strong>

              <span className="cc-cf-muted">
                Build your company profile and start posting jobs.
              </span>

              <span className="cc-cf-choice-action">
                Create Company
                <CompanyIcon type="arrow" />
              </span>
            </button>

            <button
              type="button"
              className="cc-cf-choice"
              onClick={() => setMode('join')}
            >
              <span className="cc-cf-choice-icon">
                <CompanyIcon type="building" />
              </span>

              <strong>Join Existing Company</strong>

              <span className="cc-cf-muted">
                Find your organization and join its recruitment team.
              </span>

              <span className="cc-cf-choice-action">
                Browse Companies
                <CompanyIcon type="arrow" />
              </span>
            </button>
          </div>
        </section>
      </main>
    );
  }

  // JOIN EXISTING COMPANY

  if (!company && mode === 'join') {
    const search = companySearch.trim().toLowerCase();

    const filteredCompanies = companies.filter(item =>
      [item.name, item.industry, item.location]
        .filter(Boolean)
        .some(value =>
          String(value).toLowerCase().includes(search)
        )
    );

    return (
      <main className="cc-cf-page">
        <button
          type="button"
          className="cc-cf-back"
          onClick={() => setMode('choose')}
          disabled={joining}
        >
          <CompanyIcon type="back" />
          Back to Company Setup
        </button>

        <header className="cc-cf-page-header">
          <h1>Join a Company</h1>
          <p>
            Find the organization you belong to and join its team.
          </p>
        </header>

        <section className="cc-cf-card">
          <div className="cc-cf-section-heading">
            <h2>Available Companies</h2>
            <p>Search by company name, industry or location.</p>
          </div>

          <div className="cc-cf-field">
            <label htmlFor="company-search">
              Search Companies
            </label>

            <input
              id="company-search"
              className="cc-cf-input"
              type="search"
              placeholder="Search companies..."
              value={companySearch}
              onChange={event =>
                setCompanySearch(event.target.value)
              }
            />
          </div>

          {joinError && (
            <div className="cc-cf-alert" role="alert">
              {joinError}
            </div>
          )}

          {loadingCompanies ? (
            <div className="cc-cf-empty" role="status">
              Loading companies...
            </div>
          ) : (
            <>
              <p className="cc-cf-result-count">
                {filteredCompanies.length}{' '}
                {filteredCompanies.length === 1
                  ? 'company'
                  : 'companies'} found
              </p>

              {filteredCompanies.length === 0 && !joinError && (
                <div className="cc-cf-empty">
                  No matching companies found.
                </div>
              )}

              <div className="cc-cf-company-list">
                {filteredCompanies.map(item => (
                  <article
                    key={item.id}
                    className="cc-cf-list-card"
                  >
                    <CompanyLogo company={item} />

                    <div className="cc-cf-list-info">
                      <h3>{item.name}</h3>

                      {item.industry && (
                        <p>{item.industry}</p>
                      )}

                      {item.location && (
                        <span className="cc-cf-location">
                          <CompanyIcon type="location" />
                          {item.location}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      className="cc-cf-button cc-cf-button-primary"
                      onClick={() => handleJoin(item.id)}
                      disabled={joining}
                      aria-label={`Join ${item.name}`}
                    >
                      {joiningId === item.id
                        ? 'Joining...'
                        : 'Join Company'}
                    </button>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </main>
    );
  }

  // COMPANY OWNER / CREATE COMPANY

  return (
    <main className="cc-cf-page">
      {!isEditing && (
        <button
          type="button"
          className="cc-cf-back"
          onClick={() => setMode('choose')}
          disabled={saving}
        >
          <CompanyIcon type="back" />
          Back to Company Setup
        </button>
      )}

      <header className="cc-cf-page-header">
        <h1>
          {isEditing
            ? 'My Company'
            : 'Create Company Profile'}
        </h1>

        <p>
          {isEditing
            ? 'Manage your company profile and employer branding.'
            : 'Introduce your organization to potential candidates.'}
        </p>
      </header>

      {isEditing && (
        <>
          <section className="cc-cf-card cc-cf-owner-summary">
            <div className="cc-cf-identity">
              <CompanyLogo company={company} />

              <div className="cc-cf-identity-details">
                <h2>{company.name}</h2>

                <p className="cc-cf-muted">
                  Company administration
                </p>

                <span className="cc-cf-role-badge cc-cf-owner-badge">
                  <CompanyIcon type="shield" />
                  Company Owner
                </span>
              </div>
            </div>

            <Link
              to={`/companies/${company.id}`}
              className="cc-cf-button cc-cf-button-secondary"
            >
              View Company Page
              <CompanyIcon type="arrow" />
            </Link>
          </section>

          <section className="cc-cf-card">
            <div className="cc-cf-section-heading">
              <h2>Company Branding</h2>
              <p>
                Manage the images displayed on your public company page.
              </p>
            </div>

            {renderImageEditor(
              'banner',
              'Company Banner',
              'PNG, JPEG or WebP. Images are cropped to a 4:1 ratio.'
            )}

            <div className="cc-cf-divider" />

            {renderImageEditor(
              'logo',
              'Company Logo',
              'PNG, JPEG or WebP. Images are cropped to a square.'
            )}
          </section>
        </>
      )}

      <section className="cc-cf-card">
        <div className="cc-cf-section-heading">
          <h2>Company Information</h2>
          <p>
            Provide accurate information about your organization.
          </p>
        </div>

        {serverError && (
          <div className="cc-cf-alert" role="alert">
            {serverError}
          </div>
        )}

        <form
          className="cc-cf-form"
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="cc-cf-form-grid">
            <div className="cc-cf-field cc-cf-full-width">
              <label htmlFor="company-name">
                Company Name
                <span className="cc-cf-required"> *</span>
              </label>

              <input
                {...fieldProps('name')}
                className="cc-cf-input"
                type="text"
                placeholder="Enter company name"
                required
              />

              {renderFieldError('name')}
            </div>

            <div className="cc-cf-field cc-cf-full-width">
              <label htmlFor="company-description">
                About the Company
                <span className="cc-cf-required"> *</span>
              </label>

              <textarea
                {...fieldProps('description')}
                className="cc-cf-input cc-cf-textarea"
                rows={6}
                placeholder="Describe your company, mission and culture..."
                required
              />

              {renderFieldError('description')}
            </div>

            <div className="cc-cf-field">
              <label htmlFor="company-industry">
                Industry
              </label>

              <input
                {...fieldProps('industry')}
                className="cc-cf-input"
                type="text"
                placeholder="e.g. Software, Finance"
              />

              {renderFieldError('industry')}
            </div>

            <div className="cc-cf-field">
              <label htmlFor="company-size">
                Company Size
              </label>

              <select
                {...fieldProps('size')}
                className="cc-cf-input"
              >
                <option value="">Not specified</option>

                {COMPANY_SIZES.map(size => (
                  <option key={size} value={size}>
                    {size} employees
                  </option>
                ))}
              </select>

              {renderFieldError('size')}
            </div>

            <div className="cc-cf-field">
              <label htmlFor="company-website">
                Website
              </label>

              <input
                {...fieldProps('website')}
                className="cc-cf-input"
                type="url"
                placeholder="https://example.com"
              />

              {renderFieldError('website')}
            </div>

            <div className="cc-cf-field">
              <label htmlFor="company-location">
                Headquarters
              </label>

              <input
                {...fieldProps('location')}
                className="cc-cf-input"
                type="text"
                placeholder="e.g. Montreal, QC"
              />

              {renderFieldError('location')}
            </div>
          </div>

          <div className="cc-cf-form-footer">
            <p className="cc-cf-muted">
              <span className="cc-cf-required">*</span>
              {' '}Required fields
            </p>

            <div className="cc-cf-actions">
              {isEditing ? (
                <Link
                  to={`/companies/${company.id}`}
                  className="cc-cf-button cc-cf-button-secondary"
                >
                  Cancel
                </Link>
              ) : (
                <button
                  type="button"
                  className="cc-cf-button cc-cf-button-secondary"
                  onClick={() => setMode('choose')}
                  disabled={saving}
                >
                  Cancel
                </button>
              )}

              <button
                type="submit"
                className="cc-cf-button cc-cf-button-primary"
                disabled={saving || imageSaving || Boolean(crop)}
              >
                {saving
                  ? 'Saving...'
                  : isEditing
                    ? 'Save Changes'
                    : 'Create Company Page'}
              </button>
            </div>
          </div>
        </form>
      </section>
    </main>
  );
}
