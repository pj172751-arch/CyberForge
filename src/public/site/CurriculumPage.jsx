import React, { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from '@phosphor-icons/react';
import PublicSiteLayout from './PublicSiteLayout';
import { COURSES, OPEN_STANDARDS, START_LENSES } from './siteData';
import { RogueDroneSprite, ShieldWardSprite } from './CyberSprites';
import { usePageSeo } from './usePageSeo';

const LEVELS = ['All', 'Beginner', 'Intermediate', 'Advanced', 'Specialist'];
const ROLES = [
  { id: 'all', label: 'All (28)' },
  { id: 'attacker', label: 'Attacker (13)' },
  { id: 'defender', label: 'Defender (15)' },
];

export default function CurriculumPage({
  currentUser = null,
  defaultAuthLanding = '/dashboard',
  onPrefetchApp,
}) {
  const [activeLens, setActiveLens] = useState(null);
  const [roleFilter, setRoleFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('All');

  usePageSeo({
    title: 'Curriculum — 28 Red & Blue Team Courses | CyberForge',
    description:
      'Explore all 28 role-native cybersecurity courses across Beginner, Intermediate, Advanced, and Specialist tracks covering web, API, AI security, and the 4-course Beginner Defense Academy.',
    path: '/curriculum',
  });

  const handleSelectLens = (lensId) => {
    setActiveLens((prev) => (prev === lensId ? null : lensId));
    setRoleFilter('all');
    setLevelFilter('All');
  };

  const filteredCourses = useMemo(() => {
    return COURSES.filter((course) => {
      if (activeLens) {
        const lens = START_LENSES.find((l) => l.id === activeLens);
        if (lens && !lens.courseCodes.includes(course.code)) return false;
      }
      if (roleFilter !== 'all' && course.role_scope !== roleFilter) return false;
      if (levelFilter !== 'All' && course.level !== levelFilter) return false;
      return true;
    });
  }, [activeLens, roleFilter, levelFilter]);

  return (
    <PublicSiteLayout
      currentUser={currentUser}
      defaultAuthLanding={defaultAuthLanding}
      onPrefetchApp={onPrefetchApp}
    >
      <div className="cf-riso-paper">
        {/* Header */}
        <section className="border-b-2 border-[#004437] mx-auto max-w-[1360px] px-5 sm:px-8 pt-14 pb-12 sm:pt-20 sm:pb-14">
          <div className="max-w-[68ch] space-y-4">
            <p className="cf-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[#381932]">
              Full Syllabus · 13 Red + 15 Blue Courses
            </p>
            <h1 className="cf-display text-[42px] sm:text-[54px] leading-[1.03] text-[#004437] text-balance">
              28 courses from HTTP basics to AI agents.
            </h1>
            <p className="text-[17px] leading-relaxed text-[#2D5148]">
              Pick a starting lens below or filter by role and level. Every course pairs source walkthroughs, live labs, and a short exam.
            </p>
          </div>
        </section>

        {/* 3-Lens "Where Do I Start?" Presets */}
        <section className="mx-auto max-w-[1360px] px-5 sm:px-8 pt-12 pb-8 space-y-4">
          <p className="cf-mono text-[12px] font-semibold uppercase tracking-[0.06em] text-[#004437]">
            Where Do I Start?
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {START_LENSES.map((lens) => {
              const selected = activeLens === lens.id;
              return (
                <button
                  key={lens.id}
                  type="button"
                  onClick={() => handleSelectLens(lens.id)}
                  aria-pressed={selected}
                  className={[
                    'text-left p-5 border-2 cursor-pointer space-y-1.5',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]',
                    selected
                      ? 'bg-[#004437] text-[#FFF3E6] border-[#381932] shadow-[4px_4px_0_#381932]'
                      : 'bg-[#FFF3E6] text-[#0B2620] border-[#004437]/25 hover:border-[#004437]',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'cf-mono text-[12px] font-semibold',
                      selected ? 'text-[#B7F2E0]' : 'text-[#381932]',
                    ].join(' ')}
                  >
                    {lens.roleHint}
                  </span>
                  <h2
                    className={[
                      'cf-display text-[24px] leading-tight',
                      selected ? 'text-[#FFF3E6]' : 'text-[#004437]',
                    ].join(' ')}
                  >
                    {lens.label}
                  </h2>
                  <p
                    className={[
                      'text-[14px] leading-snug',
                      selected ? 'text-[#FFF3E6]' : 'text-[#2D5148]',
                    ].join(' ')}
                  >
                    {lens.subtitle}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Dual-Axis Role & Level Filters */}
        <section className="mx-auto max-w-[1360px] px-5 sm:px-8 pb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-y border-[#004437]/20 py-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by role">
              {ROLES.map((r) => {
                const active = roleFilter === r.id && !activeLens;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setActiveLens(null);
                      setRoleFilter(r.id);
                    }}
                    className={[
                      'px-3.5 py-1.5 cf-mono text-[12px] font-semibold border cursor-pointer transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]',
                      active
                        ? 'bg-[#381932] text-[#B7F2E0] border-[#381932]'
                        : 'bg-[#FFF3E6] text-[#0B2620] border-[#004437]/25 hover:border-[#004437]',
                    ].join(' ')}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by difficulty">
              {LEVELS.map((lvl) => {
                const active = levelFilter === lvl && !activeLens;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      setActiveLens(null);
                      setLevelFilter(lvl);
                    }}
                    className={[
                      'px-3 py-1.5 cf-mono text-[12px] font-semibold border cursor-pointer transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]',
                      active
                        ? 'bg-[#004437] text-[#FFF3E6] border-[#004437]'
                        : 'bg-transparent text-[#0B2620] border-[#004437]/25 hover:border-[#004437]',
                    ].join(' ')}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="cf-mono text-[12px] text-[#2D5148] mt-3">
            Showing {filteredCourses.length} of {COURSES.length} courses
            {activeLens ? ' (quick-start lens active, click again to clear)' : ''}
          </p>
        </section>

        {/* Course Catalog Grid */}
        <section className="mx-auto max-w-[1360px] px-5 sm:px-8 pb-16 sm:pb-20">
          {filteredCourses.length === 0 ? (
            <div className="cf-poster-frame bg-[#FFF3E6] p-10 text-center space-y-3">
              <p className="text-[16px] font-semibold text-[#004437]">
                No courses match that exact filter combination.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveLens(null);
                  setRoleFilter('all');
                  setLevelFilter('All');
                }}
                className="cf-btn-secondary px-4 py-2 text-[14px] font-semibold rounded-sm cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredCourses.map((course) => {
                const isRed = course.role_scope === 'attacker';
                const href = currentUser
                  ? `/courses/${course.course_id}`
                  : `/signup?role=${course.role_scope}&next=${encodeURIComponent(`/courses/${course.course_id}`)}`;
                return (
                  <Link
                    key={course.course_id}
                    to={href}
                    className="group cf-poster-frame bg-[#FFF3E6] p-6 flex flex-col justify-between gap-5 hover:border-[#004437] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={[
                            'cf-mono text-[12px] font-semibold px-2 py-0.5 border',
                            isRed
                              ? 'bg-[#381932] text-[#B7F2E0] border-[#381932]'
                              : 'bg-[#004437] text-[#FFF3E6] border-[#004437]',
                          ].join(' ')}
                        >
                          {course.code} · {isRed ? 'RED' : 'BLUE'}
                        </span>
                        {isRed ? <RogueDroneSprite size={24} /> : <ShieldWardSprite size={24} />}
                      </div>

                      <h3 className="text-[19px] font-bold leading-snug text-[#0B2620] group-hover:text-[#004437]">
                        {course.title}
                      </h3>
                      <p className="text-[14px] leading-relaxed text-[#2D5148]">
                        {course.subtitle}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[#004437]/15 flex items-center justify-between gap-2">
                      <span className="cf-mono text-[12px] text-[#2D5148]">
                        {course.level} · {course.estimated_mins}m
                      </span>
                      <span className="inline-flex items-center gap-1 cf-mono text-[12px] font-semibold text-[#004437]">
                        <span>Open</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" weight="bold" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Honest Open-Standard Alignment Strip */}
        <section className="cf-plum-blueprint border-t-2 border-[#004437] py-14 sm:py-16">
          <div className="mx-auto max-w-[1360px] px-5 sm:px-8 space-y-6">
            <div className="space-y-2">
              <p className="cf-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[#B7F2E0]">
                Syllabus Grounding
              </p>
              <h2 className="cf-display text-[30px] sm:text-[36px] text-[#FFF3E6]">
                Mapped to public security standards.
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {OPEN_STANDARDS.map((std) => (
                <div key={std.code} className="border border-[#B7F2E0]/25 bg-[#250F21] p-4 space-y-1.5">
                  <p className="cf-mono text-[12px] font-semibold text-[#B7F2E0]">{std.code}</p>
                  <p className="text-[13px] leading-snug text-[#FFF3E6]/85">{std.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </PublicSiteLayout>
  );
}
