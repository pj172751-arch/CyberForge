import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowRight,
  BookOpen,
  CaretDown,
  CaretRight,
  Compass,
  Crosshair,
  Detective,
  Flask,
  Lightning,
  ShieldCheck,
  Sparkle,
} from '@phosphor-icons/react';
import { Badge, Button } from '../ui/primitives';
import { ArchivalShutterCard } from '../ui/kinetic';
import {
  getLastCourse,
  getLastLab,
  getUserScopedKey,
  setLastCourse,
} from '../../shared/api/sessionSync';

function resolveModuleKeyFromKnown(ch, sortedKnownKeys) {
  const segments = String(ch?.dvwa_page_ref || '')
    .toLowerCase()
    .split(/[/?]+/)
    .filter(Boolean);
  for (const key of sortedKnownKeys) {
    if (segments.includes(key)) {
      return key;
    }
  }
  return 'custom';
}

function getCourseShortTag(course) {
  const match = String(course?.title || '').match(/(?:Track\s+[IVX]+|Course\s+\d+\.\d+)/i);
  return match ? match[0].toUpperCase() : `COURSE ${course?.track_order ?? 1}`;
}

function formatModuleLabel(modKey, upcomingTitles = {}) {
  if (upcomingTitles && upcomingTitles[modKey]) return upcomingTitles[modKey];
  return String(modKey || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function LearningPathMap({
  user = null,
  role = 'attacker',
  roadmap = null,
  tracks = [],
  challenges = [],
  summaryMap,
  stats,
  masteryProfile = null,
  experienceLens = 'scratch',
  onSelectLens = null,
  onSelectChallenge,
  onContinueMission,
  onOpenTour,
  onOpenDojo = null,
  onOpenRecall = null,
  mysteryMode = false,
  onToggleMystery = null,
}) {
  const navigate = useNavigate();
  const isAttacker = role === 'attacker';
  const path0DismissedKey = getUserScopedKey('cf_path0_dismissed', user) || 'cf_path0_dismissed';
  const [selectedCourseId, setSelectedCourseId] = useState(() => getLastCourse(user));
  const [otherPathsOpen, setOtherPathsOpen] = useState(null);
  const [path0Dismissed, setPath0Dismissed] = useState(() => {
    try {
      return window.localStorage.getItem(path0DismissedKey) === '1';
    } catch {
      return false;
    }
  });

  const activeAccentText = isAttacker ? 'text-[#D92D20]' : 'text-[#1E40AF]';

  const moduleCards = useMemo(() => {
    const merged = { ...(roadmap?.module_cards || {}) };
    for (const tr of tracks || []) {
      if (tr?.module_meta) {
        for (const [k, v] of Object.entries(tr.module_meta)) {
          merged[k] = { ...(merged[k] || {}), ...v, module_key: k };
        }
      }
    }
    return merged;
  }, [roadmap, tracks]);

  const sortedKnownKeys = useMemo(
    () => Object.keys(moduleCards).sort((a, b) => b.length - a.length),
    [moduleCards]
  );

  const challengeByModule = useMemo(() => {
    const map = new Map();
    for (const ch of challenges || []) {
      const mod = resolveModuleKeyFromKnown(ch, sortedKnownKeys);
      if (mod !== 'custom' && !map.has(mod)) {
        map.set(mod, ch);
      }
    }
    return map;
  }, [challenges, sortedKnownKeys]);

  const coursesById = useMemo(() => {
    const map = new Map();
    const apiCourses = Array.isArray(roadmap?.courses) ? roadmap.courses : [];
    const tracksById = new Map((tracks || []).map((t) => [t.track_id, t]));

    for (const c of apiCourses) {
      const trackMatch = tracksById.get(c.track_id);
      const items = (c.modules || [])
        .map((m) => challengeByModule.get(m))
        .filter(Boolean);
      map.set(c.track_id, {
        ...c,
        module_meta: trackMatch?.module_meta || {},
        items,
      });
    }

    for (const tr of tracks || []) {
      if (!map.has(tr.track_id)) {
        const items = (tr.modules || [])
          .map((m) => challengeByModule.get(m))
          .filter(Boolean);
        map.set(tr.track_id, {
          ...tr,
          status: 'live',
          path_id: tr.path_id || 'path_1_classic_web',
          items,
        });
      }
    }

    const assignedIds = new Set();
    for (const course of map.values()) {
      if (
        course.status === 'live' &&
        course.target_engine !== 'client' &&
        course.path_id !== 'path_4_capstones'
      ) {
        for (const ch of course.items || []) {
          assignedIds.add(ch.challenge_id);
        }
      }
    }
    const unassigned = (challenges || []).filter((ch) => !assignedIds.has(ch.challenge_id));
    if (unassigned.length > 0) {
      map.set('track_custom', {
        track_id: 'track_custom',
        track_order: 99,
        path_id: 'path_1_classic_web',
        title: 'Custom Range Scenarios',
        subtitle: 'Additional instructor-authored targets configured in PostgreSQL.',
        difficulty: 'Custom',
        estimated_mins: unassigned.length * 15,
        target_engine: 'dvwa',
        language: 'php',
        status: 'live',
        modules: [],
        module_meta: {},
        items: unassigned,
      });
    }
    return map;
  }, [roadmap, tracks, challenges, challengeByModule]);

  const allPaths = useMemo(() => {
    if (Array.isArray(roadmap?.paths) && roadmap.paths.length > 0) {
      return roadmap.paths.map((p) => {
        const courseObjs = (p.courses || [])
          .map((cid) => coursesById.get(cid))
          .filter(Boolean);
        if (p.path_id === 'path_1_classic_web' && coursesById.has('track_custom')) {
          courseObjs.push(coursesById.get('track_custom'));
        }
        return { ...p, courseObjs };
      });
    }
    const fallbackCourses = Array.from(coursesById.values()).filter((c) => c.items?.length > 0);
    if (fallbackCourses.length === 0) return [];
    return [
      {
        path_id: 'path_1_classic_web',
        path_order: 1,
        belt_label: 'Core Practitioner',
        title: 'Path 1 · Classic Web Exploitation & Hardening',
        subtitle: 'All live DVWA attack and defense tracks.',
        status: 'live',
        courseObjs: fallbackCourses,
      },
    ];
  }, [roadmap, coursesById]);

  const experienceLenses = useMemo(
    () => (Array.isArray(roadmap?.experience_lenses) ? roadmap.experience_lenses : []),
    [roadmap]
  );

  const activeLensObj = useMemo(
    () =>
      experienceLenses.find((l) => l.id === experienceLens) ||
      experienceLenses[0] ||
      null,
    [experienceLenses, experienceLens]
  );

  const { spotlightPaths, otherPaths } = useMemo(() => {
    const spotlightSet = new Set(activeLensObj?.spotlight_paths || []);
    if (spotlightSet.size === 0) {
      return { spotlightPaths: allPaths, otherPaths: [] };
    }
    const primary = allPaths.filter((p) => spotlightSet.has(p.path_id));
    const secondary = allPaths.filter((p) => !spotlightSet.has(p.path_id));
    return {
      spotlightPaths: primary.length > 0 ? primary : allPaths,
      otherPaths: primary.length > 0 ? secondary : [],
    };
  }, [allPaths, activeLensObj]);

  const totalModules = challenges.length;
  const completedModules = isAttacker ? stats?.solved || 0 : stats?.verified || 0;
  const progressPct = totalModules > 0 ? Math.round((completedModules / totalModules) * 100) : 0;

  const decaySummary = masteryProfile?.decay_counts || roadmap?.decay_summary || {};
  const reviewDueOrFadingCount =
    Number(decaySummary.review_due || 0) + Number(decaySummary.fading || 0);

  const activeCourse = useMemo(() => {
    if (selectedCourseId && coursesById.has(selectedCourseId)) {
      return coursesById.get(selectedCourseId);
    }
    const visibleCourses = spotlightPaths.flatMap((p) => p.courseObjs || []);
    if (completedModules === 0 && !path0Dismissed && coursesById.has('course_0_foundations')) {
      return coursesById.get('course_0_foundations');
    }
    const firstIncompleteLive = visibleCourses.find(
      (c) =>
        c.status === 'live' &&
        (c.items || []).some((ch) => {
          const sum = summaryMap?.get(ch.challenge_id);
          return isAttacker ? !sum?.solved : !sum?.verified;
        })
    );
    if (firstIncompleteLive) return firstIncompleteLive;
    const firstLive = visibleCourses.find((c) => c.status === 'live' && c.items?.length > 0);
    return firstLive || visibleCourses[0] || Array.from(coursesById.values())[0] || null;
  }, [selectedCourseId, coursesById, spotlightPaths, completedModules, path0Dismissed, summaryMap, isAttacker]);

  const activePath = useMemo(
    () => allPaths.find((p) => p.path_id === activeCourse?.path_id) || allPaths[0] || null,
    [allPaths, activeCourse]
  );

  const challengeIndexMap = useMemo(() => {
    const map = new Map();
    let idx = 1;
    for (const course of coursesById.values()) {
      if (
        course.status !== 'live' ||
        course.target_engine === 'client' ||
        course.path_id === 'path_4_capstones'
      ) {
        continue;
      }
      for (const ch of course.items || []) {
        if (!map.has(ch.challenge_id)) {
          map.set(ch.challenge_id, String(idx).padStart(2, '0'));
          idx += 1;
        }
      }
    }
    return map;
  }, [coursesById]);

  const lastLab = useMemo(() => getLastLab(user), [user]);
  const resumeChallenge = useMemo(() => {
    if (!lastLab?.challengeId) return null;
    return (challenges || []).find((ch) => String(ch.challenge_id) === String(lastLab.challengeId)) || null;
  }, [lastLab, challenges]);

  const activeInOtherPaths = Boolean(
    selectedCourseId &&
      otherPaths.some((p) => (p.courseObjs || []).some((c) => c.track_id === selectedCourseId))
  );
  const showOtherPaths = otherPathsOpen !== null ? otherPathsOpen : activeInOtherPaths;

  function handleSelectCourse(courseId) {
    setSelectedCourseId(courseId);
    setLastCourse(user, courseId);
  }

  function dismissPath0() {
    setPath0Dismissed(true);
    try {
      window.localStorage.setItem(path0DismissedKey, '1');
    } catch {
      // Ignore storage failures
    }
    const track1 = coursesById.get('track_1_injection');
    if (track1) handleSelectCourse(track1.track_id);
  }

  function renderCourseRow(course) {
    const isSelected = activeCourse?.track_id === course.track_id;
    const isFoundations = course.track_id === 'course_0_foundations';
    const isUpcoming = course.status === 'upcoming_m3a' || course.status === 'upcoming_m3b';
    const isCapstone = course.path_id === 'path_4_capstones';
    const items = course.items || [];
    const solvedCount = items.filter((ch) => {
      const sum = summaryMap?.get(ch.challenge_id);
      return isAttacker ? Boolean(sum?.solved) : Boolean(sum?.verified);
    }).length;
    const fadingCount = (course.modules || []).filter((m) => {
      const d = moduleCards[m]?.decay_status || course.module_meta?.[m]?.decay_status;
      return d === 'review_due' || d === 'fading';
    }).length;

    return (
      <button
        key={course.track_id}
        type="button"
        onClick={() => handleSelectCourse(course.track_id)}
        aria-current={isSelected ? 'true' : undefined}
        className={[
          'w-full text-left px-4 py-3 transition-colors flex flex-col gap-1.5 border-l-2',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#111317]',
          isSelected
            ? isAttacker
              ? 'bg-[#EAE4D7]/80 border-l-[#D92D20]'
              : 'bg-[#EAE4D7]/80 border-l-[#1E40AF]'
            : 'bg-[#FAF8F3] border-l-transparent hover:bg-[#EAE4D7]/45',
        ].join(' ')}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-[14px] font-bold text-[#111317] leading-snug">
            {course.title}
          </span>
          {isUpcoming ? (
            <Badge variant="neutral" className="shrink-0">
              {course.status === 'upcoming_m3a' ? 'M3A' : 'M3B'}
            </Badge>
          ) : isFoundations ? (
            <Badge variant="cobalt" className="shrink-0">
              4 Labs
            </Badge>
          ) : isCapstone ? (
            <Badge variant="amber" className="shrink-0">
              Blind
            </Badge>
          ) : (
            <span
              className={[
                'font-mono text-xs font-bold tabular-nums shrink-0',
                isSelected ? activeAccentText : 'text-[#111317]',
              ].join(' ')}
            >
              {solvedCount}/{items.length}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-xs font-mono text-[#4B5260]">
          <span className="truncate">
            ~{course.estimated_mins || 30}m · {course.difficulty}
          </span>
          {fadingCount > 0 && (
            <span className="text-[#92400E] font-semibold shrink-0">
              {fadingCount} fading
            </span>
          )}
        </div>
      </button>
    );
  }

  function renderPathBlock(pathItem) {
    return (
      <div key={pathItem.path_id} className="border-b border-[#111317]/12 last:border-b-0">
        <div className="px-4 py-2.5 bg-[#EAE4D7]/45 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-mono uppercase tracking-wider font-semibold text-[#4B5260] truncate">
              {pathItem.belt_label}
            </div>
            <div className="text-[13px] font-bold text-[#111317] truncate">
              {pathItem.title}
            </div>
          </div>
          {pathItem.status === 'upcoming_m3a' && <Badge variant="neutral">M3A</Badge>}
          {pathItem.status === 'upcoming_m3b' && <Badge variant="neutral">M3B</Badge>}
        </div>
        <div className="divide-y divide-[#111317]/10">
          {(pathItem.courseObjs || []).map(renderCourseRow)}
        </div>
      </div>
    );
  }

  const showPath0Primary = completedModules === 0 && !path0Dismissed;
  const foundationsLabs = Array.isArray(roadmap?.foundations?.labs)
    ? roadmap.foundations.labs
    : [];

  return (
    <div className="lg:h-full lg:min-h-0 flex flex-col gap-4 min-w-0 max-w-full">
      {/* Clean 2-Zone Editorial Header */}
      <section className="shrink-0 rounded-lg bg-[#FAF8F3] border border-[#111317]/15 px-5 py-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 min-w-0 max-w-full">
        {/* Left Zone: Title + Compact Progress + 3-Lens Experience Selector */}
        <div className="space-y-2.5 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#111317] leading-tight">
              OWASP &amp; Modern AppSec{' '}
              <span
                className={`font-editorial italic font-normal text-[28px] sm:text-[30px] leading-none ${activeAccentText}`}
              >
                Curriculum Roadmap
              </span>
            </h1>
            <Badge variant="ink" className="font-mono tabular-nums">
              {completedModules}/{totalModules} ({progressPct}%)
            </Badge>
            {masteryProfile && (
              <Badge variant={isAttacker ? 'red' : 'cobalt'} className="font-mono tabular-nums">
                {masteryProfile.belt} · Trust {masteryProfile.trust_score}/100
              </Badge>
            )}
            {resumeChallenge && (
              <button
                type="button"
                onClick={() => {
                  if (lastLab?.path) {
                    navigate(lastLab.path);
                  } else {
                    onSelectChallenge?.(resumeChallenge);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EAE4D7] hover:bg-[#EAE4D7]/80 border border-[#111317]/20 text-xs font-mono font-semibold text-[#111317] transition-colors max-w-[260px]"
                title={`Resume ${resumeChallenge.title}`}
              >
                <span className="truncate">
                  Resume: {mysteryMode ? `Target #${resumeChallenge.challenge_id}` : lastLab?.title || resumeChallenge.title}
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" weight="bold" />
              </button>
            )}
          </div>

          {experienceLenses.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <div
                role="radiogroup"
                aria-label="Experience lens"
                className="inline-flex flex-wrap items-center p-1 rounded-md bg-[#EAE4D7] border border-[#111317]/15 gap-1"
              >
                {experienceLenses.map((lens) => {
                  const active = (activeLensObj?.id || 'scratch') === lens.id;
                  return (
                    <button
                      key={lens.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onSelectLens?.(lens.id)}
                      className={[
                        'px-3 py-1 rounded text-xs font-semibold transition-colors',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]',
                        active
                          ? 'bg-[#111317] text-[#FAF8F3]'
                          : 'text-[#1C1F26] hover:bg-[#FAF8F3]/70',
                      ].join(' ')}
                    >
                      {lens.label}
                    </button>
                  );
                })}
              </div>
              {activeLensObj?.headline && (
                <span className="text-[13px] text-[#4B5260]">{activeLensObj.headline}</span>
              )}
            </div>
          )}
        </div>

        {/* Right Zone: 1 State-Driven Primary CTA + Quiet Separated Secondary Controls */}
        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          {showPath0Primary && typeof onOpenDojo === 'function' ? (
            <Button
              type="button"
              variant={isAttacker ? 'attacker' : 'defender'}
              size="sm"
              onClick={() => onOpenDojo('labs')}
            >
              <BookOpen className="w-4 h-4" weight="bold" />
              <span>Start Path 0 Foundations</span>
              <ArrowRight className="w-4 h-4" weight="bold" />
            </Button>
          ) : (
            <Button
              type="button"
              variant={isAttacker ? 'attacker' : 'defender'}
              size="sm"
              onClick={onContinueMission}
            >
              {isAttacker ? (
                <Crosshair className="w-4 h-4" weight="bold" />
              ) : (
                <ShieldCheck className="w-4 h-4" weight="bold" />
              )}
              <span>Resume Next Lab</span>
              <ArrowRight className="w-4 h-4" weight="bold" />
            </Button>
          )}

          {typeof onOpenRecall === 'function' && reviewDueOrFadingCount > 0 && (
            <button
              type="button"
              onClick={() => onOpenRecall(null)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md bg-[#B45309]/12 border border-[#B45309]/40 text-xs font-semibold text-[#92400E] hover:bg-[#B45309]/20 transition-colors"
            >
              <Lightning className="w-3.5 h-3.5 text-[#B45309]" weight="bold" />
              <span>{reviewDueOrFadingCount} Skills Fading · 60s Refresh</span>
            </button>
          )}

          <span aria-hidden="true" className="hidden sm:block h-5 w-px bg-[#111317]/15" />

          <div className="flex items-center gap-1 flex-wrap">
            {typeof onOpenRecall === 'function' && reviewDueOrFadingCount === 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => onOpenRecall(null)}>
                <Lightning className="w-4 h-4 text-[#B45309]" weight="bold" />
                <span>60s Recall</span>
              </Button>
            )}
            {typeof onOpenDojo === 'function' && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenDojo('placement')}
              >
                <Compass className="w-4 h-4 text-[#4B5260]" weight="regular" />
                <span>2-Min Placement</span>
              </Button>
            )}
            {typeof onToggleMystery === 'function' && (
              <Button
                type="button"
                variant={mysteryMode ? 'primary' : 'ghost'}
                size="sm"
                onClick={onToggleMystery}
                title="Mask vulnerability category and classify the unknown target by CWE"
              >
                <Detective className="w-4 h-4" weight={mysteryMode ? 'fill' : 'regular'} />
                <span>{mysteryMode ? 'Mystery: ON' : 'Mystery'}</span>
              </Button>
            )}
            {typeof onOpenTour === 'function' && (
              <Button type="button" variant="ghost" size="sm" onClick={onOpenTour}>
                <span>3D Hub</span>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Single-Frame Two-Column Curriculum Atlas */}
      <div className="flex-1 lg:min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0">
        {/* Left Rail: 2-Level Paths -> Courses Navigation */}
        <aside
          aria-label="Curriculum paths and courses"
          className="lg:col-span-4 min-w-0 max-w-full bg-[#FAF8F3] border border-[#111317]/15 rounded-lg flex flex-col lg:min-h-0 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[#111317]/15 bg-[#EAE4D7]/55 flex items-center justify-between gap-2 shrink-0">
            <h2 className="text-[15px] font-bold text-[#111317]">Learning Paths</h2>
            <span className="text-xs font-mono font-semibold text-[#4B5260] tabular-nums">
              {allPaths.length} Paths
            </span>
          </div>

          <div className="flex-1 lg:min-h-0 overflow-y-auto">
            {spotlightPaths.map(renderPathBlock)}

            {otherPaths.length > 0 && (
              <div className="border-t border-[#111317]/15">
                <button
                  type="button"
                  onClick={() => setOtherPathsOpen(!showOtherPaths)}
                  className="w-full px-4 py-3 bg-[#F3EFE6] hover:bg-[#EAE4D7]/70 flex items-center justify-between gap-2 text-xs font-mono font-semibold text-[#4B5260] transition-colors"
                >
                  <span>
                    Additional &amp; Upcoming Paths ({otherPaths.length})
                  </span>
                  {showOtherPaths ? (
                    <CaretDown className="w-4 h-4" weight="bold" />
                  ) : (
                    <CaretRight className="w-4 h-4" weight="bold" />
                  )}
                </button>
                {showOtherPaths && otherPaths.map(renderPathBlock)}
              </div>
            )}
          </div>
        </aside>

        {/* Right Stage: Path 0 Overview | Live Modules | M3A/M3B Syllabus | Capstone */}
        <section
          aria-label={activeCourse ? activeCourse.title : 'Curriculum stage'}
          className="lg:col-span-8 min-w-0 max-w-full bg-[#FAF8F3] border border-[#111317]/15 rounded-lg flex flex-col lg:min-h-0 overflow-hidden relative"
        >
          {!activeCourse ? (
            <div className="flex-1 flex items-center justify-center p-8 text-[15px] text-[#4B5260]">
              Loading live curriculum roadmap...
            </div>
          ) : (
            <>
              <div className="px-5 py-4 border-b border-[#111317]/15 bg-[#EAE4D7]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono uppercase tracking-wider font-semibold text-[#4B5260]">
                      {activePath?.belt_label || getCourseShortTag(activeCourse)}
                    </span>
                    <span aria-hidden="true" className="text-[#4B5260]">
                      ·
                    </span>
                    <span className="text-xs font-mono text-[#4B5260]">
                      ~{activeCourse.estimated_mins || 30}m ·{' '}
                      {(activeCourse.language || 'php').toUpperCase()}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-[#111317] leading-tight">
                    {activeCourse.title}
                  </h2>
                  <p className="text-[14px] text-[#4B5260] text-pretty">
                    {activeCourse.subtitle}
                  </p>
                </div>

                {activeCourse.status === 'live' && activeCourse.items?.length > 0 && (
                  <Badge variant="neutral" className="shrink-0 font-mono tabular-nums">
                    {
                      activeCourse.items.filter((ch) => {
                        const sum = summaryMap?.get(ch.challenge_id);
                        return isAttacker ? Boolean(sum?.solved) : Boolean(sum?.verified);
                      }).length
                    }{' '}
                    / {activeCourse.items.length} {isAttacker ? 'Solved' : 'Verified'}
                  </Badge>
                )}
              </div>

              <div className="flex-1 lg:min-h-0 overflow-y-auto p-5 space-y-5">
                {/* Path 0: Interactive Foundations Micro-Labs */}
                {activeCourse.track_id === 'course_0_foundations' ? (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15">
                      <div className="space-y-1">
                        <div className="text-[15px] font-bold text-[#111317]">
                          Zero-Setup Interactive Foundations
                        </div>
                        <p className="text-[13.5px] text-[#4B5260]">
                          Practice reading HTTP wires, taint pipelines, blocklist collapses, and
                          tier diffs directly in your browser.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {typeof onOpenDojo === 'function' && (
                          <>
                            <Button
                              type="button"
                              variant={isAttacker ? 'attacker' : 'defender'}
                              size="sm"
                              onClick={() => onOpenDojo('labs')}
                            >
                              <Flask className="w-4 h-4" weight="bold" />
                              <span>Launch Micro-Labs</span>
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => onOpenDojo('placement')}
                            >
                              <span>2-Min Placement</span>
                            </Button>
                          </>
                        )}
                        {completedModules === 0 && !path0Dismissed && (
                          <Button type="button" variant="ghost" size="sm" onClick={dismissPath0}>
                            Skip to Track I
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {foundationsLabs.map((lab) => (
                        <button
                          key={lab.id}
                          type="button"
                          onClick={() => onOpenDojo?.('labs', lab.id)}
                          className="p-4 sm:p-5 rounded-xl bg-[#FAF8F3] border border-[#111317]/15 hover:border-[#111317]/35 text-left transition-colors flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-[#4B5260]">
                              {lab.id}
                            </span>
                            <Badge variant="amber">{lab.badge}</Badge>
                          </div>
                          <div className="space-y-1">
                            <h3 className="text-[15.5px] font-bold text-[#111317]">{lab.title}</h3>
                            <p className="text-[13.5px] text-[#4B5260] leading-snug">
                              {lab.summary}
                            </p>
                          </div>
                          <div className="pt-2 border-t border-[#111317]/12 flex items-center justify-between text-xs font-mono text-[#4B5260]">
                            <span>~{lab.estimated_mins}m · Interactive</span>
                            <span className={`font-semibold ${activeAccentText}`}>Open Lab &rarr;</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : activeCourse.status === 'upcoming_m3a' ||
                  activeCourse.status === 'upcoming_m3b' ? (
                  /* Path 2 & Path 3: Honest Archival Syllabus Preview */
                  <div className="space-y-4">
                    <div className="p-4 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="cobalt">
                            {activeCourse.status === 'upcoming_m3a'
                              ? 'Scheduled · Milestone 3A'
                              : 'Scheduled · Milestone 3B'}
                          </Badge>
                          <span className="text-xs font-mono text-[#4B5260]">
                            Engine: {activeCourse.target_engine}
                          </span>
                        </div>
                        <p className="text-[13.5px] text-[#1C1F26] leading-relaxed">
                          Interactive target containers for this path are slated for the next
                          curriculum expansion. Preview the module syllabus below.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {(activeCourse.modules || []).map((modKey, idx) => (
                        <div
                          key={modKey}
                          className="p-4 sm:p-5 rounded-xl bg-[#F3EFE6]/70 border border-[#111317]/15 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-[#4B5260]">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <Badge variant="neutral">
                              {activeCourse.status === 'upcoming_m3a' ? 'M3A Planned' : 'M3B Planned'}
                            </Badge>
                          </div>
                          <h3 className="text-[15.5px] font-bold text-[#111317] leading-snug">
                            {formatModuleLabel(modKey, roadmap?.upcoming_module_titles)}
                          </h3>
                          <div className="pt-2 border-t border-[#111317]/10 text-xs font-mono text-[#4B5260]">
                            {activeCourse.language} · {activeCourse.difficulty}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : activeCourse.path_id === 'path_4_capstones' ? (
                  /* Path 4: Mystery Blind Assessment Capstone */
                  <div className="space-y-5">
                    <div className="p-5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Detective className="w-5 h-5 text-[#B45309]" weight="fill" />
                          <h3 className="text-[16px] font-bold text-[#111317]">
                            Unguided Blind Classification Capstone
                          </h3>
                        </div>
                        <Badge variant="amber">No Category Spoilers</Badge>
                      </div>
                      <p className="text-[14px] text-[#1C1F26] leading-relaxed">
                        Mystery Capstone strips vulnerability titles, OWASP categories, and taint
                        primers. Trace raw target handlers, probe HTTP wire behavior, classify the
                        CWE from source evidence, and unlock cross-stack remediation transfer.
                      </p>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        {activeCourse.items?.[0] && (
                          <Button
                            type="button"
                            variant={isAttacker ? 'attacker' : 'defender'}
                            size="sm"
                            onClick={() => {
                              onSelectChallenge?.(activeCourse.items[0], { forceMystery: true });
                            }}
                          >
                            <Sparkle className="w-4 h-4" weight="bold" />
                            <span>Launch Blind Capstone</span>
                            <ArrowRight className="w-4 h-4" weight="bold" />
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {(activeCourse.items || []).map((ch, idx) => {
                        const modKey = resolveModuleKeyFromKnown(ch, sortedKnownKeys);
                        const meta = moduleCards[modKey] || {};
                        const summary = summaryMap?.get(ch.challenge_id);
                        const isDone = isAttacker ? Boolean(summary?.solved) : Boolean(summary?.verified);
                        const idxNum = String(idx + 1).padStart(2, '0');
                        const maskedChallenge = !isDone
                          ? {
                              ...ch,
                              title: `Capstone Target #${idxNum}`,
                              vulnerability_type: 'Unknown CWE',
                              dvwa_page_ref: '/target/handler/',
                            }
                          : ch;
                        return (
                          <ArchivalShutterCard
                            key={ch.challenge_id}
                            indexNum={idxNum}
                            challenge={maskedChallenge}
                            role={role}
                            trackTag="CAPSTONE"
                            contextText={
                              isDone
                                ? meta.summary || ch.vulnerability_type
                                : 'Inspect blind handler source and HTTP wire responses inside Lab Studio to diagnose this CWE.'
                            }
                            estimatedMins={meta.estimated_mins}
                            language={meta.language}
                            decayStatus={meta.decay_status}
                            isDone={isDone}
                            isInProgress={!isDone && (summary?.count || 0) > 0}
                            solvedTiers={summary?.solvedTiers}
                            latestLevel={summary?.latest?.security_level_applied}
                            onLaunch={() => {
                              onSelectChallenge?.(ch, { forceMystery: true });
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* Path 1 Live Course Grid + Course Topic Rewind Strip */
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {(activeCourse.items || []).map((ch) => {
                        const modKey = resolveModuleKeyFromKnown(ch, sortedKnownKeys);
                        const meta =
                          activeCourse.module_meta?.[modKey] || moduleCards[modKey] || {};
                        const summary = summaryMap?.get(ch.challenge_id);
                        const isDone = isAttacker ? Boolean(summary?.solved) : Boolean(summary?.verified);
                        const idxNum = challengeIndexMap.get(ch.challenge_id) || '01';
                        const displayChallenge =
                          mysteryMode && !isDone
                            ? {
                                ...ch,
                                title: `Mystery Target #${idxNum}`,
                                vulnerability_type: 'Unknown CWE',
                                dvwa_page_ref: '/target/handler/',
                              }
                            : ch;

                        return (
                          <ArchivalShutterCard
                            key={ch.challenge_id}
                            indexNum={idxNum}
                            challenge={displayChallenge}
                            role={role}
                            trackTag={
                              mysteryMode && !isDone ? 'MYSTERY' : getCourseShortTag(activeCourse)
                            }
                            contextText={
                              mysteryMode && !isDone
                                ? 'Inspect blind handler source and probe responses inside Lab Studio to diagnose this vulnerability.'
                                : meta.summary ||
                                  `${ch.vulnerability_type} handler ready for live verification.`
                            }
                            estimatedMins={meta.estimated_mins}
                            language={meta.language}
                            decayStatus={meta.decay_status}
                            isDone={isDone}
                            isInProgress={!isDone && (summary?.count || 0) > 0}
                            solvedTiers={summary?.solvedTiers}
                            latestLevel={summary?.latest?.security_level_applied}
                            onLaunch={() => onSelectChallenge?.(ch)}
                          />
                        );
                      })}
                    </div>

                    {activeCourse.rewind_recap && (
                      <div className="p-4 sm:p-5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Lightning className="w-4 h-4 text-[#B45309]" weight="bold" />
                            <h3 className="text-[15px] font-bold text-[#111317]">
                              Course Topic Rewind
                            </h3>
                          </div>
                          {typeof onOpenRecall === 'function' && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                onOpenRecall(activeCourse.rewind_recap.drill_modules || [])
                              }
                            >
                              <Lightning className="w-4 h-4 text-[#B45309]" weight="bold" />
                              <span>Launch Course Rewind Drill</span>
                            </Button>
                          )}
                        </div>
                        <ul className="space-y-1.5 text-[13.5px] text-[#1C1F26] leading-relaxed list-disc pl-5">
                          {(activeCourse.rewind_recap.summary_points || []).map((pt) => (
                            <li key={pt}>{pt}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
