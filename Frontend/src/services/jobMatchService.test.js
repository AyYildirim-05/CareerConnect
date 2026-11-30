import {
  fetchJobMatch,
  fetchRecommendedJobs,
  analyzeCustomJobMatch
} from './jobMatchService';
import { fetchPublishedJobs } from './jobService';

jest.mock('./apiRequest', () => jest.fn());
const apiRequest = require('./apiRequest');

describe('jobMatchService and jobService query building', () => {
  beforeEach(() => {
    apiRequest.mockReset();
    apiRequest.mockResolvedValue({ success: true, jobs: [] });
  });

  test('fetchRecommendedJobs encodes active search filters, limit, and mode', async () => {
    await fetchRecommendedJobs('tok-1', {
      keyword: '  React  ',
      location: 'Montreal, QC',
      category: 'Engineering',
      type: 'Full-time',
      workMode: 'Remote',
      limit: 3,
      mode: 'local'
    });

    expect(apiRequest).toHaveBeenCalledWith(
      '/jobs/recommendations?keyword=React&location=Montreal%2C+QC&category=Engineering&type=Full-time&workMode=Remote&limit=3&mode=local',
      'tok-1',
      { method: 'GET' }
    );
  });

  test('fetchRecommendedJobs omits empty filters cleanly', async () => {
    await fetchRecommendedJobs('tok-2', { keyword: '   ', location: '' });
    expect(apiRequest).toHaveBeenCalledWith('/jobs/recommendations', 'tok-2', {
      method: 'GET'
    });
  });

  test('fetchJobMatch, analyzeCustomJobMatch, and fetchPublishedJobs call expected endpoints', async () => {
    await fetchJobMatch('job-9', 'tok-3');
    expect(apiRequest).toHaveBeenLastCalledWith('/jobs/job-9/match', 'tok-3', {
      method: 'GET'
    });

    await analyzeCustomJobMatch('job-9', { skills: ['Node.js'] }, 'tok-3');
    expect(apiRequest).toHaveBeenLastCalledWith('/jobs/job-9/match', 'tok-3', {
      method: 'POST',
      body: { skills: ['Node.js'] }
    });

    await fetchPublishedJobs('tok-3', {
      keyword: 'Backend',
      workMode: 'Hybrid'
    });
    expect(apiRequest).toHaveBeenLastCalledWith(
      '/jobs?keyword=Backend&workMode=Hybrid',
      'tok-3'
    );
  });
});
