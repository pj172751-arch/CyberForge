import React, { useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  CheckCircle,
  Code,
  SealCheck,
  WarningCircle,
} from '@phosphor-icons/react';
import { AlertBanner, Button, EmptyState } from '../../components/ui/primitives';
import { ButtonToProgress } from '../../components/ui/microSpells';
import { VerdictStamp } from '../../components/ui/spells';
import { getRolePalette } from './learningUtils';
import { InlineCodeText } from './lessonPrimitives';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function normalizeSubmitOutcome(response) {
  if (!response || typeof response !== 'object') {
    return { ok: false, data: null, error: 'No response received from grading service.' };
  }
  if ('ok' in response) {
    if (!response.ok) {
      const rateLimitMsg =
        response.status === 429 || response.retryAfter
          ? `Rate limit reached. Please wait ${response.retryAfter || 30}s before retrying.`
          : null;
      return {
        ok: false,
        data: null,
        error: rateLimitMsg || response.error || 'Unable to grade mini-exam.',
      };
    }
    return { ok: true, data: response.data ?? null, error: '' };
  }
  if ('passed' in response && 'score' in response) {
    return { ok: true, data: response, error: '' };
  }
  return { ok: false, data: null, error: response.error || 'Unexpected exam grading response.' };
}

export default function CourseMiniExam({
  courseId,
  miniExam,
  onSubmitExam,
  onGoNextCourse,
  nextCourseTitle = '',
  role = 'attacker',
}) {
  const palette = getRolePalette(role);
  const questions = useMemo(
    () => (Array.isArray(miniExam?.questions) ? miniExam.questions : []),
    [miniExam]
  );
  const passThreshold = Number(miniExam?.pass_threshold) || Math.max(1, Math.ceil(questions.length * 0.66));

  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [examResult, setExamResult] = useState(null);

  const diagnosticByQuestion = useMemo(() => {
    const map = new Map();
    for (const item of Array.isArray(examResult?.per_question) ? examResult.per_question : []) {
      if (item?.id) map.set(item.id, item);
    }
    return map;
  }, [examResult]);

  if (!miniExam || questions.length === 0) {
    return (
      <EmptyState
        icon={SealCheck}
        title="Assessment Not Yet Available"
        description="This course syllabus is currently in preview. Live mini-exams unlock once the target range is active."
      />
    );
  }

  const answeredCount = questions.filter((q) => Boolean(answers[q.id])).length;
  const allAnswered = answeredCount === questions.length;
  const isPassed = Boolean(examResult?.passed || (!examResult && miniExam?.passed));

  function handleSelectOption(questionId, optionId) {
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
    if (submitError) setSubmitError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!allAnswered || submitting || typeof onSubmitExam !== 'function') return;

    setSubmitting(true);
    setSubmitError('');
    try {
      const raw = await onSubmitExam(courseId, answers);
      const outcome = normalizeSubmitOutcome(raw);
      if (!outcome.ok) {
        setSubmitError(outcome.error);
      } else {
        setExamResult(outcome.data);
      }
    } catch (err) {
      setSubmitError(err?.message || 'Failed to submit exam answers.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setAnswers({});
    setExamResult(null);
    setSubmitError('');
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-[#FAF8F3] border border-[#D8D2C5] rounded-lg p-6 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#D8D2C5]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#4B5260]">
            <SealCheck className={['w-4 h-4', palette.accentText].join(' ')} weight="bold" />
            <span>Topic Mini-Exam</span>
          </div>
          <h2 className="text-xl font-bold text-[#111317] text-balance">
            Knowledge &amp; Boundary Check
          </h2>
          <p className="text-[14px] text-[#4B5260] text-pretty">
            Score at least{' '}
            <strong className="font-mono text-[#111317] tabular-nums">
              {passThreshold} / {questions.length}
            </strong>{' '}
            correct to earn your course completion seal. Graded server-side.
          </p>
        </div>

        {isPassed && (
          <VerdictStamp
            status="patched"
            label="COURSE PASSED"
            sublabel={
              examResult
                ? `${examResult.score}/${examResult.total} VERIFIED`
                : Number.isFinite(Number(miniExam?.score))
                  ? `${miniExam.score}/${questions.length} VERIFIED`
                  : 'SEAL VERIFIED'
            }
          />
        )}
      </div>

      <div className="space-y-6">
        {questions.map((q, qIdx) => {
          const selectedOptionId = answers[q.id] || '';
          const diagnostic = diagnosticByQuestion.get(q.id);
          const options = Array.isArray(q.options) ? q.options : [];

          return (
            <fieldset
              key={q.id}
              className="space-y-3 pb-6 border-b border-[#D8D2C5]/70 last:border-b-0 last:pb-0"
            >
              <legend className="text-[15px] font-semibold text-[#111317] leading-relaxed">
                <span className="font-mono text-xs font-bold text-[#4B5260] mr-2 tabular-nums">
                  Q{qIdx + 1}.
                </span>
                <InlineCodeText text={q.prompt} />
              </legend>

              {q.code_snippet && (
                <div className="cf-darkroom rounded-md bg-[#0E1014] text-[#ECEFF4] border border-[#111317] overflow-hidden">
                  <div className="px-3.5 py-2 border-b border-white/[0.1] bg-[#14171D] flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#C8CFD8]">
                      <Code className="w-3.5 h-3.5 text-[#9CA3AF]" weight="bold" />
                      <span>Snippet</span>
                    </span>
                    {q.language && (
                      <span className="text-xs font-mono uppercase text-[#9CA3AF]">
                        {q.language}
                      </span>
                    )}
                  </div>
                  <pre className="p-3.5 overflow-x-auto font-mono text-[13px] leading-relaxed text-[#E5E9F0]">
                    <code>{q.code_snippet}</code>
                  </pre>
                </div>
              )}

              <div className="space-y-2">
                {options.map((opt, optIdx) => {
                  const isSelected = selectedOptionId === opt.id;
                  const letter = OPTION_LETTERS[optIdx] || String(optIdx + 1);
                  const inputId = `exam-${courseId}-${q.id}-${opt.id}`;

                  return (
                    <label
                      key={opt.id}
                      htmlFor={inputId}
                      className={[
                        'flex items-start gap-3 min-h-[44px] px-3.5 py-2.5 rounded-md border cursor-pointer transition-colors',
                        'focus-within:ring-2',
                        palette.isDefender
                          ? 'focus-within:ring-[#1E40AF]'
                          : 'focus-within:ring-[#D92D20]',
                        isSelected
                          ? 'bg-[#EAE4D7]/80 border-[#111317] text-[#111317]'
                          : 'bg-[#F3EFE6]/60 border-[#D8D2C5] text-[#1C1F26] hover:bg-[#EAE4D7]/50',
                      ].join(' ')}
                    >
                      <input
                        id={inputId}
                        type="radio"
                        name={`exam-${courseId}-${q.id}`}
                        value={opt.id}
                        checked={isSelected}
                        onChange={() => handleSelectOption(q.id, opt.id)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={[
                          'w-6 h-6 rounded border font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors',
                          isSelected
                            ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                            : 'bg-[#FAF8F3] border-[#111317]/25 text-[#4B5260]',
                        ].join(' ')}
                      >
                        {letter}
                      </span>
                      <span className="text-[14px] leading-relaxed flex-1 text-pretty">
                        <InlineCodeText text={opt.label} />
                      </span>
                    </label>
                  );
                })}
              </div>

              {diagnostic && (
                <div
                  role="status"
                  className={[
                    'rounded-md border px-3.5 py-2.5 flex items-start gap-2.5 text-[14px] leading-relaxed',
                    diagnostic.correct
                      ? 'bg-[#047857]/[0.08] border-[#047857]/35 text-[#1C1F26]'
                      : 'bg-[#B45309]/[0.08] border-[#B45309]/35 text-[#1C1F26]',
                  ].join(' ')}
                >
                  {diagnostic.correct ? (
                    <CheckCircle className="w-4 h-4 text-[#047857] shrink-0 mt-1" weight="bold" />
                  ) : (
                    <WarningCircle className="w-4 h-4 text-[#B45309] shrink-0 mt-1" weight="bold" />
                  )}
                  <div className="space-y-0.5">
                    <div className="text-xs font-mono font-bold uppercase text-[#111317]">
                      {diagnostic.correct ? 'Correct' : 'Needs Review'}
                    </div>
                    <p className="text-[14px] text-[#1C1F26] text-pretty">
                      <InlineCodeText text={diagnostic.diagnostic} />
                    </p>
                  </div>
                </div>
              )}
            </fieldset>
          );
        })}
      </div>

      {submitError && <AlertBanner variant="error" message={submitError} />}

      {examResult && !examResult.passed && (
        <AlertBanner
          variant="warning"
          title={`Scored ${examResult.score} of ${examResult.total}`}
          message={`At least ${examResult.pass_threshold} correct answers are required. Review the diagnostics above and adjust your selections.`}
        />
      )}

      <div className="pt-4 border-t border-[#D8D2C5] flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-mono tabular-nums text-[#4B5260]">
          {answeredCount} / {questions.length} answered
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {examResult && (
            <Button type="button" variant="secondary" size="md" onClick={handleReset}>
              <ArrowCounterClockwise className="w-4 h-4" weight="bold" />
              <span>Reset Answers</span>
            </Button>
          )}

          {!isPassed || !onGoNextCourse ? (
            <ButtonToProgress
              type="submit"
              variant={palette.buttonVariant}
              loading={submitting}
              success={Boolean(examResult?.passed)}
              disabled={!allAnswered || typeof onSubmitExam !== 'function'}
              idleLabel="Submit Mini-Exam"
              loadingLabel="Grading..."
              successLabel="Exam Passed"
              icon={ArrowRight}
            />
          ) : null}

          {isPassed && typeof onGoNextCourse === 'function' && (
            <Button
              type="button"
              variant={palette.buttonVariant}
              size="md"
              onClick={onGoNextCourse}
            >
              <span>
                {nextCourseTitle ? `Next Course: ${nextCourseTitle}` : 'Next Course'}
              </span>
              <ArrowRight className="w-4 h-4" weight="bold" />
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
