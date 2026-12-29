import React from 'react';
import { CheckCircle, Compass, X } from '@phosphor-icons/react';

/**
 * Slim (<=36px) clickable 4-step live lab mission guide (Option A).
 * Driven strictly by server-confirmed lab state; never unlocks gates or leaks spoilers.
 */
export default function LabStepRail({
  role = 'attacker',
  completedLabCount = 0,
  pref = 'auto',
  onPrefChange,
  sinkLocated = false,
  probed = false,
  patchPassed = false,
  solved = false,
  verified = false,
  transferViewed = false,
  onSelectStep,
}) {
  const isDefender = role === 'defender';
  const steps = isDefender
    ? [
        { id: 'locate', label: 'Find Weak Line', done: sinkLocated },
        { id: 'quiz', label: 'Patch Audit', done: patchPassed },
        { id: 'verify', label: 'Apply & Verify', done: verified },
        { id: 'transfer', label: 'Transfer', done: Boolean(verified && transferViewed) },
      ]
    : [
        { id: 'locate', label: 'Find Weak Line', done: sinkLocated },
        { id: 'probe', label: 'Safe Probe', done: probed || solved },
        { id: 'solve', label: 'Solve Lab', done: solved },
        { id: 'transfer', label: 'Transfer', done: Boolean(solved && transferViewed) },
      ];

  const doneCount = steps.filter((s) => s.done).length;
  const activeIdx = steps.findIndex((s) => !s.done);
  const isExpanded = pref === 'open' ? true : pref === 'hidden' ? false : completedLabCount < 2;

  const accentActive = isDefender
    ? 'bg-[#1E40AF]/10 border-[#1E40AF]/40 text-[#1E3A8A]'
    : 'bg-[#D92D20]/10 border-[#D92D20]/40 text-[#B42318]';
  const accentRing = isDefender
    ? 'focus-visible:ring-[#1E40AF]'
    : 'focus-visible:ring-[#D92D20]';

  if (!isExpanded) {
    return (
      <div className="px-3 sm:px-5 py-1.5 border-b border-[#111317]/12 bg-[#FAF8F3] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onPrefChange?.('open')}
          className={[
            'inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border border-[#111317]/20 bg-[#F3EFE6] hover:bg-[#EAE4D7] text-xs font-mono font-semibold text-[#111317] transition-colors cursor-pointer',
            'focus-visible:outline-none focus-visible:ring-2',
            accentRing,
          ].join(' ')}
        >
          <Compass className="w-3.5 h-3.5 shrink-0" weight="bold" />
          <span className="tabular-nums">Guide ({doneCount}/4)</span>
        </button>
        <span className="text-xs font-mono text-[#4B5260] hidden sm:inline">
          {activeIdx >= 0 ? `Next: ${steps[activeIdx].label}` : 'All steps cleared'}
        </span>
      </div>
    );
  }

  return (
    <nav
      aria-label="Lab mission steps"
      className="px-3 sm:px-5 py-1.5 border-b border-[#111317]/12 bg-[#F3EFE6]/70 flex items-center justify-between gap-2 overflow-x-auto shrink-0"
    >
      <ol className="flex items-center gap-1.5 min-w-max m-0 p-0 list-none">
        {steps.map((step, idx) => {
          const isCurrent = idx === activeIdx;
          return (
            <li key={step.id}>
              <button
                type="button"
                onClick={() => onSelectStep?.(step.id)}
                aria-current={isCurrent ? 'step' : undefined}
                className={[
                  'inline-flex items-center gap-1.5 h-7 px-2.5 rounded border text-xs font-semibold transition-colors cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2',
                  accentRing,
                  step.done
                    ? 'bg-[#047857]/10 border-[#047857]/35 text-[#047857]'
                    : isCurrent
                      ? accentActive
                      : 'bg-[#FAF8F3] border-[#111317]/15 text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7]',
                ].join(' ')}
              >
                {step.done ? (
                  <CheckCircle className="w-3.5 h-3.5 shrink-0" weight="bold" />
                ) : (
                  <span className="font-mono tabular-nums">{idx + 1}.</span>
                )}
                <span>{step.label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <button
        type="button"
        onClick={() => onPrefChange?.('hidden')}
        aria-label="Hide lab guide"
        className={[
          'inline-flex items-center gap-1 h-7 px-2 rounded text-xs font-mono text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7] transition-colors shrink-0 cursor-pointer',
          'focus-visible:outline-none focus-visible:ring-2',
          accentRing,
        ].join(' ')}
      >
        <X className="w-3 h-3" weight="bold" />
        <span className="hidden sm:inline">Hide</span>
      </button>
    </nav>
  );
}
