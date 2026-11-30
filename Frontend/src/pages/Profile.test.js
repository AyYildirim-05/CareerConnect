import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import Profile from './Profile';

global.IS_REACT_ACT_ENVIRONMENT = true;

const mockUseAuth = jest.fn();
const mockGetProfile = jest.fn();
const mockUpdateProfile = jest.fn();

jest.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth()
}));

jest.mock('../services/profileService', () => ({
  getProfile: (...args) => mockGetProfile(...args),
  updateProfile: (...args) => mockUpdateProfile(...args)
}));

jest.mock('../components/ProfileResumeManager', () => () => (
  <div data-testid="resume-manager">Resume Manager</div>
));

jest.mock('../components/ResumeProfileEditor', () => () => (
  <div data-testid="resume-editor">Resume Editor</div>
));

describe('Profile page', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    jest.clearAllMocks();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('renders recruiter fields without resume panels for a Recruiter', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1', role: 'Recruiter', email: 'rec@acme.com' },
      refreshUser: jest.fn()
    });
    mockGetProfile.mockResolvedValue({
      profile: {
        firstName: 'Sarah',
        lastName: 'Connor',
        phone: '514-555-0101',
        position: 'Senior Recruiter',
        department: 'Engineering',
        location: 'Montreal, QC',
        bio: 'Hiring engineers'
      }
    });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <Profile />
        </MemoryRouter>
      );
    });

    expect(container.textContent).toContain('Recruiter');
    expect(container.textContent).toContain('Recruiter Profile');
    expect(container.querySelector('#position').value).toBe('Senior Recruiter');
    expect(container.querySelector('#department').value).toBe('Engineering');
    expect(container.querySelector('#location').value).toBe('Montreal, QC');
    expect(container.querySelector('#headline')).toBeNull();
    expect(
      container.querySelector('[data-testid="resume-manager"]')
    ).toBeNull();
    expect(container.textContent).toContain('Manage Company Profile');
  });

  test('renders job seeker fields and resume panels for a Job Seeker', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'seek-1', role: 'Job Seeker', email: 'alex@example.com' },
      refreshUser: jest.fn()
    });
    mockGetProfile.mockResolvedValue({
      profile: {
        firstName: 'Alex',
        lastName: 'Chen',
        phone: '514-555-0211',
        headline: 'Full-Stack Engineer',
        bio: 'Building React and Node apps'
      }
    });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <Profile />
        </MemoryRouter>
      );
    });

    expect(container.textContent).toContain('Job Seeker');
    expect(container.querySelector('#headline').value).toBe(
      'Full-Stack Engineer'
    );
    expect(container.querySelector('#position')).toBeNull();
    expect(
      container.querySelector('[data-testid="resume-manager"]')
    ).not.toBeNull();
  });
});
