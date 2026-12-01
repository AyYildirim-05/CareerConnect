import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useSearchParams } from 'react-router-dom';
import Navbar from './Navbar';

global.IS_REACT_ACT_ENVIRONMENT = true;

let mockAuth = {};
const mockFetchNotifications = jest.fn();
const mockMarkRead = jest.fn();
const mockMarkAllRead = jest.fn();
const mockClearAll = jest.fn();

jest.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuth
}));

jest.mock('../services/notificationService', () => ({
  fetchNotifications: (...args) => mockFetchNotifications(...args),
  markNotificationRead: (...args) => mockMarkRead(...args),
  markAllNotificationsRead: (...args) => mockMarkAllRead(...args),
  clearAllNotifications: (...args) => mockClearAll(...args)
}));

function ApplicantReviewDestination() {
  const [params] = useSearchParams();
  return (
    <p>
      Review {params.get('applicationId')} for {params.get('jobId')}
    </p>
  );
}

describe('Navbar', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockFetchNotifications.mockReset();
    mockMarkRead.mockReset();
    mockMarkAllRead.mockReset();
    mockClearAll.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('opens the targeted applicant from a recruiter alert and supports marking all as read', async () => {
    mockAuth = {
      user: { id: 'r1', role: 'Recruiter' },
      isAuthenticated: true,
      token: 'recruiter-token'
    };
    const submittedAt = '2026-11-27T18:00:00.000Z';
    mockFetchNotifications.mockResolvedValue({
      notifications: [
        {
          id: 'n1',
          type: 'application_submitted',
          applicationId: 'a1',
          jobId: 'j1',
          message: 'Sam Rivera applied for "React Developer".',
          created_at: submittedAt,
          read: false
        },
        { id: 'n2', message: 'Another application update', read: false }
      ]
    });
    mockMarkRead.mockResolvedValue({ ok: true });
    mockMarkAllRead.mockResolvedValue({ ok: true });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <Navbar />
          <Routes>
            <Route path="/" element={null} />
            <Route
              path="/recruiter/jobs"
              element={<ApplicantReviewDestination />}
            />
          </Routes>
        </MemoryRouter>
      );
    });

    const bell = container.querySelector('.cc-notification-button');
    expect(bell.getAttribute('aria-label')).toBe('Notifications, 2 unread');
    act(() => bell.click());
    const alert = container.querySelector('.cc-notification-item a');
    expect(alert.textContent).toContain(
      'Sam Rivera applied for "React Developer".'
    );
    expect(alert.querySelector('time').dateTime).toBe(submittedAt);

    await act(async () => alert.click());
    expect(container.textContent).toContain('Review a1 for j1');
    expect(mockMarkRead).toHaveBeenCalledWith('n1', 'recruiter-token');
    expect(bell.getAttribute('aria-label')).toBe('Notifications, 1 unread');

    act(() => bell.click());
    await act(async () =>
      container.querySelector('.cc-notification-clear').click()
    );
    expect(mockMarkAllRead).toHaveBeenCalledWith('recruiter-token');
    expect(bell.getAttribute('aria-label')).toBe('Notifications, 0 unread');
  });

  test('renders Log In and Sign Up links when unauthenticated', () => {
    mockAuth = {
      user: null,
      isAuthenticated: false,
      logout: jest.fn(),
      company: null,
      token: null
    };

    act(() => {
      root.render(
        <MemoryRouter>
          <Navbar />
        </MemoryRouter>
      );
    });

    expect(container.textContent).toContain('Log In');
    expect(container.textContent).toContain('Sign Up');
    expect(container.textContent).not.toContain('Logout');
  });

  test('displays unread notification badge, marks a notification read, and clears all for Job Seekers', async () => {
    mockAuth = {
      user: { id: 'u1', email: 'seeker@test.com', role: 'Job Seeker' },
      isAuthenticated: true,
      logout: jest.fn(),
      company: null,
      token: 'seeker-token'
    };
    mockFetchNotifications.mockResolvedValue({
      notifications: [
        {
          id: 'n1',
          message: 'Your application for "React Dev" is now: Interview.',
          read: false
        },
        {
          id: 'n2',
          message: 'Saved job reminder.',
          read: true
        }
      ]
    });
    mockMarkRead.mockResolvedValue({ ok: true });
    mockClearAll.mockResolvedValue({ ok: true });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <Navbar />
        </MemoryRouter>
      );
    });

    expect(container.textContent).toContain('Saved Jobs');
    expect(container.textContent).not.toContain('My Postings');
    expect(container.querySelector('.cc-notification-count').textContent).toBe(
      '1'
    );

    const bellBtn = container.querySelector('.cc-notification-button');
    await act(async () => {
      bellBtn.click();
    });

    expect(container.textContent).toContain(
      'Your application for "React Dev" is now: Interview.'
    );

    const markBtn = container.querySelector('.cc-notification-mark');
    await act(async () => {
      markBtn.click();
    });
    expect(mockMarkRead).toHaveBeenCalledWith('n1', 'seeker-token');
    expect(container.querySelector('.cc-notification-count')).toBeNull();

    const clearBtn = container.querySelector('.cc-notification-clear');
    await act(async () => {
      clearBtn.click();
    });
    expect(mockClearAll).toHaveBeenCalledWith('seeker-token');
    expect(container.textContent).toContain('No notifications yet.');

    mockFetchNotifications.mockResolvedValue({
      notifications: [
        {
          id: 'n3',
          message: 'Your application for "React Dev" was withdrawn.',
          read: false
        }
      ]
    });
    await act(async () => {
      window.dispatchEvent(new Event('cc-notifications-refresh'));
    });
    expect(mockFetchNotifications).toHaveBeenCalledTimes(2);
    expect(container.querySelector('.cc-notification-count').textContent).toBe(
      '1'
    );
  });
});
