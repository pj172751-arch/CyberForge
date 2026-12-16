import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Detective,
  Lightbulb,
  SidebarSimple,
} from '@phosphor-icons/react';
import { OriginAwareMenu } from '../../components/ui/microSpells';
import { getCourseCode, getRolePalette } from './learningUtils';

/**
 * Single quiet breadcrumb & control bar for Distraction-Free Lab Focus (`/studio/:id` & `/remediate/:id`).
 * Replaces the cramped MissionRibbon while keeping tier, mystery, sidebar, and hint toggles accessible.
 */
export default function FocusBreadcrumbBar({
  role = 'attacker',
  courseDetail = null,
  courseId = null,
  isBlindMystery = false,
  moduleLabel = '',
  tiers = [],
  activeTier = 'low',
  onTierChange,
  mysteryMode = false,
  onToggleMystery,
  showSidebarToggle = false,
  sidebarOpen = false,
  onToggleSidebar,
  hintsOpen = false,
  onToggleHints,
  hintsLabel = 'Hints',
  hintsSummary = null,
  onBack,
}) {
  const palette = getRolePalette(role);
  const [hintsMenuOpen, setHintsMenuOpen] = useState(false);
  const hintsAnchorRef = useRef(null);
  const backLabel = courseDetail?.title
    ? `Back to ${courseDetail.title}`
    : courseId
      ? 'Back to Course'
      : 'Back to Courses';
  const contextLabel = isBlindMystery
    ? 'Blind CWE Lab'
    : moduleLabel || (courseDetail ? 'Focus Lab' : '');
  const courseCode = courseDetail ? getCourseCode(courseDetail) : null;

  return (
    <div
      role="region"
      aria-label="Focus lab navigation"
      className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0"
    >
      <div className="flex items-center gap-2 min-w-0 flex-wrap">
        <button
          type="button"
          onClick={onBack}
          className={[
            'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-[#111317]/15 bg-[#F3EFE6] hover:bg-[#EAE4D7] text-xs font-semibold text-[#111317] transition-colors max-w-[260px]',
            'focus-visible:outline-none focus-visible:ring-2',
            palette.ringClass,
          ].join(' ')}
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" weight="bold" />
          <span className="truncate">{backLabel}</span>
        </button>

        {(courseCode || contextLabel) && (
          <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono text-[#4B5260] min-w-0">
            {courseCode && <span className="font-bold text-[#111317] shrink-0">{courseCode}</span>}
            {courseCode && contextLabel && <span aria-hidden="true">/</span>}
            {contextLabel && (
              <span
                className={[
                  'truncate max-w-[240px]',
                  isBlindMystery ? 'font-semibold text-[#92400E]' : '',
                ].join(' ')}
              >
                {contextLabel}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        {Array.isArray(tiers) && tiers.length > 0 && (
          <div
            role="group"
            aria-label="Target security tier"
            className="inline-flex items-center p-0.5 rounded-md bg-[#EAE4D7] border border-[#111317]/15"
          >
            {tiers.map((tier) => {
              const active = activeTier === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => onTierChange?.(tier.id)}
                  aria-pressed={active}
                  className={[
                    'px-2.5 py-1 rounded text-xs font-semibold inline-flex items-center gap-1 transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]',
                    active
                      ? `${palette.accentBar} text-[#FAF8F3]`
                      : 'text-[#1C1F26] hover:bg-[#FAF8F3]/70',
                  ].join(' ')}
                >
                  {tier.done && (
                    <CheckCircle
                      className={[
                        'w-3.5 h-3.5 shrink-0',
                        active ? 'text-[#FAF8F3]' : 'text-[#047857]',
                      ].join(' ')}
                      weight="fill"
                    />
                  )}
                  <span>{tier.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {typeof onToggleMystery === 'function' && (
          <button
            type="button"
            onClick={onToggleMystery}
            aria-pressed={mysteryMode}
            title="Toggle blind CWE classification challenge"
            className={[
              'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-semibold transition-colors',
              'focus-visible:outline-none focus-visible:ring-2',
              palette.ringClass,
              mysteryMode
                ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                : 'bg-[#F3EFE6] hover:bg-[#EAE4D7] border-[#111317]/20 text-[#111317]',
            ].join(' ')}
          >
            <Detective className="w-3.5 h-3.5 shrink-0" weight={mysteryMode ? 'fill' : 'regular'} />
            <span>{mysteryMode ? 'Mystery ON' : 'Mystery'}</span>
          </button>
        )}

        {typeof onToggleHints === 'function' && (
          <div className="relative">
            <button
              ref={hintsAnchorRef}
              type="button"
              onClick={() => {
                if (hintsSummary) {
                  setHintsMenuOpen((prev) => !prev);
                } else {
                  onToggleHints();
                }
              }}
              aria-expanded={hintsSummary ? hintsMenuOpen : undefined}
              aria-pressed={hintsSummary ? hintsOpen || hintsMenuOpen : hintsOpen}
              className={[
                'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-semibold transition-colors',
                'focus-visible:outline-none focus-visible:ring-2',
                palette.ringClass,
                hintsOpen || hintsMenuOpen
                  ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                  : 'bg-[#F3EFE6] hover:bg-[#EAE4D7] border-[#111317]/20 text-[#111317]',
              ].join(' ')}
            >
              <Lightbulb
                className="w-3.5 h-3.5 shrink-0"
                weight={hintsOpen || hintsMenuOpen ? 'fill' : 'regular'}
              />
              <span>{hintsLabel}</span>
            </button>

            {hintsSummary && (
              <OriginAwareMenu
                open={hintsMenuOpen}
                onClose={() => setHintsMenuOpen(false)}
                anchorRef={hintsAnchorRef}
                origin="top-right"
                ariaLabel={`${hintsLabel} summary`}
                className="w-80 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#111317]/15 pb-2">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#111317]">
                    <Lightbulb className="w-4 h-4 text-[#B45309] shrink-0" weight="bold" />
                    <span>{hintsSummary.title || 'Stage Intel'}</span>
                  </span>
                  {hintsSummary.badge && (
                    <span className="px-1.5 py-0.5 rounded bg-[#EAE4D7] border border-[#111317]/15 text-xs font-mono font-semibold text-[#111317]">
                      {hintsSummary.badge}
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-[#1C1F26] leading-relaxed text-pretty">
                  {hintsSummary.body}
                </p>
                <div className="pt-1 flex items-center justify-end gap-2 border-t border-[#111317]/12">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHintsMenuOpen(false);
                      onToggleHints();
                    }}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[#111317] hover:bg-[#1C1F26] text-xs font-semibold text-[#FAF8F3] transition-colors"
                  >
                    <span>{hintsSummary.actionLabel || 'Open Hints Panel'}</span>
                    <ArrowRight className="w-3.5 h-3.5" weight="bold" />
                  </button>
                </div>
              </OriginAwareMenu>
            )}
          </div>
        )}

        {showSidebarToggle && typeof onToggleSidebar === 'function' && (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-pressed={sidebarOpen}
            aria-controls="cf-course-focus-sidebar"
            className={[
              'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-semibold transition-colors',
              'focus-visible:outline-none focus-visible:ring-2',
              palette.ringClass,
              sidebarOpen
                ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                : 'bg-[#F3EFE6] hover:bg-[#EAE4D7] border-[#111317]/20 text-[#111317]',
            ].join(' ')}
          >
            <SidebarSimple className="w-3.5 h-3.5 shrink-0" weight={sidebarOpen ? 'fill' : 'regular'} />
            <span>Sidebar</span>
          </button>
        )}
      </div>
    </div>
  );
}
