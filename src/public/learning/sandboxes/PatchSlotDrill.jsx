import React, { useState } from 'react';
import { CheckCircle, Wrench, WarningCircle } from '@phosphor-icons/react';

export default function PatchSlotDrill({ sandbox, palette, onCleared, codeFontSize = 13 }) {
  const [linePicked, setLinePicked] = useState(null);
  const [selectedSlots, setSelectedSlots] = useState({});

  if (!sandbox) return null;

  const lines = Array.isArray(sandbox.code_lines) ? sandbox.code_lines : [];
  const vulnLine = Number(sandbox.vulnerable_line) || 0;
  const lineOk = linePicked === vulnLine && vulnLine > 0;
  const slots = Array.isArray(sandbox.slots) ? sandbox.slots : [];
  const correctMap = sandbox.correct_slot_ids || {};
  const dryRuns = Array.isArray(sandbox.dry_run_cases) ? sandbox.dry_run_cases : [];

  const allSlotsChosen = slots.length > 0 && slots.every((s) => Boolean(selectedSlots[s.id]));
  const allCorrect =
    lineOk && slots.length > 0 && slots.every((s) => selectedSlots[s.id] === correctMap[s.id]);

  function handleSelectSlot(slotId, choiceId) {
    const next = { ...selectedSlots, [slotId]: choiceId };
    setSelectedSlots(next);
    if (lineOk && slots.every((s) => next[s.id] === correctMap[s.id])) {
      onCleared?.();
    }
  }

  return (
    <section aria-label="Patch slot builder" className="space-y-4">
      <div className="space-y-2">
        <div className="text-xs font-mono font-bold uppercase text-[#111317] flex items-center gap-1.5">
          <Wrench className={['w-4 h-4', palette.accentText].join(' ')} weight="bold" />
          <span>Step 1 · Click the vulnerable line in the handler</span>
        </div>

        <div className="rounded-lg bg-[#0E1014] border border-[#111317] overflow-hidden py-1.5">
          {lines.map((line, idx) => {
            const num = idx + 1;
            const isPicked = linePicked === num;
            const cls =
              isPicked && lineOk
                ? 'bg-[#047857]/30 text-[#ECFDF5]'
                : isPicked && !lineOk
                  ? 'bg-[#B45309]/30 text-[#FEF3C7]'
                  : 'text-[#E5E9F0] hover:bg-white/[0.06]';
            return (
              <button
                key={`${num}-${line.slice(0, 12)}`}
                type="button"
                onClick={() => setLinePicked(num)}
                className={[
                  'w-full text-left flex items-start px-3 py-1 font-mono transition-colors cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#ECEFF4]',
                  cls,
                ].join(' ')}
                style={{ fontSize: `${Math.max(12, codeFontSize)}px` }}
              >
                <span className="w-8 pr-3 text-right select-none tabular-nums text-[#8E96A4] shrink-0">
                  {num}
                </span>
                <code className="whitespace-pre-wrap break-words flex-1">{line}</code>
              </button>
            );
          })}
        </div>

        {linePicked && !lineOk && (
          <p role="status" className="text-xs text-[#92400E] flex items-center gap-1.5">
            <WarningCircle className="w-3.5 h-3.5 shrink-0" weight="bold" />
            <span>Look for the line where untrusted user input gets sent into SQL, shell, or HTML.</span>
          </p>
        )}
      </div>

      {lineOk && (
        <div className="space-y-3 pt-2 border-t border-[#D8D2C5]">
          <div className="text-xs font-mono font-bold uppercase text-[#111317]">
            Step 2 · Snap both plain-English guards into place
          </div>

          {slots.map((slot) => {
            const chosenId = selectedSlots[slot.id] || '';
            return (
              <div
                key={slot.id}
                className="rounded-lg border border-[#D8D2C5] bg-[#F3EFE6] p-3.5 space-y-2.5"
              >
                <div>
                  <div className="text-xs font-mono font-bold uppercase text-[#111317]">
                    {slot.label}
                  </div>
                  <p className="text-xs text-[#4B5260]">{slot.prompt}</p>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {(slot.choices || []).map((ch) => {
                    const picked = chosenId === ch.id;
                    const isRight = ch.id === correctMap[slot.id];
                    const cls =
                      picked && isRight
                        ? 'bg-[#047857]/10 border-[#047857] text-[#111317]'
                        : picked && !isRight
                          ? 'bg-[#B45309]/10 border-[#B45309] text-[#111317]'
                          : 'bg-[#FAF8F3] border-[#D8D2C5] hover:bg-[#EAE4D7] text-[#1C1F26]';
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        aria-pressed={picked}
                        onClick={() => handleSelectSlot(slot.id, ch.id)}
                        className={[
                          'text-left rounded-md border px-3.5 py-2.5 space-y-1.5 transition-colors cursor-pointer',
                          'focus-visible:outline-none focus-visible:ring-2',
                          palette.ringClass,
                          cls,
                        ].join(' ')}
                      >
                        <div className="text-[13.5px] font-bold text-[#111317] flex flex-wrap items-center gap-2">
                          <span>{ch.intent_label}</span>
                          {picked && !isRight && ch.trap_type === 'ai_copilot_trap' && (
                            <span className="px-2 py-0.5 rounded border border-[#B45309]/40 bg-[#B45309]/15 text-xs font-mono font-bold text-[#92400E]">
                              AI Half-Fix Trap
                            </span>
                          )}
                        </div>
                        <code className="block rounded bg-[#0E1014] text-[#E5E9F0] px-2.5 py-1.5 text-xs font-mono whitespace-pre-wrap break-words">
                          {ch.code_snippet}
                        </code>
                        {picked && (
                          <p className="text-xs text-[#4B5260] leading-relaxed">{ch.explanation}</p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {lineOk && allSlotsChosen && dryRuns.length > 0 && (
        <div className="rounded-lg border border-[#111317]/20 bg-[#FAF8F3] p-4 space-y-2.5">
          <div className="text-xs font-mono font-bold uppercase text-[#111317]">
            Simulated Dry-Run Check
          </div>
          <div className="space-y-1.5">
            {dryRuns.map((tc) => {
              const isBenign = tc.kind === 'benign';
              const expectedOk = tc.pass_with_correct !== false;
              const ok = isBenign ? (allCorrect ? expectedOk : true) : allCorrect && expectedOk;
              const badgeCls = ok
                ? 'bg-[#047857]/12 text-[#047857] border-[#047857]/35'
                : 'bg-[#D92D20]/12 text-[#B42318] border-[#D92D20]/35';
              const badgeText = isBenign
                ? ok
                  ? 'Normal User OK'
                  : 'Normal User Broken'
                : ok
                  ? 'Attack Blocked'
                  : 'Attack Got Through';
              return (
                <div
                  key={tc.label}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#D8D2C5] bg-[#F3EFE6] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-[#111317]">{tc.label}</span>
                    <span className="ml-2 font-mono text-[#4B5260]">{tc.payload}</span>
                  </div>
                  <span className={['px-2 py-0.5 rounded border font-mono font-bold', badgeCls].join(' ')}>
                    {badgeText}
                  </span>
                </div>
              );
            })}
          </div>
          {allCorrect && (
            <p role="status" className="text-xs text-[#047857] font-semibold flex items-center gap-1.5 pt-1">
              <CheckCircle className="w-4 h-4 shrink-0" weight="bold" />
              <span>Dry-run passed: attacks stopped and honest traffic keeps working.</span>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
