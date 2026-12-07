import React, { useState } from 'react';
import { ArrowsClockwise, CheckCircle, Lightning, WarningCircle } from '@phosphor-icons/react';
import { AlertBanner, Badge, Button, Modal } from '../ui/primitives';
import { checkRecallDrill, fetchMasteryProfile } from '../../public/api/learnerApi';

const DRILL_MODULES = [
  'sqli',
  'xss_r',
  'xss_d',
  'fi',
  'exec',
  'sqli_blind',
  'upload',
  'weak_id',
  'csrf',
  'brute',
  'csp',
  'captcha',
  'javascript',
  'xss_s',
];

export default function RecallDrillModal({ open, onClose, initialDrill = null }) {
  const [drill, setDrill] = useState(initialDrill);
  const [loadingNext, setLoadingNext] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const activeDrill = drill || initialDrill;

  function handleClose() {
    setDrill(null);
    setResult(null);
    setError('');
    onClose?.();
  }

  async function handleAnswer(answerVulnerable) {
    if (!activeDrill?.module_key || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await checkRecallDrill(activeDrill.module_key, answerVulnerable);
      setResult(res);
    } catch (err) {
      setError(err.message || 'Unable to verify recall check.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleNextDrill() {
    setLoadingNext(true);
    setError('');
    setResult(null);
    const currentIdx = DRILL_MODULES.indexOf(activeDrill?.module_key || 'sqli');
    const nextMod = DRILL_MODULES[(currentIdx + 1) % DRILL_MODULES.length];
    try {
      const data = await fetchMasteryProfile(nextMod);
      if (data?.recall_drill) {
        setDrill(data.recall_drill);
      }
    } catch (err) {
      setError(err.message || 'Unable to load next code snippet.');
    } finally {
      setLoadingNext(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="60-Second Active Recall Drill"
      description="Audit the snippet below and judge whether it introduces a vulnerability or holds safely."
      maxWidth="max-w-xl"
      footer={
        <div className="flex items-center justify-between w-full gap-2 flex-wrap">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={loadingNext}
            onClick={handleNextDrill}
          >
            <ArrowsClockwise className="w-4 h-4" weight="bold" />
            <span>Next Snippet</span>
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={handleClose}>
            Done
          </Button>
        </div>
      }
    >
      {!activeDrill ? (
        <div className="py-6 text-center text-[14px] text-[#4B5260]">
          Loading active-recall code snippet...
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <Badge variant="cobalt">
              <Lightning className="w-3.5 h-3.5" weight="bold" />
              Active Recall · {(activeDrill.language || 'php').toUpperCase()}
            </Badge>
            <span className="text-xs font-mono text-[#4B5260]">
              Module: {activeDrill.module_key}
            </span>
          </div>

          <p className="text-[15px] font-bold text-[#111317]">{activeDrill.prompt}</p>

          <pre className="cf-darkroom p-3.5 rounded-lg bg-[#0E1014] border border-[#111317] font-mono text-[13.5px] text-[#ECEFF4] whitespace-pre-wrap overflow-x-auto">
            {activeDrill.code_snippet}
          </pre>

          {error && <AlertBanner variant="error" message={error} onDismiss={() => setError('')} />}

          {result ? (
            <div
              className={[
                'p-3.5 rounded-lg border space-y-2',
                result.correct
                  ? 'bg-[#047857]/10 border-[#047857]/35'
                  : 'bg-[#B45309]/10 border-[#B45309]/35',
              ].join(' ')}
            >
              <div className="flex items-center gap-2">
                {result.correct ? (
                  <CheckCircle className="w-5 h-5 text-[#047857]" weight="fill" />
                ) : (
                  <WarningCircle className="w-5 h-5 text-[#B45309]" weight="fill" />
                )}
                <span className="text-[15px] font-bold text-[#111317]">
                  {result.correct ? 'Spot On — ' : 'Review Root Cause — '}
                  {result.cwe_label}
                </span>
              </div>
              <p className="text-[14px] text-[#1C1F26] leading-relaxed">{result.explanation}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button
                type="button"
                variant="attacker"
                size="md"
                loading={submitting}
                onClick={() => handleAnswer(true)}
                className="justify-center"
              >
                <WarningCircle className="w-4 h-4" weight="bold" />
                <span>Vulnerable Code</span>
              </Button>
              <Button
                type="button"
                variant="defender"
                size="md"
                loading={submitting}
                onClick={() => handleAnswer(false)}
                className="justify-center"
              >
                <CheckCircle className="w-4 h-4" weight="bold" />
                <span>Safe / Hardened</span>
              </Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
