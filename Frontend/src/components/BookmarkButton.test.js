import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import BookmarkButton from './BookmarkButton';

global.IS_REACT_ACT_ENVIRONMENT = true;

const mockSaveJob = jest.fn();
const mockUnsaveJob = jest.fn();

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ token: 'jwt-token' })
}));

jest.mock('../services/jobService', () => ({
  saveJob: (...args) => mockSaveJob(...args),
  unsaveJob: (...args) => mockUnsaveJob(...args)
}));

describe('BookmarkButton', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockSaveJob.mockReset();
    mockUnsaveJob.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('saves and unsaves a job posting while updating aria-pressed and firing onChange', async () => {
    mockSaveJob.mockResolvedValue({ ok: true });
    mockUnsaveJob.mockResolvedValue({ ok: true });
    const onChange = jest.fn();

    act(() => {
      root.render(
        <BookmarkButton
          jobId="job-42"
          initiallySaved={false}
          onChange={onChange}
        />
      );
    });

    const btn = container.querySelector('button');
    expect(btn.textContent).toContain('Save');
    expect(btn.getAttribute('aria-pressed')).toBe('false');

    await act(async () => {
      btn.click();
    });

    expect(mockSaveJob).toHaveBeenCalledWith('job-42', 'jwt-token');
    expect(btn.textContent).toContain('Saved');
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect(onChange).toHaveBeenCalledWith(true);

    await act(async () => {
      btn.click();
    });

    expect(mockUnsaveJob).toHaveBeenCalledWith('job-42', 'jwt-token');
    expect(btn.textContent).toContain('Save');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(onChange).toHaveBeenCalledWith(false);
  });
});
