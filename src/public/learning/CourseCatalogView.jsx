import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle, Clock, Compass, Cube } from '@phosphor-icons/react';
import { Button, EmptyState } from '../../components/ui/primitives';
import { ArchivalArtBackdrop, SkeletonHandoff, TabPillGlide } from '../../components/ui/microSpells';
import {
  formatEngineLabel,
  getCourseCode,
  getCourseIndustryTag,
  getCourseLabCounts,
  getNextUnfinishedLab,
  getRolePalette,
  isCourseCompleted,
  isCourseExamPassed,
  isUpcomingCourse,
  LEVEL_LABELS,
  LEVEL_ORDER,
  normalizeCourseLevel,
} from './learningUtils';

const FILTER_OPTIONS = ['all', ...LEVEL_ORDER];
const FILTER_TAB_ITEMS = FILTER_OPTIONS.map((opt) => ({
  id: opt,
  label: LEVEL_LABELS[opt],
}));

function CourseCard({ course, role, onSelectCourse, onLaunchLab }) {
  const palette = getRolePalette(role);
  const level = normalizeCourseLevel(course);
  const levelLabel = LEVEL_LABELS[level] || 'Beginner';
  const upcoming = isUpcomingCourse(course);
  const engineLabel = formatEngineLabel(course);
  const industryTag = getCourseIndustryTag(course);
  const isAiCourse = String(course?.target_engine || '').trim().toLowerCase() === 'ai';
  const { completedLabs, totalLabs } = getCourseLabCounts(course);
  const examPassed = isCourseExamPassed(course);
  const completed = isCourseCompleted(course);
  const inProgress = !upcoming && !completed && (completedLabs > 0 || examPassed);
  const nextLab = !upcoming ? getNextUnfinishedLab(course) : null;

  const statusToken = upcoming
    ? 'Upcoming'
    : examPassed
      ? 'Exam Passed'
      : totalLabs > 0
        ? `${completedLabs}/${totalLabs} Labs`
        : 'Foundation';

  const statusTokenClass = upcoming
    ? 'bg-[#B45309]/10 text-[#92400E] border-[#B45309]/30'
    : examPassed
      ? 'bg-[#047857]/10 text-[#047857] border-[#047857]/30'
      : 'bg-[#EAE4D7] text-[#1C1F26] border-[#111317]/15';

  const ctaLabel = upcoming
    ? 'Preview Syllabus'
    : completed
      ? 'Review'
      : inProgress
        ? 'Continue'
        : 'Start';

  const progressPct = upcoming
    ? 0
    : totalLabs > 0
      ? Math.round(((completedLabs + (examPassed ? 1 : 0)) / (totalLabs + 1)) * 100)
      : examPassed
        ? 100
        : 0;

  return (
    <article className="bg-[#FAF8F3] border border-[#D8D2C5] rounded-lg p-5 flex flex-col justify-between gap-4 transition-colors hover:border-[#111317]/35">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold uppercase tabular-nums text-[#4B5260]">
            {getCourseCode(course)}
          </span>
          {course?.estimated_mins ? (
            <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[#4B5260]">
              <Clock className="w-3.5 h-3.5 shrink-0" weight="regular" />
              {course.estimated_mins}m
            </span>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <h3 className="text-base font-bold text-[#111317] leading-snug text-balance">
            {course?.title}
          </h3>
          {course?.subtitle && (
            <p className="text-[14px] text-[#4B5260] leading-relaxed line-clamp-2 text-pretty">
              {course.subtitle}
            </p>
          )}
        </div>

        {upcoming ? (
          <div className="relative">
            <ArchivalArtBackdrop
              src="/assets/art/darkroom-blueprint-plate.jpg"
              alt=""
              tone="dark"
              className="h-24 rounded-md mb-3 border border-[#111317]/20"
            />
            <div className="pointer-events-none absolute inset-0 mb-3 p-3 flex flex-col justify-between">
              <span className="inline-flex self-start items-center px-2 py-0.5 rounded bg-[#0E1014]/85 border border-[#ECEFF4]/20 text-xs font-mono font-bold tracking-wider text-[#ECEFF4]">
                COMING SOON · AI &amp; AGENT LAB
              </span>
              <span className="text-xs font-mono text-[#E5E9F0]">
                AI &amp; MCP Security Track
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-[#EAE4D7] overflow-hidden">
              <div
                className={[
                  'h-full w-full origin-left transition-transform duration-300 motion-reduce:transition-none',
                  completed ? 'bg-[#047857]' : palette.accentBar,
                ].join(' ')}
                style={{ transform: `scaleX(${Math.max(0, Math.min(100, progressPct)) / 100})` }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-[#D8D2C5]/80 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center px-2 py-0.5 rounded border border-[#111317]/15 bg-[#F3EFE6] text-xs font-mono font-medium text-[#1C1F26]">
            {levelLabel}
          </span>
          <span
            className={[
              'inline-flex items-center px-2 py-0.5 rounded border text-xs font-mono font-medium',
              isAiCourse && !upcoming
                ? 'border-[#047857]/35 bg-[#047857]/10 text-[#047857]'
                : 'border-[#111317]/15 bg-[#F3EFE6] text-[#1C1F26]',
            ].join(' ')}
          >
            {engineLabel}
          </span>
          {industryTag && industryTag !== engineLabel && (
            <span className="inline-flex items-center px-2 py-0.5 rounded border border-[#111317]/15 bg-[#F3EFE6] text-xs font-mono font-medium text-[#1C1F26]">
              {industryTag}
            </span>
          )}
          <span
            className={[
              'inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-mono font-semibold tabular-nums',
              statusTokenClass,
            ].join(' ')}
          >
            {examPassed && !upcoming && (
              <CheckCircle className="w-3.5 h-3.5 shrink-0" weight="bold" />
            )}
            <span>{statusToken}</span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <Button
            variant={upcoming || completed ? 'secondary' : palette.buttonVariant}
            size="sm"
            onClick={() => onSelectCourse?.(course)}
            className="flex-1 justify-between"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" weight="bold" />
          </Button>

          {typeof onLaunchLab === 'function' && nextLab && (
            <button
              type="button"
              onClick={() => onLaunchLab(nextLab, course)}
              aria-label={`Launch live lab for ${course?.title}`}
              title="Open Focus Lab directly"
              className={[
                'inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-[#D8D2C5] bg-[#F3EFE6] hover:bg-[#EAE4D7] text-xs font-semibold text-[#111317] transition-colors shrink-0',
                'focus-visible:outline-none focus-visible:ring-2',
                palette.ringClass,
              ].join(' ')}
            >
              <Cube className="w-3.5 h-3.5 text-[#4B5260]" weight="regular" />
              <span>Lab</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function CourseCatalogView({
  courses = [],
  levelFilter = 'all',
  onLevelFilterChange,
  onSelectCourse,
  onLaunchLab,
  loading = false,
  role = 'attacker',
}) {
  const [internalFilter, setInternalFilter] = useState('all');
  const activeFilter = typeof onLevelFilterChange === 'function' ? levelFilter : internalFilter;
  const setFilter = (next) => {
    if (typeof onLevelFilterChange === 'function') {
      onLevelFilterChange(next);
    } else {
      setInternalFilter(next);
    }
  };

  const academyCourses = useMemo(() => {
    if (role !== 'defender') return [];
    if (activeFilter !== 'all' && activeFilter !== 'beginner') return [];
    return (Array.isArray(courses) ? courses : []).filter(
      (c) => c?.course_format === 'academy_v2'
    );
  }, [courses, role, activeFilter]);

  const groupedCourses = useMemo(() => {
    const academyIds = new Set(academyCourses.map((c) => c.course_id || c.track_id));
    const safeCourses = (Array.isArray(courses) ? courses : []).filter(
      (c) => !academyIds.has(c.course_id || c.track_id)
    );
    const filtered =
      activeFilter === 'all'
        ? safeCourses
        : safeCourses.filter((c) => normalizeCourseLevel(c) === activeFilter);

    const byLevel = new Map();
    for (const lvl of LEVEL_ORDER) byLevel.set(lvl, []);
    for (const course of filtered) {
      const lvl = normalizeCourseLevel(course);
      byLevel.get(lvl).push(course);
    }
    return LEVEL_ORDER.map((lvl) => ({
      level: lvl,
      label: LEVEL_LABELS[lvl],
      items: byLevel.get(lvl),
    })).filter((group) => group.items.length > 0);
  }, [courses, academyCourses, activeFilter]);

  const totalVisible = academyCourses.length + groupedCourses.reduce((sum, g) => sum + g.items.length, 0);

  return (
    <section aria-label="Topic course catalog" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-lg font-bold text-[#111317] text-balance">Topic Courses</h2>
          <p className="text-[14px] text-[#4B5260]">
            Structured modules from foundations to live classic, API, and AI targets.
          </p>
        </div>

        <TabPillGlide
          items={FILTER_TAB_ITEMS}
          activeId={activeFilter}
          onChange={setFilter}
          ariaLabel="Filter courses by difficulty level"
          size="sm"
          tone="ink"
        />
      </div>

      <SkeletonHandoff loading={loading && (!courses || courses.length === 0)} variant="cards">
        {totalVisible === 0 ? (
          <EmptyState
            icon={Compass}
            title="No courses match this level"
            description="Select another level filter to view available topic courses."
            action={
              activeFilter !== 'all' ? (
                <Button variant="secondary" size="sm" onClick={() => setFilter('all')}>
                  Show All Levels
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="space-y-7">
            {academyCourses.length > 0 && (
              <section
                aria-label="Beginner Defense Academy"
                className="rounded-xl border border-[#1D4ED8]/25 bg-[#FAF8F3] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#1D4ED8]">
                      Beginner Defense Academy · {academyCourses.length} Courses
                    </div>
                    <h3 className="text-base font-bold text-[#111317]">
                      Interactive 6-beat defensive training before live labs
                    </h3>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#4B5260]">
                    {academyCourses.filter((c) => isCourseCompleted(c)).length}/{academyCourses.length} complete
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                  {academyCourses.map((course) => (
                    <CourseCard
                      key={course.course_id || course.track_id}
                      course={course}
                      role={role}
                      onSelectCourse={onSelectCourse}
                      onLaunchLab={onLaunchLab}
                    />
                  ))}
                </div>
              </section>
            )}

            {groupedCourses.map((group) => (
              <div key={group.level} className="space-y-3">
                {activeFilter === 'all' && groupedCourses.length > 1 && (
                  <div className="flex items-center gap-3">
                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#4B5260]">
                      {group.label}
                    </h3>
                    <div className="h-px flex-1 bg-[#D8D2C5]" aria-hidden="true" />
                    <span className="text-xs font-mono tabular-nums text-[#4B5260]">
                      {group.items.length}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {group.items.map((course) => (
                    <CourseCard
                      key={course.course_id || course.track_id}
                      course={course}
                      role={role}
                      onSelectCourse={onSelectCourse}
                      onLaunchLab={onLaunchLab}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </SkeletonHandoff>
    </section>
  );
}
