import React from 'react';
import {
  ArrowRight,
  BookOpen,
  BookOpenText,
  ShieldCheck,
  Wrench,
} from '@phosphor-icons/react';
import { AlertBanner, Badge, Button } from '../../components/ui/primitives';
import { PacketBeam, VerdictStamp } from '../../components/ui/spells';
import { ButtonToProgress } from '../../components/ui/microSpells';
import { formatLabRoute } from './learningUtils';

function formatMatrixBadge(vec) {
  const isBenign = vec?.id === 'legitimate_check';
  if (isBenign) {
    return vec.exploited
      ? { label: 'Normal User Broken', cls: 'bg-[#D92D20]/12 border-[#D92D20]/35 text-[#B42318]' }
      : { label: 'Normal User OK', cls: 'bg-[#047857]/12 border-[#047857]/35 text-[#047857]' };
  }
  return vec.exploited
    ? { label: 'Attack Got Through', cls: 'bg-[#D92D20]/12 border-[#D92D20]/35 text-[#B42318]' }
    : { label: 'Attack Blocked', cls: 'bg-[#047857]/12 border-[#047857]/35 text-[#047857]' };
}

export default function DefenderPatchWorkbench({
  selectedChallenge,
  challengeSource,
  targetMeta,
  guidance = [],
  selectedLevel = 'low',
  activeLevelLabel = 'Low',
  activeLevelMeta,
  currentAppliedLabel = 'none',
  beforeTierLabel = 'low',
  afterTierLabel = 'low',
  selectedPatchOptionId = null,
  onSelectPatchOption,
  selectedSlots = {},
  submittedSlotsKey = '',
  onSelectSlot,
  submitting = false,
  submitError = '',
  submitErrorVariant = 'error',
  onDismissError,
  displayedResult = null,
  onSubmit,
  onPostSolveNext,
  postSolveNextLabel = 'Next Target',
  onOpenDebrief,
  onAskTutorWhyFailed,
}) {
  const patchWorkbench = challengeSource?.patch_workbench || null;
  const slots = Array.isArray(patchWorkbench?.slots) ? patchWorkbench.slots : [];
  const hasWorkbench = slots.length > 0;
  const allSlotsSelected = hasWorkbench && slots.every((s) => Boolean(selectedSlots[s.id]));

  const patchQuiz = challengeSource?.patch_quiz || null;
  const patchOptions = Array.isArray(patchQuiz?.options) ? patchQuiz.options : [];
  const hasPatchQuiz = !hasWorkbench && patchOptions.length > 0;

  const slotResultById = new Map();
  if (Array.isArray(displayedResult?.slot_results)) {
    for (const sr of displayedResult.slot_results) {
      slotResultById.set(sr.slot_id, sr);
    }
  }

  const beforeExploited = displayedResult?.baseline_before
    ? Boolean(displayedResult.baseline_before.exploited)
    : true;

  const currentSlotsKey = JSON.stringify(Object.entries(selectedSlots || {}).sort());
  const slotsMatchLastSubmit = hasWorkbench && submittedSlotsKey && currentSlotsKey === submittedSlotsKey;
  const canSubmit = hasWorkbench ? allSlotsSelected : true;

  return (
    <div className="flex flex-col gap-3.5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) onSubmit?.();
        }}
        className="space-y-3"
      >
        {submitError && (
          <AlertBanner
            variant={submitErrorVariant === 'warning' ? 'warning' : 'error'}
            message={submitError}
            onDismiss={onDismissError}
          />
        )}

        {hasWorkbench ? (
          <section aria-label="Patch slot workbench" className="space-y-3">
            <div className="p-3 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold uppercase text-[#111317] inline-flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-[#1E40AF]" weight="bold" />
                  <span>Assemble the Root-Cause Fix</span>
                </span>
                <Badge variant={allSlotsSelected ? 'green' : 'amber'}>
                  {allSlotsSelected
                    ? `${slots.length}/${slots.length} Guards Ready`
                    : `${slots.filter((s) => selectedSlots[s.id]).length}/${slots.length} Selected`}
                </Badge>
              </div>
              <p className="text-[13.5px] text-[#4B5260] leading-relaxed">
                {patchWorkbench.prompt ||
                  'Choose both guard slots below. The server maps your fix to a live container handler and replays attacks plus normal user traffic.'}
              </p>
              {patchWorkbench.vulnerable_snippet && (
                <div className="cf-darkroom rounded-md bg-[#0E1014] border border-[#111317] overflow-hidden mt-2">
                  <div className="px-3 py-1 bg-[#92400E]/30 border-b border-[#F59E0B]/35 text-xs font-mono font-bold uppercase tracking-wider text-[#FDE68A]">
                    Target Vulnerable Pattern
                  </div>
                  <pre className="p-2.5 font-mono text-xs text-[#ECEFF4] whitespace-pre-wrap break-words m-0 leading-relaxed">
                    <code>{patchWorkbench.vulnerable_snippet}</code>
                  </pre>
                </div>
              )}
              {displayedResult?.mapped_tier && (
                <div className="pt-1 text-xs font-mono text-[#1E40AF] font-semibold">
                  Container Replayed: {String(displayedResult.mapped_tier).toUpperCase()}
                </div>
              )}
            </div>

            {slots.map((slot) => {
              const chosenId = selectedSlots[slot.id] || '';
              const slotRes = slotResultById.get(slot.id) || null;
              return (
                <div
                  key={slot.id}
                  className="p-3.5 rounded-lg border border-[#111317]/15 bg-[#FAF8F3] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono font-bold uppercase text-[#111317]">
                        {slot.label}
                      </div>
                      <p className="text-xs text-[#4B5260]">{slot.prompt}</p>
                    </div>
                    {slotRes && (
                      <Badge variant={slotRes.correct ? 'green' : 'amber'}>
                        {slotRes.correct ? 'Solid Guard' : 'Bypassable'}
                      </Badge>
                    )}
                  </div>

                  <div role="radiogroup" aria-label={slot.label} className="grid grid-cols-1 gap-2">
                    {(slot.choices || []).map((ch) => {
                      const picked = chosenId === ch.id;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          role="radio"
                          aria-checked={picked}
                          onClick={() => onSelectSlot?.(slot.id, ch.id)}
                          className={[
                            'w-full text-left p-3 rounded-md border space-y-1.5 transition-colors cursor-pointer',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]',
                            picked
                              ? 'bg-[#1E40AF]/10 border-[#1E40AF] ring-1 ring-inset ring-[#1E40AF]/30'
                              : 'bg-[#F3EFE6]/70 border-[#D8D2C5] hover:bg-[#EAE4D7]',
                          ].join(' ')}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-bold text-[#111317]">
                              {ch.intent_label}
                            </span>
                            <span
                              className={[
                                'w-3.5 h-3.5 rounded-full border shrink-0',
                                picked
                                  ? 'border-[#1E40AF] bg-[#1E40AF]'
                                  : 'border-[#111317]/35 bg-transparent',
                              ].join(' ')}
                            />
                          </div>
                          <code className="block rounded bg-[#0E1014] text-[#ECEFF4] px-2.5 py-1.5 font-mono text-xs whitespace-pre-wrap break-words">
                            {ch.code_snippet}
                          </code>
                        </button>
                      );
                    })}
                  </div>

                  {slotRes?.feedback && (
                    <p
                      role="status"
                      className={[
                        'text-xs leading-relaxed rounded border px-2.5 py-1.5',
                        slotRes.correct
                          ? 'bg-[#047857]/[0.08] border-[#047857]/30 text-[#111317]'
                          : 'bg-[#B45309]/[0.08] border-[#B45309]/35 text-[#111317]',
                      ].join(' ')}
                    >
                      {slotRes.feedback}
                    </p>
                  )}
                </div>
              );
            })}
          </section>
        ) : (
          <section aria-label="Single-choice patch remediation" className="space-y-3">
            <div className="p-3 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[14px] font-bold text-[#111317]">
                  Target Posture: {activeLevelLabel}
                </span>
                <div className="flex items-center gap-1.5">
                  {hasPatchQuiz && (
                    <Badge variant={selectedPatchOptionId ? 'green' : 'amber'}>
                      {selectedPatchOptionId ? 'Fix Selected' : 'Select Fix'}
                    </Badge>
                  )}
                  <Badge variant={activeLevelMeta?.badge || 'neutral'}>{activeLevelLabel}</Badge>
                </div>
              </div>
              <p className="text-[13px] text-[#4B5260] leading-relaxed">
                Transition: <strong className="text-[#111317]">{currentAppliedLabel}</strong> &rarr;{' '}
                <strong className="text-[#1E40AF]">{activeLevelLabel}</strong>
              </p>
            </div>

            {hasPatchQuiz ? (
              <div className="space-y-2.5">
                {patchQuiz.prompt && (
                  <p className="text-[14px] font-semibold text-[#111317] leading-relaxed">
                    {patchQuiz.prompt}
                  </p>
                )}
                <div role="radiogroup" aria-label="Select secure code fix" className="space-y-2">
                  {patchOptions.map((opt) => {
                    const picked = selectedPatchOptionId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={picked}
                        onClick={() => onSelectPatchOption?.(opt.id)}
                        className={[
                          'w-full text-left p-3 rounded-lg border space-y-1.5 transition-colors cursor-pointer',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]',
                          picked
                            ? 'bg-[#1E40AF]/10 border-[#1E40AF] ring-1 ring-inset ring-[#1E40AF]/30'
                            : 'bg-[#FAF8F3] border-[#111317]/20 hover:bg-[#EAE4D7]/55',
                        ].join(' ')}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[13.5px] font-bold text-[#111317]">{opt.label}</span>
                            {displayedResult && picked && displayedResult.patch_is_copilot_trap && (
                              <Badge variant="amber">AI-Copilot Trap</Badge>
                            )}
                          </div>
                          <span
                            className={[
                              'w-3.5 h-3.5 rounded-full border shrink-0',
                              picked
                                ? 'border-[#1E40AF] bg-[#1E40AF]'
                                : 'border-[#111317]/35 bg-transparent',
                            ].join(' ')}
                          />
                        </div>
                        {opt.code_snippet && (
                          <pre className="cf-darkroom p-2 rounded bg-[#0E1014] border border-[#111317] font-mono text-xs text-[#ECEFF4] whitespace-pre-wrap break-words m-0">
                            {opt.code_snippet}
                          </pre>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : guidance.length > 0 ? (
              <ul className="space-y-1 text-[13.5px] text-[#1C1F26] list-disc pl-5 p-3 rounded-lg bg-[#EAE4D7]/45 border border-[#111317]/15">
                {guidance.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            ) : null}
          </section>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-xs font-mono text-[#4B5260]">
            {hasWorkbench
              ? allSlotsSelected
                ? 'Ready to test against live traffic'
                : 'Select both guard slots to replay'
              : `Language: ${targetMeta?.languageLabel || 'code'}`}
          </span>

          <ButtonToProgress
            type="submit"
            variant="defender"
            disabled={!canSubmit}
            loading={submitting}
            success={Boolean(
              displayedResult?.verified &&
                (hasWorkbench ? slotsMatchLastSubmit : displayedResult?.security_level_applied === selectedLevel)
            )}
            icon={ShieldCheck}
            idleLabel="Apply & Verify Replay"
            loadingLabel="Replaying Live..."
            successLabel="Patch Verified"
          />
        </div>
      </form>

      <PacketBeam
        active={submitting}
        accent="cobalt"
        fromLabel={hasWorkbench ? 'Patch Slots' : `Replay (${activeLevelLabel})`}
        toLabel={formatLabRoute(selectedChallenge?.dvwa_page_ref) || targetMeta?.rangeBadge || 'Target'}
        statusText={
          submitting
            ? 'REPLAYING...'
            : displayedResult
              ? `HTTP ${displayedResult.dvwa_http_status ?? 200} · ${String(
                  displayedResult.mapped_tier || afterTierLabel
                ).toUpperCase()}`
              : 'READY'
        }
      />

      {displayedResult?.patch_feedback && (!hasWorkbench || slotResultById.size === 0) && (
        <AlertBanner
          variant={displayedResult.patch_correct ? 'success' : 'warning'}
          title={
            displayedResult.patch_correct ? 'Accurate Remediation Choice' : 'Review Remediation Pattern'
          }
          message={displayedResult.patch_feedback}
        />
      )}

      {displayedResult ? (
        <div className="p-3.5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <VerdictStamp
              status={displayedResult.verified ? 'patched' : 'blocked'}
              label={displayedResult.verified ? 'PATCH VERIFIED' : 'STILL VULNERABLE'}
              sublabel={`+${displayedResult.score_earned} PTS · ${String(
                displayedResult.mapped_tier || afterTierLabel
              ).toUpperCase()}`}
            />

            {displayedResult.verified && (
              <div className="flex items-center gap-2 flex-wrap">
                <Button type="button" variant="defender" size="sm" onClick={onPostSolveNext}>
                  <span>{postSolveNextLabel}</span>
                  <ArrowRight className="w-4 h-4" weight="bold" />
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={onOpenDebrief}>
                  <BookOpenText className="w-3.5 h-3.5" weight="bold" />
                  <span>Cross-Stack Fix</span>
                </Button>
              </div>
            )}
          </div>

          {Array.isArray(displayedResult.replay_matrix) && displayedResult.replay_matrix.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {displayedResult.replay_matrix.map((vec, idx) => {
                const badge = formatMatrixBadge(vec);
                return (
                  <div
                    key={`${vec.id || idx}-${vec.label || ''}`}
                    className={[
                      'px-2.5 py-2 rounded border text-xs space-y-1',
                      badge.cls,
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">{vec.label || vec.id}</span>
                      <span className="font-mono font-bold shrink-0">{badge.label}</span>
                    </div>
                    {vec.evidence && (
                      <p className="text-xs opacity-90 leading-snug break-words">{vec.evidence}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="cf-darkroom rounded-md bg-[#0E1014] border border-[#111317] p-2.5 space-y-1">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#ECEFF4] font-bold">BEFORE · {beforeTierLabel}</span>
                <span className={beforeExploited ? 'text-[#FCA5A5]' : 'text-[#A7F3D0]'}>
                  {beforeExploited ? 'BREACHED' : 'SAFE'}
                </span>
              </div>
              <pre className="font-mono text-xs text-[#D1D5DB] max-h-16 overflow-y-auto whitespace-pre-wrap break-words m-0">
                {displayedResult.baseline_before?.evidence ||
                  `Baseline attack bypassed ${targetMeta?.tierFilename('low') || 'low'} handler.`}
              </pre>
            </div>
            <div className="cf-darkroom rounded-md bg-[#0E1014] border border-[#111317] p-2.5 space-y-1">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#ECEFF4] font-bold">
                  AFTER · {String(displayedResult.mapped_tier || afterTierLabel).toUpperCase()}
                </span>
                <span className={displayedResult.verified ? 'text-[#A7F3D0]' : 'text-[#FCA5A5]'}>
                  {displayedResult.verified ? 'PATCHED' : 'STILL OPEN'}
                </span>
              </div>
              <pre className="font-mono text-xs text-[#ECEFF4] max-h-16 overflow-y-auto whitespace-pre-wrap break-words m-0">
                {displayedResult.evidence ||
                  (displayedResult.verified
                    ? 'Attack vectors blocked and benign traffic passes.'
                    : 'At least one attack vector still succeeds.')}
              </pre>
            </div>
          </div>

          {displayedResult.diagnostic && (
            <div className="p-2.5 rounded-md bg-[#FAF8F3] border border-[#111317]/15 text-xs space-y-1.5">
              <div className="font-bold text-[#111317]">
                Diagnostic · {displayedResult.diagnostic.headline}
              </div>
              <p className="text-[#1C1F26] leading-relaxed">
                {displayedResult.diagnostic.observation}
              </p>
              {!displayedResult.verified && (
                <button
                  type="button"
                  onClick={() => onAskTutorWhyFailed?.(displayedResult.diagnostic)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#111317] hover:bg-[#1C1F26] text-xs font-semibold text-[#FAF8F3] transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" weight="bold" />
                  <span>Ask AI Tutor why this failed</span>
                </button>
              )}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
