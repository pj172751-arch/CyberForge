import React, { useMemo } from 'react';
import { BookOpen, CheckCircle, Code, Cube, Flask, SealCheck } from '@phosphor-icons/react';
import { readCourseUnitProgress } from '../../shared/api/sessionSync';
import { getCourseCode, getCourseLabs, getRolePalette, isCourseExamPassed } from './learningUtils';

function getLabTitle(lab) {
  return String(lab?.title || lab?.module_key || `Target #${lab?.challenge_id ?? '?'}`);
}

function SidebarGroup({ icon: Icon, label, count, accentText, children }) {
  return (
    <section className="space-y-1">
      <h3 className="px-2 flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[#4B5260]">
        <Icon className={['w-3.5 h-3.5 shrink-0', accentText].join(' ')} weight="bold" />
        <span className="flex-1">{label}</span>
        <span className="tabular-nums">{count}</span>
      </h3>
      <ul className="space-y-0.5">{children}</ul>
    </section>
  );
}

function SidebarRow({ active, done, title, meta, onClick, palette }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? 'true' : undefined}
        className={[
          'w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left text-[13px] font-medium transition-colors',
          'focus-visible:outline-none focus-visible:ring-2',
          palette.ringClass,
          active
            ? 'bg-[#EAE4D7] text-[#111317] font-semibold'
            : 'text-[#1C1F26] hover:bg-[#EAE4D7]/60',
        ].join(' ')}
      >
        <span className="flex-1 min-w-0 truncate">{title}</span>
        {meta ? <span className="text-xs font-mono text-[#4B5260] shrink-0">{meta}</span> : null}
        {done ? (
          <CheckCircle className="w-3.5 h-3.5 shrink-0 text-[#047857]" weight="fill" aria-label="Completed" />
        ) : null}
      </button>
    </li>
  );
}

/**
 * Collapsible left rail shown beside the 50/50 lab workbench: Concept, Walkthrough,
 * Linked Labs and Mini-Exam for the course the learner launched from.
 */
export default function CourseFocusSidebar({
  user,
  courseDetail,
  loading = false,
  activeChallengeId = null,
  onOpenUnit,
  onSelectLab,
}) {
  const role = String(user?.role || '').toLowerCase() === 'defender' ? 'defender' : 'attacker';
  const palette = getRolePalette(role);
  const courseId = courseDetail?.course_id || courseDetail?.track_id || null;

  const completedUnits = useMemo(() => {
    if (!courseId) return new Set();
    return new Set(readCourseUnitProgress(user, courseId).completedUnits);
    // Re-read whenever the learner navigates between labs in the same course.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, courseId, activeChallengeId]);

  const sections = Array.isArray(courseDetail?.lesson_sections) ? courseDetail.lesson_sections : [];
  const concepts = sections.filter((s) => s?.kind === 'concept');
  const walkthroughs = sections.filter((s) => s?.kind === 'code_walkthrough');
  const sandboxes = Array.isArray(courseDetail?.foundation_labs) ? courseDetail.foundation_labs : [];
  const labs = getCourseLabs(courseDetail);
  const hasExam = Boolean(courseDetail?.mini_exam && Array.isArray(courseDetail.mini_exam.questions));

  return (
    <aside
      id="cf-course-focus-sidebar"
      aria-label="Course focus navigation"
      className="w-full lg:w-[256px] shrink-0 bg-[#FAF8F3] border border-[#111317]/15 rounded-lg flex flex-col lg:min-h-0 max-h-[40dvh] lg:max-h-none overflow-y-auto"
    >
      {loading && !courseDetail ? (
        <div className="p-4 space-y-3 animate-pulse" aria-busy="true" aria-label="Loading course syllabus">
          <div className="h-4 w-20 rounded bg-[#EAE4D7]" />
          <div className="h-5 w-3/4 rounded bg-[#EAE4D7]" />
          <div className="h-3 w-full rounded bg-[#EAE4D7]" />
          <div className="h-3 w-5/6 rounded bg-[#EAE4D7]" />
        </div>
      ) : !courseDetail ? null : (
        <>
          <div className="px-4 py-3 border-b border-[#111317]/15 space-y-0.5 shrink-0">
            <div className="text-xs font-mono font-bold uppercase tabular-nums text-[#4B5260]">
              {getCourseCode(courseDetail)}
            </div>
            <div className="text-[15px] font-bold text-[#111317] leading-snug text-balance">
              {courseDetail.title}
            </div>
          </div>
          <div className="p-2 space-y-3">
            {concepts.length > 0 && (
              <SidebarGroup icon={BookOpen} label="Concept" count={concepts.length} accentText={palette.accentText}>
                {concepts.map((sec) => (
                  <SidebarRow
                    key={sec.id}
                    title={sec.title || 'Concept'}
                    done={completedUnits.has(sec.id)}
                    palette={palette}
                    onClick={() => onOpenUnit?.(sec.id)}
                  />
                ))}
              </SidebarGroup>
            )}
            {sandboxes.length > 0 && (
              <SidebarGroup icon={Flask} label="Sandboxes" count={sandboxes.length} accentText={palette.accentText}>
                {sandboxes.map((flab) => (
                  <SidebarRow
                    key={flab.id}
                    title={flab.title || flab.id}
                    meta={flab.id || flab.badge || 'Drill'}
                    done={completedUnits.has(`sandbox:${flab.id}`)}
                    palette={palette}
                    onClick={() => onOpenUnit?.(`sandbox:${flab.id}`)}
                  />
                ))}
              </SidebarGroup>
            )}
            {walkthroughs.length > 0 && (
              <SidebarGroup icon={Code} label="Walkthrough" count={walkthroughs.length} accentText={palette.accentText}>
                {walkthroughs.map((sec) => (
                  <SidebarRow
                    key={sec.id}
                    title={sec.title || 'Code Walkthrough'}
                    done={completedUnits.has(sec.id)}
                    palette={palette}
                    onClick={() => onOpenUnit?.(sec.id)}
                  />
                ))}
              </SidebarGroup>
            )}
            {labs.length > 0 && (
              <SidebarGroup icon={Cube} label="Linked Labs" count={labs.length} accentText={palette.accentText}>
                {labs.map((lab) => (
                  <SidebarRow
                    key={lab.challenge_id ?? lab.module_key}
                    title={getLabTitle(lab)}
                    done={Boolean(lab.completed || lab.solved || lab.verified)}
                    active={String(lab.challenge_id) === String(activeChallengeId)}
                    palette={palette}
                    onClick={() => onSelectLab?.(lab)}
                  />
                ))}
              </SidebarGroup>
            )}
            {hasExam && (
              <SidebarGroup icon={SealCheck} label="Mini-Exam" count={1} accentText={palette.accentText}>
                <SidebarRow
                  title="Topic Mini-Exam"
                  done={isCourseExamPassed(courseDetail) || completedUnits.has('exam')}
                  palette={palette}
                  onClick={() => onOpenUnit?.('exam')}
                />
              </SidebarGroup>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
