import React, { useState } from 'react';
import { CheckCircle, ShieldWarning, WarningCircle } from '@phosphor-icons/react';

export default function SocTriageDrill({ cases = [], palette, onAllCleared, codeFontSize = 13 }) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [caseState, setCaseState] = useState({});

  if (!Array.isArray(cases) || cases.length === 0) return null;

  const active = cases[Math.min(activeIdx, cases.length - 1)];
  const st = caseState[active.id] || {
    clueLineId: null,
    clueOk: false,
    verdict: null,
    verdictOk: false,
    containmentId: null,
    containmentOk: false,
  };

  function updateCase(id, patch) {
    setCaseState((prev) => {
      const next = { ...prev, [id]: { ...(prev[id] || {}), ...patch } };
      const allDone = cases.every(
        (c) => next[c.id]?.clueOk && next[c.id]?.verdictOk && next[c.id]?.containmentOk
      );
      if (allDone) onAllCleared?.();
      return next;
    });
  }

  function handlePickLine(line) {
    if (st.clueOk) return;
    updateCase(active.id, {
      clueLineId: line.id,
      clueOk: Boolean(line.is_clue),
    });
  }

  function handlePickVerdict(val) {
    if (!st.clueOk) return;
    updateCase(active.id, {
      verdict: val,
      verdictOk: val === active.verdict,
    });
  }

  function handlePickContainment(optId) {
    if (!st.verdictOk) return;
    updateCase(active.id, {
      containmentId: optId,
      containmentOk: optId === active.correct_containment_id,
    });
  }

  const solvedCount = cases.filter(
    (c) => caseState[c.id]?.clueOk && caseState[c.id]?.verdictOk && caseState[c.id]?.containmentOk
  ).length;

  return (
    <section aria-label="SOC alert triage desk" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {cases.map((c, idx) => {
            const done =
              caseState[c.id]?.clueOk &&
              caseState[c.id]?.verdictOk &&
              caseState[c.id]?.containmentOk;
            const current = idx === activeIdx;
            return (
              <button
                key={c.id}
                type="button"
                aria-current={current ? 'true' : undefined}
                onClick={() => setActiveIdx(idx)}
                className={[
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-mono font-bold transition-colors cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2',
                  palette.ringClass,
                  current
                    ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                    : done
                      ? 'bg-[#047857]/12 border-[#047857]/40 text-[#047857]'
                      : 'bg-[#F3EFE6] border-[#D8D2C5] text-[#1C1F26] hover:bg-[#EAE4D7]',
                ].join(' ')}
              >
                {done && <CheckCircle className="w-3.5 h-3.5 shrink-0" weight="bold" />}
                <span>Alert {idx + 1}</span>
              </button>
            );
          })}
        </div>
        <span className="text-xs font-mono tabular-nums text-[#4B5260]">
          {solvedCount}/{cases.length} triaged
        </span>
      </div>

      <div className="rounded-lg border border-[#111317]/20 bg-[#F3EFE6] p-4 space-y-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#111317] inline-flex items-center gap-1.5">
              <ShieldWarning className={['w-4 h-4', palette.accentText].join(' ')} weight="bold" />
              <span>{active.title}</span>
            </h3>
            <span className="text-xs font-mono text-[#4B5260]">{active.source_label}</span>
          </div>
          <p className="text-xs text-[#4B5260]">Baseline: {active.baseline_note}</p>
        </div>

        {/* Step 1: Click exact clue line */}
        <div className="space-y-2">
          <div className="text-xs font-mono font-bold uppercase text-[#111317]">
            Step 1 · Click the key evidence line in this log
          </div>
          <div className="rounded-lg bg-[#0E1014] border border-[#111317] overflow-hidden py-1.5">
            {(active.log_lines || []).map((line) => {
              const picked = st.clueLineId === line.id;
              const rowCls =
                picked && st.clueOk
                  ? 'bg-[#047857]/30 text-[#ECFDF5]'
                  : picked && !st.clueOk
                    ? 'bg-[#B45309]/30 text-[#FEF3C7]'
                    : 'text-[#E5E9F0] hover:bg-white/[0.07]';
              return (
                <button
                  key={line.id}
                  type="button"
                  aria-pressed={picked}
                  onClick={() => handlePickLine(line)}
                  className={[
                    'w-full text-left px-3.5 py-2 font-mono break-words whitespace-pre-wrap transition-colors cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#ECEFF4]',
                    rowCls,
                  ].join(' ')}
                  style={{ fontSize: `${Math.max(12, codeFontSize - 0.5)}px` }}
                >
                  {line.text}
                </button>
              );
            })}
          </div>
          {st.clueLineId && !st.clueOk && (
            <p role="status" className="text-xs text-[#92400E] flex items-center gap-1.5">
              <WarningCircle className="w-3.5 h-3.5 shrink-0" weight="bold" />
              <span>That line is background context. Click the line carrying the actual behavior or payload.</span>
            </p>
          )}
        </div>

        {/* Step 2: True vs False Positive */}
        {st.clueOk && (
          <div className="space-y-2 pt-2 border-t border-[#D8D2C5]">
            <div className="text-xs font-mono font-bold uppercase text-[#111317]">
              Step 2 · Classify this alert
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                { id: 'true_positive', label: 'True Positive (Real Threat)' },
                { id: 'false_positive', label: 'False Positive (Normal Traffic)' },
              ].map((opt) => {
                const picked = st.verdict === opt.id;
                const cls =
                  picked && st.verdictOk
                    ? 'bg-[#047857]/12 border-[#047857] text-[#111317]'
                    : picked && !st.verdictOk
                      ? 'bg-[#B45309]/12 border-[#B45309] text-[#111317]'
                      : 'bg-[#FAF8F3] border-[#D8D2C5] text-[#1C1F26] hover:bg-[#EAE4D7]';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={picked}
                    onClick={() => handlePickVerdict(opt.id)}
                    className={[
                      'px-3.5 py-2.5 rounded-md border text-[13px] font-semibold text-left transition-colors cursor-pointer',
                      'focus-visible:outline-none focus-visible:ring-2',
                      palette.ringClass,
                      cls,
                    ].join(' ')}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {st.verdict && !st.verdictOk && (
              <p role="status" className="text-xs text-[#92400E]">
                Re-read the status code, row count, and baseline note above and reconsider.
              </p>
            )}
          </div>
        )}

        {/* Step 3: Smartest containment action */}
        {st.verdictOk && (
          <div className="space-y-2 pt-2 border-t border-[#D8D2C5]">
            <div className="text-xs font-mono font-bold uppercase text-[#111317]">
              Step 3 · Choose the smartest first action
            </div>
            <div className="grid grid-cols-1 gap-2">
              {(active.containment_options || []).map((opt) => {
                const picked = st.containmentId === opt.id;
                const cls =
                  picked && st.containmentOk
                    ? 'bg-[#047857]/12 border-[#047857] text-[#111317]'
                    : picked && !st.containmentOk
                      ? 'bg-[#B45309]/12 border-[#B45309] text-[#111317]'
                      : 'bg-[#FAF8F3] border-[#D8D2C5] text-[#1C1F26] hover:bg-[#EAE4D7]';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={picked}
                    onClick={() => handlePickContainment(opt.id)}
                    className={[
                      'px-3.5 py-2.5 rounded-md border text-[13px] font-medium text-left transition-colors cursor-pointer',
                      'focus-visible:outline-none focus-visible:ring-2',
                      palette.ringClass,
                      cls,
                    ].join(' ')}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {st.containmentOk && (
              <div
                role="status"
                className="rounded-md border border-[#047857]/40 bg-[#047857]/[0.09] px-3.5 py-2.5 text-xs text-[#111317] flex items-start gap-2 leading-relaxed"
              >
                <CheckCircle className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" weight="bold" />
                <span>{active.explanation}</span>
              </div>
            )}
            {st.containmentId && !st.containmentOk && (
              <p role="status" className="text-xs text-[#92400E]">
                Avoid panic shutdowns or hiding symptoms. Pick the action that fixes the root risk cleanly.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
