import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import JobListings, { sortJobsForDisplay } from './JobListings';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    token: 'test-token',
    user: { id: 'seeker-1', email: 'seeker@test.com', role: 'Job Seeker' }
  })
}));

const mockFetchRecommendedJobs = jest.fn();
const mockFetchPublishedJobs = jest.fn();
const mockFetchSavedJobs = jest.fn();
const mockFetchMyApplications = jest.fn();

jest.mock('../services/jobMatchService', () => ({
  fetchRecommendedJobs: (...args) => mockFetchRecommendedJobs(...args),
  fetchJobMatch: jest.fn()
}));

jest.mock('../services/jobService', () => ({
  fetchPublishedJobs: (...args) => mockFetchPublishedJobs(...args),
  fetchSavedJobs: (...args) => mockFetchSavedJobs(...args)
}));

jest.mock('../services/applicationService', () => ({
  fetchMyApplications: (...args) => mockFetchMyApplications(...args)
}));

describe('JobListings AI Ranking (100 -> 0)', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    mockFetchRecommendedJobs.mockReset();
    mockFetchPublishedJobs.mockReset();
    mockFetchSavedJobs.mockResolvedValue({ jobs: [] });
    mockFetchMyApplications.mockResolvedValue({ applications: [] });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('sortJobsForDisplay orders ranked jobs strictly descending from 100 to 0', () => {
    const unsorted = [
      {
        id: 'j1',
        title: 'Low Match Role',
        matchScore: 15,
        publishedAt: '2026-11-30T10:00:00.000Z'
      },
      {
        id: 'j2',
        title: 'Perfect Match Role',
        matchScore: 100,
        publishedAt: '2026-11-20T10:00:00.000Z'
      },
      {
        id: 'j3',
        title: 'Zero Match Role',
        matchScore: 0,
        publishedAt: '2026-11-29T10:00:00.000Z'
      },
      {
        id: 'j4',
        title: 'Strong Match Role',
        matchScore: 82,
        publishedAt: '2026-11-25T10:00:00.000Z'
      }
    ];

    const byMatch = sortJobsForDisplay(unsorted, 'match', true);
    expect(byMatch.map((j) => j.matchScore)).toEqual([100, 82, 15, 0]);

    const byNewest = sortJobsForDisplay(unsorted, 'newest', true);
    expect(byNewest.map((j) => j.id)).toEqual(['j1', 'j3', 'j4', 'j2']);
  });

  test('renders Job Seeker listings ranked from 100% down to 0% and supports switching to Newest First', async () => {
    mockFetchRecommendedJobs.mockResolvedValue({
      success: true,
      ranked: true,
      missingProfile: false,
      total: 3,
      jobs: [
        {
          id: 'job-mid',
          title: 'Mid Match Developer',
          companyName: 'BetaCorp',
          location: 'Montreal, QC',
          publishedAt: '2026-11-29T12:00:00.000Z',
          matchScore: 60,
          match: {
            jobId: 'job-mid',
            matchScore: 60,
            matchedSkills: ['React'],
            missingSkills: ['Docker'],
            summaryBullets: ['Matched React.', 'Missing Docker.']
          }
        },
        {
          id: 'job-low',
          title: 'Low Match Analyst',
          companyName: 'GammaInc',
          location: 'Toronto, ON',
          publishedAt: '2026-11-30T12:00:00.000Z',
          matchScore: 10,
          match: {
            jobId: 'job-low',
            matchScore: 10,
            matchedSkills: [],
            missingSkills: ['Python', 'SQL'],
            summaryBullets: ['Low overlap.', 'Missing Python and SQL.']
          }
        },
        {
          id: 'job-top',
          title: 'Top Match Full-Stack Engineer',
          companyName: 'AlphaTech',
          location: 'Montreal, QC',
          publishedAt: '2026-11-25T12:00:00.000Z',
          matchScore: 95,
          match: {
            jobId: 'job-top',
            matchScore: 95,
            matchedSkills: ['React', 'Node.js'],
            missingSkills: [],
            summaryBullets: ['Strong match.', 'All core skills covered.']
          }
        }
      ]
    });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <JobListings />
        </MemoryRouter>
      );
    });

    const titlesMatchOrder = Array.from(
      container.querySelectorAll('.cc-jc-title')
    ).map((el) => el.textContent);

    expect(titlesMatchOrder[0]).toContain('Top Match Full-Stack Engineer');
    expect(titlesMatchOrder[1]).toContain('Mid Match Developer');
    expect(titlesMatchOrder[2]).toContain('Low Match Analyst');

    // Switch to Newest First
    const newestBtn = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent.includes('Newest First')
    );
    expect(newestBtn).toBeTruthy();

    await act(async () => {
      newestBtn.click();
    });

    const titlesNewestOrder = Array.from(
      container.querySelectorAll('.cc-jc-title')
    ).map((el) => el.textContent);

    expect(titlesNewestOrder[0]).toContain('Low Match Analyst');
    expect(titlesNewestOrder[1]).toContain('Mid Match Developer');
    expect(titlesNewestOrder[2]).toContain('Top Match Full-Stack Engineer');
  });
});
