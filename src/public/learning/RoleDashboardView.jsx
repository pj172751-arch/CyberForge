import React, { useMemo } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  CheckCircle,
  Clock,
  Cube,
  Trophy,
  WarningCircle,
} from '@phosphor-icons/react';
import { AlertBanner, Button } from '../../components/ui/primitives';
import { ArchivalArtBackdrop, SkeletonHandoff } from '../../components/ui/microSpells';
import { getLastCourse } from '../../shared/api/sessionSync';
import {
  formatEngineLabel,
  getCourseCode,
  getCourseLabCounts,
  getRolePalette,
  isCourseCompleted,
  isCourseExamPassed,
  isCourseFading,
  isUpcomingCourse,
  LEVEL_LABELS,
  normalizeCourseLevel,
} from './learningUtils';

const PATH_SUMMARIES = [
  { key: 'foundation', label: 'Path 0 · Foundations', match: (c) => c.status === 'foundation' || /^[ad]00/i.test(String(c.course_id || '')) },
  { key: 'dvwa', label: 'Path 1 · Web Security', match: (c) => String(c.target_engine || '').toLowerCase() === 'dvwa' },
  { key: 'modern', label: 'Path 2 · API Security', match: (c) => String(c.target_engine || '').toLowerCase() === 'modern' },
  { key: 'ai', label: 'Path 3 · AI & Agents', match: (c) => String(c.target_engine || '').toLowerCase() === 'ai' },
];

function pickActiveCourse(courses, user, totalLabsCleared, completedCourses) {
  const safeCourses = Array.isArray(courses) ? courses : [];
  const runnable = safeCourses.filter((c) => !isUpcomingCourse(c));
  if (runnable.length === 0) return null;

  const isFreshNovice = totalLabsCleared === 0 && completedCourses === 0;
  if (isFreshNovice) {
    const foundation = runnable.find(
      (c) =>
        c.status === 'foundation' ||
        /^[ad]00/i.test(String(c.course_id || c.course_code || ''))
    );
    if (foundation) return foundation;
  }

  const lastId = getLastCourse(user);
  if (lastId) {
    const lastMatch = runnable.find(
      (c) => (c.course_id || c.track_id) === lastId && !isCourseCompleted(c)
    );
    if (lastMatch) return lastMatch;
  }

  return runnable.find((c) => !isCourseCompleted(c)) || runnable[runnable.length - 1];
}

export default function RoleDashboardView({
  user,
  summary,
  courses = [],
  onSelectCourse,
  onOpenCourses,
  loading = false,
  error = '',
  onRetry,
}) {
  const role = String(user?.role || 'attacker').toLowerCase() === 'defender' ? 'defender' : 'attacker';
  const palette = getRolePalette(role);

  const metrics = useMemo(() => {
    const safeCourses = Array.isArray(courses) ? courses : [];
    const activeCourses = safeCourses.filter((c) => !isUpcomingCourse(c));
    const computedCompleted = activeCourses.filter((c) => isCourseCompleted(c)).length;
    const computedCleared = safeCourses.reduce(
      (sum, c) => sum + getCourseLabCounts(c).completedLabs,
      0
    );
    const computedTotalLabs = safeCourses.reduce(
      (sum, c) => sum + getCourseLabCounts(c).totalLabs,
      0
    );

    const completedCourses = Number.isFinite(Number(summary?.completed_courses))
      ? Number(summary.completed_courses)
      : computedCompleted;
    const totalCourses = Number.isFinite(Number(summary?.total_courses))
      ? Number(summary.total_courses)
      : activeCourses.length;
    const labsCleared = Number.isFinite(Number(summary?.labs_cleared))
      ? Number(summary.labs_cleared)
      : computedCleared;
    const totalLabs = Number.isFinite(Number(summary?.total_labs))
      ? Number(summary.total_labs)
      : computedTotalLabs;

    const fadingCourses = safeCourses.filter((c) => isCourseFading(c));
    const dueCourse = summary?.due_course_id
      ? safeCourses.find((c) => (c.course_id || c.track_id) === summary.due_course_id) ||
        fadingCourses[0]
      : fadingCourses[0] || null;
    const fadingCount = Number.isFinite(Number(summary?.fading_count))
      ? Number(summary.fading_count)
      : fadingCourses.length;

    return {
      completedCourses,
      totalCourses,
      labsCleared,
      totalLabs,
      fadingCount,
      dueCourse,
      beltLabel:
        summary?.belt_label ||
        summary?.rank ||
        (palette.isDefender ? 'Blue Team Track' : 'Red Team Track'),
    };
  }, [courses, summary, palette.isDefender]);

  const activeCourse = useMemo(
    () => pickActiveCourse(courses, user, metrics.labsCleared, metrics.completedCourses),
    [courses, user, metrics.labsCleared, metrics.completedCourses]
  );

  const activeCounts = activeCourse ? getCourseLabCounts(activeCourse) : { completedLabs: 0, totalLabs: 0 };
  const activeExamPassed = activeCourse ? isCourseExamPassed(activeCourse) : false;
  const activeCompleted = activeCourse ? isCourseCompleted(activeCourse) : false;
  const activeInProgress =
    Boolean(activeCourse) && !activeCompleted && (activeCounts.completedLabs > 0 || activeExamPassed);

  const activeProgressPct = activeCourse
    ? activeCounts.totalLabs > 0
      ? Math.round(
          ((activeCounts.completedLabs + (activeExamPassed ? 1 : 0)) /
            (activeCounts.totalLabs + 1)) *
            100
        )
      : activeExamPassed
        ? 100
        : 0
    : 0;

  const isFreshLearner = metrics.labsCleared === 0 && metrics.completedCourses === 0;

  const firstLiveCourse = useMemo(() => {
    const safeCourses = Array.isArray(courses) ? courses : [];
    return (
      safeCourses.find(
        (c) =>
          !isUpcomingCourse(c) &&
          String(c?.target_engine || '').toLowerCase() === 'dvwa' &&
          getCourseLabCounts(c).totalLabs > 0
      ) || null
    );
  }, [courses]);

  const pathCounts = useMemo(() => {
    const safeCourses = Array.isArray(courses) ? courses : [];
    return PATH_SUMMARIES.map((p) => {
      const matched = safeCourses.filter(p.match);
      const done = matched.filter((c) => isCourseCompleted(c)).length;
      return {
        ...p,
        count: matched.length,
        done,
        firstCourse: matched[0] || null,
      };
    });
  }, [courses]);

  const academyCourses = useMemo(() => {
    if (!palette.isDefender) return [];
    return (Array.isArray(courses) ? courses : []).filter((c) => c?.course_format === 'academy_v2');
  }, [courses, palette.isDefender]);

  const aiSpotlightCourse = useMemo(() => {
    const safeCourses = Array.isArray(courses) ? courses : [];
    const liveAi = safeCourses.find(
      (c) => !isUpcomingCourse(c) && String(c?.target_engine || '').trim().toLowerCase() === 'ai'
    );
    if (liveAi) return liveAi;
    return safeCourses.find((c) => String(c?.target_engine || '').trim().toLowerCase() === 'ai') || null;
  }, [courses]);

  return (
    <div className="cf-paper-grain w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 space-y-8 bg-[#F3EFE6] text-[#111317]">
      {error && (
        <AlertBanner variant="error" title="Unable to load learning roadmap">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            {typeof onRetry === 'function' && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                <ArrowCounterClockwise className="w-3.5 h-3.5" weight="bold" />
                <span>Retry</span>
              </Button>
            )}
          </div>
        </AlertBanner>
      )}

      <SkeletonHandoff loading={loading && !activeCourse} variant="dashboard">
        <div className="relative z-10 space-y-8">
          {/* Zone 1: Continue Learning Hero Card */}
          <section aria-label="Continue learning">
            {activeCourse ? (
              <div className="bg-[#FAF8F3] border border-[#D8D2C5] cf-ao-card cf-studio-wash rounded-lg flex items-stretch overflow-hidden">
                <div className="p-6 flex-1 min-w-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                  <div className="space-y-3 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                      <span className={['px-2 py-0.5 rounded border font-bold uppercase', palette.accentPill].join(' ')}>
                        Continue Learning
                      </span>
                      <span className="font-bold text-[#111317]">{getCourseCode(activeCourse)}</span>
                      <span className="text-[#4B5260]">
                        {LEVEL_LABELS[normalizeCourseLevel(activeCourse)]}
                      </span>
                      <span className="text-[#4B5260]">{formatEngineLabel(activeCourse)}</span>
                      {activeCourse.estimated_mins ? (
                        <span className="inline-flex items-center gap-1 text-[#4B5260] tabular-nums">
                          <Clock className="w-3.5 h-3.5" weight="regular" />
                          {activeCourse.estimated_mins} mins
                        </span>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <h1 className="text-2xl font-bold text-[#111317] leading-tight text-balance">
                        {activeCourse.title}
                      </h1>
                      {activeCourse.subtitle && (
                        <p className="text-[15px] text-[#4B5260] leading-relaxed max-w-[65ch] text-pretty">
                          {activeCourse.subtitle}
                        </p>
                      )}
                    </div>

                    <div className="max-w-md space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#4B5260]">
                        <span>
                          {activeCounts.totalLabs > 0
                            ? `${activeCounts.completedLabs}/${activeCounts.totalLabs} Live Labs`
                            : 'Foundations Module'}
                        </span>
                        <span>
                          {activeExamPassed ? 'Mini-Exam Passed' : 'Mini-Exam Pending'}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#EAE4D7] overflow-hidden">
                        <div
                          className={[
                            'h-full w-full origin-left transition-transform duration-300 motion-reduce:transition-none',
                            activeCompleted ? 'bg-[#047857]' : palette.accentBar,
                          ].join(' ')}
                          style={{ transform: `scaleX(${Math.max(0, Math.min(100, activeProgressPct)) / 100})` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <Button
                      variant={palette.buttonVariant}
                      size="lg"
                      onClick={() => onSelectCourse?.(activeCourse)}
                    >
                      <span>
                        {activeCompleted
                          ? 'Review Course'
                          : activeInProgress
                            ? 'Continue Course'
                            : 'Start Course'}
                      </span>
                      <ArrowRight className="w-4 h-4" weight="bold" />
                    </Button>
                  </div>
                </div>

                <ArchivalArtBackdrop
                  src="/assets/art/archival-header-plate.jpg"
                  alt=""
                  tone="light"
                  className="hidden md:block w-56 shrink-0 rounded-r-lg opacity-80 border-l border-[#111317]/10"
                />
              </div>
            ) : null}
          </section>

      {/* Zone 2: Calm Belt & Review Status Row + Optional Novice Calibration Banner */}
      <section aria-label="Progress and review status" className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#FAF8F3] border border-[#D8D2C5] cf-ao-card cf-ao-card-interactive cf-studio-wash rounded-lg px-5 py-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-bold uppercase text-[#4B5260]">
                Completed Courses
              </span>
              <Trophy className="w-4 h-4 text-[#4B5260]" weight="regular" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl font-extrabold tabular-nums text-[#111317] leading-none">
                {metrics.completedCourses}
              </span>
              <span className="text-xs font-mono tabular-nums text-[#4B5260]">
                / {metrics.totalCourses}
              </span>
            </div>
            <div className="text-xs font-medium text-[#4B5260] truncate">{metrics.beltLabel}</div>
          </div>

          <div className="bg-[#FAF8F3] border border-[#D8D2C5] cf-ao-card cf-ao-card-interactive cf-studio-wash rounded-lg px-5 py-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-bold uppercase text-[#4B5260]">
                Live Labs Cleared
              </span>
              <Cube className={['w-4 h-4', palette.accentText].join(' ')} weight="regular" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl font-extrabold tabular-nums text-[#111317] leading-none">
                {metrics.labsCleared}
              </span>
              <span className="text-xs font-mono tabular-nums text-[#4B5260]">
                / {metrics.totalLabs}
              </span>
            </div>
            <div className="text-xs font-medium text-[#4B5260]">
              {palette.isDefender ? 'Verified target patches' : 'Verified live exploits'}
            </div>
          </div>

          <div className="bg-[#FAF8F3] border border-[#D8D2C5] cf-ao-card cf-ao-card-interactive cf-studio-wash rounded-lg px-5 py-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-bold uppercase text-[#4B5260]">
                Skills Fading / Review
              </span>
              {metrics.dueCourse ? (
                <WarningCircle className="w-4 h-4 text-[#B45309]" weight="bold" />
              ) : (
                <CheckCircle className="w-4 h-4 text-[#047857]" weight="bold" />
              )}
            </div>

            {metrics.dueCourse ? (
              <>
                <div className="text-sm font-bold text-[#111317] truncate">
                  {metrics.fadingCount > 1
                    ? `${metrics.fadingCount} topics due`
                    : metrics.dueCourse.title}
                </div>
                <button
                  type="button"
                  onClick={() => onSelectCourse?.(metrics.dueCourse, { initialUnit: 'exam' })}
                  className={[
                    'inline-flex items-center gap-1.5 text-xs font-semibold text-[#92400E] hover:text-[#111317] text-left transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2',
                    palette.ringClass,
                  ].join(' ')}
                >
                  <span>Open {getCourseCode(metrics.dueCourse)} Mini-Exam</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" weight="bold" />
                </button>
              </>
            ) : (
              <>
                <div className="text-base font-bold text-[#047857]">All Topics Fresh</div>
                <div className="text-xs font-medium text-[#4B5260]">
                  No decaying lab modules due
                </div>
              </>
            )}
          </div>
        </div>

        {isFreshLearner && (
          <div className="bg-[#FAF8F3] border border-[#D8D2C5] cf-ao-card rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-mono font-bold uppercase text-[#111317]">
                First 10 Minutes · Quickstart Path
              </div>
              <span className="text-xs font-mono text-[#4B5260]">
                Recommended sequence for new operators
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => activeCourse && onSelectCourse?.(activeCourse)}
                className="text-left p-3.5 rounded-md bg-[#F3EFE6] hover:bg-[#EAE4D7] border border-[#D8D2C5] transition-colors space-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]"
              >
                <div className="text-xs font-mono font-bold text-[#111317]">1. Foundations</div>
                <div className="text-sm font-semibold text-[#111317]">
                  Start {activeCourse ? getCourseCode(activeCourse) : palette.isDefender ? 'D00' : 'A00'}
                </div>
                <p className="text-xs text-[#4B5260]">Learn source-to-sink basics in 5 minutes.</p>
              </button>

              <button
                type="button"
                onClick={() => firstLiveCourse && onSelectCourse?.(firstLiveCourse)}
                className="text-left p-3.5 rounded-md bg-[#F3EFE6] hover:bg-[#EAE4D7] border border-[#D8D2C5] transition-colors space-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]"
              >
                <div className="text-xs font-mono font-bold text-[#111317]">2. First Live Lab</div>
                <div className="text-sm font-semibold text-[#111317]">
                  {firstLiveCourse ? `${getCourseCode(firstLiveCourse)} · Web Security Lab` : 'Web Security Lab'}
                </div>
                <p className="text-xs text-[#4B5260]">Practice on real isolated web handlers.</p>
              </button>

              <button
                type="button"
                onClick={() => activeCourse && onSelectCourse?.(activeCourse, { initialUnit: 'exam' })}
                className="text-left p-3.5 rounded-md bg-[#F3EFE6] hover:bg-[#EAE4D7] border border-[#D8D2C5] transition-colors space-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]"
              >
                <div className="text-xs font-mono font-bold text-[#111317]">3. Topic Mini-Exam</div>
                <div className="text-sm font-semibold text-[#111317]">Verify Mastery</div>
                <p className="text-xs text-[#4B5260]">Pass the 3-question check to unlock momentum.</p>
              </button>
            </div>
          </div>
        )}

        {!isFreshLearner && aiSpotlightCourse && (
          <div className="relative bg-[#FAF8F3] border border-[#D8D2C5] cf-ao-card cf-ao-card-interactive cf-studio-wash rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-4 overflow-hidden">
            <img
              src="/assets/art/ai-course-vellum-plate.jpg"
              alt=""
              loading="lazy"
              decoding="async"
              className="pointer-events-none select-none absolute right-0 top-0 h-full w-64 object-cover opacity-[0.16]"
            />
            <span aria-hidden="true" className="pointer-events-none select-none absolute top-1.5 left-2 font-mono text-xs leading-none text-[#111317]/30">+</span>
            <span aria-hidden="true" className="pointer-events-none select-none absolute bottom-1.5 right-2 font-mono text-xs leading-none text-[#111317]/30">+</span>

            <div className="relative z-10 space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-[#047857]/35 bg-[#047857]/10 text-[#047857] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#047857]" />
                  AI &amp; Agents Live
                </span>
                <span className="font-bold text-[#111317]">{getCourseCode(aiSpotlightCourse)}</span>
                <span className="px-2 py-0.5 rounded border border-[#111317]/15 bg-[#F3EFE6] text-[#1C1F26]">
                  AI &amp; Agent Lab
                </span>
              </div>
              <div className="text-base font-bold text-[#111317] text-balance">
                {aiSpotlightCourse.title}
              </div>
              {aiSpotlightCourse.subtitle && (
                <p className="text-[13.5px] text-[#4B5260] max-w-[65ch] text-pretty">
                  {aiSpotlightCourse.subtitle}
                </p>
              )}
            </div>

            <div className="relative z-10 shrink-0">
              <Button
                variant={palette.buttonVariant}
                size="sm"
                onClick={() => onSelectCourse?.(aiSpotlightCourse)}
                className="active:scale-[0.97]"
              >
                <span>Open {getCourseCode(aiSpotlightCourse)} AI Track</span>
                <ArrowRight className="w-3.5 h-3.5" weight="bold" />
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* Zone 2B: Beginner Defense Academy Sequential Band (Defender Only) */}
      {academyCourses.length > 0 && (
        <section
          aria-label="Beginner Defense Academy"
          className="bg-[#FAF8F3] border border-[#1D4ED8]/25 cf-ao-card rounded-lg p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#1D4ED8]">
                Beginner Defense Academy · {academyCourses.length} Courses
              </div>
              <h2 className="text-lg font-bold text-[#111317]">
                Learn triage, allowlists, and patch craft before live targets
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#4B5260]">
              {academyCourses.filter((c) => isCourseCompleted(c)).length}/{academyCourses.length} complete
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {academyCourses.map((c, idx) => {
              const done = isCourseCompleted(c);
              return (
                <button
                  key={c.course_id}
                  type="button"
                  onClick={() => onSelectCourse?.(c)}
                  className={[
                    'text-left rounded-md border p-3.5 space-y-1.5 transition-colors cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-2',
                    palette.ringClass,
                    done
                      ? 'bg-[#047857]/[0.07] border-[#047857]/35 hover:bg-[#047857]/[0.12]'
                      : 'bg-[#F3EFE6] border-[#D8D2C5] hover:bg-[#EAE4D7]',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-mono font-bold">
                    <span className="text-[#1D4ED8]">
                      Step {idx + 1} · {getCourseCode(c)}
                    </span>
                    {done && <CheckCircle className="w-3.5 h-3.5 text-[#047857]" weight="bold" />}
                  </div>
                  <div className="text-[13px] font-bold text-[#111317] leading-snug line-clamp-2">
                    {String(c.title || '').replace(/^Academy \d+ · /, '')}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[#4B5260]">
                    {c.estimated_mins || 15} mins · 6 beats
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Zone 3: Compact Curriculum Directory Strip (Full Catalog lives at /courses) */}
      <section aria-label="Curriculum directory" className="bg-[#FAF8F3] border border-[#D8D2C5] cf-ao-card rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#111317]">Curriculum Directory</h2>
            <p className="text-sm text-[#4B5260]">
              Browse every course by track and difficulty in the dedicated Course Catalog.
            </p>
          </div>
          {typeof onOpenCourses === 'function' && (
            <Button variant="secondary" size="sm" onClick={onOpenCourses}>
              <span>Browse All {metrics.totalCourses} Courses</span>
              <ArrowRight className="w-3.5 h-3.5" weight="bold" />
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {pathCounts.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => (p.firstCourse ? onSelectCourse?.(p.firstCourse) : onOpenCourses?.())}
              className={[
                'text-left rounded-md bg-[#F3EFE6] hover:bg-[#EAE4D7] border border-[#D8D2C5] px-4 py-3 transition-colors space-y-1',
                'focus-visible:outline-none focus-visible:ring-2',
                palette.ringClass,
              ].join(' ')}
            >
              <div className="text-xs font-mono font-bold text-[#111317] truncate">{p.label}</div>
              <div className="text-xs font-mono tabular-nums text-[#4B5260]">
                {p.done}/{p.count} courses complete
              </div>
            </button>
          ))}
        </div>
      </section>
        </div>
      </SkeletonHandoff>
    </div>
  );
}
