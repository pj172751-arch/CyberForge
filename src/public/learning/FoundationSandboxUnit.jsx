import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenText,
  CheckCircle,
  Clock,
  Flask,
  WarningCircle,
} from '@phosphor-icons/react';
import { Button } from '../../components/ui/primitives';

const DIFF_BADGE = {
  vulnerable: 'bg-[#D92D20]/10 text-[#B42318] border-[#D92D20]/30',
  bypassable: 'bg-[#B45309]/10 text-[#92400E] border-[#B45309]/30',
  hardened: 'bg-[#047857]/10 text-[#047857] border-[#047857]/30',
};

/** Safe literal single-pass token strip: zero eval(), zero RegExp, zero HTML sinks. */
function runSinglePassStrip(rawInput, blockedTokens) {
  const safeInput = String(rawInput || '').slice(0, 240);
  const tokens = Array.isArray(blockedTokens) ? blockedTokens : [];
  let output = safeInput;
  for (const tok of tokens) {
    if (tok) output = output.split(tok).join('');
  }
  const lowerOut = output.toLowerCase();
  const bypassed = tokens.some((tok) => tok && lowerOut.includes(tok.toLowerCase()));
  const changed = output !== safeInput;
  return { input: safeInput, output, bypassed, changed };
}

export default function FoundationSandboxUnit({
  lab,
  palette,
  courseTitle = '',
  isCompleted = false,
  onMarkComplete,
  onContinue,
  onExplainSimpler,
  nextLabel = 'Continue to Next Unit',
  codeFontSize = 13,
}) {
  const config = lab?.interactive_config || {};
  const steps = useMemo(
    () => (Array.isArray(config.steps) ? config.steps : []),
    [config.steps]
  );
  const filterSandbox = config.filter_sandbox || null;
  const taintNodes = Array.isArray(config.taint_nodes) ? config.taint_nodes : [];
  const diffTiers = Array.isArray(config.diff_tiers) ? config.diff_tiers : [];

  const [answers, setAnswers] = useState({});
  const [sandboxInput, setSandboxInput] = useState(
    () => filterSandbox?.preset_inputs?.[0] || '../config.php'
  );

  const simResult = useMemo(
    () =>
      filterSandbox
        ? runSinglePassStrip(sandboxInput, filterSandbox.blocked_tokens)
        : null,
    [filterSandbox, sandboxInput]
  );

  const allCorrect =
    steps.length > 0 &&
    steps.every((step) => answers[step.id] && answers[step.id] === step.correct_id);

  function handleSelectOption(step, optionId) {
    const nextAnswers = { ...answers, [step.id]: optionId };
    setAnswers(nextAnswers);
    const doneNow =
      steps.length > 0 &&
      steps.every((s) => nextAnswers[s.id] && nextAnswers[s.id] === s.correct_id);
    if (doneNow) onMarkComplete?.();
  }

  const explainPrompt = `I am practicing the "${lab?.title || 'interactive sandbox'}" micro-lab in ${
    courseTitle || 'Foundations'
  }. Can you explain in plain English what to notice and why it matters?`;

  return (
    <article className="bg-[#FAF8F3] border border-[#D8D2C5] rounded-lg p-5 sm:p-6 space-y-6">
      <header className="space-y-2 pb-4 border-b border-[#D8D2C5]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono uppercase text-[#4B5260]">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#111317]">
            <Flask className={['w-4 h-4', palette.accentText].join(' ')} weight="bold" />
            <span>Interactive Sandbox · {lab?.badge || 'Practice'}</span>
          </span>
          <div className="flex items-center gap-3">
            {lab?.estimated_mins ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5" weight="regular" />
                {lab.estimated_mins} mins
              </span>
            ) : null}
            {(isCompleted || allCorrect) && (
              <span className="inline-flex items-center gap-1 text-[#047857] font-bold">
                <CheckCircle className="w-3.5 h-3.5" weight="bold" />
                <span>Cleared</span>
              </span>
            )}
          </div>
        </div>
        <h2 className="text-xl font-bold text-[#111317] text-balance">{lab?.title}</h2>
        {lab?.prompt && (
          <p className="text-[14.5px] text-[#4B5260] leading-relaxed text-pretty">{lab.prompt}</p>
        )}
      </header>

      {/* Optional Taint Nodes (L0.2) */}
      {taintNodes.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {taintNodes.map((node, idx) => (
            <div key={idx} className="rounded-md border border-[#D8D2C5] bg-[#F3EFE6] p-3 space-y-1.5">
              <span className="inline-flex px-2 py-0.5 rounded border border-[#111317]/20 bg-[#EAE4D7] text-xs font-mono font-bold uppercase text-[#111317]">
                {node.stage}
              </span>
              <div className="text-[13.5px] font-bold text-[#111317]">{node.label}</div>
              <p className="text-xs text-[#4B5260] leading-relaxed">{node.detail}</p>
            </div>
          ))}
        </div>
      )}

      {/* Optional 4-Tier Diff Cards (L0.4) */}
      {diffTiers.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {diffTiers.map((item) => (
            <div
              key={item.tier}
              className="rounded-md border border-[#D8D2C5] bg-[#F3EFE6] p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold uppercase text-[#111317]">
                  {item.tier}
                </span>
                <span
                  className={[
                    'px-2 py-0.5 rounded border text-xs font-mono font-bold uppercase',
                    DIFF_BADGE[item.verdict] || DIFF_BADGE.bypassable,
                  ].join(' ')}
                >
                  {item.verdict}
                </span>
              </div>
              <p className="text-[13px] text-[#1C1F26] leading-relaxed">{item.summary}</p>
            </div>
          ))}
        </div>
      )}

      {/* Wrapped Specimen Code / Wire Block */}
      {lab?.code_or_wire && (
        <div className="cf-darkroom rounded-lg bg-[#0E1014] text-[#ECEFF4] border border-[#111317] overflow-hidden">
          <div className="px-4 py-1.5 bg-[#92400E]/30 border-b border-[#F59E0B]/35 text-xs font-mono font-bold uppercase tracking-wider text-[#FDE68A]">
            {lab.interaction_type === 'wire_inspect' ? 'Captured Request Specimen' : 'What the Server Runs'}
          </div>
          <pre
            className="p-4 font-mono leading-relaxed text-[#E5E9F0] m-0 whitespace-pre-wrap break-words"
            style={{ fontSize: `${codeFontSize}px` }}
          >
            <code>{lab.code_or_wire}</code>
          </pre>
        </div>
      )}

      {/* Live Single-Pass Filter Sandbox (L0.3) */}
      {filterSandbox && simResult && (
        <section
          aria-label="Live filter bypass sandbox"
          className="rounded-lg border border-[#111317]/20 bg-[#F3EFE6] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={`sb-input-${lab.id}`} className="text-xs font-mono font-bold uppercase text-[#111317]">
              Try Your Own Input (Safe Offline Simulator)
            </label>
            <span className="text-xs font-mono text-[#4B5260]">
              max 240 chars
            </span>
          </div>

          <input
            id={`sb-input-${lab.id}`}
            type="text"
            maxLength={240}
            value={sandboxInput}
            onChange={(e) => setSandboxInput(e.target.value)}
            placeholder="Type an input to test..."
            className="w-full h-10 px-3 rounded-md border border-[#111317]/25 bg-white font-mono text-sm text-[#111317] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]"
          />

          {Array.isArray(filterSandbox.preset_inputs) && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-mono text-[#4B5260] mr-1">Presets:</span>
              {filterSandbox.preset_inputs.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSandboxInput(preset)}
                  className="px-2.5 py-1 rounded border border-[#111317]/20 bg-[#FAF8F3] hover:bg-[#EAE4D7] text-xs font-mono text-[#111317] cursor-pointer transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>
          )}

          <div className="rounded-md bg-[#0E1014] border border-[#111317] p-3.5 space-y-2 text-xs font-mono">
            <div className="flex items-start justify-between gap-3">
              <span className="text-[#9CA3AF] shrink-0">SURVIVING OUTPUT</span>
              <span
                className={[
                  'px-2 py-0.5 rounded font-bold uppercase',
                  simResult.bypassed
                    ? 'bg-[#D92D20]/25 text-[#FCA5A5]'
                    : !simResult.input.trim()
                      ? 'bg-white/10 text-[#CBD5E1]'
                      : simResult.changed
                        ? 'bg-[#047857]/25 text-[#6EE7B7]'
                        : 'bg-white/10 text-[#CBD5E1]',
                ].join(' ')}
              >
                {simResult.bypassed
                  ? 'Bypassed!'
                  : !simResult.input.trim()
                    ? 'Empty'
                    : simResult.changed
                      ? 'Stripped'
                      : 'No Match'}
              </span>
            </div>
            <div className="text-[#ECEFF4] break-all whitespace-pre-wrap text-[13.5px]">
              {simResult.output || '(empty string)'}
            </div>
          </div>
          {filterSandbox.expected_bypass_hint && (
            <p className="text-xs text-[#4B5260]">Hint: {filterSandbox.expected_bypass_hint}</p>
          )}
        </section>
      )}

      {/* Ungraded Quick Check Steps */}
      {steps.length > 0 && (
        <section aria-label="Sandbox practice checks" className="space-y-4">
          {steps.map((step, sIdx) => {
            const chosen = answers[step.id] || null;
            const matched = chosen === step.correct_id;
            return (
              <div
                key={step.id}
                className="rounded-md border border-[#D8D2C5] bg-[#F3EFE6]/80 p-4 space-y-3"
              >
                <p className="text-[14px] font-semibold text-[#111317]">
                  <span className="font-mono text-xs text-[#4B5260] mr-2 tabular-nums">
                    CHECK {sIdx + 1}/{steps.length}
                  </span>
                  {step.prompt}
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {(step.options || []).map((opt) => {
                    const isPicked = chosen === opt.id;
                    const optClass = isPicked
                      ? matched
                        ? 'bg-[#047857]/12 border-[#047857] text-[#111317]'
                        : 'bg-[#B45309]/12 border-[#B45309] text-[#111317]'
                      : 'bg-[#FAF8F3] border-[#D8D2C5] text-[#1C1F26] hover:bg-[#EAE4D7]/70';
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={isPicked}
                        onClick={() => handleSelectOption(step, opt.id)}
                        className={[
                          'text-left px-3.5 py-2.5 rounded-md border text-[13.5px] font-medium transition-colors duration-150 motion-reduce:transition-none cursor-pointer',
                          'focus-visible:outline-none focus-visible:ring-2',
                          palette.ringClass,
                          optClass,
                        ].join(' ')}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {chosen && (
                  <div
                    role="status"
                    className={[
                      'rounded border px-3 py-2 flex items-start gap-2 text-xs leading-relaxed',
                      matched
                        ? 'bg-[#047857]/[0.08] border-[#047857]/35 text-[#111317]'
                        : 'bg-[#B45309]/[0.08] border-[#B45309]/35 text-[#111317]',
                    ].join(' ')}
                  >
                    {matched ? (
                      <CheckCircle className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" weight="bold" />
                    ) : (
                      <WarningCircle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" weight="bold" />
                    )}
                    <span>{matched ? step.feedback : 'Try another option and check the specimen above.'}</span>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {(isCompleted || allCorrect) && lab?.success_explanation && (
        <div
          role="status"
          className="rounded-md border border-[#047857]/40 bg-[#047857]/[0.09] px-4 py-3 flex items-start gap-2.5 text-[14px] text-[#111317]"
        >
          <CheckCircle className="w-5 h-5 text-[#047857] shrink-0 mt-0.5" weight="bold" />
          <div className="space-y-0.5">
            <div className="text-xs font-mono font-bold uppercase text-[#047857]">
              Sandbox Cleared
            </div>
            <p className="leading-relaxed text-pretty">{lab.success_explanation}</p>
          </div>
        </div>
      )}

      <footer className="pt-4 border-t border-[#D8D2C5] flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onExplainSimpler?.(explainPrompt)}
          className={[
            'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#111317]/20 bg-[#F3EFE6] hover:bg-[#EAE4D7] text-xs font-semibold text-[#111317] transition-colors cursor-pointer',
            'focus-visible:outline-none focus-visible:ring-2',
            palette.ringClass,
          ].join(' ')}
        >
          <BookOpenText className="w-4 h-4 shrink-0" weight="bold" />
          <span>Confused? Explain this simpler (AI Tutor)</span>
        </button>

        {onContinue && (
          <Button variant={palette.buttonVariant} size="md" onClick={onContinue}>
            <span>{nextLabel}</span>
            <ArrowRight className="w-4 h-4" weight="bold" />
          </Button>
        )}
      </footer>
    </article>
  );
}
