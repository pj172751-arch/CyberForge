import React, { useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  CheckCircle,
  Clock,
  Compass,
  Cube,
  Trophy,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { AlertBanner, Button } from '../../components/ui/primitives';
import { ArchivalArtBackdrop, SkeletonHandoff } from '../../components/ui/microSpells';
import {
  getLastCourse,
  readCalibrationDismissed,
  writeCalibrationDismissed,
} from '../../shared/api/sessionSync';
import CourseCatalogView from './CourseCatalogView';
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
  onLaunchLab,
  onOpenCalibration,
  onOpen3DRange,
  loading = false,
  error = '',
  onRetry,
}) {
  const role = String(user?.role || 'attacker').toLowerCase() === 'defender' ? 'defender' : 'attacker';
  const palette = getRolePalette(role);
  const [levelFilter, setLevelFilter] = useState('all');
  const [calibrationDismissed, setCalibrationDismissed] = useState(() =>
    readCalibrationDismissed(user)
  );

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

  const showNoviceBanner =
    !loading &&
    !calibrationDismissed &&
    metrics.labsCleared === 0 &&
    metrics.completedCourses === 0 &&
    typeof onOpenCalibration === 'function';

  const aiSpotlightCourse = useMemo(() => {
    const safeCourses = Array.isArray(courses) ? courses : [];
    const liveAi = safeCourses.find(
      (c) => !isUpcomingCourse(c) && String(c?.target_engine || '').trim().toLowerCase() === 'ai'
    );
    if (liveAi) return liveAi;
    return safeCourses.find((c) => String(c?.target_engine || '').trim().toLowerCase() === 'ai') || null;
  }, [courses]);

  function handleDismissCalibration() {
    writeCalibrationDismissed(user, true);
    setCalibrationDismissed(true);
  }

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
                            'h-full transition-all duration-300',
                            activeCompleted ? 'bg-[#047857]' : palette.accentBar,
                          ].join(' ')}
                          style={{ width: `${activeProgressPct}%` }}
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

                    {typeof onOpen3DRange === 'function' && (
                      <button
                        type="button"
                        onClick={onOpen3DRange}
                        className={[
                          'inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7]/70 transition-colors',
                          'focus-visible:outline-none focus-visible:ring-2',
                          palette.ringClass,
                        ].join(' ')}
                      >
                        <Compass className="w-4 h-4 shrink-0" weight="regular" />
                        <span>3D Range</span>
                      </button>
                    )}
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

        {showNoviceBanner && (
          <div className="bg-[#FAF8F3] border border-[#D8D2C5] rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] text-[#1C1F26] text-pretty">
              New here? Take a 2-minute baseline check or jump straight into Course 00.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="secondary" size="sm" onClick={() => onOpenCalibration?.()}>
                <span>2-Min Baseline Check</span>
                <ArrowRight className="w-3.5 h-3.5" weight="bold" />
              </Button>
              <button
                type="button"
                onClick={handleDismissCalibration}
                aria-label="Dismiss baseline check banner"
                className="p-1.5 rounded text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]"
              >
                <X className="w-4 h-4" weight="bold" />
              </button>
            </div>
          </div>
        )}

        {aiSpotlightCourse && (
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
                  Engine 3 · AI &amp; Agents Live
                </span>
                <span className="font-bold text-[#111317]">{getCourseCode(aiSpotlightCourse)}</span>
                <span className="px-2 py-0.5 rounded border border-[#111317]/15 bg-[#F3EFE6] text-[#1C1F26]">
                  AI Range :8083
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

      {/* Zone 3: Topic Course Grid */}
      <CourseCatalogView
        courses={courses}
        levelFilter={levelFilter}
        onLevelFilterChange={setLevelFilter}
        onSelectCourse={onSelectCourse}
        onLaunchLab={onLaunchLab}
        loading={loading}
        role={role}
      />
        </div>
      </SkeletonHandoff>
    </div>
  );
}
