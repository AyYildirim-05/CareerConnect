import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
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
