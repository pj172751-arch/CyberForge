import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowsClockwise,
  CheckCircle,
  Lightning,
  ShieldCheck,
  WarningCircle,
} from '@phosphor-icons/react';
import { AlertBanner, Badge, Button, Modal } from '../ui/primitives';
import { checkRecallDrill, fetchMasteryProfile } from '../../public/api/learnerApi';

const DECAY_BADGE_META = {
  review_due: { variant: 'amber', label: 'Review Due' },
  fading: { variant: 'amber', label: 'Fading' },
  fresh: { variant: 'green', label: 'Fresh' },
  unattempted: { variant: 'neutral', label: 'Unattempted' },
};

async function fetchDrillForModal(scopedModules, initialDrill) {
  if (scopedModules) {
    const data = await fetchMasteryProfile({ moduleKey: scopedModules[0] });
    return data?.recall_drill || null;
  }
  if (!initialDrill) {
    const data = await fetchMasteryProfile();
    return data?.recall_drill || null;
  }
  return initialDrill;
}

export default function RecallDrillModal({
  open,
  onClose,
  initialDrill = null,
  recallQueue = [],
  initialModulesScope = null,
}) {
  const scopedModules = useMemo(
    () =>
      Array.isArray(initialModulesScope) && initialModulesScope.length > 0
        ? initialModulesScope
        : null,
    [initialModulesScope]
  );

  const [drill, setDrill] = useState(null);
  const [scopeIdx, setScopeIdx] = useState(0);
  const [answerVulnerable, setAnswerVulnerable] = useState(null);
  const [selectedCweId, setSelectedCweId] = useState('');
  const [loadingNext, setLoadingNext] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleRetryInitialDrill = useCallback(async () => {
    setError('');
    try {
      const next = await fetchDrillForModal(scopedModules, initialDrill);
      if (next) {
        setDrill(next);
      } else {
        setError('No active recall snippet is currently available.');
      }
    } catch (err) {
      setError(
        err.message ||
          (scopedModules ? 'Unable to load course rewind drill.' : 'Unable to load recall drill.')
      );
    }
  }, [scopedModules, initialDrill]);

  useEffect(() => {
    if (!open || (!scopedModules && initialDrill)) return undefined;
    let cancelled = false;
    fetchDrillForModal(scopedModules, initialDrill)
      .then((next) => {
        if (cancelled) return;
        if (next) {
          setDrill(next);
        } else {
          setError('No active recall snippet is currently available.');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err.message ||
              (scopedModules
                ? 'Unable to load course rewind drill.'
                : 'Unable to load recall drill.')
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, scopedModules, initialDrill]);

  const activeDrill = drill || (scopedModules ? null : initialDrill);
  const activeQueue = useMemo(() => {
    if (Array.isArray(activeDrill?.recall_queue) && activeDrill.recall_queue.length > 0) {
      return activeDrill.recall_queue;
    }
    if (Array.isArray(recallQueue) && recallQueue.length > 0) {
      return recallQueue;
    }
    return activeDrill?.drill_id ? [activeDrill.drill_id] : [];
  }, [activeDrill, recallQueue]);

  const decayMeta =
    DECAY_BADGE_META[activeDrill?.decay_status || 'unattempted'] ||
    DECAY_BADGE_META.unattempted;

  const queueTotal = scopedModules
    ? scopedModules.length
    : activeDrill?.queue_total || activeQueue.length || 1;
  const queuePos = scopedModules
    ? (scopeIdx % scopedModules.length) + 1
    : (activeDrill?.queue_index ?? Math.max(0, activeQueue.indexOf(activeDrill?.drill_id))) + 1;

  const cweOptions = Array.isArray(activeDrill?.cwe_options) ? activeDrill.cwe_options : [];

  function handleClose() {
    setDrill(null);
    setScopeIdx(0);
    setAnswerVulnerable(null);
    setSelectedCweId('');
    setResult(null);
    setError('');
    onClose?.();
  }

  async function handleSubmitCheck() {
    if (!activeDrill?.drill_id || answerVulnerable === null || !selectedCweId || submitting) {
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await checkRecallDrill({
        drillId: activeDrill.drill_id,
        answerVulnerable,
        selectedCweId,
      });
      setResult(res);
    } catch (err) {
      setError(err.message || 'Unable to verify recall check.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleNextDrill() {
    if (loadingNext) return;
    setLoadingNext(true);
    setError('');
    setResult(null);
    setAnswerVulnerable(null);
    setSelectedCweId('');
    try {
      if (scopedModules) {
        const nextIdx = (scopeIdx + 1) % scopedModules.length;
        const data = await fetchMasteryProfile({ moduleKey: scopedModules[nextIdx] });
        setScopeIdx(nextIdx);
        if (data?.recall_drill) {
          setDrill(data.recall_drill);
        }
      } else if (activeQueue.length > 0) {
        const currentIdx = activeQueue.indexOf(activeDrill?.drill_id);
        const nextDrillId = activeQueue[(currentIdx + 1) % activeQueue.length];
        const data = await fetchMasteryProfile({ drillId: nextDrillId });
        if (data?.recall_drill) {
          setDrill(data.recall_drill);
        }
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
      title={scopedModules ? 'Course Topic Rewind Drill' : '60-Second Active Recall Drill'}
      description="Audit the unprimed snippet: judge the security boundary and classify the matching CWE."
      size="lg"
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
        error ? (
          <div className="py-4 space-y-3">
            <AlertBanner variant="error" message={error} onDismiss={() => setError('')} />
            <div className="flex justify-center">
              <Button type="button" variant="secondary" size="sm" onClick={handleRetryInitialDrill}>
                <ArrowsClockwise className="w-4 h-4" weight="bold" />
                <span>Retry</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="py-8 text-center text-[14px] text-[#4B5260]">
            Loading unprimed active-recall snippet...
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="cobalt">
                <Lightning className="w-3.5 h-3.5" weight="bold" />
                Active Recall · {(activeDrill.language || 'php').toUpperCase()}
              </Badge>
              <Badge variant={decayMeta.variant}>{decayMeta.label}</Badge>
            </div>
            <span className="text-xs font-mono font-semibold text-[#4B5260] tabular-nums">
              {queuePos} of {queueTotal}
            </span>
          </div>

          <p className="text-[15px] font-bold text-[#111317] leading-snug">
            {activeDrill.prompt}
          </p>

          <pre className="cf-darkroom p-4 rounded-lg bg-[#0E1014] border border-[#111317] font-mono text-[13.5px] leading-relaxed text-[#ECEFF4] whitespace-pre-wrap overflow-x-auto">
            {activeDrill.code_snippet}
          </pre>

          {error && <AlertBanner variant="error" message={error} onDismiss={() => setError('')} />}

          {result ? (
            <div
              className={[
                'p-4 rounded-lg border space-y-3',
                result.correct
                  ? 'bg-[#047857]/10 border-[#047857]/35'
                  : 'bg-[#B45309]/10 border-[#B45309]/35',
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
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
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Badge variant={result.boundary_correct ? 'green' : 'amber'}>
                    Boundary: {result.boundary_correct ? 'Passed' : 'Missed'}
                  </Badge>
                  <Badge variant={result.cwe_correct ? 'green' : 'amber'}>
                    CWE: {result.cwe_correct ? 'Passed' : 'Missed'}
                  </Badge>
                </div>
              </div>
              <p className="text-[14px] text-[#1C1F26] leading-relaxed">{result.explanation}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Step 1: Boundary Judgment */}
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider font-semibold text-[#4B5260]">
                  Step 1 · Security Boundary Judgment
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setAnswerVulnerable(true)}
                    className={[
                      'px-4 py-2.5 rounded-lg border text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors',
                      answerVulnerable === true
                        ? 'bg-[#D92D20] border-[#D92D20] text-[#FAF8F3]'
                        : 'bg-[#FAF8F3] border-[#111317]/20 text-[#111317] hover:bg-[#EAE4D7]/60',
                    ].join(' ')}
                  >
                    <WarningCircle className="w-4 h-4" weight="bold" />
                    <span>Vulnerable Code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnswerVulnerable(false)}
                    className={[
                      'px-4 py-2.5 rounded-lg border text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors',
                      answerVulnerable === false
                        ? 'bg-[#1E40AF] border-[#1E40AF] text-[#FAF8F3]'
                        : 'bg-[#FAF8F3] border-[#111317]/20 text-[#111317] hover:bg-[#EAE4D7]/60',
                    ].join(' ')}
                  >
                    <CheckCircle className="w-4 h-4" weight="bold" />
                    <span>Safe / Hardened</span>
                  </button>
                </div>
              </div>

              {/* Step 2: CWE Classification */}
              {cweOptions.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-mono uppercase tracking-wider font-semibold text-[#4B5260]">
                    Step 2 · Matching CWE Category
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {cweOptions.map((opt) => {
                      const active = selectedCweId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedCweId(opt.id)}
                          className={[
                            'min-w-0 px-3.5 py-2.5 rounded-lg border text-left text-[13px] transition-colors flex items-center justify-between gap-2',
                            active
                              ? 'bg-[#1E40AF]/10 border-[#1E40AF] text-[#111317] font-semibold ring-1 ring-inset ring-[#1E40AF]/35'
                              : 'bg-[#FAF8F3] border-[#111317]/20 text-[#111317] hover:bg-[#EAE4D7]/60',
                          ].join(' ')}
                        >
                          <span className="truncate min-w-0 text-[#111317]">{opt.label}</span>
                          {active && (
                            <CheckCircle className="w-4 h-4 text-[#1E40AF] shrink-0" weight="fill" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  loading={submitting}
                  disabled={answerVulnerable === null || (cweOptions.length > 0 && !selectedCweId)}
                  onClick={handleSubmitCheck}
                >
                  <ShieldCheck className="w-4 h-4" weight="bold" />
                  <span>Verify 2-Step Recall</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
