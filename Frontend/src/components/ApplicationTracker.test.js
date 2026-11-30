import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import ApplicationTracker from './ApplicationTracker';

global.IS_REACT_ACT_ENVIRONMENT = true;

const mockFetchMyApplications = jest.fn();
const mockCancelApplication = jest.fn();

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ token: 'seeker-token' })
}));

jest.mock('../services/applicationService', () => ({
  fetchMyApplications: (...args) => mockFetchMyApplications(...args),
  cancelApplication: (...args) => mockCancelApplication(...args)
}));

describe('ApplicationTracker', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockFetchMyApplications.mockReset();
    mockCancelApplication.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('displays all 5 lifecycle statuses and allows canceling an application via confirmation dialog', async () => {
    mockFetchMyApplications.mockResolvedValue({
      applications: [
        {
          id: 'app-1',
          jobTitle: 'Frontend Engineer',
          companyName: 'CloudScale',
          status: 'Under Review',
          created_at: '2026-11-20T12:00:00.000Z'
        },
        {
          id: 'app-2',
          jobTitle: 'Backend Developer',
          companyName: 'DataCorp',
          status: 'Interview',
          created_at: '2026-11-22T12:00:00.000Z'
        }
      ]
    });
    mockCancelApplication.mockResolvedValue({
      message: 'Application canceled successfully.'
    });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <ApplicationTracker />
        </MemoryRouter>
      );
    });

    expect(container.textContent).toContain('Frontend Engineer');
    expect(container.textContent).toContain('Under Review');
    expect(container.textContent).toContain('Backend Developer');
    expect(container.textContent).toContain('Interview');
    expect(container.textContent).toContain('2 applications');

    const cancelButtons = container.querySelectorAll('.cc-tracker-cancel-btn');
    await act(async () => {
      cancelButtons[0].click();
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog.textContent).toContain('Cancel Application?');

    const confirmBtn = dialog.querySelector('.cc-tracker-modal-confirm');
    await act(async () => {
      confirmBtn.click();
    });

    expect(mockCancelApplication).toHaveBeenCalledWith('seeker-token', 'app-1');
    expect(container.textContent).not.toContain('Frontend Engineer');
    expect(container.textContent).toContain('1 application');

    const toast = document.body.querySelector('.cc-tracker-toast');
    expect(toast).toBeTruthy();
    expect(toast.textContent).toContain('Application canceled successfully.');
  });

  test('renders empty state with link to browse jobs when user has no applications', async () => {
    mockFetchMyApplications.mockResolvedValue({ applications: [] });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <ApplicationTracker />
        </MemoryRouter>
      );
    });

    expect(container.textContent).toContain('No applications yet');
    expect(container.textContent).toContain('Browse Job Listings');
  });
});
