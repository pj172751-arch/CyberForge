import React, { useEffect, useRef } from 'react';
import { Code, Globe, Lightning } from '@phosphor-icons/react';
import { SkeletonHandoff, TabPillGlide } from '../../components/ui/microSpells';
import {
  HttpWireInspector,
  LiveSinkVisualizer,
  SinkCodeViewer,
} from '../../components/console/LabVisualizer';
import GlassBoxTraceView from './GlassBoxTraceView';

const SOURCE_TIERS = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'impossible', label: 'Impossible' },
];

/**
 * Shared right-hand darkroom terminal pane for Attacker Studio & Defender Remediate Studio.
 * Wires TabPillGlide, SkeletonHandoff, darkroom typography/wrap prefs, and Sink/Wire/Dataflow views.
 */
export default function StudioDarkroomPane({
  role = 'attacker',
  rightSubTab = 'source',
  onRightSubTabChange,
  sourceLoading = false,
  challengeSource = null,
  sourceTier = 'low',
  onSourceTierChange,
  targetStage = null,
  onSyncSourceTier = null,
  activeSourceCode = '',
  targetMeta,
  selectedLine = null,
  onSelectLine = null,
  onClearLine,
  locateFeedback = null,
  vulnerableLines = [],
  codeFontSize = 13,
  codeLineWrap = false,
  wireTrace = null,
  legitimateCheck = null,
  replayMatrix = null,
  sinkVisualizerProps = {},
  sourceTitle = '',
  emptySourceMessage = '',
  lineConfirmText = '',
  lineMissText = '',
}) {
  const isDefender = role === 'defender';
  const isMysteryBlind = Boolean(targetMeta?.isMysteryBlind);
  const hasAiTrace = Boolean(wireTrace?.ai_trace);
  const showAiXrayTab = !isMysteryBlind && (Boolean(targetMeta?.isAi) || hasAiTrace);
  const renderAiXray = hasAiTrace || (!isMysteryBlind && Boolean(targetMeta?.isAi));
  const lastAiTraceRef = useRef(null);

  useEffect(() => {
    const trace = wireTrace?.ai_trace || null;
    if (trace && trace !== lastAiTraceRef.current) {
      lastAiTraceRef.current = trace;
      onRightSubTabChange?.('sink');
    } else if (!trace) {
      lastAiTraceRef.current = null;
    }
  }, [wireTrace?.ai_trace, onRightSubTabChange]);

  const tabItems = [
    { id: 'source', label: targetMeta.tabLabel, icon: Code },
    { id: 'wire', label: 'Live HTTP Wire', icon: Globe },
    {
      id: 'sink',
      label: showAiXrayTab ? 'AI X-Ray' : 'Sink Dataflow',
      icon: Lightning,
      badge: hasAiTrace && rightSubTab !== 'sink' ? '•' : undefined,
    },
  ];
  const allowLineAudit = isDefender ? sourceTier === 'low' : true;
  const showLineFeedback =
    sourceTier === 'low' && (selectedLine !== null || Boolean(locateFeedback));
  const lineConfirmed = Boolean(
    challengeSource?.sink_located || locateFeedback?.correct || locateFeedback?.sink_located
  );

  const resolvedLegitimateCheck =
    legitimateCheck ||
    (Array.isArray(replayMatrix)
      ? (() => {
          const leg = replayMatrix.find((v) => v?.id === 'legitimate_check');
          return leg ? { passed: !leg.exploited } : null;
        })()
      : null);

  return (
    <section className="flex-1 min-w-0 max-w-full cf-darkroom rounded-lg bg-[#0E1014] text-[#ECEFF4] border border-[#111317] flex flex-col lg:min-h-0 overflow-hidden">
      <div className="px-4 py-2 border-b border-white/[0.1] bg-[#14171D] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <TabPillGlide
          items={tabItems}
          activeId={rightSubTab}
          onChange={onRightSubTabChange}
          ariaLabel={isDefender ? 'Darkroom inspection tabs' : 'Darkroom telemetry tabs'}
          size="sm"
          tone={isDefender ? 'defender' : 'attacker'}
        />

        {rightSubTab === 'source' && challengeSource?.source_available && (
          <div className="flex items-center gap-2 flex-wrap">
            {!isDefender &&
              targetStage &&
              sourceTier !== targetStage &&
              sourceTier !== 'impossible' && (
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#B45309]/25 border border-[#FBBF24]/40 text-xs font-mono text-[#FDE68A]">
                  <span>
                    Viewing {targetMeta.tierFilename(sourceTier)} · Target {targetStage}
                  </span>
                  {typeof onSyncSourceTier === 'function' && (
                    <button
                      type="button"
                      onClick={onSyncSourceTier}
                      className="underline font-bold text-[#FAF8F3] hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white rounded-sm"
                    >
                      Sync
                    </button>
                  )}
                </div>
              )}
            <div
              role="group"
              aria-label={`${targetMeta.languageLabel} handler tier`}
              className="inline-flex items-center p-0.5 rounded bg-[#0E1014] border border-white/[0.12]"
            >
              {SOURCE_TIERS.filter(
                (tier) =>
                  tier.id === 'low' ||
                  tier.id === 'impossible' ||
                  Boolean(challengeSource?.sources_by_tier?.[tier.id])
              ).map((tier) => {
                const active = sourceTier === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => onSourceTierChange?.(tier.id)}
                    className={[
                      'px-2 py-1 rounded text-xs font-mono font-semibold transition-colors',
                      active
                        ? 'bg-white/[0.16] text-[#FAF8F3]'
                        : 'text-[#9CA3AF] hover:text-[#ECEFF4]',
                    ].join(' ')}
                  >
                    {tier.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 lg:min-h-0 overflow-hidden flex flex-col">
        {rightSubTab === 'source' && (
          <div className={sourceLoading ? 'flex-1 min-h-0 p-4 space-y-2.5' : 'flex-1 min-h-0 flex flex-col'}>
            {sourceLoading && (
              <div className="text-xs font-mono text-[#9CA3AF]">
                Loading live target handler source...
              </div>
            )}
            <SkeletonHandoff
              loading={sourceLoading}
              variant="codePane"
              className={sourceLoading ? '' : 'flex-1 min-h-0 flex flex-col'}
            >
              <div className="flex-1 min-h-0 flex flex-col">
                <SinkCodeViewer
                  code={activeSourceCode}
                  copyLabel={targetMeta.copyLabel}
                  sinkPattern={
                    sourceTier === 'impossible' || !challengeSource?.sink_located
                      ? null
                      : challengeSource?.sink_pattern
                  }
                  title={sourceTitle}
                  emptyMessage={emptySourceMessage}
                  highlightTone={sourceTier === 'impossible' ? 'amber' : 'crimson'}
                  selectedLine={allowLineAudit ? selectedLine : null}
                  onSelectLine={allowLineAudit ? onSelectLine : null}
                  vulnerableLines={
                    sourceTier === 'low' && challengeSource?.sink_located ? vulnerableLines : []
                  }
                  diffLines={
                    sourceTier === 'medium' || sourceTier === 'high'
                      ? challengeSource?.tier_diffs?.[sourceTier] || []
                      : []
                  }
                  blindMode={sourceTier === 'low' && !challengeSource?.sink_located}
                  codeFontSize={codeFontSize}
                  codeLineWrap={codeLineWrap}
                  className="flex-1 min-h-0 border-0 rounded-none"
                />
                {showLineFeedback && (
                  <div className="px-4 py-2 border-t border-white/[0.1] bg-[#14171D] flex items-center justify-between gap-2 text-xs font-mono shrink-0">
                    <span className={lineConfirmed ? 'text-[#34D399]' : 'text-[#FCD34D]'}>
                      {locateFeedback?.feedback ||
                        (challengeSource?.sink_located && vulnerableLines.includes(selectedLine)
                          ? lineConfirmText
                          : lineMissText)}
                    </span>
                    <button
                      type="button"
                      onClick={onClearLine}
                      className="text-[#9CA3AF] hover:text-[#ECEFF4]"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>
            </SkeletonHandoff>
          </div>
        )}

        {rightSubTab === 'wire' && <HttpWireInspector wireTrace={wireTrace} role={role} />}

        {rightSubTab === 'sink' &&
          (renderAiXray ? (
            <GlassBoxTraceView
              wireTrace={wireTrace}
              role={role}
              targetStage={targetStage || 'low'}
              isBlindMystery={isMysteryBlind}
              legitimateCheck={resolvedLegitimateCheck}
            />
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              <LiveSinkVisualizer {...sinkVisualizerProps} />
            </div>
          ))}
      </div>
    </section>
  );
}
