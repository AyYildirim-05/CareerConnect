import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import InterviewReviewHub from './InterviewReviewHub';

global.IS_REACT_ACT_ENVIRONMENT = true;

let mockAuthState = {};
const mockFetchCompanyReviews = jest.fn();
const mockFetchReviewEligibility = jest.fn();
const mockCreateCompanyReview = jest.fn();
const mockUpdateCompanyReview = jest.fn();
const mockDeleteCompanyReview = jest.fn();

jest.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthState
}));

jest.mock('../services/companyReviewService', () => ({
  fetchCompanyReviews: (...args) => mockFetchCompanyReviews(...args),
  fetchReviewEligibility: (...args) => mockFetchReviewEligibility(...args),
  createCompanyReview: (...args) => mockCreateCompanyReview(...args),
  updateCompanyReview: (...args) => mockUpdateCompanyReview(...args),
  deleteCompanyReview: (...args) => mockDeleteCompanyReview(...args)
}));

describe('InterviewReviewHub', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockFetchCompanyReviews.mockReset();
    mockFetchReviewEligibility.mockReset();
    mockCreateCompanyReview.mockReset();
    mockUpdateCompanyReview.mockReset();
    mockDeleteCompanyReview.mockReset();
    Element.prototype.scrollIntoView = jest.fn();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('renders public summary statistics and anonymous reviews for recruiters without write controls', async () => {
    mockAuthState = {
      user: { id: 'rec-1', role: 'Recruiter' },
      token: 'rec-token'
    };
    mockFetchCompanyReviews.mockResolvedValue({
      summary: {
        total: 2,
        averageDifficulty: 3.5,
        averageRounds: 3,
        distribution: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 0 }
      },
      reviews: [
        {
          id: 'rev-1',
          difficulty: 4,
          roundCount: 3,
          notes: 'Great system design interview with practical follow-ups.',
          created_at: '2026-11-28T12:00:00.000Z'
        }
      ]
    });

    await act(async () => {
      root.render(<InterviewReviewHub companyId="comp-1" />);
    });

    expect(container.textContent).toContain('Interview Review Hub');
    expect(container.textContent).toContain('3.5/5');
    expect(container.textContent).toContain('3.0');
    expect(container.textContent).toContain('Anonymous Candidate');
    expect(container.textContent).toContain(
      'Great system design interview with practical follow-ups.'
    );
    expect(container.textContent).toContain(
      'Only eligible job seekers can submit anonymous interview reviews.'
    );
    expect(container.textContent).not.toContain('+ Write a Review');
    expect(mockFetchReviewEligibility).not.toHaveBeenCalled();
  });

  test('allows eligible job seekers to submit an anonymous review and manage their own review', async () => {
    mockAuthState = {
      user: { id: 'seeker-1', role: 'Job Seeker' },
      token: 'seeker-token'
    };
    mockFetchCompanyReviews.mockResolvedValue({
      summary: {
        total: 1,
        averageDifficulty: 3,
        averageRounds: 2,
        distribution: { 1: 0, 2: 0, 3: 1, 4: 0, 5: 0 }
      },
      reviews: [
        {
          id: 'rev-own',
          difficulty: 3,
          roundCount: 2,
          notes: 'Friendly technical screen and behavioral round.',
          created_at: '2026-11-29T12:00:00.000Z'
        }
      ]
    });
    mockFetchReviewEligibility.mockResolvedValue({
      eligible: true,
      applications: [{ id: 'app-2', jobTitle: 'Backend Developer' }],
      myReviews: [{ id: 'rev-own' }]
    });
    mockCreateCompanyReview.mockResolvedValue({ id: 'rev-new' });
    mockDeleteCompanyReview.mockResolvedValue({ deleted: true });
    const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true);

    try {
      await act(async () => {
        root.render(<InterviewReviewHub companyId="comp-1" />);
      });

      const writeBtn = Array.from(container.querySelectorAll('button')).find(
        (btn) => btn.textContent.includes('Write a Review')
      );
      expect(writeBtn).toBeTruthy();

      await act(async () => {
        writeBtn.click();
      });

      const notesInput = container.querySelector('#cc-irh-notes');
      const nativeValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        'value'
      ).set;

      await act(async () => {
        nativeValueSetter.call(
          notesInput,
          'Clear coding round followed by architecture discussion.'
        );
        notesInput.dispatchEvent(new Event('input', { bubbles: true }));
      });

      const form = container.querySelector('form.cc-irh-form');
      await act(async () => {
        form.dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true })
        );
      });

      expect(mockCreateCompanyReview).toHaveBeenCalledWith(
        {
          companyId: 'comp-1',
          applicationId: 'app-2',
          difficulty: 3,
          roundCount: 1,
          notes: 'Clear coding round followed by architecture discussion.'
        },
        'seeker-token'
      );

      const deleteBtn = Array.from(container.querySelectorAll('button')).find(
        (btn) => btn.textContent === 'Delete'
      );
      expect(deleteBtn).toBeTruthy();

      await act(async () => {
        deleteBtn.click();
      });

      expect(mockDeleteCompanyReview).toHaveBeenCalledWith(
        'rev-own',
        'seeker-token'
      );
    } finally {
      confirmSpy.mockRestore();
    }
  });
});
