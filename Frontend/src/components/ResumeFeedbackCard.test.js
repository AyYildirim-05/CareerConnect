import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ResumeFeedbackCard from './ResumeFeedbackCard';

global.IS_REACT_ACT_ENVIRONMENT = true;

const mockRequestResumeFeedback = jest.fn();

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ token: 'seeker-token' })
}));

jest.mock('../services/resumeService', () => ({
  requestResumeFeedback: (...args) => mockRequestResumeFeedback(...args)
}));

function setSelectValue(select, value) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    'value'
  ).set;
  setter.call(select, value);
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('ResumeFeedbackCard', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockRequestResumeFeedback.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('requests AI resume feedback and renders strengths, missing keywords, and revisions', async () => {
    mockRequestResumeFeedback.mockResolvedValue({
      feedback: {
        targetRole: 'Frontend Developer',
        provider: 'gemini',
        strengths: ['Strong React component architecture'],
        missingKeywords: ['TypeScript', 'Jest'],
        actionableRevisions: [
          'Quantify page-load speed improvements with % metrics.'
        ]
      }
    });

    act(() => {
      root.render(<ResumeFeedbackCard />);
    });

    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
    });

    expect(mockRequestResumeFeedback).toHaveBeenCalledWith({
      targetRole: 'Frontend Developer',
      token: 'seeker-token'
    });
    expect(container.textContent).toContain('Powered by Google Gemini');
    expect(container.textContent).toContain(
      'Strong React component architecture'
    );
    expect(container.textContent).toContain('+ TypeScript');
    expect(container.textContent).toContain(
      'Quantify page-load speed improvements with % metrics.'
    );
  });

  test('validates custom role length and renders API error messages', async () => {
    act(() => {
      root.render(<ResumeFeedbackCard />);
    });

    const select = container.querySelector('#target-role-select');
    await act(async () => {
      setSelectValue(select, 'Custom Role...');
    });

    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
    });

    expect(container.textContent).toContain(
      'Please enter or select a valid target job role.'
    );
    expect(mockRequestResumeFeedback).not.toHaveBeenCalled();

    // Switch back and verify server error handling
    mockRequestResumeFeedback.mockRejectedValue(
      new Error('No resume found on profile.')
    );
    await act(async () => {
      setSelectValue(select, 'Backend Engineer');
    });
    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
    });

    expect(container.textContent).toContain('No resume found on profile.');
  });
});
