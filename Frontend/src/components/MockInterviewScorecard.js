import React, { useState } from 'react';
import { exportJsonFile } from '../services/resumeService';
import './MockInterview.css';

const CRITERIA = [
  {
    key: 'clarity',
    label: 'Clarity',
    weight: '33.3%',
    hint: 'How organized, concise, and easy to follow your answers were (3–5 clear sentences).'
  },
  {
    key: 'relevance',
    label: 'Relevance',
    weight: '33.3%',
    hint: 'How directly you addressed the question prompt, focus area, and target role requirements.'
  },
  {
    key: 'technicalDepth',
    label: 'Technical Depth / STAR',
    weight: '33.3%',
    hint: 'Specific tools, trade-offs, and metrics for technical prompts; full Situation-Task-Action-Result coverage for behavioral.'
  }
];

export const GRADING_BANDS = [
  {
    grade: 'A',
    bandClass: 'cc-mi-band-a',
    range: '85 – 100',
    rating: 'Excellent',
    criteria: 'Clear structure, directly addresses role requirements, names concrete tools/trade-offs or all 4 STAR steps with measurable impact.'
  },
  {
    grade: 'B',
    bandClass: 'cc-mi-band-b',
    range: '70 – 84',
    rating: 'Strong',
    criteria: 'Well-organized and relevant answer with solid domain understanding; minor room for deeper metrics or trade-off comparisons.'
  },
  {
    grade: 'C',
    bandClass: 'cc-mi-band-c',
    range: '50 – 69',
    rating: 'Developing',
    criteria: 'Partially answers the prompt but lacks depth, trade-offs, or complete STAR steps. Scores below 60 unlock a tailored AI Better Answer.'
  },
  {
    grade: 'D / F',
    bandClass: 'cc-mi-band-df',
    range: '0 – 49',
    rating: 'Needs Work',
    criteria: 'Very brief (<30 words), off-topic, or unanswered (0/100). Requires structured expansion and concrete examples.'
  }
];

export function getLetterGrade(score) {
  const n = Number(score) || 0;
  if (n >= 85) return 'A';
  if (n >= 70) return 'B';
  if (n >= 50) return 'C';
  if (n >= 35) return 'D';
  return 'F';
}

// Same thresholds as CompatibilityProgressBadge so the app looks consistent
function getScoreLevel(score) {
  if (score >= 75) return 'is-high';
  if (score >= 45) return 'is-mid';
  return 'is-low';
}

function getGradePillClass(score) {
  if (score >= 75) return 'cc-mi-grade-high';
  if (score >= 45) return 'cc-mi-grade-mid';
  return 'cc-mi-grade-low';
}

/**
 * GradingSchematicPanel
 * Displays the structured grading schematic (criteria weights + score tiers/letter grades)
 * for the mock interview questionnaire.
 */
export function GradingSchematicPanel() {
  return (
    <div className="cc-mi-rubric">
      <div className="cc-mi-rubric-header">
        <h4>Mock Interview Grading Schematic</h4>
        <span className="cc-mi-rubric-badge">100-Point Rubric</span>
      </div>
      <p className="cc-mi-rubric-subtitle">
        Each question is scored from 0–100 across 3 equal criteria. Questions scoring below 60/100 automatically receive a tailored model answer.
      </p>

      <div className="cc-mi-rubric-subhead">Evaluation Criteria</div>
      <div className="cc-mi-criteria-grid">
        {CRITERIA.map((c) => (
          <div key={c.key} className="cc-mi-criteria-card">
            <div className="cc-mi-criteria-top">
              <span className="cc-mi-criteria-name">{c.label}</span>
              <span className="cc-mi-criteria-weight">{c.weight}</span>
            </div>
            <p className="cc-mi-criteria-hint">{c.hint}</p>
          </div>
        ))}
      </div>

      <div className="cc-mi-rubric-subhead">Score Tiers & Letter Grades</div>
      <div className="cc-mi-bands-grid">
        {GRADING_BANDS.map((b) => (
          <div key={b.grade} className={`cc-mi-band-card ${b.bandClass}`}>
            <div className="cc-mi-band-top">
              <span className="cc-mi-band-title">
                Grade {b.grade} · {b.rating}
              </span>
              <span className="cc-mi-band-range">{b.range} pts</span>
            </div>
            <p className="cc-mi-band-desc">{b.criteria}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ScoreBar({ label, score, hint, rating }) {
  const level = getScoreLevel(score);
  return (
    <div className="cc-mi-scorebar-row">
      <div className="cc-mi-scorebar-top">
        <span title={hint}>{label}</span>
        <span className={`cc-mi-scorebar-val ${level}`}>
          {score}/100{rating ? ` · ${rating}` : ''}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={score}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${label} ${score} out of 100`}
        className="cc-mi-scorebar-track"
      >
        <div className={`cc-mi-scorebar-fill ${level}`} style={{ width: `${score}%` }} />
      </div>
      {hint && <div className="cc-mi-scorebar-hint">{hint}</div>}
    </div>
  );
}

function BulletBox({ title, items, variantClass }) {
  if (!items || items.length === 0) return null;
  return (
    <div className={`cc-mi-insight-box ${variantClass}`}>
      <div className="cc-mi-insight-title">{title}</div>
      <ul className="cc-mi-insight-list">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** Plain-text version of the critique, used for the download */
export function buildCritiqueText(interview, evaluation) {
  const lines = [];
  lines.push(`Mock Interview Critique: ${interview?.jobTitle || 'Target Role'}${interview?.companyName ? ` at ${interview.companyName}` : ''}`);
  lines.push(`Overall score: ${evaluation.overallScore}/100 (${evaluation.rating})`);
  CRITERIA.forEach((c) => lines.push(`  ${c.label}: ${evaluation.criteria[c.key].score}/100`));
  if (evaluation.summary) lines.push('', evaluation.summary);
  const section = (title, items) => { if (items?.length) { lines.push('', title); items.forEach((i) => lines.push(`  - ${i}`)); } };
  section('Strengths', evaluation.strengths);
  section('Communication gaps', evaluation.communicationGaps);
  section('How to improve', evaluation.improvementTips);
  lines.push('', 'Question breakdown');
  (evaluation.questionFeedback || []).forEach((q) => {
    lines.push('', `Q${q.questionNumber}. ${q.question}`);
    lines.push(`  Score ${q.overall}/100 (Clarity ${q.scores.clarity}, Relevance ${q.scores.relevance}, Technical Depth ${q.scores.technicalDepth})`);
    (q.critique || []).forEach((c) => lines.push(`  - ${c}`));
    if (q.betterAnswer) lines.push(`  Better answer: ${q.betterAnswer}`);
  });
  return lines.join('\n');
}

function downloadText(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * MockInterviewScorecard (Task 12.3)
 * Overall score, criteria ratings with progress bars, strengths / gaps / tips,
 * per-question critique with "Better Answer" suggestions, download and save actions.
 */
export default function MockInterviewScorecard({
  interview,
  evaluation,
  saved = false,
  saving = false,
  evaluating = false,
  onToggleSave,
  onReEvaluate
}) {
  const [openQ, setOpenQ] = useState(null);
  const [showSchematic, setShowSchematic] = useState(false);
  if (!evaluation) return null;

  const overallLevel = getScoreLevel(evaluation.overallScore);
  const overallLetter = getLetterGrade(evaluation.overallScore);
  const slug = (interview?.jobTitle || 'session').replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  const answers = {};
  (interview?.transcript || []).forEach((e) => { answers[e.questionNumber] = e.response; });

  return (
    <div className="cc-mi-scorecard">
      {/* Overall score + criteria */}
      <div className="cc-mi-score-overview">
        <div className={`cc-mi-overall-card ${overallLevel}`}>
          <div className="cc-mi-overall-label">Overall Score</div>
          <div className="cc-mi-overall-value">{evaluation.overallScore}</div>
          <div className="cc-mi-overall-rating">
            Grade {overallLetter} · {evaluation.rating}
          </div>
          <div
            role="progressbar"
            aria-valuenow={evaluation.overallScore}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Overall score ${evaluation.overallScore} out of 100`}
            className="cc-mi-overall-bar-track"
          >
            <div
              className={`cc-mi-overall-bar-fill ${overallLevel}`}
              style={{ width: `${evaluation.overallScore}%` }}
            />
          </div>
        </div>

        <div className="cc-mi-criteria-bars">
          {CRITERIA.map((c) => (
            <ScoreBar
              key={c.key}
              label={`${c.label} (${c.weight})`}
              hint={c.hint}
              score={evaluation.criteria[c.key].score}
              rating={evaluation.criteria[c.key].rating}
            />
          ))}
        </div>
      </div>

      {/* Collapsible Grading Schematic inside Scorecard */}
      <div className="cc-mi-schematic-toggle-wrap">
        <button
          type="button"
          className="cc-mi-schematic-toggle"
          onClick={() => setShowSchematic((prev) => !prev)}
          aria-expanded={showSchematic}
        >
          <span>{showSchematic ? 'Hide Grading Schematic' : 'View Grading Schematic & Score Rubric'}</span>
          <span aria-hidden="true">{showSchematic ? '▲' : '▼'}</span>
        </button>
        {showSchematic && <GradingSchematicPanel />}
      </div>

      {evaluation.summary && <p className="cc-mi-eval-summary">{evaluation.summary}</p>}

      <div className="cc-mi-insights-grid">
        <BulletBox title="Strengths" items={evaluation.strengths} variantClass="cc-mi-insight-strengths" />
        <BulletBox title="Communication Gaps" items={evaluation.communicationGaps} variantClass="cc-mi-insight-gaps" />
        <BulletBox title="How to Improve" items={evaluation.improvementTips} variantClass="cc-mi-insight-tips" />
      </div>

      {/* Per-question breakdown */}
      <div>
        <h4 className="cc-mi-breakdown-title">Question Breakdown</h4>
        <div className="cc-mi-breakdown-list">
          {(evaluation.questionFeedback || []).map((q) => {
            const qGrade = getLetterGrade(q.overall);
            const isOpen = openQ === q.questionNumber;
            return (
              <div key={q.questionNumber} className="cc-mi-breakdown-item">
                <button
                  type="button"
                  onClick={() => setOpenQ(isOpen ? null : q.questionNumber)}
                  aria-expanded={isOpen}
                  className="cc-mi-breakdown-trigger"
                >
                  <span className="cc-mi-breakdown-qinfo">
                    Q{q.questionNumber}{q.focusArea ? ` · ${q.focusArea}` : ''}
                    <span className="cc-mi-breakdown-qtext">{q.question}</span>
                  </span>
                  <span className={`cc-mi-grade-pill ${getGradePillClass(q.overall)}`}>
                    Grade {qGrade} · {q.overall}/100 {isOpen ? '▲' : '▼'}
                  </span>
                </button>

                {isOpen && (
                  <div className="cc-mi-breakdown-body">
                    {CRITERIA.map((c) => (
                      <ScoreBar key={c.key} label={c.label} score={q.scores[c.key]} />
                    ))}
                    <ul className="cc-mi-breakdown-critique">
                      {q.critique.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                    <div className="cc-mi-breakdown-answer">
                      <strong>Your answer:</strong> {answers[q.questionNumber]?.trim() || 'No answer provided.'}
                    </div>
                    {q.betterAnswer && (
                      <div className="cc-mi-better-answer">
                        <strong>💡 Better Answer:</strong> {q.betterAnswer}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Actions */}
      <div className="cc-mi-scorecard-actions">
        {onToggleSave && (
          <button
            type="button"
            onClick={onToggleSave}
            disabled={saving}
            className={`cc-mi-btn cc-mi-btn-sm ${saved ? 'cc-mi-btn-soft-green' : 'cc-mi-btn-primary'}`}
          >
            {saving ? 'Saving...' : saved ? '✓ Saved to Dashboard (click to remove)' : '💾 Save to Dashboard'}
          </button>
        )}
        <button
          type="button"
          className="cc-mi-btn cc-mi-btn-sm cc-mi-btn-secondary"
          onClick={() => downloadText(buildCritiqueText(interview, evaluation), `mock_interview_critique_${slug}.txt`)}
        >
          ⬇ Download (.txt)
        </button>
        <button
          type="button"
          className="cc-mi-btn cc-mi-btn-sm cc-mi-btn-secondary"
          onClick={() => exportJsonFile({ interview: { id: interview?.id, jobTitle: interview?.jobTitle, companyName: interview?.companyName }, evaluation }, `mock_interview_critique_${slug}.json`)}
        >
          ⬇ Download (.json)
        </button>
        {onReEvaluate && (
          <button
            type="button"
            className="cc-mi-btn cc-mi-btn-sm cc-mi-btn-secondary"
            onClick={onReEvaluate}
            disabled={evaluating}
          >
            {evaluating ? 'Re-evaluating...' : '↻ Re-evaluate'}
          </button>
        )}
      </div>
    </div>
  );
}
