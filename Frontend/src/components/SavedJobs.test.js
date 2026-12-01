import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { fetchMyApplications } from '../services/applicationService';
import { fetchSavedJobs, unsaveJob } from '../services/jobService';
import SavedJobs from './SavedJobs';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { role: 'Job Seeker' }, token: 'seeker-token' })
}));

jest.mock('../services/jobService', () => ({
  fetchSavedJobs: jest.fn(),
  unsaveJob: jest.fn()
}));

jest.mock('../services/applicationService', () => ({
  fetchMyApplications: jest.fn()
}));

test('shows the saved posting and removes it when the seeker unbookmarks it', async () => {
  fetchSavedJobs.mockResolvedValue({
    jobs: [{ id: 'job-1', title: 'React Developer', companyName: 'Acme' }]
  });
  fetchMyApplications.mockResolvedValue({ applications: [] });
  unsaveJob.mockResolvedValue({ ok: true });

  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  try {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <SavedJobs />
        </MemoryRouter>
      );
    });
    expect(fetchSavedJobs).toHaveBeenCalledWith('seeker-token');
    expect(container.textContent).toContain('React Developer');

    await act(async () => {
      container.querySelector('[aria-label="Remove from saved jobs"]').click();
    });
    expect(unsaveJob).toHaveBeenCalledWith('job-1', 'seeker-token');
    expect(container.textContent).not.toContain('React Developer');
    expect(container.textContent).toContain('No saved jobs yet');
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});
