import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { generateCoverLetter } from '../services/aiService';
import apiRequest from '../services/apiRequest';
import { fetchJob, fetchPublishedJobs } from '../services/jobService';
import CoverLetterGenerator from './CoverLetterGenerator';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ token: 'seeker-token' })
}));
jest.mock('../services/aiService');
jest.mock('../services/apiRequest');
jest.mock('../services/jobService');

test('generates a three-paragraph draft from a saved resume and exports the edited draft as TXT and PDF', async () => {
  const job = {
    id: 'job-1',
    title: 'Frontend Developer',
    companyName: 'Acme',
    description: 'Build accessible websites.',
    requirements: 'React experience'
  };
  const resumeProfile = { personalInfo: { fullName: 'Sam Rivera' } };
  const paragraphs = [
    'I am applying for the Frontend Developer role.',
    'I built accessible websites with React.',
    'I would welcome the opportunity to discuss my work.'
  ];
  fetchPublishedJobs.mockResolvedValue({ jobs: [job] });
  fetchJob.mockResolvedValue({ job });
  apiRequest.mockResolvedValue({ resumeProfile });
  generateCoverLetter.mockResolvedValue({
    coverLetter: paragraphs.join('\n\n'),
    source: 'ai'
  });

  const printWindow = {
    document: document.implementation.createHTMLDocument(),
    focus: jest.fn(),
    print: jest.fn(),
    closed: false
  };
  jest.spyOn(window, 'open').mockReturnValue(printWindow);
  const download = jest
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function () {
      expect(this.download).toBe('cover-letter.txt');
      expect(this.href).toBe('blob:cover-letter');
    });
  const originalURL = global.URL;
  global.URL = class extends originalURL {
    static createObjectURL = jest.fn(() => 'blob:cover-letter');
    static revokeObjectURL = jest.fn();
  };
  jest.useFakeTimers();

  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  const button = (label) =>
    [...container.querySelectorAll('button')].find(
      (item) => item.textContent.trim() === label
    );

  try {
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/cover-letter?jobId=job-1']}>
          <CoverLetterGenerator />
        </MemoryRouter>
      );
    });
    await act(async () => button('Generate Cover Letter').click());
    expect(fetchJob).toHaveBeenCalledWith('job-1', 'seeker-token');
    expect(generateCoverLetter).toHaveBeenCalledWith(
      expect.objectContaining({
        resumeProfile,
        job: expect.objectContaining({
          title: job.title,
          requirements: job.requirements
        })
      }),
      'seeker-token'
    );

    const editor = container.querySelector(
      '[aria-label="Cover letter editor"]'
    );
    expect(editor.getAttribute('contenteditable')).toBe('true');
    expect([...editor.querySelectorAll('p')].map((p) => p.textContent)).toEqual(
      paragraphs
    );

    const edit = 'I led the migration to an accessible React codebase.';
    act(() => {
      editor.querySelectorAll('p')[1].textContent = edit;
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      button('Export TXT').click();
      button('Export PDF').click();
    });
    expect(download).toHaveBeenCalledTimes(1);
    const [[blob]] = global.URL.createObjectURL.mock.calls;
    expect(blob.type).toBe('text/plain;charset=utf-8');
    const exportedText = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
    expect(exportedText).toContain(edit);
    expect(printWindow.document.body.textContent).toContain(edit);
    act(() => jest.advanceTimersByTime(1000));
    expect(printWindow.print).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
    container.remove();
    jest.useRealTimers();
    jest.restoreAllMocks();
    global.URL = originalURL;
  }
});
