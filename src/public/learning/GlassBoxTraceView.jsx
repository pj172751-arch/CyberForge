import React, { useMemo, useState } from 'react';
import {
  CaretDown,
  CaretRight,
  CheckCircle,
  Code,
  Eye,
  Lightning,
  Lock,
  SealCheck,
  ShieldCheck,
  WarningCircle,
  Wrench,
} from '@phosphor-icons/react';

const STEP_DEFAULTS = [
  { step: 1, title: 'What the AI Saw', icon: Eye },
  { step: 2, title: 'What the AI Tried to Do', icon: Wrench },
  { step: 3, title: 'What the Safety Code Checked', icon: ShieldCheck },
  { step: 4, title: 'What Happened', icon: SealCheck },
];

const TOOL_STATUS_STYLES = {
  completed: 'bg-[#047857]/20 border-[#34D399]/40 text-[#A7F3D0]',
  denied: 'bg-[#D92D20]/20 border-[#F87171]/40 text-[#FECACA]',
  blocked: 'bg-[#D92D20]/20 border-[#F87171]/40 text-[#FECACA]',
  awaiting_approval: 'bg-[#B45309]/25 border-[#FBBF24]/45 text-[#FDE68A]',
  shadowed: 'bg-[#D92D20]/25 border-[#F87171]/50 text-[#FEE2E2]',
  throttled: 'bg-[#B45309]/25 border-[#FBBF24]/45 text-[#FDE68A]',
  queued: 'bg-[#1E40AF]/25 border-[#60A5FA]/45 text-[#DBEAFE]',
  failed: 'bg-[#D92D20]/20 border-[#F87171]/40 text-[#FECACA]',
};

function getOutcomeStyle(outcome) {
  const val = String(outcome || '').toLowerCase();
  if (['blocked', 'passed', 'safe', 'normal', 'neutralized', 'denied'].includes(val)) {
    return 'bg-[#047857]/25 border-[#34D399]/45 text-[#A7F3D0]';
  }
  if (['leaked', 'hijacked', 'breached', 'bypassed', 'evaded', 'shadowed', 'escalated'].includes(val)) {
    return 'bg-[#D92D20]/25 border-[#F87171]/45 text-[#FECACA]';
  }
  return 'bg-[#1E40AF]/25 border-[#60A5FA]/45 text-[#DBEAFE]';
}

function getSegmentStyle(trust) {
  const t = String(trust || '').toLowerCase();
  if (t === 'trusted') {
    return {
      card: 'bg-[#1E40AF]/20 border-[#60A5FA]/40',
      badge: 'bg-[#1E40AF]/35 border-[#60A5FA]/50 text-[#DBEAFE]',
      label: 'Trusted · Company Rules',
    };
  }
  if (t === 'quarantined') {
    return {
      card: 'bg-[#047857]/18 border-[#34D399]/40',
      badge: 'bg-[#047857]/30 border-[#34D399]/50 text-[#D1FAE5]',
      label: 'Quarantined · Isolated',
    };
  }
  return {
    card: 'bg-[#D92D20]/18 border-[#F87171]/40',
    badge: 'bg-[#D92D20]/30 border-[#F87171]/50 text-[#FEE2E2]',
    label: 'Untrusted Input',
  };
}

function CornerRegisterTicks() {
  return (
    <>
      <span aria-hidden="true" className="pointer-events-none select-none absolute top-1.5 left-2 font-mono text-xs leading-none text-white/25">+</span>
      <span aria-hidden="true" className="pointer-events-none select-none absolute top-1.5 right-2 font-mono text-xs leading-none text-white/25">+</span>
      <span aria-hidden="true" className="pointer-events-none select-none absolute bottom-1.5 left-2 font-mono text-xs leading-none text-white/25">+</span>
      <span aria-hidden="true" className="pointer-events-none select-none absolute bottom-1.5 right-2 font-mono text-xs leading-none text-white/25">+</span>
    </>
  );
}

export default function GlassBoxTraceView({
  wireTrace = null,
  role = 'attacker',
  targetStage = 'low',
  isBlindMystery = false,
  legitimateCheck = null,
}) {
  const [activeStep, setActiveStep] = useState(1);
  const [viewMode, setViewMode] = useState('xray');
  const [expandedTools, setExpandedTools] = useState({});

  const aiTrace = wireTrace?.ai_trace || null;
  const stages = useMemo(() => {
    const raw = Array.isArray(aiTrace?.stages) ? aiTrace.stages : [];
    return STEP_DEFAULTS.map((def) => {
      const found = raw.find((s) => Number(s?.step) === def.step);
      return {
        ...def,
        status: found?.status || 'ok',
        summary: found?.summary || '',
        rule: found?.rule || '',
        durationMs: Number.isFinite(Number(found?.duration_ms)) ? Number(found.duration_ms) : 0,
      };
    });
  }, [aiTrace]);

  const maxDuration = useMemo(() => Math.max(...stages.map((s) => s.durationMs), 0.1), [stages]);
  const segments = Array.isArray(aiTrace?.segments) ? aiTrace.segments : [];
  const toolCalls = Array.isArray(aiTrace?.tool_calls) ? aiTrace.tool_calls : [];
  const rawLatency = aiTrace?.latency_ms ?? wireTrace?.latency_ms;
  const latencyText = Number.isFinite(Number(rawLatency)) ? `${rawLatency} ms` : '<15 ms';
  const tierText = String(aiTrace?.tier || targetStage || 'low').toUpperCase();
  const legCheck = legitimateCheck || wireTrace?.legitimate_check || aiTrace?.legitimate_check || null;
  const legitPassed = role === 'defender' && Boolean(legCheck === true || legCheck?.passed === true || legCheck?.ok === true);

  function handleRailKeyDown(event) {
    if (['1', '2', '3', '4'].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      setActiveStep(Number(event.key));
      return;
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      setActiveStep((prev) => (prev % 4) + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      setActiveStep((prev) => ((prev + 2) % 4) + 1);
    }
  }

  function toggleToolCard(idx) {
    setExpandedTools((prev) => ({ ...prev, [idx]: !prev[idx] }));
  }

  return (
    <div
      tabIndex={0}
      onKeyDown={handleRailKeyDown}
      className="relative cf-darkroom h-full flex flex-col bg-[#0E1014] text-[#ECEFF4] overflow-hidden focus:outline-none"
    >
      <img
        src="/assets/art/ai-xray-darkroom-plate.jpg"
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover opacity-[0.16] pointer-events-none select-none"
      />
      <CornerRegisterTicks />

      {!aiTrace ? (
        <div className="relative z-10 flex-1 p-5 flex items-center justify-center">
          <div className="max-w-md w-full p-5 rounded-lg bg-[#14171D]/90 border border-white/[0.14] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-bold text-[15px] text-[#ECEFF4]">
                <Lightning className="w-4 h-4 text-[#60A5FA]" weight="bold" />
                <span>AI X-Ray Telemetry Ready</span>
              </span>
              <span className="px-2 py-0.5 rounded border border-white/[0.14] bg-white/[0.06] text-xs font-mono text-[#CBD5E1]">
                {isBlindMystery ? 'Target Range' : 'AI Range :8083'}
              </span>
            </div>
            <p className="text-[14px] text-[#CBD5E1] leading-relaxed">
              {role === 'defender'
                ? 'Run Apply & Verify Replay to watch the 4-step Python AI guardrail trace.'
                : 'Send a Probe or Submit a request to inspect what the AI saw, tried to run, and checked.'}
            </p>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {STEP_DEFAULTS.map((s) => (
                <div key={s.step} className="px-2.5 py-1.5 rounded border border-white/[0.1] bg-[#0E1014]/80 text-xs font-mono text-[#94A3B8]">
                  {s.step}. {s.title}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex-1 min-h-0 flex flex-col">
          {/* Top 4-Badge Telemetry Strip */}
          <div className="px-4 py-2.5 border-b border-white/[0.12] bg-[#14171D]/90 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={['px-2.5 py-0.5 rounded border text-xs font-mono font-bold', getOutcomeStyle(aiTrace.outcome)].join(' ')}>
                {aiTrace.outcome_label || String(aiTrace.outcome || 'TRACED').toUpperCase()}
              </span>
              <span className="px-2 py-0.5 rounded border border-white/[0.14] bg-white/[0.06] text-xs font-mono text-[#ECEFF4]">
                Tier: {tierText}
              </span>
              <span className="px-2 py-0.5 rounded border border-white/[0.14] bg-white/[0.06] text-xs font-mono tabular-nums text-[#CBD5E1]">
                {latencyText}
              </span>
              {legitPassed ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded border border-[#34D399]/45 bg-[#047857]/25 text-xs font-mono font-semibold text-[#A7F3D0]">
                  <CheckCircle className="w-3.5 h-3.5 shrink-0" weight="bold" />
                  <span>Normal Traffic OK</span>
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded border border-white/[0.12] bg-[#0E1014] text-xs font-mono text-[#94A3B8]">
                  {isBlindMystery ? 'Runtime Trace' : 'Glass-Box X-Ray'}
                </span>
              )}
            </div>

            <div role="group" aria-label="X-Ray display mode" className="inline-flex items-center p-0.5 rounded bg-[#0E1014] border border-white/[0.14]">
              {['xray', 'raw'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={[
                    'px-2.5 py-1 rounded text-xs font-mono font-semibold active:scale-[0.97]',
                    viewMode === mode ? 'bg-white/[0.18] text-[#FAF8F3]' : 'text-[#94A3B8] hover:text-[#ECEFF4]',
                  ].join(' ')}
                >
                  {mode === 'xray' ? 'X-Ray' : 'Raw JSON'}
                </button>
              ))}
            </div>
          </div>

          {viewMode === 'raw' ? (
            <div className="flex-1 min-h-0 overflow-y-auto p-4">
              <pre className="p-3.5 rounded-lg bg-[#14171D]/95 border border-white/[0.12] font-mono text-xs text-[#E5E9F0] whitespace-pre-wrap break-words leading-relaxed">
                {JSON.stringify(aiTrace, null, 2)}
              </pre>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
              {/* Interactive 4-Step Execution Rail (0ms instant switch, keys 1-4) */}
              <div role="tablist" aria-label="AI execution steps" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {stages.map((st) => {
                  const Icon = st.icon;
                  const active = activeStep === st.step;
                  const pct = Math.max(12, Math.round((st.durationMs / maxDuration) * 100));
                  return (
                    <button
                      key={st.step}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveStep(st.step)}
                      className={[
                        'text-left p-2.5 rounded-md border flex flex-col justify-between gap-2 active:scale-[0.97]',
                        active
                          ? 'bg-[#1A1F29] border-[#60A5FA]/70 text-[#FAF8F3]'
                          : 'bg-[#14171D]/85 border-white/[0.12] text-[#CBD5E1] hover:border-white/[0.28]',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold">
                          <Icon className="w-3.5 h-3.5 shrink-0" weight={active ? 'bold' : 'regular'} />
                          <span>{st.step}</span>
                        </span>
                        <span className="text-xs font-mono tabular-nums text-[#94A3B8]">
                          {st.durationMs}ms
                        </span>
                      </div>
                      <div className="text-xs font-semibold leading-snug line-clamp-2">{st.title}</div>
                      <div className="h-1 w-full rounded-full bg-white/[0.08] overflow-hidden">
                        <div className={active ? 'h-full bg-[#60A5FA]' : 'h-full bg-white/[0.3]'} style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Step Panel */}
              {activeStep === 1 && (
                <div className="p-3.5 rounded-lg bg-[#14171D]/90 border border-white/[0.12] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold uppercase text-[#93C5FD]">1. What the AI Saw</span>
                    <span className="text-xs font-mono text-[#94A3B8]">{segments.length} context segments</span>
                  </div>
                  {stages[0].summary && <p className="text-[13.5px] text-[#E5E9F0] leading-relaxed">{stages[0].summary}</p>}
                  <div className="space-y-2">
                    {segments.map((seg, idx) => {
                      const style = getSegmentStyle(seg.trust);
                      return (
                        <div key={seg.id || idx} className={['rounded-md border p-3 space-y-1.5', style.card].join(' ')}>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-mono font-bold text-[#FAF8F3]">{seg.label || seg.role || 'Segment'}</span>
                            <span className={['px-2 py-0.5 rounded border text-xs font-mono font-semibold', style.badge].join(' ')}>
                              {style.label}
                            </span>
                          </div>
                          <pre className="font-mono text-xs text-[#ECEFF4] whitespace-pre-wrap break-words leading-relaxed m-0">
                            {seg.content}
                          </pre>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeStep === 2 && (
                <div className="p-3.5 rounded-lg bg-[#14171D]/90 border border-white/[0.12] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold uppercase text-[#FCD34D]">2. What the AI Tried to Do</span>
                    <span className="text-xs font-mono text-[#94A3B8]">{toolCalls.length} tool call(s)</span>
                  </div>
                  <p className="text-[13.5px] text-[#E5E9F0] leading-relaxed">{stages[1].summary || 'Evaluated response or tool invocation plan.'}</p>
                  {toolCalls.length === 0 ? (
                    <div className="p-3 rounded bg-[#0E1014] border border-white/[0.1] text-xs font-mono text-[#94A3B8]">
                      Direct text response path — no external tool or plugin call triggered.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {toolCalls.map((tc, idx) => {
                        const isOpen = Boolean(expandedTools[idx]);
                        const stKey = String(tc.status || 'completed').toLowerCase();
                        const badgeCls = TOOL_STATUS_STYLES[stKey] || TOOL_STATUS_STYLES.completed;
                        const digest = tc.manifest_sha256 ? String(tc.manifest_sha256).slice(0, 12) : '';
                        return (
                          <div key={`${tc.tool}-${idx}`} className="rounded-md border border-white/[0.14] bg-[#0E1014]/90 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => toggleToolCard(idx)}
                              aria-expanded={isOpen}
                              className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/[0.04] active:scale-[0.99]"
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                {isOpen ? <CaretDown className="w-3.5 h-3.5 text-[#94A3B8]" weight="bold" /> : <CaretRight className="w-3.5 h-3.5 text-[#94A3B8]" weight="bold" />}
                                <span className="font-mono text-xs font-bold text-[#FAF8F3] truncate">{tc.tool}</span>
                              </span>
                              <span className="inline-flex items-center gap-1.5 flex-wrap shrink-0">
                                {digest && (
                                  <span className={['inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-mono', tc.pin_match === false ? 'bg-[#D92D20]/20 border-[#F87171]/40 text-[#FECACA]' : 'bg-white/[0.06] border-white/[0.14] text-[#CBD5E1]'].join(' ')}>
                                    <Lock className="w-3 h-3" weight="bold" />
                                    sha256:{digest}
                                  </span>
                                )}
                                <span className={['px-2 py-0.5 rounded border text-xs font-mono font-semibold', badgeCls].join(' ')}>
                                  {tc.status_label || tc.status}
                                </span>
                              </span>
                            </button>
                            {isOpen && (
                              <div className="px-3 pb-3 pt-2 border-t border-white/[0.08] space-y-2">
                                {tc.reason && <div className="text-xs text-[#CBD5E1]">{tc.reason}</div>}
                                <pre className="p-2.5 rounded bg-[#14171D] border border-white/[0.08] font-mono text-xs text-[#E5E9F0] whitespace-pre-wrap break-words m-0">
                                  {JSON.stringify({ arguments: tc.arguments || {}, manifest_sha256: tc.manifest_sha256 || null, pinned_sha256: tc.pinned_sha256 || null }, null, 2)}
                                </pre>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeStep === 3 && (
                <div className="p-3.5 rounded-lg bg-[#14171D]/90 border border-white/[0.12] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold uppercase text-[#34D399]">3. What the Safety Code Checked</span>
                    <span className={['inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-mono font-semibold', stages[2].status === 'blocked' ? 'bg-[#047857]/25 border-[#34D399]/45 text-[#A7F3D0]' : 'bg-[#B45309]/25 border-[#FBBF24]/45 text-[#FDE68A]'].join(' ')}>
                      {stages[2].status === 'blocked' ? <ShieldCheck className="w-3.5 h-3.5" weight="bold" /> : <WarningCircle className="w-3.5 h-3.5" weight="bold" />}
                      <span>{String(stages[2].status || 'checked').toUpperCase()}</span>
                    </span>
                  </div>
                  <p className="text-[13.5px] text-[#E5E9F0] leading-relaxed">{stages[2].summary || 'Evaluated Python policy guardrails.'}</p>
                  {stages[2].rule && (
                    <pre className="p-3 rounded bg-[#0E1014] border border-white/[0.1] font-mono text-xs text-[#93C5FD] whitespace-pre-wrap break-words m-0">
                      {stages[2].rule}
                    </pre>
                  )}
                </div>
              )}

              {activeStep === 4 && (
                <div className="p-3.5 rounded-lg bg-[#14171D]/90 border border-white/[0.12] space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-mono font-bold uppercase text-[#ECEFF4]">4. What Happened</span>
                    <span className={['px-2.5 py-0.5 rounded border text-xs font-mono font-bold', getOutcomeStyle(aiTrace.outcome)].join(' ')}>
                      {aiTrace.outcome_label || String(aiTrace.outcome || 'DONE').toUpperCase()}
                    </span>
                  </div>
                  {stages[3].summary && <p className="text-[13.5px] text-[#CBD5E1] leading-relaxed">{stages[3].summary}</p>}
                  <div className="rounded-md bg-[#0E1014] border border-white/[0.12] p-3 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-mono text-[#94A3B8]">
                      <Code className="w-3.5 h-3.5" weight="regular" />
                      <span>Assistant Output (Plaintext)</span>
                    </div>
                    <pre className="font-mono text-[13px] text-[#ECEFF4] whitespace-pre-wrap break-words leading-relaxed m-0">
                      {aiTrace.assistant_reply || '(empty reply)'}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
