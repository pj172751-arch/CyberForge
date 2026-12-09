import React, { useState } from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import { Badge, Button } from '../ui/primitives';
import { formatTargetMeta } from '../../shared/utils/formatters';

export default function StudioBriefPanel({
  role = 'attacker',
  challenge = null,
  challengeSource = null,
  isBlindMystery = false,
  assessmentMode = false,
  classifyingCwe = '',
  onClassifyMystery = null,
  onProceed,
  proceedLabel = '',
}) {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [activeTaintStage, setActiveTaintStage] = useState('source');
  const [predictAnswer, setPredictAnswer] = useState(null);

  const isAttacker = role === 'attacker';
  const targetMeta = formatTargetMeta(challenge, challengeSource, isBlindMystery);
  const cweOptions = Array.isArray(challengeSource?.cwe_options) ? challengeSource.cwe_options : [];
  const brief = challengeSource?.incident_brief;
  const taintPipeline = Array.isArray(challengeSource?.taint_pipeline)
    ? challengeSource.taint_pipeline
    : [];
  const predictCheck = !isBlindMystery ? challengeSource?.predict_check || null : null;
  const aiOffenseNote = isAttacker && !isBlindMystery ? challengeSource?.ai_offense_note : null;

  const activeNode =
    taintPipeline.find((n) => n.stage === activeTaintStage) || taintPipeline[0] || null;
  const predictCorrect =
    predictCheck && predictAnswer ? predictAnswer === predictCheck.correct_id : false;

  const ctaLabel =
    proceedLabel || (isAttacker ? 'Proceed to Execute' : 'Audit & Remediate');

  return (
    <div className="space-y-4">
      {isAttacker && isBlindMystery && cweOptions.length > 0 && (
        <div className="p-4 rounded-lg bg-[#B45309]/10 border border-[#B45309]/35 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[14px] font-bold text-[#111317]">
              Mystery Triage: Inspect {targetMeta.languageLabel} source &amp; classify this CWE first
            </span>
            <Badge variant="amber">Unguided</Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            {cweOptions.map((opt) => (
              <Button
                key={opt.id}
                type="button"
                variant="secondary"
                size="sm"
                loading={classifyingCwe === opt.id}
                disabled={Boolean(classifyingCwe)}
                onClick={() => onClassifyMystery?.(opt.id)}
              >
                <span className="font-mono text-xs">{opt.id}</span>
                <span>{opt.label.replace(/^CWE-\d+\s*·?\s*/, '')}</span>
              </Button>
            ))}
          </div>
        </div>
      )}

      {brief && (
        <div className="p-4 rounded-lg bg-[#EAE4D7]/50 border border-[#111317]/15 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[14px] font-bold text-[#111317]">
              Incident Brief ·{' '}
              {brief.title ||
                challengeSource?.cwe_label ||
                (isAttacker ? 'Target Handler' : challenge?.title || 'Target Handler')}
            </span>
            {!isBlindMystery && brief.ai_copilot_note && (
              <button
                type="button"
                onClick={() => setCopilotOpen((v) => !v)}
                className="text-xs font-semibold text-[#1E40AF] hover:underline"
              >
                {copilotOpen ? 'Hide Copilot Note' : 'Why AI Copilots Ship This Bug'}
              </button>
            )}
          </div>
          <p className="text-[13.5px] text-[#1C1F26] leading-relaxed">{brief.symptom}</p>
          {copilotOpen && !isBlindMystery && brief.ai_copilot_note && (
            <div className="p-3 rounded bg-[#1E40AF]/8 border border-[#1E40AF]/25 text-xs text-[#1E3A8A] leading-relaxed">
              {brief.ai_copilot_note}
            </div>
          )}
        </div>
      )}

      {taintPipeline.length > 0 && !isBlindMystery && (
        <div className="p-4 rounded-lg bg-[#FAF8F3] border border-[#111317]/15 space-y-3">
          <div className="text-xs font-mono uppercase tracking-wider font-semibold text-[#4B5260]">
            3-Node Taint Pipeline · Click Stage to Inspect
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {taintPipeline.map((node) => {
              const selected = activeNode?.stage === node.stage;
              return (
                <button
                  key={node.stage}
                  type="button"
                  onClick={() => setActiveTaintStage(node.stage)}
                  className={[
                    'p-3 rounded-md border text-left transition-colors',
                    selected
                      ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                      : 'bg-[#F3EFE6]/70 border-[#111317]/15 text-[#111317] hover:bg-[#EAE4D7]',
                  ].join(' ')}
                >
                  <div
                    className={[
                      'text-xs font-mono uppercase font-bold',
                      selected
                        ? isAttacker
                          ? 'text-[#FCA5A5]'
                          : 'text-[#93C5FD]'
                        : isAttacker
                          ? 'text-[#D92D20]'
                          : 'text-[#1E40AF]',
                    ].join(' ')}
                  >
                    {node.stage}
                  </div>
                  <div className="text-[13px] font-bold mt-0.5">{node.label}</div>
                </button>
              );
            })}
          </div>
          {activeNode && (
            <div className="p-3 rounded-md bg-[#EAE4D7]/45 border border-[#111317]/12 space-y-1.5">
              <p className="text-[13.5px] text-[#1C1F26]">{activeNode.detail}</p>
              <pre className="font-mono text-xs text-[#111317] bg-[#FAF8F3] px-2.5 py-1.5 rounded border border-[#111317]/10 overflow-x-auto">
                {activeNode.code_hint}
              </pre>
            </div>
          )}
        </div>
      )}

      {predictCheck && !assessmentMode && (
        <div className="p-4 rounded-lg bg-[#FAF8F3] border border-[#111317]/15 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase tracking-wider font-semibold text-[#4B5260]">
              Zero-Penalty Predict Check
            </span>
            <Badge variant="neutral">Unscored</Badge>
          </div>
          <p className="text-[14px] font-bold text-[#111317]">{predictCheck.prompt}</p>
          <div className="space-y-1.5">
            {(predictCheck.options || []).map((opt) => {
              const picked = predictAnswer === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPredictAnswer(opt.id)}
                  className={[
                    'w-full text-left px-3 py-2 rounded-md border text-[13.5px] transition-colors flex items-center justify-between gap-2',
                    picked
                      ? predictCorrect
                        ? 'bg-[#047857]/10 border-[#047857] text-[#111317] font-semibold'
                        : 'bg-[#B45309]/10 border-[#B45309] text-[#111317] font-semibold'
                      : 'bg-[#F3EFE6]/60 border-[#111317]/15 text-[#1C1F26] hover:bg-[#EAE4D7]',
                  ].join(' ')}
                >
                  <span>{opt.label}</span>
                  {picked && (
                    <span className="text-xs font-mono shrink-0">
                      {predictCorrect ? 'Correct' : 'Retry'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {predictAnswer && (
            <div
              className={[
                'p-2.5 rounded text-xs leading-relaxed border',
                predictCorrect
                  ? 'bg-[#047857]/8 border-[#047857]/30 text-[#047857]'
                  : 'bg-[#B45309]/8 border-[#B45309]/30 text-[#92400E]',
              ].join(' ')}
            >
              {predictCorrect
                ? predictCheck.explanation
                : `Not quite — inspect the taint flow or ${targetMeta.tierFilename('medium')} diff and try another reason.`}
            </div>
          )}
        </div>
      )}

      {aiOffenseNote && !assessmentMode && (
        <div className="p-4 rounded-lg bg-[#EAE4D7]/45 border border-[#111317]/15 space-y-1.5">
          <div className="text-xs font-mono uppercase tracking-wider font-semibold text-[#1E40AF]">
            AI-Era Attack Note
          </div>
          <p className="text-[13.5px] text-[#1C1F26] leading-relaxed">{aiOffenseNote}</p>
        </div>
      )}

      <div className="flex justify-end pt-1">
        <Button
          type="button"
          variant={isAttacker ? 'attacker' : 'defender'}
          size="md"
          onClick={onProceed}
        >
          <span>{ctaLabel}</span>
          <ArrowRight className="w-4 h-4" weight="bold" />
        </Button>
      </div>
    </div>
  );
}
