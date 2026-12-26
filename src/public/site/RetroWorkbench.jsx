import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, CheckCircle, Info, ShieldWarning, Warning } from '@phosphor-icons/react';
import { WORKBENCH_ENGINES, WORKBENCH_TOOLTIPS } from './siteData';
import { BreachCursorSprite } from './CyberSprites';

function SmartTip({ tip }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="cf-tooltip-wrap">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        onBlur={() => setOpen(false)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 underline decoration-dotted underline-offset-4 text-[#B7F2E0] hover:text-[#FFF3E6] text-[13px] font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7F2E0] rounded-sm"
      >
        <span>{tip.term}</span>
        <Info className="w-3.5 h-3.5" weight="bold" />
      </button>
      <span role="tooltip" data-open={open} className="cf-tooltip-popover text-left">
        <span className="block cf-mono text-[12px] font-semibold text-[#381932] mb-1">
          {tip.term}
        </span>
        <span className="block text-[13px] leading-snug text-[#0B2620]">{tip.body}</span>
      </span>
    </span>
  );
}

export default function RetroWorkbench({ currentUser = null }) {
  const [engineId, setEngineId] = useState('ai');
  const [codeState, setCodeState] = useState('weak_fix');
  const [probePhase, setProbePhase] = useState('idle'); // 'idle' | 'probing' | 'done'
  const timerRef = useRef(null);

  const engine = WORKBENCH_ENGINES.find((e) => e.id === engineId) || WORKBENCH_ENGINES[0];
  const specimen = engine.states[codeState] || engine.states.vulnerable;

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const resetProbe = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setProbePhase('idle');
  };

  const handleEngineSwitch = (nextId) => {
    resetProbe();
    setEngineId(nextId);
  };

  const handleStateSwitch = (nextState) => {
    resetProbe();
    setCodeState(nextState);
  };

  const handleRunProbe = () => {
    if (probePhase === 'probing') return;
    resetProbe();
    setProbePhase('probing');
    timerRef.current = window.setTimeout(() => {
      setProbePhase('done');
    }, 580);
  };

  const redHref = currentUser
    ? `/courses/${engine.redCourseId}`
    : `/signup?role=attacker&next=${encodeURIComponent(`/courses/${engine.redCourseId}`)}`;
  const blueHref = currentUser
    ? `/courses/${engine.blueCourseId}`
    : `/signup?role=defender&next=${encodeURIComponent(`/courses/${engine.blueCourseId}`)}`;

  return (
    <section
      aria-labelledby="workbench-heading"
      className="cf-plum-blueprint border-y-2 border-[#004437] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-[1360px] px-5 sm:px-8 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-[60ch] space-y-2.5">
            <p className="cf-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[#B7F2E0]">
              Interactive Specimen · Three Live Engines
            </p>
            <h2
              id="workbench-heading"
              className="cf-display text-[34px] sm:text-[44px] leading-[1.06] text-[#FFF3E6] text-balance"
            >
              Watch a weak fix break in real time.
            </h2>
            <p className="text-[16px] leading-relaxed text-[#FFF3E6]/85">
              Compare raw bugs, a <SmartTip tip={WORKBENCH_TOOLTIPS.weakFix} />, and a clean patch checked with <SmartTip tip={WORKBENCH_TOOLTIPS.normalTraffic} /> inside <SmartTip tip={WORKBENCH_TOOLTIPS.zeroEgress} />.
            </p>
          </div>
          <div className="cf-mono text-[12px] text-[#B7F2E0] border border-[#B7F2E0]/30 bg-[#004437] px-3.5 py-2 self-start lg:self-auto">
            Synthetic preview · Zero spoilers
          </div>
        </div>

        {/* Deep Plum + Pine Teal Interactive Console Frame */}
        <div className="cf-plum-frame bg-[#250F21]">
          {/* Engine tabs rail */}
          <div className="bg-[#004437] border-b border-[#B7F2E0]/25 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-nowrap overflow-x-auto gap-2 pb-1 max-w-full" role="tablist" aria-label="Range engine selector">
              {WORKBENCH_ENGINES.map((item) => {
                const active = item.id === engine.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleEngineSwitch(item.id)}
                    className={[
                      'px-3.5 py-2 cf-mono text-[12px] font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7F2E0]',
                      active
                        ? 'bg-[#B7F2E0] text-[#002E25] border-[#B7F2E0]'
                        : 'bg-[#002E25]/60 text-[#FFF3E6] border-[#B7F2E0]/25 hover:border-[#B7F2E0]',
                    ].join(' ')}
                  >
                    {item.label} · {item.count}
                  </button>
                );
              })}
            </div>
            <span className="cf-mono text-[12px] text-[#B7F2E0] shrink-0">{engine.portTag}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Code Handler Pane */}
            <div className="lg:col-span-7 p-5 sm:p-7 border-b lg:border-b-0 lg:border-r border-[#B7F2E0]/20 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="cf-mono text-[12px] text-[#B7F2E0]">{engine.endpoint}</span>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Patch state">
                  {Object.entries(engine.states).map(([key, st]) => {
                    const active = key === codeState;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleStateSwitch(key)}
                        aria-pressed={active}
                        className={[
                          'px-3 py-1.5 cf-mono text-[12px] font-semibold border cursor-pointer transition-colors',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7F2E0]',
                          active
                            ? 'bg-[#FFF3E6] text-[#381932] border-[#FFF3E6]'
                            : 'bg-transparent text-[#FFF3E6]/80 border-[#B7F2E0]/25 hover:border-[#FFF3E6]',
                        ].join(' ')}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <pre className="bg-[#002E25] border border-[#B7F2E0]/25 p-4 sm:p-5 whitespace-pre-wrap break-words sm:whitespace-pre sm:overflow-x-auto cf-mono text-[12.5px] sm:text-[13px] leading-[1.65] text-[#FFF3E6]">
                <code>{specimen.code}</code>
              </pre>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleRunProbe}
                  disabled={probePhase === 'probing'}
                  className="cf-btn-mint relative overflow-hidden px-5 py-2.5 text-[14px] font-semibold rounded-sm cursor-pointer disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFF3E6]"
                >
                  {probePhase === 'probing' && (
                    <span
                      aria-hidden="true"
                      className="cf-probe-progress-bar absolute inset-0 bg-[#004437]/25"
                    />
                  )}
                  <BreachCursorSprite size={18} className="relative z-10" />
                  <span className="relative z-10">
                    {probePhase === 'probing'
                      ? 'Replaying probe...'
                      : probePhase === 'done'
                        ? 'Replay Probe Again'
                        : 'Run Live Probe'}
                  </span>
                </button>
                <span className="cf-mono text-[12px] text-[#FFF3E6]/75">
                  Deterministic replay inside preview
                </span>
              </div>
            </div>

            {/* Probe Verdict Pane */}
            <div className="lg:col-span-5 p-5 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <p className="cf-mono text-[12px] uppercase tracking-[0.06em] text-[#B7F2E0]">
                  Replay Telemetry
                </p>

                {probePhase === 'idle' && (
                  <div className="border border-dashed border-[#B7F2E0]/30 p-5 space-y-2">
                    <p className="text-[15px] font-semibold text-[#FFF3E6]">
                      Ready to test {specimen.label.toLowerCase()} handler.
                    </p>
                    <p className="text-[14px] text-[#FFF3E6]/75 leading-relaxed">
                      Click <strong>Run Live Probe</strong> to inspect whether the adversarial check gets blocked while benign traffic keeps passing.
                    </p>
                  </div>
                )}

                {probePhase === 'probing' && (
                  <div className="border border-[#B7F2E0]/30 bg-[#381932] p-5 space-y-3" aria-live="polite">
                    <div className="cf-skeleton-line h-4 w-2/5 rounded-sm" />
                    <div className="cf-skeleton-line h-3.5 w-full rounded-sm" />
                    <div className="cf-skeleton-line h-3.5 w-4/5 rounded-sm" />
                    <div className="cf-skeleton-line h-3 w-3/5 rounded-sm" />
                  </div>
                )}

                {probePhase === 'done' && (
                  <div
                    aria-live="polite"
                    className={[
                      'border-2 p-5 space-y-3',
                      specimen.verdict === 'sealed'
                        ? 'border-[#B7F2E0] bg-[#004437]'
                        : 'border-[#FFF3E6]/50 bg-[#381932]',
                    ].join(' ')}
                  >
                    <div className="flex items-center gap-2 cf-mono text-[12px] font-semibold text-[#B7F2E0]">
                      {specimen.verdict === 'sealed' ? (
                        <CheckCircle className="w-4 h-4 shrink-0" weight="bold" />
                      ) : specimen.verdict === 'trap' ? (
                        <Warning className="w-4 h-4 shrink-0" weight="bold" />
                      ) : (
                        <ShieldWarning className="w-4 h-4 shrink-0" weight="bold" />
                      )}
                      <span>{specimen.probeStatus}</span>
                    </div>
                    <p className="text-[14px] leading-relaxed text-[#FFF3E6]">
                      {specimen.probeDetail}
                    </p>
                    <div className="pt-2 border-t border-[#B7F2E0]/20 cf-mono text-[12px] text-[#B7F2E0]">
                      {specimen.normalTraffic}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#B7F2E0]/20">
                <Link
                  to={redHref}
                  className="px-4 py-2.5 border border-[#FFF3E6]/40 text-[#FFF3E6] hover:bg-[#FFF3E6] hover:text-[#381932] transition-colors text-[13px] font-semibold inline-flex items-center justify-between gap-2"
                >
                  <span>{engine.redCourseLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" weight="bold" />
                </Link>
                <Link
                  to={blueHref}
                  className="px-4 py-2.5 border border-[#B7F2E0]/50 text-[#B7F2E0] hover:bg-[#B7F2E0] hover:text-[#002E25] transition-colors text-[13px] font-semibold inline-flex items-center justify-between gap-2"
                >
                  <span>{engine.blueCourseLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" weight="bold" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
