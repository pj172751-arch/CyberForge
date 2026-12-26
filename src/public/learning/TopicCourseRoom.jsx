import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenText,
  CaretDown,
  CaretUp,
  CheckCircle,
  Clock,
  Code,
  Cube,
  List,
  SealCheck,
  WarningCircle,
} from '@phosphor-icons/react';
import { AlertBanner, Button, EmptyState, SkeletonRows } from '../../components/ui/primitives';
import { ArchivalArtBackdrop, SkeletonHandoff } from '../../components/ui/microSpells';
import {
  getUserPrefs,
  PREFS_UPDATED_EVENT,
  readCourseUnitProgress,
  setLastCourse,
  writeCourseUnitProgress,
} from '../../shared/api/sessionSync';
const CourseMiniExam = lazy(() => import('./CourseMiniExam'));
const SocraticMentorDrawer = lazy(() => import('./SocraticMentorDrawer'));
import {
  formatEngineLabel,
  getCourseCode,
  getCourseIndustryTag,
  getCourseLabs,
  getLabDisplayTitle,
  getRolePalette,
  isCourseExamPassed,
  isUpcomingCourse,
  LEVEL_LABELS,
  normalizeCourseLevel,
} from './learningUtils';

const STAGE_META = {
  source: {
    label: 'Source',
    badgeClass: 'bg-[#EAE4D7] text-[#111317] border-[#111317]/20',
  },
  guard: {
    label: 'Guard',
    badgeClass: 'bg-[#B45309]/10 text-[#92400E] border-[#B45309]/30',
  },
  sink: {
    label: 'Sink',
    badgeClass: 'bg-[#D92D20]/10 text-[#B42318] border-[#D92D20]/30',
  },
};

function buildSyllabusUnits(courseDetail) {
  if (!courseDetail) return [];
  const units = [];
  const sections = Array.isArray(courseDetail.lesson_sections)
    ? courseDetail.lesson_sections
    : [];
  const concepts = sections.filter((s) => s?.kind === 'concept');
  const walkthroughs = sections.filter((s) => s?.kind === 'code_walkthrough');
  const otherSections = sections.filter(
    (s) => s?.kind !== 'concept' && s?.kind !== 'code_walkthrough'
  );

  for (const sec of [...concepts, ...walkthroughs, ...otherSections]) {
    const kind = sec.kind === 'code_walkthrough' ? 'walkthrough' : 'concept';
    units.push({
      id: sec.id,
      kind,
      title: sec.title || (kind === 'walkthrough' ? 'Code Walkthrough' : 'Concept'),
      section: sec,
    });
  }

  for (const lab of getCourseLabs(courseDetail)) {
    const labId = `lab:${lab.challenge_id ?? lab.module_key}`;
    units.push({
      id: labId,
      kind: 'lab',
      title: getLabDisplayTitle(lab),
      lab,
      completed: Boolean(lab.completed || lab.solved || lab.verified),
    });
  }

  if (courseDetail.mini_exam && Array.isArray(courseDetail.mini_exam.questions)) {
    units.push({
      id: 'exam',
      kind: 'exam',
      title: 'Topic Mini-Exam',
      completed: isCourseExamPassed(courseDetail),
    });
  }

  return units;
}

function getUnitIcon(kind) {
  if (kind === 'walkthrough') return Code;
  if (kind === 'lab') return Cube;
  if (kind === 'exam') return SealCheck;
  return BookOpen;
}

function CodeSnippetWell({ title, language, code, codeFontSize = 13, codeLineWrap = false }) {
  if (!code) return null;
  return (
    <div className="cf-darkroom rounded-lg bg-[#0E1014] text-[#ECEFF4] border border-[#111317] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.1] bg-[#14171D] flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-[#ECEFF4]">
          <Code className="w-4 h-4 text-[#9CA3AF]" weight="bold" />
          <span>{title || 'Reference Source'}</span>
        </span>
        {language && (
          <span className="text-xs font-mono uppercase text-[#9CA3AF]">{language}</span>
        )}
      </div>
      <pre
        className={[
          'p-4 font-mono leading-relaxed text-[#E5E9F0] m-0',
          codeLineWrap ? 'whitespace-pre-wrap break-words overflow-x-hidden' : 'overflow-x-auto',
        ].join(' ')}
        style={{ fontSize: `${codeFontSize}px` }}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

function ConceptPane({
  section,
  palette,
  onCompleteAndNext,
  hasNext,
  codeFontSize = 13,
  codeLineWrap = false,
}) {
  const taintNodes = Array.isArray(section?.taint_nodes) ? section.taint_nodes : [];
  const takeaways = Array.isArray(section?.takeaways) ? section.takeaways : [];

  return (
    <article className="bg-[#FAF8F3] border border-[#D8D2C5] rounded-lg p-6 space-y-6">
      <header className="space-y-2 pb-4 border-b border-[#D8D2C5]">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase text-[#4B5260]">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#111317]">
            <BookOpen className={['w-4 h-4', palette.accentText].join(' ')} weight="bold" />
            <span>Concept Brief</span>
          </span>
          {section?.estimated_mins ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5" weight="regular" />
              {section.estimated_mins} mins
            </span>
          ) : null}
        </div>
        <h2 className="text-xl font-bold text-[#111317] text-balance">{section?.title}</h2>
      </header>

      {taintNodes.length > 0 && (
        <div className="space-y-2.5" aria-label="Source to sink taint flow">
          <div className="text-xs font-mono font-bold uppercase text-[#4B5260]">
            90s Flow: Source -&gt; Guard -&gt; Sink
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {taintNodes.map((node, idx) => {
              const stageKey = String(node?.stage || 'source').toLowerCase();
              const meta = STAGE_META[stageKey] || STAGE_META.source;
              const sinkBadgeClass =
                stageKey === 'sink' && palette.isDefender
                  ? 'bg-[#1E40AF]/10 text-[#1E3A8A] border-[#1E40AF]/30'
                  : meta.badgeClass;

              return (
                <div
                  key={`${stageKey}-${idx}`}
                  className="bg-[#F3EFE6] border border-[#D8D2C5] rounded-md p-3.5 space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={[
                          'px-2 py-0.5 rounded border text-xs font-mono font-bold uppercase',
                          sinkBadgeClass,
                        ].join(' ')}
                      >
                        {meta.label}
                      </span>
                      {idx < taintNodes.length - 1 && (
                        <ArrowRight
                          className="w-3.5 h-3.5 text-[#4B5260] hidden md:block"
                          weight="bold"
                        />
                      )}
                    </div>
                    <div className="text-[14px] font-bold text-[#111317]">{node.label}</div>
                    <p className="text-[13px] text-[#4B5260] leading-relaxed text-pretty">
                      {node.detail}
                    </p>
                  </div>
                  {node.code_hint && (
                    <code className="block px-2 py-1.5 rounded bg-[#0E1014] text-[#ECEFF4] font-mono text-xs overflow-x-auto whitespace-pre">
                      {node.code_hint}
                    </code>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {section?.summary && (
        <p className="text-[15px] text-[#1C1F26] leading-relaxed text-pretty">{section.summary}</p>
      )}

      {takeaways.length > 0 && (
        <div className="space-y-2 bg-[#F3EFE6]/80 border border-[#D8D2C5] rounded-md p-4">
          <h3 className="text-xs font-mono font-bold uppercase text-[#4B5260]">Key Takeaways</h3>
          <ul className="space-y-2">
            {takeaways.map((point, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-[14px] text-[#1C1F26] leading-relaxed"
              >
                <CheckCircle className="w-4 h-4 text-[#047857] shrink-0 mt-1" weight="bold" />
                <span className="text-pretty">{point}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <CodeSnippetWell
        title="Pattern Reference"
        language={section?.language}
        code={section?.code_snippet}
        codeFontSize={codeFontSize}
        codeLineWrap={codeLineWrap}
      />

      {hasNext && (
        <div className="pt-4 border-t border-[#D8D2C5] flex justify-end">
          <Button variant={palette.buttonVariant} size="md" onClick={onCompleteAndNext}>
            <span>Mark Complete &amp; Next</span>
            <ArrowRight className="w-4 h-4" weight="bold" />
          </Button>
        </div>
      )}
    </article>
  );
}

function WalkthroughPane({
  section,
  palette,
  isCompleted,
  onMarkComplete,
  onContinue,
  nextLabel,
  codeFontSize = 13,
  codeLineWrap = false,
}) {
  const [selectedLine, setSelectedLine] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const lines = useMemo(
    () => String(section?.code_snippet || '').split('\n'),
    [section?.code_snippet]
  );
  const targetLine = Number(section?.highlight_line) || 0;
  const takeaways = Array.isArray(section?.takeaways) ? section.takeaways : [];

  function handleSelectLine(lineNum) {
    setSelectedLine(lineNum);
    if (targetLine > 0 && lineNum === targetLine) {
      setFeedback({
        matched: true,
        text:
          section?.highlight_reason ||
          `Line ${lineNum} is the active boundary where untrusted input reaches the sink.`,
      });
      onMarkComplete?.();
    } else {
      setFeedback({
        matched: false,
        text: 'Check where untrusted input meets the sink.',
      });
    }
  }

  return (
    <article className="bg-[#FAF8F3] border border-[#D8D2C5] rounded-lg p-6 space-y-6">
      <header className="space-y-2 pb-4 border-b border-[#D8D2C5]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono uppercase text-[#4B5260]">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#111317]">
            <Code className={['w-4 h-4', palette.accentText].join(' ')} weight="bold" />
            <span>Code Walkthrough</span>
          </span>
          {isCompleted && (
            <span className="inline-flex items-center gap-1 text-[#047857] font-bold">
              <CheckCircle className="w-3.5 h-3.5" weight="bold" />
              <span>Line Verified</span>
            </span>
          )}
        </div>
        <h2 className="text-xl font-bold text-[#111317] text-balance">{section?.title}</h2>
        {section?.summary && (
          <p className="text-[14px] text-[#4B5260] leading-relaxed text-pretty">
            {section.summary}
          </p>
        )}
      </header>

      <div className="space-y-3">
        <div className="text-xs font-mono font-semibold text-[#4B5260]">
          Click the line in the handler below where untrusted input meets the sink or flawed check.
        </div>

        <div
          role="region"
          aria-label="Interactive code walkthrough"
          className="cf-darkroom rounded-lg bg-[#0E1014] text-[#ECEFF4] border border-[#111317] overflow-hidden"
        >
          <div className="px-4 py-2.5 border-b border-white/[0.1] bg-[#14171D] flex items-center justify-between gap-2">
            <span className="text-xs font-mono font-semibold text-[#ECEFF4]">
              Interactive Source Audit
            </span>
            {section?.language && (
              <span className="text-xs font-mono uppercase text-[#9CA3AF]">
                {section.language}
              </span>
            )}
          </div>

          <pre
            className={[
              'm-0 py-2 font-mono leading-6',
              codeLineWrap ? 'overflow-x-hidden' : 'overflow-x-auto',
            ].join(' ')}
            style={{ fontSize: `${codeFontSize}px` }}
          >
            {lines.map((line, idx) => {
              const lineNum = idx + 1;
              const isSelected = selectedLine === lineNum;
              const isMatched = isSelected && feedback?.matched;
              const isMismatch = isSelected && feedback && !feedback.matched;

              const rowClass = isMatched
                ? 'bg-[#047857]/30 text-[#ECFDF5]'
                : isMismatch
                  ? 'bg-[#B45309]/30 text-[#FEF3C7]'
                  : 'text-[#E5E9F0] hover:bg-white/[0.06]';

              return (
                <button
                  key={`${lineNum}-${line.slice(0, 10)}`}
                  type="button"
                  onClick={() => handleSelectLine(lineNum)}
                  aria-pressed={isSelected}
                  className={[
                    codeLineWrap ? 'w-full' : 'min-w-full w-max',
                    'text-left flex items-start px-3.5 py-0.5 transition-colors cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#ECEFF4]',
                    rowClass,
                  ].join(' ')}
                >
                  <span className="w-10 shrink-0 pr-3 text-right select-none tabular-nums text-xs leading-6 text-[#8E96A4]">
                    {lineNum}
                  </span>
                  <code
                    className={[
                      'flex-1 min-w-0',
                      codeLineWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre',
                    ].join(' ')}
                  >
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
              'rounded-md border px-4 py-3 flex items-start gap-2.5 text-[14px] leading-relaxed',
              feedback.matched
                ? 'bg-[#047857]/[0.08] border-[#047857]/35 text-[#1C1F26]'
                : 'bg-[#B45309]/[0.08] border-[#B45309]/35 text-[#1C1F26]',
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

      {takeaways.length > 0 && (
        <ul className="space-y-1.5 pt-1">
          {takeaways.map((point, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 text-[14px] text-[#4B5260] leading-relaxed"
            >
              <span className="font-mono text-xs font-bold text-[#111317] mt-1">-</span>
              <span>{point}</span>
            </li>
          ))}
        </ul>
      )}

      {onContinue && (
        <div className="pt-4 border-t border-[#D8D2C5] flex justify-end">
          <Button variant={palette.buttonVariant} size="md" onClick={onContinue}>
            <span>{nextLabel}</span>
            <ArrowRight className="w-4 h-4" weight="bold" />
          </Button>
        </div>
      )}
    </article>
  );
}

function LiveLabPane({
  lab,
  courseDetail,
  palette,
  onLaunchLab,
  onSkipToExam,
  hasMiniExam,
}) {
  const displayTitle = getLabDisplayTitle(lab);
  const isDone = Boolean(lab?.completed || lab?.solved || lab?.verified);
  const solvedTiers = Array.isArray(lab?.solved_tiers) ? lab.solved_tiers : [];
  const verifiedCount = Number(lab?.verified_count);
  const currentTier = lab?.current_tier || (solvedTiers.length > 0 ? solvedTiers[solvedTiers.length - 1] : null);
  const labTags = [lab?.owasp_category, lab?.cwe_label].filter(Boolean);

  return (
    <article className="bg-[#FAF8F3] border border-[#D8D2C5] rounded-lg p-6 space-y-6">
      <header className="space-y-2 pb-4 border-b border-[#D8D2C5]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <span className="inline-flex items-center gap-1.5 font-bold uppercase text-[#111317]">
            <Cube className={['w-4 h-4', palette.accentText].join(' ')} weight="bold" />
            <span>Focus Live Lab</span>
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {labTags.map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded border border-[#111317]/15 bg-[#F3EFE6] text-xs font-mono text-[#1C1F26]"
              >
                {tag}
              </span>
            ))}
            {lab?.difficulty && (
              <span className="px-2 py-0.5 rounded border border-[#111317]/15 bg-[#F3EFE6] text-xs font-mono text-[#1C1F26]">
                {lab.difficulty}
              </span>
            )}
            <span className="px-2 py-0.5 rounded border border-[#111317]/15 bg-[#F3EFE6] text-xs font-mono text-[#1C1F26]">
              {formatEngineLabel(courseDetail)}
            </span>
          </div>
        </div>
        <h2 className="text-xl font-bold text-[#111317] text-balance">{displayTitle}</h2>
      </header>

      <div className="bg-[#F3EFE6] border border-[#D8D2C5] rounded-md p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-mono font-bold uppercase text-[#4B5260]">
            Lab Verification Telemetry
          </span>
          <span
            className={[
              'inline-flex items-center gap-1 text-xs font-mono font-bold',
              isDone ? 'text-[#047857]' : 'text-[#4B5260]',
            ].join(' ')}
          >
            {isDone && <CheckCircle className="w-3.5 h-3.5" weight="bold" />}
            <span>{isDone ? 'Cleared' : 'Pending Live Verification'}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[14px] text-[#1C1F26] font-mono tabular-nums">
          {currentTier && <span>Active tier: {String(currentTier).toUpperCase()}</span>}
          {solvedTiers.length > 0 && (
            <span>Tiers cleared: {solvedTiers.map((t) => t.toUpperCase()).join(', ')}</span>
          )}
          {Number.isFinite(verifiedCount) && verifiedCount > 0 && (
            <span>Verified runs: {verifiedCount}</span>
          )}
          {!currentTier && solvedTiers.length === 0 && !Number.isFinite(verifiedCount) && (
            <span>
              Launch the distraction-free studio to exploit or remediate this live target.
            </span>
          )}
        </div>
      </div>

      <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
        <Button
          variant={palette.buttonVariant}
          size="lg"
          onClick={() => onLaunchLab?.(lab)}
          disabled={typeof onLaunchLab !== 'function'}
        >
          <span>Launch Focus Lab</span>
          <ArrowRight className="w-4 h-4" weight="bold" />
        </Button>

        {hasMiniExam && (
          <button
            type="button"
            onClick={onSkipToExam}
            className={[
              'inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7]/70 transition-colors',
              'focus-visible:outline-none focus-visible:ring-2',
              palette.ringClass,
            ].join(' ')}
          >
            <span>Skip to Mini-Exam</span>
            <ArrowRight className="w-3.5 h-3.5" weight="bold" />
          </button>
        )}
      </div>
    </article>
  );
}

function TopicCourseRoomInner({
  user,
  courseDetail,
  onBackToCourses,
  onOpenDashboard,
  onLaunchLab,
  onSubmitExam,
  onOpenNextCourse,
  initialUnitId,
  codeFontSize = 13,
  codeLineWrap = false,
}) {
  const courseId = courseDetail.course_id || courseDetail.track_id;
  const role =
    String(courseDetail.role_scope || user?.role || 'attacker').toLowerCase() === 'defender'
      ? 'defender'
      : 'attacker';
  const palette = getRolePalette(role);
  const units = useMemo(() => buildSyllabusUnits(courseDetail), [courseDetail]);

  const [completedUnitIds, setCompletedUnitIds] = useState(() => {
    const saved = readCourseUnitProgress(user, courseId);
    return saved.completedUnits;
  });

  const [activeUnitId, setActiveUnitId] = useState(() => {
    if (initialUnitId && units.some((u) => u.id === initialUnitId)) {
      return initialUnitId;
    }
    const saved = readCourseUnitProgress(user, courseId).completedUnits;
    const savedSet = new Set(saved);
    const firstIncomplete = units.find((u) => !(u.completed || savedSet.has(u.id)));
    return (firstIncomplete || units[0])?.id || null;
  });

  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [mentorOpen, setMentorOpen] = useState(false);

  const completedSet = useMemo(() => {
    const set = new Set(completedUnitIds);
    for (const u of units) {
      if (u.completed) set.add(u.id);
    }
    return set;
  }, [completedUnitIds, units]);

  const activeIndex = Math.max(
    0,
    units.findIndex((u) => u.id === activeUnitId)
  );
  const activeUnit = units[activeIndex] || units[0] || null;
  const nextUnit = activeIndex >= 0 && activeIndex < units.length - 1 ? units[activeIndex + 1] : null;
  const hasMiniExam = units.some((u) => u.kind === 'exam');

  const completedCount = units.filter((u) => completedSet.has(u.id)).length;
  const progressPct = units.length > 0 ? Math.round((completedCount / units.length) * 100) : 0;

  function markUnitCompleted(unitId) {
    if (!unitId) return;
    const next = writeCourseUnitProgress(user, courseId, { addUnit: unitId });
    setCompletedUnitIds(next.completedUnits);
    if (!isUpcomingCourse(courseDetail)) {
      setLastCourse(user, courseId);
    }
  }

  function selectUnit(unitId) {
    setActiveUnitId(unitId);
    setMobileRailOpen(false);
    if (!isUpcomingCourse(courseDetail)) {
      setLastCourse(user, courseId);
    }
  }

  function handleConceptNext() {
    if (activeUnit) markUnitCompleted(activeUnit.id);
    if (nextUnit) selectUnit(nextUnit.id);
  }

  function handleWalkthroughContinue() {
    if (nextUnit) selectUnit(nextUnit.id);
  }

  async function handleExamSubmit(cid, answers) {
    const res = await onSubmitExam?.(cid, answers);
    const passed = Boolean(res?.passed || res?.data?.passed);
    if (passed) {
      markUnitCompleted('exam');
    }
    return res;
  }

  const nextCourseId =
    courseDetail?.next_course?.course_id || courseDetail?.next_course_id || null;
  const nextCourseTitle =
    courseDetail?.next_course?.title || courseDetail?.next_course_title || '';
  const upcoming = isUpcomingCourse(courseDetail);
  const isAiCourse = String(courseDetail?.target_engine || '').trim().toLowerCase() === 'ai';
  const industryTag = getCourseIndustryTag(courseDetail);

  return (
    <>
      {/* Rauno-style Geometric Course Header & Unit Tick-and-Block Strip */}
      <header className="relative mb-5 rounded-lg border border-[#D8D2C5] bg-[#FAF8F3] px-5 py-4 space-y-3 overflow-hidden">
        {isAiCourse && (
          <>
            <img
              src="/assets/art/ai-course-vellum-plate.jpg"
              alt=""
              loading="lazy"
              decoding="async"
              className="pointer-events-none select-none absolute right-0 top-0 h-full w-72 object-cover opacity-[0.16]"
            />
            <span aria-hidden="true" className="pointer-events-none select-none absolute top-1.5 left-2 font-mono text-xs leading-none text-[#111317]/30">+</span>
            <span aria-hidden="true" className="pointer-events-none select-none absolute top-1.5 right-2 font-mono text-xs leading-none text-[#111317]/30">+</span>
            <span aria-hidden="true" className="pointer-events-none select-none absolute bottom-1.5 left-2 font-mono text-xs leading-none text-[#111317]/30">+</span>
            <span aria-hidden="true" className="pointer-events-none select-none absolute bottom-1.5 right-2 font-mono text-xs leading-none text-[#111317]/30">+</span>
          </>
        )}

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className={['px-2 py-0.5 rounded border text-xs font-mono font-bold', palette.accentPill].join(' ')}>
              {getCourseCode(courseDetail)}
            </span>
            <span className="text-base font-bold text-[#111317] text-balance truncate">
              {courseDetail.title}
            </span>
            {industryTag && (
              <span className="px-2 py-0.5 rounded border border-[#111317]/15 bg-[#F3EFE6] text-xs font-mono text-[#1C1F26]">
                {industryTag}
              </span>
            )}
          </div>
          <span className="text-xs font-mono tabular-nums text-[#4B5260] shrink-0">
            {completedCount}/{units.length} units · {progressPct}%
          </span>
        </div>

        {units.length > 0 && (
          <div
            role="tablist"
            aria-label="Course unit progress"
            className="relative z-10 grid gap-1.5 pt-1"
            style={{ gridTemplateColumns: `repeat(${units.length}, minmax(0, 1fr))` }}
          >
            {units.map((unit, idx) => {
              const isActive = activeUnit?.id === unit.id;
              const isDone = completedSet.has(unit.id);
              return (
                <button
                  key={unit.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => selectUnit(unit.id)}
                  title={`${idx + 1}. ${unit.title}`}
                  className={[
                    'group min-w-0 flex flex-col gap-1 text-left focus-visible:outline-none focus-visible:ring-2 rounded-sm active:scale-[0.98]',
                    palette.ringClass,
                  ].join(' ')}
                >
                  <span
                    className={[
                      'block h-2.5 w-full rounded-[2px] border',
                      isActive
                        ? 'bg-[#111317] border-[#111317]'
                        : isDone
                          ? 'bg-[#047857] border-[#047857]'
                          : 'bg-[#EAE4D7] border-[#111317]/20 group-hover:border-[#111317]/45',
                    ].join(' ')}
                  />
                  <span
                    className={[
                      'text-xs font-mono truncate leading-tight',
                      isActive ? 'font-bold text-[#111317]' : 'text-[#4B5260] group-hover:text-[#111317]',
                    ].join(' ')}
                  >
                    {String(idx + 1).padStart(2, '0')} {unit.title}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Mobile collapsible syllabus header */}
      <div className="lg:hidden mb-4 bg-[#FAF8F3] border border-[#D8D2C5] rounded-lg px-4 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onBackToCourses?.()}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4B5260] hover:text-[#111317]"
        >
          <ArrowLeft className="w-3.5 h-3.5" weight="bold" />
          <span>Courses</span>
        </button>

        <button
          type="button"
          onClick={() => setMentorOpen(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#111317]/20 bg-[#F3EFE6] hover:bg-[#EAE4D7] text-xs font-semibold text-[#111317]"
        >
          <BookOpenText className="w-3.5 h-3.5" weight="bold" />
          <span>Mentor</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileRailOpen((prev) => !prev)}
          aria-expanded={mobileRailOpen}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-[#D8D2C5] bg-[#F3EFE6] text-xs font-mono font-semibold text-[#111317]"
        >
          <List className="w-3.5 h-3.5" weight="bold" />
          <span>
            Syllabus ({completedCount}/{units.length})
          </span>
          {mobileRailOpen ? (
            <CaretUp className="w-3.5 h-3.5" weight="bold" />
          ) : (
            <CaretDown className="w-3.5 h-3.5" weight="bold" />
          )}
        </button>
      </div>

      <div className="flex flex-col lg:flex-row items-start gap-6">
        {/* Left Syllabus Rail */}
        <aside
          aria-label="Course syllabus"
          className={[
            'w-full lg:w-[280px] shrink-0 bg-[#FAF8F3] border border-[#D8D2C5] rounded-lg overflow-hidden',
            mobileRailOpen ? 'block' : 'hidden lg:block',
          ].join(' ')}
        >
          <div className="p-4 border-b border-[#D8D2C5] space-y-3">
            <button
              type="button"
              onClick={() => onBackToCourses?.()}
              className={[
                'inline-flex items-center gap-1.5 text-xs font-semibold text-[#4B5260] hover:text-[#111317] transition-colors',
                'focus-visible:outline-none focus-visible:ring-2',
                palette.ringClass,
              ].join(' ')}
            >
              <ArrowLeft className="w-3.5 h-3.5" weight="bold" />
              <span>Back to Courses</span>
            </button>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-mono">
                <span className="font-bold text-[#111317]">{getCourseCode(courseDetail)}</span>
                <span className="px-2 py-0.5 rounded border border-[#111317]/15 bg-[#F3EFE6] text-[#1C1F26]">
                  {LEVEL_LABELS[normalizeCourseLevel(courseDetail)]}
                </span>
              </div>
              <h1 className="text-base font-bold text-[#111317] leading-snug text-balance">
                {courseDetail.title}
              </h1>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#4B5260]">
                <span>Progress</span>
                <span>
                  {completedCount}/{units.length}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#EAE4D7] overflow-hidden">
                <div
                  className={[
                    'h-full transition-all duration-300',
                    progressPct === 100 ? 'bg-[#047857]' : palette.accentBar,
                  ].join(' ')}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMentorOpen(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-md border border-[#111317]/20 bg-[#F3EFE6] hover:bg-[#EAE4D7] text-xs font-semibold text-[#111317] transition-colors"
            >
              <BookOpenText className="w-3.5 h-3.5 shrink-0" weight="bold" />
              <span>AI Tutor</span>
            </button>
          </div>

          <nav aria-label="Course units" className="p-2 space-y-1">
            {units.map((unit) => {
              const Icon = getUnitIcon(unit.kind);
              const isActive = activeUnit?.id === unit.id;
              const isDone = completedSet.has(unit.id);

              return (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => selectUnit(unit.id)}
                  aria-current={isActive ? 'step' : undefined}
                  className={[
                    'w-full text-left px-3 py-2.5 rounded-md border flex items-center gap-2.5 transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2',
                    palette.ringClass,
                    isActive
                      ? 'bg-[#EAE4D7] border-[#111317]/30 text-[#111317]'
                      : 'bg-transparent border-transparent text-[#1C1F26] hover:bg-[#F3EFE6]',
                  ].join(' ')}
                >
                  <Icon
                    className={[
                      'w-4 h-4 shrink-0',
                      isActive ? palette.accentText : 'text-[#4B5260]',
                    ].join(' ')}
                    weight={isActive ? 'bold' : 'regular'}
                  />
                  <span className="flex-1 min-w-0 text-[13px] font-semibold truncate">
                    {unit.title}
                  </span>
                  {isDone && (
                    <CheckCircle
                      className="w-4 h-4 text-[#047857] shrink-0"
                      weight="bold"
                      aria-label="Completed"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Calm Reading Pane */}
        <main className="flex-1 min-w-0 w-full max-w-[68ch]">
          {upcoming && (
            <div className="relative mb-4 rounded-lg border border-[#111317]/25 overflow-hidden bg-[#0E1014]">
              <ArchivalArtBackdrop
                src="/assets/art/darkroom-blueprint-plate.jpg"
                alt=""
                tone="dark"
                className="h-24 w-full"
              />
              <div className="pointer-events-none absolute inset-0 p-4 flex flex-col justify-between bg-gradient-to-r from-[#0E1014]/85 via-[#0E1014]/55 to-transparent">
                <span className="inline-flex self-start items-center px-2 py-0.5 rounded bg-[#0E1014]/90 border border-[#ECEFF4]/20 text-xs font-mono font-bold tracking-wider text-[#ECEFF4]">
                  PLANNED ENGINE 3 · :8083
                </span>
                <p className="text-[13px] font-medium text-[#E5E9F0] max-w-[52ch] text-pretty">
                  Preview syllabus &amp; architecture notes. Live targets unlock in Engine 3 (:8083).
                </p>
              </div>
            </div>
          )}

          {!activeUnit ? (
            <EmptyState
              icon={BookOpen}
              title="No syllabus units found"
              description="This course does not contain viewable syllabus units yet."
              action={
                <Button variant="secondary" size="sm" onClick={() => onBackToCourses?.()}>
                  Back to Courses
                </Button>
              }
            />
          ) : activeUnit.kind === 'concept' ? (
            <ConceptPane
              section={activeUnit.section}
              palette={palette}
              onCompleteAndNext={handleConceptNext}
              hasNext={Boolean(nextUnit)}
              codeFontSize={codeFontSize}
              codeLineWrap={codeLineWrap}
            />
          ) : activeUnit.kind === 'walkthrough' ? (
            <WalkthroughPane
              key={activeUnit.id}
              section={activeUnit.section}
              palette={palette}
              isCompleted={completedSet.has(activeUnit.id)}
              onMarkComplete={() => markUnitCompleted(activeUnit.id)}
              onContinue={nextUnit ? handleWalkthroughContinue : null}
              nextLabel={
                nextUnit?.kind === 'lab'
                  ? 'Continue to Live Lab'
                  : nextUnit?.kind === 'exam'
                    ? 'Continue to Mini-Exam'
                    : 'Continue'
              }
              codeFontSize={codeFontSize}
              codeLineWrap={codeLineWrap}
            />
          ) : activeUnit.kind === 'lab' ? (
            <LiveLabPane
              lab={activeUnit.lab}
              courseDetail={courseDetail}
              palette={palette}
              onLaunchLab={onLaunchLab}
              hasMiniExam={hasMiniExam}
              onSkipToExam={() => selectUnit('exam')}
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
                role={role}
              />
            </Suspense>
          )}
        </main>
      </div>
      {mentorOpen && (
        <Suspense fallback={null}>
          <SocraticMentorDrawer
            open={mentorOpen}
            onClose={() => setMentorOpen(false)}
            role={role}
            courseId={courseId}
            courseTitle={courseDetail?.title || ''}
          />
        </Suspense>
      )}
    </>
  );
}

export default function TopicCourseRoom({
  user,
  courseDetail,
  loading = false,
  error = '',
  onRetry,
  onBackToCourses,
  onOpenDashboard,
  onLaunchLab,
  onSubmitExam,
  onOpenNextCourse,
  initialUnitId = null,
  codeFontSize,
  codeLineWrap,
}) {
  const [storedPrefs, setStoredPrefs] = useState(() => getUserPrefs(user));

  useEffect(() => {
    const sync = () => setStoredPrefs(getUserPrefs(user));
    sync();
    window.addEventListener(PREFS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(PREFS_UPDATED_EVENT, sync);
  }, [user]);

  const effectiveFontSize =
    typeof codeFontSize === 'number' && Number.isFinite(codeFontSize)
      ? codeFontSize
      : storedPrefs.codeFontSize ?? 13;
  const effectiveLineWrap =
    typeof codeLineWrap === 'boolean' ? codeLineWrap : Boolean(storedPrefs.codeLineWrap ?? false);

  if (error && !loading) {
    return (
      <div className="w-full max-w-[820px] mx-auto px-4 sm:px-6 py-6 space-y-4">
        <AlertBanner variant="error" title="Unable to open course">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <div className="flex items-center gap-2">
              {typeof onRetry === 'function' && (
                <Button variant="secondary" size="sm" onClick={onRetry}>
                  <ArrowCounterClockwise className="w-3.5 h-3.5" weight="bold" />
                  <span>Retry</span>
                </Button>
              )}
              {typeof onBackToCourses === 'function' && (
                <Button variant="secondary" size="sm" onClick={onBackToCourses}>
                  <ArrowLeft className="w-3.5 h-3.5" weight="bold" />
                  <span>Back to Courses</span>
                </Button>
              )}
            </div>
          </div>
        </AlertBanner>
      </div>
    );
  }

  if (!loading && !courseDetail) {
    return (
      <div className="w-full max-w-[820px] mx-auto px-4 sm:px-6 py-6">
        <EmptyState
          icon={BookOpen}
          title="Course not selected"
          description="Select a topic course from the catalog to begin."
          action={
            typeof onBackToCourses === 'function' ? (
              <Button variant="secondary" size="sm" onClick={onBackToCourses}>
                Back to Courses
              </Button>
            ) : null
          }
        />
      </div>
    );
  }

  const courseKey = courseDetail
    ? `${courseDetail.course_id || courseDetail.track_id}:${initialUnitId || 'default'}`
    : 'loading';

  return (
    <div className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 bg-[#F3EFE6] text-[#111317]">
      <SkeletonHandoff loading={loading && !courseDetail} variant="courseRoom">
        {courseDetail ? (
          <TopicCourseRoomInner
            key={courseKey}
            user={user}
            courseDetail={courseDetail}
            onBackToCourses={onBackToCourses}
            onOpenDashboard={onOpenDashboard}
            onLaunchLab={onLaunchLab}
            onSubmitExam={onSubmitExam}
            onOpenNextCourse={onOpenNextCourse}
            initialUnitId={initialUnitId}
            codeFontSize={effectiveFontSize}
            codeLineWrap={effectiveLineWrap}
          />
        ) : null}
      </SkeletonHandoff>
    </div>
  );
}
