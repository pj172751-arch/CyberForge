import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Compass,
  Flask,
  GitDiff,
  Lightning,
  ShieldCheck,
  TerminalWindow,
  WarningCircle,
} from '@phosphor-icons/react';
import { Badge, Button, Input, Modal } from '../ui/primitives';
import { getUserScopedKey } from '../../shared/api/sessionSync';

function runDeterministicFilter(rawInput, sandbox) {
  const input = String(rawInput ?? '');
  const tokens = Array.isArray(sandbox?.blocked_tokens) ? sandbox.blocked_tokens : [];
  let output = input;
  for (const tok of tokens) {
    if (tok) {
      output = output.split(tok).join('');
    }
  }
  const presetMatch = (sandbox?.test_cases || []).find((tc) => tc.input === input);
  const stillHasTraversal = output.includes('../') || output.includes('..\\');
  const stillHasScript = /<script/i.test(output);
  const bypassed = presetMatch
    ? Boolean(presetMatch.bypassed)
    : stillHasTraversal || stillHasScript;
  const note = presetMatch
    ? presetMatch.note
    : bypassed
      ? 'Dangerous syntax survived the single-pass literal replacement.'
      : output !== input
        ? 'Literal blocked token was stripped by this pass.'
        : 'No blocked literal token matched this input.';
  return { input, output, bypassed, note };
}

function getDiffVerdictBadge(verdict) {
  if (verdict === 'hardened') return { variant: 'green', label: 'Hardened' };
  if (verdict === 'bypassable') return { variant: 'amber', label: 'Bypassable' };
  return { variant: 'red', label: 'Vulnerable' };
}

export default function OnboardingDojoModal({
  open,
  onClose,
  onLaunchFirstLab,
  roadmap = null,
  initialMode = 'labs',
  initialLabId = null,
  onSelectLens = null,
  role = 'attacker',
  user = null,
}) {
  const foundations = roadmap?.foundations || null;
  const labs = useMemo(
    () => (Array.isArray(foundations?.labs) ? foundations.labs : []),
    [foundations]
  );
  const placement = roadmap?.placement_check || null;
  const experienceLenses = useMemo(
    () => (Array.isArray(roadmap?.experience_lenses) ? roadmap.experience_lenses : []),
    [roadmap]
  );

  const initialIdx = useMemo(() => {
    if (!initialLabId || labs.length === 0) return 0;
    const found = labs.findIndex((l) => l.id === initialLabId);
    return found >= 0 ? found : 0;
  }, [initialLabId, labs]);

  const answersStorageKey = getUserScopedKey('cf_path0_answers', user) || 'cf_path0_answers';
  const [mode, setMode] = useState(initialMode === 'placement' ? 'placement' : 'labs');
  const [labIdx, setLabIdx] = useState(initialIdx);
  const [stepAnswers, setStepAnswers] = useState(() => {
    try {
      const raw = window.localStorage.getItem(answersStorageKey);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(answersStorageKey, JSON.stringify(stepAnswers));
    } catch {
      // Ignore storage failures
    }
  }, [answersStorageKey, stepAnswers]);
  const [activeTaintStage, setActiveTaintStage] = useState('source');
  const [activeDiffTier, setActiveDiffTier] = useState('low');
  const [sandboxInputs, setSandboxInputs] = useState({});

  const [placementIdx, setPlacementIdx] = useState(0);
  const [placementAnswers, setPlacementAnswers] = useState({});
  const [showPlacementResult, setShowPlacementResult] = useState(false);

  const safeLabIdx = Math.min(Math.max(0, labIdx), Math.max(0, labs.length - 1));
  const activeLab = labs[safeLabIdx] || null;
  const config = activeLab?.interactive_config || {};
  const steps = useMemo(
    () => (Array.isArray(config.steps) ? config.steps : []),
    [config.steps]
  );
  const taintNodes = useMemo(
    () => (Array.isArray(config.taint_nodes) ? config.taint_nodes : []),
    [config.taint_nodes]
  );
  const diffTiers = useMemo(
    () => (Array.isArray(config.diff_tiers) ? config.diff_tiers : []),
    [config.diff_tiers]
  );
  const filterSandbox = config.filter_sandbox || null;

  const isLabComplete = useMemo(() => {
    if (!activeLab || steps.length === 0) return false;
    return steps.every((st) => stepAnswers[st.id] === st.correct_id);
  }, [activeLab, steps, stepAnswers]);

  const completedLabsCount = useMemo(
    () =>
      labs.filter((lab) => {
        const stList = lab?.interactive_config?.steps || [];
        return stList.length > 0 && stList.every((st) => stepAnswers[st.id] === st.correct_id);
      }).length,
    [labs, stepAnswers]
  );

  const activeSandboxValue = activeLab
    ? sandboxInputs[activeLab.id] ??
      filterSandbox?.preset_inputs?.[1] ??
      filterSandbox?.preset_inputs?.[0] ??
      ''
    : '';

  const sandboxResult = useMemo(() => {
    if (!filterSandbox) return null;
    return runDeterministicFilter(activeSandboxValue, filterSandbox);
  }, [activeSandboxValue, filterSandbox]);

  const activeTaintNode =
    taintNodes.find((n) => n.stage === activeTaintStage) || taintNodes[0] || null;
  const activeDiffNode =
    diffTiers.find((d) => d.tier === activeDiffTier) || diffTiers[0] || null;

  const questions = useMemo(
    () => (Array.isArray(placement?.questions) ? placement.questions : []),
    [placement]
  );
  const safeQIdx = Math.min(Math.max(0, placementIdx), Math.max(0, questions.length - 1));
  const activeQuestion = questions[safeQIdx] || null;
  const allPlacementAnswered =
    questions.length > 0 && questions.every((q) => Boolean(placementAnswers[q.id]));

  const placementOutcome = useMemo(() => {
    if (!placement || questions.length === 0) return null;
    let totalScore = 0;
    for (const q of questions) {
      const pickedId = placementAnswers[q.id];
      const opt = (q.options || []).find((o) => o.id === pickedId);
      totalScore += Number(opt?.level_weight || 0);
    }
    const maxPossible = questions.reduce(
      (sum, q) => sum + Math.max(...(q.options || []).map((o) => Number(o.level_weight || 0)), 0),
      0
    );
    const rules = Array.isArray(placement.recommended_lens_map)
      ? placement.recommended_lens_map
      : [];
    const rule =
      rules.find((r) => totalScore >= r.min_score && totalScore <= r.max_score) || rules[0] || null;
    const lensMeta = experienceLenses.find((l) => l.id === rule?.lens_id) || null;
    return { totalScore, maxPossible, rule, lensMeta };
  }, [placement, questions, placementAnswers, experienceLenses]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        mode === 'placement'
          ? placement?.title || '2-Minute Skill Calibration'
          : foundations?.title || 'Course 0.1 · Security Foundations'
      }
      description={
        mode === 'placement'
          ? placement?.subtitle ||
            'Answer 4 short code checks to spotlight the right starting Path.'
          : foundations?.subtitle ||
            'Interactive micro-labs covering HTTP wire anatomy, taint flow, blocklist failures, and tier diffs.'
      }
      size="lg"
      footer={
        mode === 'labs' ? (
          <div className="flex items-center justify-between w-full gap-2 flex-wrap">
            <span className="text-xs font-mono text-[#4B5260] tabular-nums">
              {completedLabsCount}/{labs.length || 4} micro-labs completed
            </span>
            <div className="flex items-center gap-2">
              {safeLabIdx > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setLabIdx((i) => Math.max(0, i - 1))}
                >
                  <ArrowLeft className="w-4 h-4" weight="bold" />
                  <span>Previous</span>
                </Button>
              )}
              {safeLabIdx < labs.length - 1 ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setLabIdx((i) => Math.min(labs.length - 1, i + 1))}
                >
                  <span>Next Micro-Lab</span>
                  <ArrowRight className="w-4 h-4" weight="bold" />
                </Button>
              ) : (
                <Button
                  type="button"
                  variant={role === 'defender' ? 'defender' : 'attacker'}
                  size="sm"
                  onClick={() => {
                    onClose?.();
                    onLaunchFirstLab?.();
                  }}
                >
                  <CheckCircle className="w-4 h-4" weight="bold" />
                  <span>Enter Track I Target</span>
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between w-full gap-2 flex-wrap">
            <span className="text-xs font-mono text-[#4B5260] tabular-nums">
              {Object.keys(placementAnswers).length}/{questions.length || 4} answered
            </span>
            <div className="flex items-center gap-2">
              {showPlacementResult ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setPlacementAnswers({});
                      setPlacementIdx(0);
                      setShowPlacementResult(false);
                    }}
                  >
                    Retake
                  </Button>
                  {placementOutcome?.rule?.lens_id && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        onSelectLens?.(placementOutcome.rule.lens_id);
                        onClose?.();
                      }}
                    >
                      <Compass className="w-4 h-4" weight="bold" />
                      <span>Apply Recommended Lens</span>
                    </Button>
                  )}
                </>
              ) : (
                <>
                  {safeQIdx > 0 && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setPlacementIdx((i) => Math.max(0, i - 1))}
                    >
                      <ArrowLeft className="w-4 h-4" weight="bold" />
                      <span>Previous</span>
                    </Button>
                  )}
                  {safeQIdx < questions.length - 1 ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => setPlacementIdx((i) => Math.min(questions.length - 1, i + 1))}
                    >
                      <span>Next Question</span>
                      <ArrowRight className="w-4 h-4" weight="bold" />
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!allPlacementAnswered}
                      onClick={() => setShowPlacementResult(true)}
                    >
                      <CheckCircle className="w-4 h-4" weight="bold" />
                      <span>See Recommended Path</span>
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        )
      }
    >
      <div className="space-y-4">
        {/* Two Spacious Mode Tabs */}
        <div
          role="tablist"
          aria-label="Orientation mode"
          className="inline-flex items-center p-1 rounded-md bg-[#EAE4D7] border border-[#111317]/15 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'labs'}
            onClick={() => setMode('labs')}
            className={[
              'px-3 py-1.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors',
              mode === 'labs'
                ? 'bg-[#111317] text-[#FAF8F3]'
                : 'text-[#4B5260] hover:text-[#111317]',
            ].join(' ')}
          >
            <Flask className="w-3.5 h-3.5" weight="bold" />
            <span>Course 0.1 Micro-Labs ({labs.length || 4})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'placement'}
            onClick={() => setMode('placement')}
            className={[
              'px-3 py-1.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors',
              mode === 'placement'
                ? 'bg-[#111317] text-[#FAF8F3]'
                : 'text-[#4B5260] hover:text-[#111317]',
            ].join(' ')}
          >
            <Compass className="w-3.5 h-3.5" weight="bold" />
            <span>2-Min Placement Check</span>
          </button>
        </div>

        {mode === 'labs' ? (
          !activeLab ? (
            <div className="py-8 text-center text-[14px] text-[#4B5260]">
              Loading Course 0.1 interactive micro-labs...
            </div>
          ) : (
            <div className="space-y-4">
              {/* Lab Selector Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {labs.map((lab, idx) => {
                  const stList = lab?.interactive_config?.steps || [];
                  const done =
                    stList.length > 0 && stList.every((st) => stepAnswers[st.id] === st.correct_id);
                  const active = idx === safeLabIdx;
                  return (
                    <button
                      key={lab.id}
                      type="button"
                      onClick={() => setLabIdx(idx)}
                      className={[
                        'px-3 py-2 rounded-md border text-left transition-colors flex items-center justify-between gap-2',
                        active
                          ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                          : 'bg-[#FAF8F3] border-[#111317]/15 text-[#111317] hover:bg-[#EAE4D7]/60',
                      ].join(' ')}
                    >
                      <div className="min-w-0">
                        <div
                          className={[
                            'text-xs font-mono font-semibold',
                            active ? 'text-[#FAF8F3]/80' : 'text-[#4B5260]',
                          ].join(' ')}
                        >
                          {lab.id}
                        </div>
                        <div className="text-xs font-bold truncate">{lab.badge}</div>
                      </div>
                      {done && (
                        <CheckCircle
                          className={['w-4 h-4 shrink-0', active ? 'text-[#34D399]' : 'text-[#047857]'].join(' ')}
                          weight="fill"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Lab Header + Prompt */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Badge variant="amber">{activeLab.badge}</Badge>
                    <h3 className="text-[16px] font-bold text-[#111317]">{activeLab.title}</h3>
                  </div>
                  <span className="text-xs font-mono text-[#4B5260]">
                    ~{activeLab.estimated_mins}m
                  </span>
                </div>
                <p className="text-[14px] text-[#1C1F26] leading-relaxed">{activeLab.prompt}</p>
              </div>

              {/* Darkroom Wire / Code Stimulus */}
              <pre className="cf-darkroom p-4 rounded-lg bg-[#0E1014] border border-[#111317] font-mono text-[13px] leading-relaxed text-[#ECEFF4] whitespace-pre-wrap overflow-x-auto">
                {activeLab.code_or_wire}
              </pre>

              {/* Interactive Taint Pipeline (L0.2) */}
              {taintNodes.length > 0 && (
                <div className="p-4 rounded-lg bg-[#EAE4D7]/45 border border-[#111317]/15 space-y-3">
                  <div className="text-xs font-mono uppercase tracking-wider font-semibold text-[#4B5260]">
                    Click a Stage to Inspect Dataflow
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {taintNodes.map((node) => {
                      const selected = activeTaintNode?.stage === node.stage;
                      return (
                        <button
                          key={node.stage}
                          type="button"
                          onClick={() => setActiveTaintStage(node.stage)}
                          className={[
                            'p-3 rounded-md border text-left transition-colors',
                            selected
                              ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                              : 'bg-[#FAF8F3] border-[#111317]/15 text-[#111317] hover:bg-[#EAE4D7]',
                          ].join(' ')}
                        >
                          <div
                            className={[
                              'text-xs font-mono uppercase font-bold',
                              selected ? 'text-[#FCD34D]' : 'text-[#D92D20]',
                            ].join(' ')}
                          >
                            {node.stage}
                          </div>
                          <div className="text-[13px] font-bold mt-0.5">{node.label}</div>
                        </button>
                      );
                    })}
                  </div>
                  {activeTaintNode && (
                    <div className="p-3 rounded-md bg-[#FAF8F3] border border-[#111317]/15 space-y-1.5">
                      <p className="text-[13.5px] text-[#1C1F26]">{activeTaintNode.detail}</p>
                      <pre className="font-mono text-xs text-[#111317] bg-[#EAE4D7]/60 px-2.5 py-1.5 rounded overflow-x-auto">
                        {activeTaintNode.code_hint}
                      </pre>
                    </div>
                  )}
                </div>
              )}

              {/* Interactive Blocklist Filter Sandbox (L0.3) */}
              {filterSandbox && sandboxResult && (
                <div className="p-4 rounded-lg bg-[#EAE4D7]/45 border border-[#111317]/15 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[14px] font-bold text-[#111317]">
                      <TerminalWindow className="w-4 h-4 text-[#B45309]" weight="bold" />
                      <span>Live Filter Sandbox</span>
                    </div>
                    <span className="text-xs font-mono text-[#4B5260]">
                      {filterSandbox.function_name}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(filterSandbox.preset_inputs || []).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setSandboxInputs((prev) => ({ ...prev, [activeLab.id]: preset }))
                        }
                        className={[
                          'px-2.5 py-1 rounded border font-mono text-xs transition-colors',
                          activeSandboxValue === preset
                            ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                            : 'bg-[#FAF8F3] border-[#111317]/20 text-[#111317] hover:bg-[#EAE4D7]',
                        ].join(' ')}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <Input
                    type="text"
                    value={activeSandboxValue}
                    onChange={(e) =>
                      setSandboxInputs((prev) => ({ ...prev, [activeLab.id]: e.target.value }))
                    }
                    placeholder="Type a test payload (e.g. ....//etc or <ScRiPt>)..."
                    aria-label="Test string for blocklist sandbox"
                    className="font-mono text-[13.5px]"
                  />

                  <div className="cf-darkroom rounded-md bg-[#0E1014] border border-[#111317] p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-mono text-[#C8CFD8]">
                        Output After 1 Pass:
                      </span>
                      <Badge variant={sandboxResult.bypassed ? 'red' : 'green'}>
                        {sandboxResult.bypassed ? 'BYPASSED' : 'TOKEN STRIPPED'}
                      </Badge>
                    </div>
                    <pre className="font-mono text-[13.5px] text-[#ECEFF4] whitespace-pre-wrap break-all">
                      {sandboxResult.output || '(empty string)'}
                    </pre>
                    <p className="text-xs text-[#C8CFD8]">{sandboxResult.note}</p>
                  </div>

                  <p className="text-xs text-[#4B5260]">
                    Hint: {filterSandbox.expected_bypass_hint}
                  </p>
                </div>
              )}

              {/* Interactive Tier Diff Comparison (L0.4) */}
              {diffTiers.length > 0 && (
                <div className="p-4 rounded-lg bg-[#EAE4D7]/45 border border-[#111317]/15 space-y-3">
                  <div className="flex items-center gap-2 text-[14px] font-bold text-[#111317]">
                    <GitDiff className="w-4 h-4 text-[#1E40AF]" weight="bold" />
                    <span>Inspect 4-Tier Evolution</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {diffTiers.map((tierItem) => {
                      const badge = getDiffVerdictBadge(tierItem.verdict);
                      const selected = activeDiffNode?.tier === tierItem.tier;
                      return (
                        <button
                          key={tierItem.tier}
                          type="button"
                          onClick={() => setActiveDiffTier(tierItem.tier)}
                          className={[
                            'p-2.5 rounded-md border text-left transition-colors space-y-1',
                            selected
                              ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                              : 'bg-[#FAF8F3] border-[#111317]/15 text-[#111317] hover:bg-[#EAE4D7]',
                          ].join(' ')}
                        >
                          <div className="text-xs font-mono uppercase font-bold">
                            {tierItem.tier}
                          </div>
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </button>
                      );
                    })}
                  </div>
                  {activeDiffNode && (
                    <div className="p-3 rounded-md bg-[#FAF8F3] border border-[#111317]/15 text-[13.5px] text-[#1C1F26]">
                      <strong className="uppercase font-mono text-xs mr-1.5">
                        {activeDiffNode.tier}:
                      </strong>
                      {activeDiffNode.summary}
                    </div>
                  )}
                </div>
              )}

              {/* Interactive Step Checks */}
              {steps.length > 0 && (
                <div className="space-y-3">
                  {steps.map((step, sIdx) => {
                    const picked = stepAnswers[step.id];
                    const isRight = picked === step.correct_id;
                    return (
                      <div
                        key={step.id}
                        className="p-4 rounded-lg bg-[#FAF8F3] border border-[#111317]/15 space-y-2.5"
                      >
                        <div className="text-[14px] font-bold text-[#111317]">
                          {sIdx + 1}. {step.prompt}
                        </div>
                        <div className="space-y-1.5">
                          {(step.options || []).map((opt) => {
                            const selected = picked === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setStepAnswers((prev) => ({ ...prev, [step.id]: opt.id }))
                                }
                                className={[
                                  'w-full text-left px-3 py-2 rounded-md border text-[13.5px] transition-colors flex items-center justify-between gap-2',
                                  selected
                                    ? isRight
                                      ? 'bg-[#047857]/10 border-[#047857] text-[#111317] font-semibold'
                                      : 'bg-[#B45309]/10 border-[#B45309] text-[#111317] font-semibold'
                                    : 'bg-[#F3EFE6]/60 border-[#111317]/15 text-[#1C1F26] hover:bg-[#EAE4D7]',
                                ].join(' ')}
                              >
                                <span>{opt.label}</span>
                                {selected && (
                                  <span className="text-xs font-mono shrink-0">
                                    {isRight ? 'Correct' : 'Retry'}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {picked && (
                          <div
                            className={[
                              'p-2.5 rounded text-xs leading-relaxed border',
                              isRight
                                ? 'bg-[#047857]/8 border-[#047857]/30 text-[#047857]'
                                : 'bg-[#B45309]/8 border-[#B45309]/30 text-[#92400E]',
                            ].join(' ')}
                          >
                            {isRight
                              ? step.feedback
                              : 'Not quite — inspect the snippet above and try another channel or option.'}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {isLabComplete && (
                <div className="p-4 rounded-lg bg-[#047857]/10 border border-[#047857]/35 flex items-start gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-[#047857] shrink-0 mt-0.5" weight="fill" />
                  <div className="space-y-1">
                    <div className="text-[14px] font-bold text-[#111317]">
                      Micro-Lab Verified
                    </div>
                    <p className="text-[13.5px] text-[#1C1F26] leading-relaxed">
                      {activeLab.success_explanation}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )
        ) : !placement || questions.length === 0 ? (
          <div className="py-8 text-center text-[14px] text-[#4B5260]">
            Loading 2-Minute Placement Check...
          </div>
        ) : showPlacementResult && placementOutcome ? (
          <div className="p-5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lightning className="w-5 h-5 text-[#B45309]" weight="fill" />
                <h3 className="text-lg font-bold text-[#111317]">
                  Recommended Lens:{' '}
                  {placementOutcome.lensMeta?.label || placementOutcome.rule?.lens_id}
                </h3>
              </div>
              <Badge variant="ink" className="font-mono tabular-nums">
                Score {placementOutcome.totalScore}/{placementOutcome.maxPossible}
              </Badge>
            </div>
            {placementOutcome.lensMeta?.headline && (
              <p className="text-[15px] font-semibold text-[#111317]">
                {placementOutcome.lensMeta.headline}
              </p>
            )}
            <p className="text-[14px] text-[#1C1F26] leading-relaxed">
              {placementOutcome.rule?.rationale}
            </p>
          </div>
        ) : activeQuestion ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {questions.map((q, idx) => {
                  const answered = Boolean(placementAnswers[q.id]);
                  const active = idx === safeQIdx;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setPlacementIdx(idx)}
                      className={[
                        'h-7 px-2.5 rounded text-xs font-mono font-semibold border transition-colors',
                        active
                          ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                          : answered
                            ? 'bg-[#047857]/12 border-[#047857]/35 text-[#047857]'
                            : 'bg-[#FAF8F3] border-[#111317]/20 text-[#4B5260]',
                      ].join(' ')}
                    >
                      Q{idx + 1}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-mono text-[#4B5260]">
                Question {safeQIdx + 1} of {questions.length}
              </span>
            </div>

            <p className="text-[15px] font-bold text-[#111317] leading-snug">
              {activeQuestion.prompt}
            </p>

            <pre className="cf-darkroom p-4 rounded-lg bg-[#0E1014] border border-[#111317] font-mono text-[13px] text-[#ECEFF4] whitespace-pre-wrap overflow-x-auto">
              {activeQuestion.snippet}
            </pre>

            <div className="space-y-2">
              {(activeQuestion.options || []).map((opt) => {
                const picked = placementAnswers[activeQuestion.id] === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setPlacementAnswers((prev) => ({
                        ...prev,
                        [activeQuestion.id]: opt.id,
                      }))
                    }
                    className={[
                      'w-full text-left px-3.5 py-2.5 rounded-lg border text-[14px] transition-colors flex items-center justify-between gap-3',
                      picked
                        ? 'bg-[#111317] border-[#111317] text-[#FAF8F3] font-semibold'
                        : 'bg-[#FAF8F3] border-[#111317]/20 text-[#111317] hover:bg-[#EAE4D7]/60',
                    ].join(' ')}
                  >
                    <span>{opt.label}</span>
                    {picked ? (
                      <CheckCircle className="w-4 h-4 text-[#34D399] shrink-0" weight="fill" />
                    ) : (
                      <WarningCircle className="w-4 h-4 text-transparent shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
