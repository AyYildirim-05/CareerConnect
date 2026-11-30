import {
  fetchJobApplicants,
  updateApplicationStatus
} from './applicationService';

describe('applicationService', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('fetchJobApplicants encodes status, date range, skill, keyword, and sort params', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ applications: [], total: 0 })
    });

    await fetchJobApplicants('jwt-token', 'job-42', {
      status: 'Under Review',
      startDate: '2026-10-01',
      endDate: '2026-10-31',
      skill: ['React', 'Node.js'],
      keyword: 'Alice',
      sortBy: 'date',
      order: 'asc'
    });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain('/jobs/job-42/applicants?');
    expect(url).toContain('status=Under+Review');
    expect(url).toContain('startDate=2026-10-01');
    expect(url).toContain('endDate=2026-10-31');
    expect(url).toContain('skill=React%2CNode.js');
    expect(url).toContain('keyword=Alice');
    expect(url).toContain('sortBy=date');
    expect(url).toContain('order=asc');
    expect(options.headers.Authorization).toBe('Bearer jwt-token');
  });

  test('fetchJobApplicants omits status=all and empty skill arrays', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ applications: [] })
    });

    await fetchJobApplicants('jwt-token', 'job-42', {
      status: 'all',
      skill: []
    });

    const [url] = global.fetch.mock.calls[0];
    expect(url.endsWith('/jobs/job-42/applicants')).toBe(true);
  });

  test('updateApplicationStatus sends PATCH with Under Review status', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ application: { id: 'app-1', status: 'Under Review' } })
    });

    const result = await updateApplicationStatus(
      'jwt-token',
      'app-1',
      'Under Review'
    );

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain('/applications/app-1/status');
    expect(options.method).toBe('PATCH');
    expect(JSON.parse(options.body)).toEqual({ status: 'Under Review' });
    expect(result.application.status).toBe('Under Review');
  });

  test('throws an error when no authentication token is available', async () => {
    await expect(fetchJobApplicants(null, 'job-42')).rejects.toThrow(
      'Authentication token required.'
    );
  });
});
