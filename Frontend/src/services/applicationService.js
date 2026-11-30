const API_BASE_URL =
  process.env.REACT_APP_API_BASE_URL || 'http://localhost:5500/api';

function getAuthHeaders(token) {
  const authToken = token || localStorage.getItem('token');
  if (!authToken) {
    throw new Error('Authentication token required.');
  }

  return {
    Authorization: `Bearer ${authToken}`,
    'Content-Type': 'application/json'
  };
}

function notifyNotificationsChanged() {
  if (
    typeof window !== 'undefined' &&
    typeof window.dispatchEvent === 'function'
  ) {
    window.dispatchEvent(new Event('cc-notifications-refresh'));
  }
}

// Submit application for a job. coverLetterSource: 'manual' | 'ai-enhanced' | 'ai-generated'
export async function submitApplication(
  token,
  jobId,
  { coverLetter = '', coverLetterSource = 'manual' } = {}
) {
  const response = await fetch(`${API_BASE_URL}/applications`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify({ jobId, coverLetter, coverLetterSource })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data.error || data.message || 'Failed to submit application.'
    );
  }

  notifyNotificationsChanged();
  return data;
}

// Get current user's submitted applications
export async function fetchMyApplications(token) {
  const response = await fetch(`${API_BASE_URL}/applications/mine`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data.error || data.message || 'Failed to fetch your applications.'
    );
  }

  return data;
}

// Cancel / withdraw an application by application ID
export async function cancelApplication(token, applicationId) {
  const response = await fetch(
    `${API_BASE_URL}/applications/${applicationId}`,
    {
      method: 'DELETE',
      headers: getAuthHeaders(token)
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data.error || data.message || 'Failed to cancel application.'
    );
  }

  notifyNotificationsChanged();
  return data;
}

// Cancel / withdraw an application by job ID
export async function cancelApplicationByJob(token, jobId) {
  const response = await fetch(`${API_BASE_URL}/applications/job/${jobId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(token)
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data.error || data.message || 'Failed to cancel application.'
    );
  }

  notifyNotificationsChanged();
  return data;
}

// Update applicant status. `notification` = { send, subject, message, sendEmail } (optional)
export async function updateApplicationStatus(
  token,
  applicationId,
  status,
  notification
) {
  const response = await fetch(
    `${API_BASE_URL}/applications/${applicationId}/status`,
    {
      method: 'PATCH',
      headers: getAuthHeaders(token),
      body: JSON.stringify({
        status,
        ...(notification ? { notification } : {})
      })
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data.error || data.message || 'Failed to update application status.'
    );
  }

  return data;
}

// Load the default notification templates (rejected / positionFilled)
export async function fetchNotificationTemplates(token) {
  const response = await fetch(
    `${API_BASE_URL}/applications/notification-templates`,
    {
      method: 'GET',
      headers: getAuthHeaders(token)
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to load notification templates.');
  }

  return data.templates;
}

// Close a posting, optionally rejecting + notifying all active candidates
export async function closeJobPosting(token, jobId, options = {}) {
  const response = await fetch(
    `${API_BASE_URL}/applications/job/${jobId}/close`,
    {
      method: 'POST',
      headers: getAuthHeaders(token),
      body: JSON.stringify(options)
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data.error || data.message || 'Failed to close job posting.'
    );
  }

  return data;
}

// Get applicants for a job posting
export async function fetchJobApplicants(token, jobId, filters = {}) {
  const params = new URLSearchParams();
  if (filters.status && filters.status !== 'all')
    params.set('status', filters.status);
  if (filters.startDate) params.set('startDate', filters.startDate);
  if (filters.endDate) params.set('endDate', filters.endDate);
  if (filters.skill && (!Array.isArray(filters.skill) || filters.skill.length))
    params.set(
      'skill',
      Array.isArray(filters.skill) ? filters.skill.join(',') : filters.skill
    );
  if (filters.experience) params.set('experience', filters.experience);
  if (filters.location) params.set('location', filters.location);
  if (filters.keyword) params.set('keyword', filters.keyword);
  if (filters.sortBy) params.set('sortBy', filters.sortBy);
  if (filters.order) params.set('order', filters.order);

  const query = params.toString();
  const url =
    API_BASE_URL +
    '/jobs/' +
    jobId +
    '/applicants' +
    (query ? '?' + query : '');

  const response = await fetch(url, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data.error || data.message || 'Failed to fetch applicants.'
    );
  }

  return data;
}

// Get application analytics & conversion metrics (Task 13.1)
export async function fetchApplicationStats(
  token,
  { startDate = '', endDate = '' } = {}
) {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);

  const queryString = params.toString() ? `?${params.toString()}` : '';
  const response = await fetch(
    `${API_BASE_URL}/applications/stats${queryString}`,
    {
      method: 'GET',
      headers: getAuthHeaders(token)
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data.error || data.message || 'Failed to fetch application analytics.'
    );
  }

  return data;
}

// Get archived job posting details for a past application
export async function fetchArchivedJobDetails(applicationId, token) {
  const response = await fetch(
    `${API_BASE_URL}/applications/${applicationId}/job-details`,
    {
      method: 'GET',
      headers: getAuthHeaders(token)
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data.error || data.message || 'Failed to fetch posting details.'
    );
  }

  return data;
}

// Private team notes on an application (recruiter only)
export async function fetchApplicationNotes(token, applicationId) {
  const response = await fetch(
    `${API_BASE_URL}/applications/${applicationId}/notes`,
    {
      headers: getAuthHeaders(token)
    }
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Failed to fetch notes.');
  return data.notes;
}

export async function addApplicationNote(token, applicationId, text) {
  const response = await fetch(
    `${API_BASE_URL}/applications/${applicationId}/notes`,
    {
      method: 'POST',
      headers: getAuthHeaders(token),
      body: JSON.stringify({ text })
    }
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Failed to save note.');
  return data.note;
}

// Applicant profile + resume details for the review panel
export async function fetchApplicantDetails(token, applicationId) {
  const response = await fetch(
    `${API_BASE_URL}/applications/${applicationId}/applicant`,
    {
      headers: getAuthHeaders(token)
    }
  );
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || 'Failed to load applicant details.');
  return data;
}
