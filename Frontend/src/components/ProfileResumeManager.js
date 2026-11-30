
import React, {
  useEffect,
  useState,
  useCallback,
  useRef
} from 'react';

import './ProfileResumeManager.css';

const API_BASE_URL =
  process.env.REACT_APP_API_BASE_URL ||
  'http://localhost:5500/api';

const RESUME_ENDPOINT =
  `${API_BASE_URL}/profile/resume`;

function authHeaders() {
  const token = localStorage.getItem('token');

  if (!token) {
    throw new Error('Please log in first.');
  }

  return {
    Authorization: `Bearer ${token}`
  };
}

function ResumeIcon({ name, size = 20 }) {
  const icons = {
    file: (
      <>
        <path d="M6 3h8l5 5v13H6z" />
        <path d="M14 3v6h5M9 13h7M9 17h7" />
      </>
    ),
    upload: (
      <>
        <path d="M12 16V4M7 9l5-5 5 5" />
        <path d="M4 16v4h16v-4" />
      </>
    ),
    cloud: (
      <>
        <path d="M7 18H6a4 4 0 0 1-1-7.87A7 7 0 0 1 18.5 9 4.5 4.5 0 0 1 19 18h-2" />
        <path d="M12 12v9M8 16l4-4 4 4" />
      </>
    ),
    preview: (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    delete: (
      <>
        <path d="M3 6h18M9 6V3h6v3" />
        <path d="m5 6 1 15h12l1-15M10 10v7M14 10v7" />
      </>
    ),
    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    close: (
      <path d="m6 6 12 12M18 6 6 18" />
    )
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  );
}

export default function ProfileResumeManager() {
  const [file, setFile] = useState(null);
  const [hasResume, setHasResume] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const fileInputRef = useRef(null);

  const isBusy = Boolean(busy);

  const checkResume = useCallback(async () => {
    try {
      const response = await fetch(RESUME_ENDPOINT, {
        headers: authHeaders()
      });

      if (response.status === 404) {
        setHasResume(false);
      } else if (response.ok) {
        setHasResume(true);
      } else {
        throw new Error(
          `Unable to check resume (${response.status})`
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkResume();
  }, [checkResume]);

  function validateFile(selectedFile) {
    if (!selectedFile) {
      return 'Please choose a PDF file.';
    }

    if (
      !selectedFile.name.toLowerCase().endsWith('.pdf') ||
      (
        selectedFile.type &&
        selectedFile.type !== 'application/pdf'
      )
    ) {
      return 'Only PDF files are allowed.';
    }

    if (selectedFile.size > 5 * 1024 * 1024) {
      return 'PDF must be 5 MB or smaller.';
    }

    return '';
  }

  function clearFile() {
    setFile(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleFileChange(event) {
    const selectedFile = event.target.files[0];

    setError('');
    setMessage('');

    if (!selectedFile) {
      return;
    }

    const validationError = validateFile(selectedFile);

    if (validationError) {
      clearFile();
      setError(validationError);
      return;
    }

    setFile(selectedFile);
  }

  async function uploadResume() {
    const validationError = validateFile(file);

    if (validationError) {
      setError(validationError);
      return;
    }

    setBusy('upload');
    setError('');
    setMessage('');

    try {
      const formData = new FormData();

      formData.append('resume', file);

      const response = await fetch(RESUME_ENDPOINT, {
        method: 'POST',
        headers: authHeaders(),
        body: formData
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));

        throw new Error(
          data.message || 'Upload failed.'
        );
      }

      setHasResume(true);
      clearFile();

      setMessage('PDF uploaded successfully!');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function previewResume() {
    setBusy('preview');
    setError('');
    setMessage('');

    try {
      const response = await fetch(RESUME_ENDPOINT, {
        headers: authHeaders()
      });

      if (!response.ok) {
        throw new Error('Unable to preview PDF.');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');

      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';

      document.body.appendChild(link);

      link.click();
      link.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 60000);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function deleteResume() {
    if (
      !window.confirm('Delete your uploaded PDF?')
    ) {
      return;
    }

    setBusy('delete');
    setError('');
    setMessage('');

    try {
      const response = await fetch(RESUME_ENDPOINT, {
        method: 'DELETE',
        headers: authHeaders()
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));

        throw new Error(
          data.message || 'Delete failed.'
        );
      }

      setHasResume(false);

      setMessage('PDF deleted successfully!');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div
      className="cc-profile-resume-manager"
      aria-busy={loading || isBusy}
    >
      {/* Section header */}

      <header className="cc-prm-header">
        <div className="cc-prm-heading">
          <div className="cc-prm-heading-icon">
            <ResumeIcon name="file" size={22} />
          </div>

          <div>
            <h2>PDF Resume Management</h2>

            <p className="cc-prm-description">
              Upload and manage your professional resume.
            </p>
          </div>
        </div>

        <span
          role="status"
          className={
            `cc-prm-status ${
              hasResume
                ? 'cc-prm-status-uploaded'
                : 'cc-prm-status-empty'
            }`
          }
        >
          {hasResume && !loading && (
            <ResumeIcon name="check" size={15} />
          )}

          {loading
            ? 'Checking...'
            : hasResume
            ? 'PDF uploaded'
            : 'No PDF uploaded'}
        </span>
      </header>

      {/* Feedback */}

      {error && (
        <div
          className="cc-alert cc-alert-error"
          role="alert"
        >
          {error}
        </div>
      )}

      {message && (
        <div
          className="cc-alert cc-alert-success"
          role="status"
        >
          {message}
        </div>
      )}

      {/* File selection area */}

      <div className="cc-prm-upload-zone">
        <div className="cc-prm-upload-icon">
          <ResumeIcon name="cloud" size={30} />
        </div>

        <h3>
          {hasResume
            ? 'Replace your resume'
            : 'Upload your resume'}
        </h3>

        <p>PDF format · Maximum file size 5 MB</p>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          id="profile-resume-file"
          className="cc-prm-hidden-input"
          onChange={handleFileChange}
          disabled={loading || isBusy}
          tabIndex={-1}
          aria-label="Choose PDF resume"
        />

        <button
          type="button"
          className="cc-prm-button cc-prm-choose"
          onClick={() => fileInputRef.current?.click()}
          disabled={loading || isBusy}
        >
          <ResumeIcon name="file" size={17} />

          Choose PDF File
        </button>
      </div>

      {/* Selected file */}

      {file && (
        <div className="cc-prm-selected-file">
          <div className="cc-prm-selected-icon">
            <ResumeIcon name="file" size={22} />
          </div>

          <div className="cc-prm-selected-details">
            <strong>{file.name}</strong>

            <span>
              {(file.size / 1024).toFixed(1)} KB
            </span>
          </div>

          <button
            type="button"
            className="cc-prm-clear"
            onClick={clearFile}
            disabled={isBusy}
            aria-label="Remove selected file"
          >
            <ResumeIcon name="close" size={18} />
          </button>
        </div>
      )}

      {/* Action bar */}

      <div className="cc-prm-footer">
        <div className="cc-prm-secondary-actions">
          <button
            type="button"
            className="cc-prm-button cc-prm-secondary"
            onClick={previewResume}
            disabled={loading || isBusy || !hasResume}
          >
            <ResumeIcon name="preview" size={18} />

            {busy === 'preview'
              ? 'Opening...'
              : 'Preview PDF'}
          </button>

          <button
            type="button"
            className="cc-prm-button cc-prm-danger"
            onClick={deleteResume}
            disabled={loading || isBusy || !hasResume}
          >
            <ResumeIcon name="delete" size={18} />

            {busy === 'delete'
              ? 'Deleting...'
              : 'Delete PDF'}
          </button>
        </div>

        <button
          type="button"
          className="cc-prm-button cc-prm-primary"
          onClick={uploadResume}
          disabled={loading || isBusy || !file}
        >
          <ResumeIcon name="upload" size={18} />

          {busy === 'upload'
            ? 'Uploading...'
            : 'Upload PDF'}
        </button>
      </div>
    </div>
  );
}
