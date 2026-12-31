import React, { Suspense, lazy, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  CheckCircle,
  Code,
  Flask,
  Lightbulb,
  SealCheck,
  WarningCircle,
} from '@phosphor-icons/react';
import { Button, SkeletonRows } from '../../components/ui/primitives';
import {
  readCourseUnitProgress,
  setLastCourse,
  writeCourseUnitProgress,
} from '../../shared/api/sessionSync';
import FoundationSandboxUnit from './FoundationSandboxUnit';
import LessonConceptView from './LessonConceptView';
import { ExplainSimplerButton, InlineCodeText } from './lessonPrimitives';
import {
  getCourseCode,
  getRolePalette,
  isCourseExamPassed,
} from './learningUtils';

const CourseMiniExam = lazy(() => import('./CourseMiniExam'));
const SocraticMentorDrawer = lazy(() => import('./SocraticMentorDrawer'));

/** Interleave Concepts & Drills into 6-beat Beginner Defense Academy pacing. */
function buildAcademyBeats(courseDetail) {
  if (!courseDetail) return [];
  const sections = Array.isArray(courseDetail.lesson_sections) ? courseDetail.lesson_sections : [];
  const concepts = sections.filter((s) => s?.kind === 'concept');
  const walkthroughs = sections.filter((s) => s?.kind === 'code_walkthrough');
  const sandboxes = Array.isArray(courseDetail.foundation_labs) ? courseDetail.foundation_labs : [];
  const beats = [];

  const maxPairs = Math.max(concepts.length, sandboxes.length);
  for (let i = 0; i < maxPairs; i += 1) {
    if (concepts[i]) {
      beats.push({
        id: concepts[i].id,
        kind: 'concept',
        shortLabel: `Concept ${i + 1}`,
        title: concepts[i].title || `Concept ${i + 1}`,
        section: concepts[i],
      });
    }
    if (sandboxes[i]) {
      beats.push({
        id: `sandbox:${sandboxes[i].id}`,
        kind: 'sandbox',
        shortLabel: `Drill ${i + 1}`,
        title: sandboxes[i].title || sandboxes[i].id,
        lab: sandboxes[i],
      });
    }
  }

  for (const w of walkthroughs) {
    beats.push({
      id: w.id,
      kind: 'walkthrough',
      shortLabel: 'Code Audit',
      title: w.title || 'Code Walkthrough',
      section: w,
    });
  }

  if (courseDetail.mini_exam && Array.isArray(courseDetail.mini_exam.questions)) {
    beats.push({
      id: 'exam',
      kind: 'exam',
      shortLabel: 'Check',
      title: 'Mini-Exam',
      completed: isCourseExamPassed(courseDetail),
    });
  }

  return beats;
}

function ProgressRing({ pct = 0 }) {
  const r = 11;
  const c = 2 * Math.PI * r;
  const dashOffset = c - (Math.max(0, Math.min(100, pct)) / 100) * c;
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
      <circle cx="14" cy="14" r={r} fill="none" stroke="#D8D2C5" strokeWidth="3" />
      <circle
        cx="14"
        cy="14"
        r={r}
        fill="none"
        stroke={pct >= 100 ? '#047857' : '#1D4ED8'}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={dashOffset}
        transform="rotate(-90 14 14)"
      />
    </svg>
  );
}

function WalkthroughSplitStage({
  section,
  palette,
  isCompleted,
  onMarkComplete,
  codeFontSize = 13,
  codeLineWrap = false,
}) {
  const [selectedLine, setSelectedLine] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const lines = useMemo(() => String(section?.code_snippet || '').split('\n'), [section?.code_snippet]);
  const targetLine = Number(section?.highlight_line) || 0;
  const takeaways = Array.isArray(section?.takeaways) ? section.takeaways : [];
  const translation = Array.isArray(section?.code_translation) ? section.code_translation : [];

  function handleSelectLine(lineNum) {
    setSelectedLine(lineNum);
    if (targetLine > 0 && lineNum === targetLine) {
      setFeedback({
        matched: true,
        text: section?.highlight_reason || `Line ${lineNum} is the exact trust boundary to fix.`,
      });
      onMarkComplete?.();
    } else {
      setFeedback({
        matched: false,
        text: 'Not that line yet. Check where untrusted input enters a risky check or command.',
      });
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-7 space-y-3">
        <div className="rounded-lg bg-[#0E1014] text-[#ECEFF4] border border-[#111317] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-white/[0.1] bg-[#14171D] flex items-center justify-between gap-2">
            <span className="text-xs font-mono font-bold text-[#ECEFF4] inline-flex items-center gap-1.5">
              <Code className="w-4 h-4 text-[#93C5FD]" weight="bold" />
              <span>Click the vulnerable line</span>
            </span>
            <span className="text-xs font-mono uppercase text-[#9CA3AF]">
              {section?.language || 'code'}
            </span>
          </div>
          <pre
            className={['m-0 py-2 font-mono leading-6', codeLineWrap ? 'overflow-x-hidden' : 'overflow-x-auto'].join(' ')}
            style={{ fontSize: `${codeFontSize}px` }}
          >
            {lines.map((line, idx) => {
              const num = idx + 1;
              const picked = selectedLine === num;
              const cls =
                picked && feedback?.matched
                  ? 'bg-[#047857]/30 text-[#ECFDF5]'
                  : picked && feedback && !feedback.matched
                    ? 'bg-[#B45309]/30 text-[#FEF3C7]'
                    : 'text-[#E5E9F0] hover:bg-white/[0.06]';
              return (
                <button
                  key={`${num}-${line.slice(0, 10)}`}
                  type="button"
                  onClick={() => handleSelectLine(num)}
                  aria-pressed={picked}
                  className={[
                    codeLineWrap ? 'w-full' : 'min-w-full w-max',
                    'text-left flex items-start px-3.5 py-1 transition-colors cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#ECEFF4]',
                    cls,
                  ].join(' ')}
                >
                  <span className="w-9 pr-3 text-right select-none tabular-nums text-xs leading-6 text-[#8E96A4] shrink-0">
                    {num}
                  </span>
                  <code className={codeLineWrap ? 'whitespace-pre-wrap break-words flex-1' : 'whitespace-pre flex-1'}>
                    {line || ' '}
                  </code>
                </button>
              );
            })}
          </pre>
        </div>

        {feedback && (
          <div
            role="status"
            className={[
              'rounded-md border px-4 py-3 flex items-start gap-2.5 text-[14px]',
              feedback.matched
                ? 'bg-[#047857]/[0.09] border-[#047857]/40 text-[#111317]'
                : 'bg-[#B45309]/[0.09] border-[#B45309]/40 text-[#111317]',
            ].join(' ')}
          >
            {feedback.matched ? (
              <CheckCircle className="w-4 h-4 text-[#047857] shrink-0 mt-1" weight="bold" />
            ) : (
              <WarningCircle className="w-4 h-4 text-[#B45309] shrink-0 mt-1" weight="bold" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      <aside className="lg:col-span-5 bg-[#FAF8F3] border border-[#D8D2C5] rounded-lg p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs font-mono font-bold uppercase text-[#4B5260]">
            <span>Code Walkthrough</span>
            {isCompleted && (
              <span className="text-[#047857] inline-flex items-center gap-1">
                <CheckCircle className="w-3.5 h-3.5" weight="bold" />
                <span>Verified</span>
              </span>
            )}
          </div>
          <h2 className="text-lg font-bold text-[#111317] text-balance">{section?.title}</h2>
          <p className="text-[13.5px] text-[#4B5260] leading-relaxed">{section?.summary}</p>
        </div>

        {translation.length > 0 && (
          <div className="space-y-1.5 pt-3 border-t border-[#D8D2C5]">
            <div className="text-xs font-mono font-bold uppercase text-[#111317] inline-flex items-center gap-1.5">
              <Lightbulb className={['w-3.5 h-3.5', palette.accentText].join(' ')} weight="bold" />
              <span>Line-by-Line in Plain English</span>
            </div>
            <ul className="space-y-1.5">
              {translation.map((line, i) => (
                <li key={i} className="text-[13px] text-[#1C1F26] leading-relaxed flex gap-2">
                  <span className="font-mono text-xs text-[#4B5260] shrink-0 mt-0.5">{i + 1}.</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {takeaways.length > 0 && (
          <div className="space-y-1.5 pt-3 border-t border-[#D8D2C5]">
            <div className="text-xs font-mono font-bold uppercase text-[#111317]">Key Takeaways</div>
            <ul className="space-y-1">
              {takeaways.map((t, i) => (
                <li key={i} className="text-[13px] text-[#4B5260] leading-relaxed flex gap-2">
                  <span className="font-mono text-[#111317] font-bold">-</span>
                  <span><InlineCodeText text={t} /></span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}

export default function DefenseAcademyCourseRoom({
  user,
  courseDetail,
  onBackToCourses,
  onOpenDashboard,
  onSubmitExam,
  onOpenNextCourse,
  initialUnitId = null,
  codeFontSize = 13,
  codeLineWrap = false,
}) {
  const courseId = courseDetail.course_id || courseDetail.track_id;
  const palette = getRolePalette('defender');
  const beats = useMemo(() => buildAcademyBeats(courseDetail), [courseDetail]);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlUnitId = searchParams.get('unit');

  const [completedUnitIds, setCompletedUnitIds] = useState(
    () => readCourseUnitProgress(user, courseId).completedUnits
  );
  const [fallbackBeatId] = useState(() => {
    if (initialUnitId && beats.some((b) => b.id === initialUnitId)) return initialUnitId;
    const savedSet = new Set(readCourseUnitProgress(user, courseId).completedUnits);
    return (beats.find((b) => !(b.completed || savedSet.has(b.id))) || beats[0])?.id || null;
  });

  const activeBeatId =
    urlUnitId && beats.some((b) => b.id === urlUnitId) ? urlUnitId : fallbackBeatId;

  const [mentorOpen, setMentorOpen] = useState(false);
  const [mentorAutoPrompt, setMentorAutoPrompt] = useState(null);
  const [mentorAutoNonce, setMentorAutoNonce] = useState(0);

  const completedSet = useMemo(() => {
    const s = new Set(completedUnitIds);
    for (const b of beats) if (b.completed) s.add(b.id);
    return s;
  }, [completedUnitIds, beats]);

  const activeIdx = Math.max(0, beats.findIndex((b) => b.id === activeBeatId));
  const activeBeat = beats[activeIdx] || beats[0] || null;
  const prevBeat = activeIdx > 0 ? beats[activeIdx - 1] : null;
  const nextBeat = activeIdx < beats.length - 1 ? beats[activeIdx + 1] : null;
  const doneCount = beats.filter((b) => completedSet.has(b.id)).length;
  const pct = beats.length > 0 ? Math.round((doneCount / beats.length) * 100) : 0;

  const nextCourseId = courseDetail?.next_course?.course_id || courseDetail?.next_course_id || null;
  const nextCourseTitle = courseDetail?.next_course?.title || courseDetail?.next_course_title || '';
  const courseCleared = isCourseExamPassed(courseDetail) || completedSet.has('exam');

  function markComplete(unitId) {
    if (!unitId) return;
    const next = writeCourseUnitProgress(user, courseId, { addUnit: unitId });
    setCompletedUnitIds(next.completedUnits);
    setLastCourse(user, courseId);
  }

  function goToBeat(unitId) {
    if (!beats.some((b) => b.id === unitId)) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('unit', unitId);
        return next;
      },
      { replace: true }
    );
    setLastCourse(user, courseId);
  }

  function openExplain(prompt) {
    setMentorAutoPrompt(prompt);
    setMentorAutoNonce((n) => n + 1);
    setMentorOpen(true);
  }

  async function handleExamSubmit(cid, answers) {
    const res = await onSubmitExam?.(cid, answers);
    if (res?.passed || res?.data?.passed) markComplete('exam');
    return res;
  }

  const explainPrompt = `I am on "${activeBeat?.title || 'this lesson'}" inside ${courseDetail.title}. Explain the main defensive takeaway in plain English.`;

  return (
    <div className="space-y-5 pb-20">
      {/* Compact 56px Mission Header */}
      <header className="min-h-[56px] rounded-lg border border-[#D8D2C5] bg-[#FAF8F3] px-4 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onBackToCourses?.()}
            className={[
              'inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#4B5260] hover:text-[#111317] shrink-0 cursor-pointer',
              'focus-visible:outline-none focus-visible:ring-2 rounded',
              palette.ringClass,
            ].join(' ')}
          >
            <ArrowLeft className="w-3.5 h-3.5" weight="bold" />
            <span>Academy</span>
          </button>
          <span className="h-4 w-px bg-[#D8D2C5]" aria-hidden="true" />
          <span className={['px-2 py-0.5 rounded border text-xs font-mono font-bold shrink-0', palette.accentPill].join(' ')}>
            {getCourseCode(courseDetail)}
          </span>
          <h1 className="text-sm font-bold text-[#111317] truncate">
            {courseDetail.title}
          </h1>
          {courseCleared && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#047857]/35 bg-[#047857]/10 text-[#047857] text-xs font-mono font-bold shrink-0">
              <SealCheck className="w-3.5 h-3.5" weight="bold" />
              <span>Course Cleared</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <ProgressRing pct={pct} />
            <span className="text-xs font-mono font-bold tabular-nums text-[#111317]">
              {doneCount}/{beats.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMentorOpen(true)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-[#111317]/20 bg-[#F3EFE6] hover:bg-[#EAE4D7] text-xs font-semibold text-[#111317] cursor-pointer transition-colors"
          >
            <BookOpenText className="w-3.5 h-3.5" weight="bold" />
            <span>Ask AI Tutor</span>
          </button>
        </div>
      </header>

      {/* Horizontal Segmented 6-Beat Journey Rail */}
      <nav aria-label="Academy 6-beat journey" className="overflow-x-auto pb-1">
        <ol className="flex gap-2 min-w-max lg:min-w-0 lg:grid" style={{ gridTemplateColumns: `repeat(${Math.max(1, beats.length)}, minmax(0, 1fr))` }}>
          {beats.map((beat, idx) => {
            const isActive = beat.id === activeBeat?.id;
            const isDone = completedSet.has(beat.id);
            const Icon = beat.kind === 'sandbox' ? Flask : beat.kind === 'walkthrough' ? Code : beat.kind === 'exam' ? SealCheck : BookOpenText;
            return (
              <li key={beat.id}>
                <button
                  type="button"
                  aria-current={isActive ? 'step' : undefined}
                  onClick={() => goToBeat(beat.id)}
                  className={[
                    'w-[140px] lg:w-full px-3 py-2 rounded-md border text-left flex items-center gap-2 transition-colors cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-2',
                    palette.ringClass,
                    isActive
                      ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                      : isDone
                        ? 'bg-[#047857]/10 border-[#047857]/35 text-[#111317] hover:bg-[#047857]/15'
                        : 'bg-[#FAF8F3] border-[#D8D2C5] text-[#4B5260] hover:bg-[#EAE4D7]/60 hover:text-[#111317]',
                  ].join(' ')}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" weight={isActive ? 'bold' : 'regular'} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-mono font-bold truncate leading-tight">
                      {idx + 1}. {beat.shortLabel}
                    </span>
                  </span>
                  {isDone && !isActive && (
                    <CheckCircle className="w-3.5 h-3.5 text-[#047857] shrink-0" weight="bold" />
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Active Stage */}
      <div className="w-full">
        {!activeBeat ? null : activeBeat.kind === 'concept' ? (
          <LessonConceptView
            key={activeBeat.id}
            section={activeBeat.section}
            palette={palette}
            courseTitle={courseDetail.title}
            onCompleteAndNext={() => {
              markComplete(activeBeat.id);
              if (nextBeat) goToBeat(nextBeat.id);
            }}
            onExplainSimpler={openExplain}
            hasNext={Boolean(nextBeat)}
            codeFontSize={codeFontSize}
            codeLineWrap={codeLineWrap}
          />
        ) : activeBeat.kind === 'sandbox' ? (
          <FoundationSandboxUnit
            key={activeBeat.id}
            lab={activeBeat.lab}
            palette={palette}
            courseTitle={courseDetail.title}
            isCompleted={completedSet.has(activeBeat.id)}
            onMarkComplete={() => markComplete(activeBeat.id)}
            onContinue={nextBeat ? () => goToBeat(nextBeat.id) : null}
            onExplainSimpler={openExplain}
            nextLabel={nextBeat ? `Continue to ${nextBeat.shortLabel}` : 'Finish'}
            codeFontSize={codeFontSize}
          />
        ) : activeBeat.kind === 'walkthrough' ? (
          <WalkthroughSplitStage
            key={activeBeat.id}
            section={activeBeat.section}
            palette={palette}
            isCompleted={completedSet.has(activeBeat.id)}
            onMarkComplete={() => markComplete(activeBeat.id)}
            codeFontSize={codeFontSize}
            codeLineWrap={codeLineWrap}
          />
        ) : (
          <Suspense fallback={<div className="p-6"><SkeletonRows rows={5} /></div>}>
            <CourseMiniExam
              courseId={courseId}
              miniExam={courseDetail.mini_exam}
              onSubmitExam={handleExamSubmit}
              onGoNextCourse={
                nextCourseId && typeof onOpenNextCourse === 'function'
                  ? () => onOpenNextCourse(nextCourseId)
                  : typeof onOpenDashboard === 'function'
                    ? onOpenDashboard
                    : undefined
              }
              nextCourseTitle={nextCourseId ? nextCourseTitle : 'Back to Dashboard'}
              role="defender"
            />
          </Suspense>
        )}
      </div>

      {/* Sticky 64px Bottom Navigation Bar (clears mobile bottom nav on <lg) */}
      <footer
        aria-label="Academy step controls"
        className="sticky bottom-[48px] lg:bottom-0 z-20 -mx-1 rounded-t-lg h-16 bg-[#FAF8F3]/95 backdrop-blur border border-[#D8D2C5] px-4 sm:px-6 flex items-center justify-between gap-3"
      >
        <Button
          variant="secondary"
          size="sm"
          disabled={!prevBeat}
          onClick={() => prevBeat && goToBeat(prevBeat.id)}
        >
          <ArrowLeft className="w-3.5 h-3.5" weight="bold" />
          <span>Previous</span>
        </Button>

        <div className="hidden sm:flex items-center gap-4 min-w-0">
          <span className="text-xs font-mono font-bold tabular-nums text-[#4B5260] truncate">
            Beat {activeIdx + 1} of {beats.length} · {activeBeat?.title}
          </span>
          <ExplainSimplerButton
            onClick={() => openExplain(explainPrompt)}
            ringClass={palette.ringClass}
          />
        </div>

        <Button
          variant={palette.buttonVariant}
          size="sm"
          disabled={!nextBeat}
          onClick={() => {
            if (activeBeat?.kind === 'concept') markComplete(activeBeat.id);
            if (nextBeat) goToBeat(nextBeat.id);
          }}
        >
          <span>{nextBeat ? `Continue to ${nextBeat.shortLabel}` : 'Done'}</span>
          <ArrowRight className="w-3.5 h-3.5" weight="bold" />
        </Button>
      </footer>

      {mentorOpen && (
        <Suspense fallback={null}>
          <SocraticMentorDrawer
            open={mentorOpen}
            onClose={() => {
              setMentorOpen(false);
              setMentorAutoPrompt(null);
              setMentorAutoNonce(0);
            }}
            role="defender"
            courseId={courseId}
            courseTitle={courseDetail.title}
            autoPrompt={mentorAutoPrompt}
            autoPromptNonce={mentorAutoNonce}
          />
        </Suspense>
      )}
    </div>
  );
}
