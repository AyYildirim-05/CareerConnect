import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  startMockInterview,
  saveMockInterviewTranscript,
  addMockInterviewQuestion,
  evaluateMockInterview,
  setEvaluationSaved
} from '../services/mockInterviewService';
import MockInterviewScorecard, {
  GradingSchematicPanel,
  getLetterGrade
} from './MockInterviewScorecard';
import './MockInterview.css';

function getGradeClass(score) {
  if (score >= 75) return 'cc-mi-grade-high';
  if (score >= 45) return 'cc-mi-grade-mid';
  return 'cc-mi-grade-low';
}

/**
 * MockInterviewModal
 * Interactive pop-up modal page providing a step-by-step mock interview questionnaire
 * with tailored questions (technical/role-specific + behavioral STAR method),
 * ability to add new AI-generated or custom questions, and a 100-point grading schematic.
 */
export default function MockInterviewModal({ isOpen, onClose, job, token }) {
  const [interview, setInterview] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [responses, setResponses] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showSummary, setShowSummary] = useState(false);
  const [showHint, setShowHint] = useState(true);
  const [showGradingSchematic, setShowGradingSchematic] = useState(false);

  // Add New Question state
  const [showAddQuestionPanel, setShowAddQuestionPanel] = useState(false);
  const [addingQuestion, setAddingQuestion] = useState(false);
  const [newQuestionCategory, setNewQuestionCategory] = useState('technical');
  const [newQuestionFocusArea, setNewQuestionFocusArea] = useState('');
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newQuestionHint, setNewQuestionHint] = useState('');

  // Evaluation state
  const [evaluation, setEvaluation] = useState(null);
  const [evaluating, setEvaluating] = useState(false);
  const [savingCritique, setSavingCritique] = useState(false);
  const [savedToDashboard, setSavedToDashboard] = useState(false);

  // Evaluate the completed mock interview session and generate a critique
  const handleEvaluate = async (force = false) => {
    if (!interview?.id) return;
    setEvaluating(true);
    setError('');
    try {
      const res = await evaluateMockInterview(interview.id, token, { force });
      setEvaluation(res.evaluation);
      setInterview(res.interview);
    } catch (err) {
      setError(
        err.error || err.message || 'Failed to evaluate your interview.'
      );
    } finally {
      setEvaluating(false);
    }
  };

  const handleToggleSaveCritique = async () => {
    setSavingCritique(true);
    try {
      const res = await setEvaluationSaved(
        interview.id,
        !savedToDashboard,
        token
      );
      setSavedToDashboard(res.saved);
    } catch (err) {
      setError(err.error || err.message || 'Failed to update saved critique.');
    } finally {
      setSavingCritique(false);
    }
  };

  const jobId = job?.id;

  // Load or generate the 5-question mock interview session when modal opens
  const loadInterviewSession = useCallback(
    async (forceNew = false) => {
      if (!jobId || !token) return;
      setLoading(true);
      setError('');
      setShowSummary(false);
      setShowAddQuestionPanel(false);

      try {
        const res = await startMockInterview(jobId, token, { forceNew });
        if (res && res.interview) {
          setInterview(res.interview);
          // Reset evaluation state for new or resumed session
          setEvaluation(res.interview.evaluation || null);
          setSavedToDashboard(Boolean(res.interview.savedToDashboard));
          // Initialize responses from the transcript if available
          const initialResponses = {};
          let firstUnansweredIdx = 0;
          let foundUnanswered = false;

          (res.interview.transcript || []).forEach((entry, idx) => {
            const qNum = Number(entry.questionNumber || idx + 1);
            initialResponses[qNum] = entry.response || '';
            if (
              !foundUnanswered &&
              (!entry.response || !entry.response.trim())
            ) {
              firstUnansweredIdx = idx;
              foundUnanswered = true;
            }
          });

          setResponses(initialResponses);
          setCurrentIndex(foundUnanswered ? firstUnansweredIdx : 0);
        }
      } catch (err) {
        setError(
          err.error ||
            err.message ||
            'Failed to generate mock interview questions.'
        );
      } finally {
        setLoading(false);
      }
    },
    [jobId, token]
  );

  useEffect(() => {
    if (isOpen) {
      loadInterviewSession(false);
    }
  }, [isOpen, loadInterviewSession]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const questions = interview?.questions || [];
  const currentQuestion = questions[currentIndex] || null;
  const currentQNum = currentQuestion
    ? Number(currentQuestion.questionNumber || currentIndex + 1)
    : currentIndex + 1;
  const currentAnswer = responses[currentQNum] || '';
  const isTechnical = currentQuestion
    ? currentQuestion.category === 'technical'
    : currentQNum <= 3;

  const technicalCount = questions.filter(
    (q) => q.category === 'technical'
  ).length;
  const behavioralCount = questions.filter(
    (q) => q.category === 'behavioral'
  ).length;

  const handleTextChange = (e) => {
    const val = e.target.value;
    setResponses((prev) => ({
      ...prev,
      [currentQNum]: val
    }));
  };

  // Persist current question response to backend
  const persistCurrentAnswer = async (nextStatus = undefined) => {
    if (!interview || !interview.id) return;
    setSaving(true);
    setError('');

    try {
      const updatedTranscript = questions.map((q, idx) => {
        const qNum = Number(q.questionNumber || idx + 1);
        const answerText = responses[qNum] || '';
        return {
          questionId: q.id || `q_${qNum}`,
          questionNumber: qNum,
          category: q.category,
          framework: q.framework,
          focusArea: q.focusArea,
          question: q.question,
          response: answerText,
          responseMode: 'text'
        };
      });

      const res = await saveMockInterviewTranscript(
        interview.id,
        {
          transcript: updatedTranscript,
          status: nextStatus
        },
        token
      );
      if (res && res.interview) {
        setInterview(res.interview);
      }
    } catch (err) {
      setError(err.error || err.message || 'Failed to save your response.');
    } finally {
      setSaving(false);
    }
  };

  const handleStepNavigation = async (targetIdx) => {
    if (targetIdx < 0 || targetIdx >= questions.length) return;
    await persistCurrentAnswer();
    setCurrentIndex(targetIdx);
  };

  const handleCompleteInterview = async () => {
    await persistCurrentAnswer('completed');
    setShowSummary(true);
    const hasAnyResponse = Object.values(responses).some(
      (r) => String(r || '').trim().length > 0
    );
    if (hasAnyResponse) {
      await handleEvaluate(true);
    }
  };

  // Generate or add a new question to the current questionnaire
  const handleAddQuestion = async ({
    generate = false,
    categoryOverride = null
  } = {}) => {
    if (!interview?.id) return;
    const category = categoryOverride || newQuestionCategory || 'technical';

    if (!generate && !newQuestionText.trim()) {
      setError(
        'Please enter a question prompt or click "Generate New Question".'
      );
      return;
    }

    setAddingQuestion(true);
    setError('');
    try {
      await persistCurrentAnswer();
      const payload = generate
        ? { generate: true, category }
        : {
            generate: false,
            category,
            focusArea: newQuestionFocusArea.trim(),
            question: newQuestionText.trim(),
            hint: newQuestionHint.trim()
          };

      const res = await addMockInterviewQuestion(interview.id, payload, token);
      if (res && res.interview) {
        setInterview(res.interview);
        const newIdx = (res.interview.questions || []).length - 1;
        setNewQuestionText('');
        setNewQuestionFocusArea('');
        setNewQuestionHint('');
        setShowAddQuestionPanel(false);
        setShowSummary(false);
        if (newIdx >= 0) {
          setCurrentIndex(newIdx);
        }
      }
    } catch (err) {
      setError(err.error || err.message || 'Failed to add new question.');
    } finally {
      setAddingQuestion(false);
    }
  };

  const answeredCount = questions.filter((q, idx) => {
    const qNum = Number(q.questionNumber || idx + 1);
    return Boolean((responses[qNum] || '').trim());
  }).length;

  const questionScoreMap = {};
  (evaluation?.questionFeedback || []).forEach((qf) => {
    questionScoreMap[qf.questionNumber] = qf;
  });

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mock-interview-modal-title"
      className="cc-mi-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="cc-mi-modal">
        {/* Modal Header */}
        <div className="cc-mi-header">
          <div className="cc-mi-header-info">
            <div className="cc-mi-header-meta">
              <span className="cc-mi-ai-pill">AI Mock Interview</span>
              <span className="cc-mi-count-meta">
                {technicalCount} Technical · {behavioralCount} Behavioral (STAR)
              </span>
            </div>
            <h2 id="mock-interview-modal-title" className="cc-mi-title">
              {job?.title || 'Role Mock Interview'}
              {job?.companyName ? ` — ${job.companyName}` : ''}
            </h2>
          </div>

          <div className="cc-mi-header-actions">
            <button
              type="button"
              className={`cc-mi-header-btn ${showGradingSchematic ? 'is-active' : ''}`}
              onClick={() => setShowGradingSchematic((prev) => !prev)}
            >
              {showGradingSchematic
                ? 'Hide Grading Schematic'
                : 'Grading Schematic'}
            </button>

            <button
              type="button"
              className={`cc-mi-header-btn cc-mi-header-btn-accent ${showAddQuestionPanel ? 'is-active' : ''}`}
              onClick={() => setShowAddQuestionPanel((prev) => !prev)}
              disabled={loading || !interview}
            >
              + Add Question
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Mock Interview Modal"
              className="cc-mi-close-btn"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="cc-mi-body">
          {error && (
            <div className="cc-mi-error" role="alert">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          {/* Collapsible Grading Schematic Panel */}
          {showGradingSchematic && <GradingSchematicPanel />}

          {/* Collapsible Add New Question Panel */}
          {showAddQuestionPanel && interview && (
            <section className="cc-mi-add-panel" aria-label="Add New Question">
              <div className="cc-mi-add-header">
                <div className="cc-mi-add-heading">
                  <span className="cc-mi-add-icon" aria-hidden="true">
                    +
                  </span>
                  <div>
                    <h4>
                      Add New Question to Questionnaire (Q{questions.length + 1}
                      )
                    </h4>
                    <p>
                      Generate a new AI-tailored question from the job
                      description or write your own custom question below.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="cc-mi-panel-dismiss"
                  onClick={() => setShowAddQuestionPanel(false)}
                  aria-label="Close Add Question Panel"
                >
                  ✕
                </button>
              </div>

              <div className="cc-mi-add-body">
                {/* Quick AI Generation */}
                <div>
                  <div className="cc-mi-add-section-label">
                    Generate with AI
                  </div>
                  <div className="cc-mi-ai-gen-grid">
                    <button
                      type="button"
                      className="cc-mi-ai-gen-btn cc-mi-ai-gen-tech"
                      disabled={addingQuestion}
                      onClick={() =>
                        handleAddQuestion({
                          generate: true,
                          categoryOverride: 'technical'
                        })
                      }
                    >
                      <span className="cc-mi-ai-gen-badge" aria-hidden="true">
                        {addingQuestion ? (
                          <span className="cc-mi-spinner" />
                        ) : (
                          '</>'
                        )}
                      </span>
                      <span className="cc-mi-ai-gen-text">
                        <span className="cc-mi-ai-gen-title">
                          {addingQuestion
                            ? 'Generating...'
                            : 'Generate New Technical Question'}
                        </span>
                        <span className="cc-mi-ai-gen-sub">
                          Tailored to role skills, tools & architecture
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      className="cc-mi-ai-gen-btn cc-mi-ai-gen-star"
                      disabled={addingQuestion}
                      onClick={() =>
                        handleAddQuestion({
                          generate: true,
                          categoryOverride: 'behavioral'
                        })
                      }
                    >
                      <span className="cc-mi-ai-gen-badge" aria-hidden="true">
                        {addingQuestion ? (
                          <span className="cc-mi-spinner" />
                        ) : (
                          '★'
                        )}
                      </span>
                      <span className="cc-mi-ai-gen-text">
                        <span className="cc-mi-ai-gen-title">
                          {addingQuestion
                            ? 'Generating...'
                            : 'Generate New Behavioral (STAR) Question'}
                        </span>
                        <span className="cc-mi-ai-gen-sub">
                          Situation, Task, Action & Result prompt
                        </span>
                      </span>
                    </button>
                  </div>
                </div>

                <div className="cc-mi-divider">Or Write a Custom Question</div>

                {/* Custom Question Input Form */}
                <div className="cc-mi-custom-form">
                  <div className="cc-mi-form-row">
                    <div className="cc-mi-field">
                      <label
                        htmlFor="mi-new-q-category"
                        className="cc-mi-field-label"
                      >
                        Category
                      </label>
                      <select
                        id="mi-new-q-category"
                        aria-label="New Question Category"
                        className="cc-mi-select"
                        value={newQuestionCategory}
                        onChange={(e) => setNewQuestionCategory(e.target.value)}
                      >
                        <option value="technical">
                          Technical / Role-Specific
                        </option>
                        <option value="behavioral">
                          Behavioral (STAR Method)
                        </option>
                      </select>
                    </div>

                    <div className="cc-mi-field">
                      <label
                        htmlFor="mi-new-q-focus"
                        className="cc-mi-field-label"
                      >
                        Focus Area{' '}
                        <span className="cc-mi-optional-tag">Optional</span>
                      </label>
                      <input
                        id="mi-new-q-focus"
                        type="text"
                        className="cc-mi-input"
                        placeholder="e.g., System Design, Conflict Resolution"
                        value={newQuestionFocusArea}
                        onChange={(e) =>
                          setNewQuestionFocusArea(e.target.value)
                        }
                      />
                    </div>
                  </div>

                  <div className="cc-mi-field">
                    <label
                      htmlFor="mi-new-q-text"
                      className="cc-mi-field-label"
                    >
                      Question Prompt
                    </label>
                    <textarea
                      id="mi-new-q-text"
                      rows={2}
                      className="cc-mi-textarea"
                      placeholder="Enter your custom interview question prompt..."
                      value={newQuestionText}
                      onChange={(e) => setNewQuestionText(e.target.value)}
                    />
                  </div>

                  <div className="cc-mi-custom-footer">
                    <div className="cc-mi-field">
                      <label
                        htmlFor="mi-new-q-hint"
                        className="cc-mi-field-label"
                      >
                        Interviewer Coaching Hint{' '}
                        <span className="cc-mi-optional-tag">Optional</span>
                      </label>
                      <input
                        id="mi-new-q-hint"
                        type="text"
                        className="cc-mi-input"
                        placeholder="Key points or structure to keep in mind..."
                        value={newQuestionHint}
                        onChange={(e) => setNewQuestionHint(e.target.value)}
                      />
                    </div>

                    <div className="cc-mi-custom-actions">
                      <button
                        type="button"
                        className="cc-mi-btn cc-mi-btn-secondary"
                        disabled={addingQuestion}
                        onClick={() => setShowAddQuestionPanel(false)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="cc-mi-btn cc-mi-btn-primary"
                        disabled={addingQuestion}
                        onClick={() => handleAddQuestion({ generate: false })}
                      >
                        {addingQuestion && <span className="cc-mi-spinner" />}
                        {addingQuestion ? 'Adding...' : '+ Add Custom Question'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {loading ? (
            <div className="cc-mi-loading">
              <span
                className="cc-mi-spinner cc-mi-spinner-lg"
                aria-hidden="true"
              />
              <div className="cc-mi-loading-title">
                Generating Tailored Interview Questions...
              </div>
              <p className="cc-mi-loading-sub">
                Analyzing job description & requirements for
                technical/role-specific and STAR behavioral prompts.
              </p>
            </div>
          ) : showSummary ? (
            /* Completed Transcript & Grading View */
            <div>
              <div className="cc-mi-summary-banner">
                <div>
                  <h3>
                    Mock Interview Transcript Saved ({answeredCount}/
                    {questions.length} Answered)
                  </h3>
                  <p>
                    Grade your questionnaire responses against the 100-point
                    rubric, add more questions, or start a fresh set.
                  </p>
                </div>
                <div className="cc-mi-summary-actions">
                  <button
                    type="button"
                    className="cc-mi-btn cc-mi-btn-sm cc-mi-btn-success"
                    onClick={() => handleEvaluate(true)}
                    disabled={evaluating || answeredCount === 0}
                  >
                    {evaluating && <span className="cc-mi-spinner" />}
                    {evaluating
                      ? 'Grading...'
                      : evaluation
                        ? 'Re-Grade Questionnaire'
                        : 'Grade Questionnaire'}
                  </button>

                  <button
                    type="button"
                    className="cc-mi-btn cc-mi-btn-sm cc-mi-btn-soft-green"
                    onClick={() => setShowSummary(false)}
                  >
                    Edit Responses
                  </button>

                  <button
                    type="button"
                    className="cc-mi-btn cc-mi-btn-sm cc-mi-btn-soft-blue"
                    onClick={() => setShowAddQuestionPanel((prev) => !prev)}
                  >
                    + Add Question
                  </button>

                  <button
                    type="button"
                    className="cc-mi-btn cc-mi-btn-sm cc-mi-btn-primary"
                    onClick={() => loadInterviewSession(true)}
                  >
                    New 5-Question Set
                  </button>
                </div>
              </div>

              {evaluation && (
                <div className="cc-mi-eval-section">
                  <h3 className="cc-mi-eval-heading">
                    AI Evaluation Scorecard & Grading Breakdown
                  </h3>
                  <MockInterviewScorecard
                    interview={interview}
                    evaluation={evaluation}
                    saved={savedToDashboard}
                    saving={savingCritique}
                    evaluating={evaluating}
                    onToggleSave={handleToggleSaveCritique}
                    onReEvaluate={() => handleEvaluate(true)}
                  />
                </div>
              )}

              {!evaluation && !showGradingSchematic && (
                <GradingSchematicPanel />
              )}

              <div className="cc-mi-transcript-list">
                {questions.map((q, idx) => {
                  const qNum = Number(q.questionNumber || idx + 1);
                  const isTech = q.category === 'technical';
                  const ans = (responses[qNum] || '').trim();
                  const qEval = questionScoreMap[qNum];
                  const qLetter = qEval ? getLetterGrade(qEval.overall) : null;

                  return (
                    <div key={q.id || qNum} className="cc-mi-transcript-card">
                      <div className="cc-mi-transcript-top">
                        <div className="cc-mi-badges">
                          <span
                            className={`cc-mi-cat-badge ${isTech ? 'cc-mi-cat-tech' : 'cc-mi-cat-star'}`}
                          >
                            Q{qNum} ·{' '}
                            {isTech
                              ? 'Technical / Role-Specific'
                              : 'Behavioral (STAR Method)'}
                          </span>
                          {q.focusArea && (
                            <span className="cc-mi-focus-badge">
                              {q.focusArea}
                            </span>
                          )}
                        </div>
                        {qEval && (
                          <span
                            className={`cc-mi-grade-pill ${getGradeClass(qEval.overall)}`}
                          >
                            Grade {qLetter} · {qEval.overall}/100 (
                            {qEval.rating})
                          </span>
                        )}
                      </div>
                      <p className="cc-mi-transcript-q">{q.question}</p>
                      <div
                        className={`cc-mi-transcript-answer ${ans ? '' : 'is-empty'}`}
                      >
                        {ans ||
                          'No written response submitted for this question.'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : currentQuestion ? (
            /* Step-by-Step Interactive Prompt Card */
            <div>
              {/* Step-by-Step Navigation Pills */}
              <div className="cc-mi-stepper-row">
                <div className="cc-mi-pills">
                  {questions.map((q, idx) => {
                    const qNum = Number(q.questionNumber || idx + 1);
                    const isCurrent = idx === currentIndex;
                    const isAnswered = Boolean((responses[qNum] || '').trim());
                    const isTech = q.category === 'technical';

                    return (
                      <button
                        key={q.id || qNum}
                        type="button"
                        onClick={() => handleStepNavigation(idx)}
                        className={`cc-mi-pill ${isCurrent ? 'is-current' : isAnswered ? 'is-answered' : ''}`}
                      >
                        <span>Q{qNum}</span>
                        <span className="cc-mi-pill-tag">
                          ({isTech ? 'Tech' : 'STAR'})
                        </span>
                        {isAnswered && (
                          <span className="cc-mi-pill-check">✓</span>
                        )}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    className={`cc-mi-pill-add ${showAddQuestionPanel ? 'is-active' : ''}`}
                    onClick={() => setShowAddQuestionPanel((prev) => !prev)}
                    title="Add a new question to this mock interview"
                  >
                    + Question
                  </button>
                </div>

                <div className="cc-mi-step-meta">
                  Question {currentIndex + 1} of {questions.length} ·{' '}
                  {answeredCount}/{questions.length} Answered
                </div>
              </div>

              {/* Progress Bar */}
              <div className="cc-mi-progress-track">
                <div
                  className={`cc-mi-progress-fill ${isTechnical ? 'is-tech' : 'is-star'}`}
                  style={{
                    width: `${Math.round(((currentIndex + 1) / questions.length) * 100)}%`
                  }}
                />
              </div>

              {/* Interactive Prompt Card */}
              <div className="cc-mi-prompt-card">
                <div className="cc-mi-prompt-top">
                  <div className="cc-mi-badges">
                    <span
                      className={`cc-mi-cat-badge ${isTechnical ? 'cc-mi-cat-tech' : 'cc-mi-cat-star'}`}
                    >
                      {isTechnical
                        ? `Technical / Role-Specific (Q${currentQNum})`
                        : `Behavioral — STAR Method (Q${currentQNum})`}
                    </span>

                    {currentQuestion.focusArea && (
                      <span className="cc-mi-focus-badge">
                        {currentQuestion.focusArea}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="cc-mi-guide-toggle"
                    onClick={() => setShowHint((prev) => !prev)}
                  >
                    {showHint
                      ? 'Hide Coaching Guide ▲'
                      : 'Show Coaching Guide ▼'}
                  </button>
                </div>

                {/* Question Text */}
                <p className="cc-mi-question-text">
                  {currentQuestion.question}
                </p>

                {/* Coaching Hint / STAR Method Guide */}
                {showHint &&
                  (currentQuestion.hint || currentQuestion.starGuide) && (
                    <div className="cc-mi-hint-box">
                      {currentQuestion.hint && (
                        <div
                          className={`cc-mi-tip-row ${currentQuestion.starGuide ? 'has-star' : ''}`}
                        >
                          <strong>Interviewer Tip:</strong>{' '}
                          {currentQuestion.hint}
                        </div>
                      )}

                      {currentQuestion.starGuide && (
                        <div className="cc-mi-star-grid">
                          <div className="cc-mi-star-card">
                            <strong>S — Situation</strong>
                            <div>{currentQuestion.starGuide.situation}</div>
                          </div>
                          <div className="cc-mi-star-card">
                            <strong>T — Task</strong>
                            <div>{currentQuestion.starGuide.task}</div>
                          </div>
                          <div className="cc-mi-star-card">
                            <strong>A — Action</strong>
                            <div>{currentQuestion.starGuide.action}</div>
                          </div>
                          <div className="cc-mi-star-card">
                            <strong>R — Result</strong>
                            <div>{currentQuestion.starGuide.result}</div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                {/* Written Response Input */}
                <div className="cc-mi-response-header">
                  <label
                    htmlFor={`mock-interview-response-${currentQNum}`}
                    className="cc-mi-response-label"
                  >
                    Your Written Response
                  </label>
                  <span className="cc-mi-response-rubric-note">
                    Graded on Clarity (33.3%), Relevance (33.3%), and{' '}
                    {isTechnical ? 'Technical Depth' : 'STAR Method'} (33.3%)
                  </span>
                </div>

                <textarea
                  id={`mock-interview-response-${currentQNum}`}
                  rows={5}
                  className="cc-mi-response-textarea"
                  value={currentAnswer}
                  onChange={handleTextChange}
                  placeholder={
                    isTechnical
                      ? 'Type your technical explanation here...'
                      : 'Structure your written response using Situation, Task, Action, and Result (STAR)...'
                  }
                />
              </div>
            </div>
          ) : null}
        </div>

        {/* Modal Footer: Step-by-Step Navigation */}
        {!loading && !showSummary && questions.length > 0 && (
          <div className="cc-mi-footer">
            <button
              type="button"
              className="cc-mi-btn cc-mi-btn-secondary"
              onClick={() => handleStepNavigation(currentIndex - 1)}
              disabled={currentIndex === 0 || saving}
            >
              ← Previous Question
            </button>

            <div className="cc-mi-footer-right">
              <button
                type="button"
                className="cc-mi-btn cc-mi-btn-secondary"
                onClick={() => setShowSummary(true)}
              >
                View Transcript & Grading
              </button>

              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  className="cc-mi-btn cc-mi-btn-primary"
                  onClick={() => handleStepNavigation(currentIndex + 1)}
                  disabled={saving}
                >
                  {saving && <span className="cc-mi-spinner" />}
                  {saving ? 'Saving...' : 'Save & Next Question →'}
                </button>
              ) : (
                <button
                  type="button"
                  className="cc-mi-btn cc-mi-btn-success"
                  onClick={handleCompleteInterview}
                  disabled={saving || evaluating}
                >
                  {(saving || evaluating) && <span className="cc-mi-spinner" />}
                  {saving || evaluating
                    ? 'Grading...'
                    : 'Finish & Grade Questionnaire ✓'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
