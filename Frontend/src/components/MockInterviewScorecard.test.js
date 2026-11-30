import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MockInterviewScorecard, {
  getLetterGrade,
  buildCritiqueText
} from './MockInterviewScorecard';

global.IS_REACT_ACT_ENVIRONMENT = true;

const SAMPLE_INTERVIEW = {
  id: 'int-1',
  jobTitle: 'Backend Engineer',
  companyName: 'CloudScale',
  transcript: [
    {
      questionNumber: 1,
      response:
        'I designed REST APIs with Redis caching and reduced latency by 40%.'
    },
    {
      questionNumber: 2,
      response: 'I fixed a bug once.'
    }
  ]
};

const SAMPLE_EVALUATION = {
  overallScore: 76,
  rating: 'Strong',
  criteria: {
    clarity: { score: 80, rating: 'Strong' },
    relevance: { score: 78, rating: 'Strong' },
    technicalDepth: { score: 70, rating: 'Strong' }
  },
  summary:
    'Solid technical fundamentals with room to expand behavioral examples.',
  strengths: ['Clear metrics in Q1'],
  communicationGaps: ['Brief response on Q2'],
  improvementTips: ['Use the full STAR format for behavioral prompts'],
  questionFeedback: [
    {
      questionNumber: 1,
      focusArea: 'API Scaling',
      question: 'How would you optimize a slow REST endpoint?',
      scores: { clarity: 90, relevance: 88, technicalDepth: 86 },
      overall: 88,
      critique: ['Great use of caching and quantified impact.'],
      betterAnswer: null
    },
    {
      questionNumber: 2,
      focusArea: 'STAR Behavioral',
      question: 'Describe a challenging production incident.',
      scores: { clarity: 45, relevance: 40, technicalDepth: 35 },
      overall: 40,
      critique: ['Too short and missing Situation/Task/Action/Result details.'],
      betterAnswer:
        'Describe the outage context, root-cause steps taken, and measurable recovery impact.'
    }
  ]
};

describe('MockInterviewScorecard', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('getLetterGrade maps scores across all rubric bands and buildCritiqueText includes breakdown', () => {
    expect(getLetterGrade(92)).toBe('A');
    expect(getLetterGrade(75)).toBe('B');
    expect(getLetterGrade(55)).toBe('C');
    expect(getLetterGrade(40)).toBe('D');
    expect(getLetterGrade(20)).toBe('F');

    const text = buildCritiqueText(SAMPLE_INTERVIEW, SAMPLE_EVALUATION);
    expect(text).toContain('Backend Engineer at CloudScale');
    expect(text).toContain('Overall score: 76/100 (Strong)');
    expect(text).toContain('Better answer: Describe the outage context');
  });

  test('renders scorecard, toggles rubric, expands per-question Better Answer, and invokes actions', async () => {
    const onToggleSave = jest.fn();
    const onReEvaluate = jest.fn();

    act(() => {
      root.render(
        <MockInterviewScorecard
          interview={SAMPLE_INTERVIEW}
          evaluation={SAMPLE_EVALUATION}
          onToggleSave={onToggleSave}
          onReEvaluate={onReEvaluate}
        />
      );
    });

    expect(container.textContent).toContain('76');
    expect(container.textContent).toContain('Grade B · Strong');

    // Toggle Grading Schematic
    const rubricBtn = container.querySelector('.cc-mi-schematic-toggle');
    await act(async () => {
      rubricBtn.click();
    });
    expect(container.textContent).toContain('Mock Interview Grading Schematic');
    expect(container.textContent).toContain('100-Point Rubric');

    // Expand Q2 (<60 score) to view Better Answer
    const qTriggers = container.querySelectorAll('.cc-mi-breakdown-trigger');
    await act(async () => {
      qTriggers[1].click();
    });
    expect(container.textContent).toContain('Better Answer:');
    expect(container.textContent).toContain('I fixed a bug once.');

    // Trigger Save & Re-evaluate callbacks
    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Save to Dashboard')
    );
    const reEvalBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent.includes('Re-evaluate')
    );

    await act(async () => {
      saveBtn.click();
      reEvalBtn.click();
    });

    expect(onToggleSave).toHaveBeenCalledTimes(1);
    expect(onReEvaluate).toHaveBeenCalledTimes(1);
  });
});
