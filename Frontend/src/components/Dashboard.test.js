import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from './Dashboard';

global.IS_REACT_ACT_ENVIRONMENT = true;

let mockAuthState = {};
const mockFetchRecommendedJobs = jest.fn();

jest.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthState
}));

jest.mock('../services/jobMatchService', () => ({
  fetchRecommendedJobs: (...args) => mockFetchRecommendedJobs(...args)
}));

describe('Dashboard', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockFetchRecommendedJobs.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('renders Recruiter tools as interactive links without dead placeholder cards', async () => {
    mockAuthState = {
      user: {
        id: 'rec-1',
        email: 'recruiter@company.com',
        role: 'Recruiter',
        recruiterProfile: { firstName: 'Maya', lastName: 'Patel' }
      },
      token: 'rec-token',
      company: { id: 'comp-1', name: 'CloudScale Technologies' },
      refreshUser: jest.fn()
    };

    await act(async () => {
      root.render(
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      );
    });

    expect(container.textContent).toContain('Welcome, Maya Patel');
    expect(container.textContent).toContain('Recruiter Tools');
    expect(container.textContent).toContain('Manage My Job Postings');
    expect(container.textContent).not.toContain('Screening Question Library');

    const toolCards = Array.from(container.querySelectorAll('.cc-tool-card'));
    expect(toolCards.length).toBe(6);
    toolCards.forEach((card) => {
      expect(card.tagName).toBe('A');
    });
  });
});
