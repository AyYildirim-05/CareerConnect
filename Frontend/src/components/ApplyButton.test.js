import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ApplyButton from './ApplyButton';

global.IS_REACT_ACT_ENVIRONMENT = true;

let mockAuth = {};
const mockSubmitApplication = jest.fn();
const mockCancelByJob = jest.fn();
const mockFetchJob = jest.fn();
const mockGenerateCoverLetter = jest.fn();
const mockApiRequest = jest.fn();

jest.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuth
}));

jest.mock('../services/applicationService', () => ({
  submitApplication: (...args) => mockSubmitApplication(...args),
  cancelApplicationByJob: (...args) => mockCancelByJob(...args)
}));

jest.mock('../services/jobService', () => ({
  fetchJob: (...args) => mockFetchJob(...args)
}));

jest.mock('../services/aiService', () => ({
  generateCoverLetter: (...args) => mockGenerateCoverLetter(...args)
}));

jest.mock(
  '../services/apiRequest',
  () =>
    (...args) =>
      mockApiRequest(...args)
);

describe('ApplyButton', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockSubmitApplication.mockReset();
    mockCancelByJob.mockReset();
    mockFetchJob.mockReset();
    mockGenerateCoverLetter.mockReset();
    mockApiRequest.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('does not render for Recruiter accounts', () => {
    mockAuth = {
      user: { id: 'r1', role: 'Recruiter' },
      token: 'rec-token'
    };

    act(() => {
      root.render(<ApplyButton jobId="job-1" />);
    });

    expect(container.innerHTML).toBe('');
  });

  test('generates AI cover letter, submits application, and supports withdrawing with confirmation', async () => {
    mockAuth = {
      user: { id: 's1', role: 'Job Seeker' },
      token: 'seeker-token'
    };
    mockFetchJob.mockResolvedValue({
      job: {
        title: 'Full Stack Developer',
        companyName: 'CloudScale',
        description: 'Build full-stack web apps.',
        requirements: 'React, Node.js'
      }
    });
    mockApiRequest.mockResolvedValue({
      personalInfo: { fullName: 'Alex Mercer' },
      skills: { all: ['React', 'Node.js'] }
    });
    mockGenerateCoverLetter.mockResolvedValue({
      coverLetter: 'AI-tailored cover letter paragraph.',
      source: 'ai'
    });
    mockSubmitApplication.mockResolvedValue({
      message: 'Application submitted successfully!',
      application: { id: 's1_job-1' }
    });
    mockCancelByJob.mockResolvedValue({ jobId: 'job-1' });

    const onApplied = jest.fn();
    const onWithdrawn = jest.fn();

    act(() => {
      root.render(
        <ApplyButton
          jobId="job-1"
          onApplied={onApplied}
          onWithdrawn={onWithdrawn}
        />
      );
    });

    // Open apply modal
    const applyBtn = container.querySelector('button');
    await act(async () => {
      applyBtn.click();
    });

    const genBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Generate with AI')
    );
    await act(async () => {
      genBtn.click();
    });

    expect(mockGenerateCoverLetter).toHaveBeenCalledTimes(1);
    expect(container.querySelector('textarea').value).toBe(
      'AI-tailored cover letter paragraph.'
    );

    const submitBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent.includes('Submit Application')
    );
    await act(async () => {
      submitBtn.click();
    });

    expect(mockSubmitApplication).toHaveBeenCalledWith(
      'seeker-token',
      'job-1',
      {
        coverLetter: 'AI-tailored cover letter paragraph.',
        coverLetterSource: 'ai-generated'
      }
    );
    expect(onApplied).toHaveBeenCalledWith('job-1');
    expect(container.textContent).toContain('Applied');
    expect(container.textContent).toContain('Remove');

    // Immediate submission confirmation toast is visible and dismissible
    const toast = document.body.querySelector('.cc-apply-toast');
    expect(toast).toBeTruthy();
    expect(toast.textContent).toContain('Application submitted successfully!');
    const dismissToastBtn = toast.querySelector(
      'button[aria-label="Dismiss confirmation"]'
    );
    await act(async () => {
      dismissToastBtn.click();
    });
    expect(document.body.querySelector('.cc-apply-toast')).toBeNull();

    // Withdraw application via confirmation dialog
    const removeBtn = container.querySelector('.cc-apply-remove-btn');
    await act(async () => {
      removeBtn.click();
    });

    const confirmBtn = Array.from(
      document.body.querySelectorAll('button')
    ).find((b) => b.textContent.includes('Yes, Remove'));
    await act(async () => {
      confirmBtn.click();
    });

    expect(mockCancelByJob).toHaveBeenCalledWith('seeker-token', 'job-1');
    expect(onWithdrawn).toHaveBeenCalledWith('job-1');

    const withdrawToast = document.body.querySelector('.cc-apply-toast');
    expect(withdrawToast).toBeTruthy();
    expect(withdrawToast.textContent).toContain(
      'Application canceled successfully.'
    );
  });
});
