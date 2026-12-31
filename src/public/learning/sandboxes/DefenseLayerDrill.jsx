import React, { useState } from 'react';
import { CheckCircle, Stack, WarningCircle } from '@phosphor-icons/react';

export default function DefenseLayerDrill({ sandbox, palette, onCleared }) {
  const [selectedStopByCtrl, setSelectedStopByCtrl] = useState({});
  const [clearedSent, setClearedSent] = useState(false);

  if (!sandbox) return null;

  const stops = Array.isArray(sandbox.stops) ? sandbox.stops : [];
  const controls = Array.isArray(sandbox.controls) ? sandbox.controls : [];

  const placedCount = controls.filter(
    (c) => selectedStopByCtrl[c.id] === c.correct_stop_id
  ).length;
  const allPlacedCorrect = controls.length > 0 && placedCount === controls.length;

  function handleAssign(ctrlId, stopId) {
    const next = { ...selectedStopByCtrl, [ctrlId]: stopId };
    setSelectedStopByCtrl(next);
    if (!clearedSent && controls.every((c) => next[c.id] === c.correct_stop_id)) {
      setClearedSent(true);
      onCleared?.();
    }
  }

  return (
    <section aria-label="Defense-in-depth shield builder" className="space-y-4">
      <div className="rounded-md border border-[#111317]/20 bg-[#0E1014] text-[#ECEFF4] p-3.5 space-y-1.5">
        <div className="text-xs font-mono font-bold uppercase text-[#FDE68A]">
          {sandbox.attack_title || 'Simulated Bypass Request'}
        </div>
        <code className="block text-xs font-mono text-[#E5E9F0] whitespace-pre-wrap break-all">
          {sandbox.attack_request}
        </code>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#4B5260]">
        <span className="inline-flex items-center gap-1.5 font-bold uppercase text-[#111317]">
          <Stack className={['w-4 h-4', palette.accentText].join(' ')} weight="bold" />
          <span>Place each safeguard at the stop where it holds up</span>
        </span>
        <span className="tabular-nums">
          {placedCount}/{controls.length} locked
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {controls.map((ctrl) => {
          const picked = selectedStopByCtrl[ctrl.id] || '';
          const ok = picked === ctrl.correct_stop_id;
          return (
            <div
              key={ctrl.id}
              className="rounded-lg border border-[#D8D2C5] bg-[#F3EFE6] p-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[13.5px] font-bold text-[#111317]">{ctrl.label}</div>
                  <p className="text-xs text-[#4B5260]">{ctrl.detail}</p>
                </div>
                {picked && (
                  <span
                    className={[
                      'inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-mono font-bold',
                      ok
                        ? 'bg-[#047857]/12 border-[#047857]/35 text-[#047857]'
                        : 'bg-[#B45309]/12 border-[#B45309]/35 text-[#92400E]',
                    ].join(' ')}
                  >
                    {ok ? (
                      <>
                        <CheckCircle className="w-3.5 h-3.5" weight="bold" />
                        <span>Holds</span>
                      </>
                    ) : (
                      <>
                        <WarningCircle className="w-3.5 h-3.5" weight="bold" />
                        <span>Bypassable Here</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              <div role="group" aria-label={ctrl.label} className="grid grid-cols-2 lg:grid-cols-4 gap-1.5">
                {stops.map((stop) => {
                  const active = picked === stop.id;
                  const cls = active
                    ? ok
                      ? 'bg-[#047857] border-[#047857] text-[#FAF8F3]'
                      : 'bg-[#B45309] border-[#B45309] text-[#FAF8F3]'
                    : 'bg-[#FAF8F3] border-[#D8D2C5] text-[#1C1F26] hover:bg-[#EAE4D7]';
                  return (
                    <button
                      key={stop.id}
                      type="button"
                      aria-pressed={active}
                      title={stop.description || stop.label}
                      onClick={() => handleAssign(ctrl.id, stop.id)}
                      className={[
                        'px-2.5 py-2 rounded border text-xs font-mono font-semibold text-left transition-colors cursor-pointer',
                        'focus-visible:outline-none focus-visible:ring-2',
                        palette.ringClass,
                        cls,
                      ].join(' ')}
                    >
                      {stop.label}
                    </button>
                  );
                })}
              </div>

              {picked && !ok && (
                <p role="status" className="text-xs text-[#92400E] leading-relaxed">
                  {ctrl.bypass_explanation}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {allPlacedCorrect && (
        <div
          role="status"
          className="rounded-md border border-[#047857]/40 bg-[#047857]/[0.09] px-3.5 py-2.5 text-xs text-[#111317] flex items-center gap-2 font-semibold"
        >
          <CheckCircle className="w-4 h-4 text-[#047857] shrink-0" weight="bold" />
          <span>Every defense layer is placed at the real trust boundary. Raw curl cannot skip them.</span>
        </div>
      )}
    </section>
  );
}
