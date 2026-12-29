import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowBendDownRight,
  ArrowCounterClockwise,
  BookOpenText,
  CaretDown,
  CaretUp,
  Code,
  PaperPlaneTilt,
  ShieldWarning,
  X,
} from '@phosphor-icons/react';
import { askSocraticMentor } from '../api/learnerApi';

const POSTURE_META = {
  socratic_pre_solve: {
    label: 'Pre-Solve · Socratic',
    cls: 'bg-[#111317]/5 text-[#111317] border-[#111317]/20',
  },
  adaptive_post_solve: {
    label: 'Post-Solve · Architecture Q&A',
    cls: 'bg-[#047857]/10 text-[#047857] border-[#047857]/30',
  },
};

function defaultStarters({ posture, hasChallenge, role, tier }) {
  if (!hasChallenge) {
    return [
      'How do the 4 progressive difficulty tiers teach root-cause fixes?',
      'What is the difference between Attacker and Defender tracks?',
      'Where should I start as a complete beginner?',
    ];
  }
  if (posture === 'adaptive_post_solve') {
    return [
      'How does this fix translate to FastAPI and Express?',
      'What changed between the naive blocklist and hardened tier?',
      'What should I check in a PR review for this vulnerability?',
    ];
  }
  if (role === 'defender') {
    return [
      `Why does the ${tier || 'medium'} guard still fail under replay?`,
      'Which line should I audit first in the source pane?',
      'What root-cause boundary stops this class reliably?',
    ];
  }
  return [
    `Where does user input reach the execution sink on ${tier || 'low'}?`,
    'What assumption is this tier making about untrusted input?',
    'What should I test with a non-scoring Probe first?',
  ];
}

function CitationPanel({ citations = [], onJumpToSourceLine }) {
  const [expanded, setExpanded] = useState(false);
  if (!Array.isArray(citations) || citations.length === 0) return null;

  return (
    <div className="mt-2.5 border-t border-[#111317]/12 pt-2">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between gap-2 text-xs font-mono font-semibold text-[#4B5260] hover:text-[#111317] transition-colors py-1"
      >
        <span>Retrieved RAG Evidence ({citations.length} chunks)</span>
        {expanded ? (
          <CaretUp className="w-3.5 h-3.5 shrink-0" weight="bold" />
        ) : (
          <CaretDown className="w-3.5 h-3.5 shrink-0" weight="bold" />
        )}
      </button>

      {expanded && (
        <ul className="mt-2 space-y-2">
          {citations.map((cite) => {
            const canJump =
              typeof onJumpToSourceLine === 'function' &&
              cite.source_type === 'handler_source' &&
              Number.isInteger(cite.line_start) &&
              cite.line_start > 0;
            return (
              <li
                key={cite.chunk_id}
                className="rounded-md bg-[#EAE4D7]/60 border border-[#111317]/15 p-2.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="min-w-0 flex items-center gap-1.5 text-xs font-mono font-semibold text-[#111317]">
                    <Code className="w-3.5 h-3.5 text-[#4B5260] shrink-0" weight="bold" />
                    <span className="break-all">{cite.citation_label}</span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-[#FAF8F3] border border-[#111317]/15 text-xs font-mono tabular-nums text-[#4B5260] shrink-0">
                    {Number(cite.score || 0).toFixed(2)}
                  </span>
                </div>
                <p className="text-xs text-[#1C1F26] leading-relaxed break-words">
                  {cite.excerpt}
                </p>
                {canJump && (
                  <button
                    type="button"
                    onClick={() => onJumpToSourceLine(cite.tier || 'low', cite.line_start)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#111317] hover:bg-[#1C1F26] text-xs font-mono font-semibold text-[#FAF8F3] transition-colors"
                  >
                    <ArrowBendDownRight className="w-3 h-3" weight="bold" />
                    <span>Jump to L{cite.line_start}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Lazy-loaded slide-over Hybrid RAG Socratic AI Tutor drawer.
 * Zero external markdown/HTML sinks; renders strictly escaped React text nodes.
 */
export default function SocraticMentorDrawer({
  open = false,
  onClose,
  role = 'attacker',
  challengeId = null,
  challengeTitle = '',
  courseId = null,
  courseTitle = '',
  tier = null,
  solvedOrVerified = false,
  lastWireStatus = null,
  lastDiagnostic = null,
  autoPrompt = null,
  autoPromptNonce = 0,
  onJumpToSourceLine = null,
}) {
  const computedPosture = solvedOrVerified
    ? 'adaptive_post_solve'
    : 'socratic_pre_solve';

  const contextKey = `${role}:${challengeId ?? 'none'}:${courseId ?? 'none'}:${tier ?? 'none'}`;
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [sendingStage, setSendingStage] = useState(0);
  const [error, setError] = useState('');
  const [lastFailedPrompt, setLastFailedPrompt] = useState('');
  const [hasReply, setHasReply] = useState(false);
  const [entered, setEntered] = useState(false);
  const [activeMeta, setActiveMeta] = useState({
    mode: 'grounded_local',
    provider: 'deterministic',
    retrievalStrategy: 'bm25_local',
    posture: computedPosture,
    cached: false,
  });
  const [suggestedPrompts, setSuggestedPrompts] = useState(() =>
    defaultStarters({
      posture: computedPosture,
      hasChallenge: Boolean(challengeId),
      role,
      tier,
    })
  );

  const prevContextRef = useRef(contextKey);
  const lastAutoNonceRef = useRef(0);
  const abortRef = useRef(null);
  const dialogRef = useRef(null);
  const sendQuestionRef = useRef(null);
  const prevFocusRef = useRef(null);
  const scrollEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (prevContextRef.current !== contextKey) {
      prevContextRef.current = contextKey;
      abortRef.current?.abort();
      abortRef.current = null;
      setSending(false);
      setSendingStage(0);
      setMessages([]);
      setError('');
      setLastFailedPrompt('');
      setHasReply(false);
      setActiveMeta((prev) => ({ ...prev, posture: computedPosture, cached: false }));
      setSuggestedPrompts(
        defaultStarters({
          posture: computedPosture,
          hasChallenge: Boolean(challengeId),
          role,
          tier,
        })
      );
    }
  }, [contextKey, computedPosture, challengeId, role, tier]);

  useEffect(() => () => {
    abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!open) {
      // Leave abortRef pointing at the active controller so its finally block
      // clears sending/sendingStage on abort without overwriting a newer request.
      abortRef.current?.abort();
      const raf = window.requestAnimationFrame(() => setEntered(false));
      if (prevFocusRef.current && typeof prevFocusRef.current.focus === 'function') {
        const el = prevFocusRef.current;
        prevFocusRef.current = null;
        window.requestAnimationFrame(() => el.focus());
      }
      return () => window.cancelAnimationFrame(raf);
    }
    prevFocusRef.current = document.activeElement;
    const raf = window.requestAnimationFrame(() => setEntered(true));
    const handleKey = (evt) => {
      if (evt.key === 'Escape') {
        evt.stopPropagation();
        onClose?.();
        return;
      }
      if (evt.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!dialogRef.current.contains(document.activeElement)) {
          evt.preventDefault();
          (evt.shiftKey ? last : first).focus();
          return;
        }
        if (evt.shiftKey && document.activeElement === first) {
          evt.preventDefault();
          last.focus();
        } else if (!evt.shiftKey && document.activeElement === last) {
          evt.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', handleKey);
      window.clearTimeout(timer);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!sending) {
      return undefined;
    }
    const t1 = window.setTimeout(() => setSendingStage(1), 650);
    const t2 = window.setTimeout(() => setSendingStage(2), 1800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [sending]);

  useEffect(() => {
    if (messages.length === 0 && !sending) return;
    const lastMsg = messages[messages.length - 1];
    // For mentor replies, align the top of the latest learner+reply pair cleanly inside the scroll pane
    if (!sending && lastMsg?.sender === 'mentor') {
      const container = scrollEndRef.current?.parentElement;
      const nodes = container?.querySelectorAll('[data-cf-msg]');
      const targetNode = nodes && nodes.length >= 2 ? nodes[nodes.length - 2] : nodes?.[nodes.length - 1];
      if (targetNode && typeof targetNode.scrollIntoView === 'function') {
        targetNode.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [sending, messages]);

  async function sendQuestion(rawText) {
    const trimmed = String(rawText || '').trim();
    if (trimmed.length < 3 || sending) return;

    const historyPayload = messages
      .slice(-4)
      .map((m) => ({
        role: m.sender === 'learner' ? 'learner' : 'mentor',
        content: String(m.text || m.answer || '').slice(0, 400),
      }))
      .filter((t) => t.content.length > 0);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setSending(true);
    setSendingStage(0);
    setError('');
    setLastFailedPrompt('');
    setInput('');
    const userMsgId = `u_${Date.now()}`;
    setMessages((prev) => [...prev, { id: userMsgId, sender: 'learner', text: trimmed }]);

    try {
      const data = await askSocraticMentor(
        {
          question: trimmed,
          challenge_id: challengeId ? Number(challengeId) : null,
          course_id: courseId || null,
          tier: tier || null,
          last_wire_status:
            typeof lastWireStatus === 'number' && lastWireStatus >= 100 && lastWireStatus <= 599
              ? lastWireStatus
              : null,
          last_diagnostic: lastDiagnostic ? String(lastDiagnostic).slice(0, 300) : null,
          history: historyPayload,
        },
        { signal: controller.signal }
      );
      if (controller.signal.aborted || abortRef.current !== controller) return;
      setHasReply(true);
      setActiveMeta({
        mode: data.mode || 'grounded_local',
        provider: data.provider || 'deterministic',
        retrievalStrategy: data.retrieval_strategy || 'bm25_local',
        posture: data.posture || computedPosture,
        cached: Boolean(data.cached),
      });
      if (Array.isArray(data.suggested_prompts) && data.suggested_prompts.length > 0) {
        setSuggestedPrompts(data.suggested_prompts);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}`,
          sender: 'mentor',
          answer: data.answer || '',
          guidingQuestion: data.guiding_question || '',
          nextStep: data.next_step || '',
          guardrailTriggered: Boolean(data.guardrail_triggered),
          mode: data.mode || 'grounded_local',
          provider: data.provider || 'deterministic',
          retrievalStrategy: data.retrieval_strategy || 'bm25_local',
          cached: Boolean(data.cached),
          citations: Array.isArray(data.citations) ? data.citations : [],
        },
      ]);
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        return;
      }
      // Preserve draft text so learner never loses their typed question on 429/network error.
      setInput(trimmed);
      setLastFailedPrompt(trimmed);
      setMessages((prev) => prev.filter((m) => m.id !== userMsgId));
      setError(err?.message || 'AI Tutor request failed. Please retry shortly.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setSending(false);
        setSendingStage(0);
      }
    }
  }

  useEffect(() => {
    sendQuestionRef.current = sendQuestion;
  });

  useEffect(() => {
    if (!open || !autoPrompt || !autoPromptNonce || autoPromptNonce === lastAutoNonceRef.current) {
      return undefined;
    }
    if (sending) return undefined;
    const timer = window.setTimeout(() => {
      if (lastAutoNonceRef.current === autoPromptNonce) return;
      lastAutoNonceRef.current = autoPromptNonce;
      sendQuestionRef.current?.(autoPrompt);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, autoPrompt, autoPromptNonce, sending]);

  if (!open) return null;

  const postureInfo = POSTURE_META[activeMeta.posture] || POSTURE_META.socratic_pre_solve;
  const accentBtn =
    role === 'defender'
      ? 'bg-[#1E40AF] hover:bg-[#1E3A8A] text-[#FAF8F3]'
      : 'bg-[#D92D20] hover:bg-[#B42318] text-[#FAF8F3]';
  const contextLabel = challengeTitle || courseTitle || 'CyberForge Knowledge Base';
  const stageLabels = [
    'Searching lab source and docs...',
    'Ranking grounded citations...',
    'Drafting Socratic hint...',
  ];

  function handleFormSubmit(evt) {
    evt.preventDefault();
    sendQuestion(input);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="CyberForge AI Tutor"
    >
      <div
        className={[
          'absolute inset-0 bg-[#111317]/35 transition-opacity duration-[180ms] motion-reduce:transition-none',
          entered ? 'opacity-100' : 'opacity-0',
        ].join(' ')}
        onClick={() => onClose?.()}
        aria-hidden="true"
      />

      <aside
        ref={dialogRef}
        className={[
          'relative z-10 w-full max-w-[460px] h-full bg-[#F3EFE6] border-l border-[#111317]/20 flex flex-col overflow-hidden transition-transform duration-[180ms] ease-out motion-reduce:transition-none',
          entered ? 'translate-x-0' : 'translate-x-full',
        ].join(' ')}
      >
        {/* Header */}
        <header className="px-4 py-3 bg-[#FAF8F3] border-b border-[#111317]/15 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2">
              <BookOpenText className="w-4 h-4 text-[#111317] shrink-0" weight="bold" />
              <h2 className="text-[15px] font-bold text-[#111317] tracking-tight truncate">
                AI Tutor
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`px-2 py-0.5 rounded border text-xs font-mono font-semibold ${postureInfo.cls}`}>
                {postureInfo.label}
              </span>
              {hasReply && (
                <span className="px-2 py-0.5 rounded border border-[#111317]/15 bg-[#EAE4D7] text-xs font-mono text-[#1C1F26]">
                  {activeMeta.mode === 'hybrid_rag_llm'
                    ? 'AI Tutor · Grounded'
                    : 'Local Fallback'}
                </span>
              )}
              {hasReply && activeMeta.cached && (
                <span className="px-1.5 py-0.5 rounded border border-[#047857]/30 bg-[#047857]/10 text-xs font-mono text-[#047857]">
                  Cached
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                abortRef.current?.abort();
                abortRef.current = null;
                setSending(false);
                setSendingStage(0);
                setMessages([]);
                setError('');
                setLastFailedPrompt('');
                setHasReply(false);
              }}
              title="Clear AI Tutor thread"
              aria-label="Clear AI Tutor thread"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-[#111317]/15 bg-[#F3EFE6] hover:bg-[#EAE4D7] text-[#111317] transition-colors"
            >
              <ArrowCounterClockwise className="w-3.5 h-3.5" weight="bold" />
            </button>
            <button
              type="button"
              onClick={() => onClose?.()}
              aria-label="Close AI Tutor"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-[#111317]/15 bg-[#F3EFE6] hover:bg-[#EAE4D7] text-[#111317] transition-colors"
            >
              <X className="w-3.5 h-3.5" weight="bold" />
            </button>
          </div>
        </header>

        {/* Active Context Ribbon */}
        <div className="px-4 py-2 bg-[#EAE4D7]/70 border-b border-[#111317]/15 flex items-center justify-between gap-2 text-xs font-mono shrink-0">
          <span className="truncate font-semibold text-[#111317]">{contextLabel}</span>
          {tier && (
            <span className="px-1.5 py-0.5 rounded bg-[#FAF8F3] border border-[#111317]/15 text-[#4B5260] shrink-0 uppercase">
              {tier}
            </span>
          )}
        </div>

        {/* Conversation Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
          {messages.length === 0 && (
            <div className="rounded-lg bg-[#FAF8F3] border border-[#111317]/15 p-4 space-y-3">
              <p className="text-[13px] text-[#1C1F26] leading-relaxed">
                Ask about project architecture, this module&apos;s taint flow, or why a guard behaves
                the way it does. Answers stay strictly grounded in retrieved CyberForge docs and
                handler lines without giving copy-paste spoilers.
              </p>
              <div className="space-y-1.5">
                <div className="text-xs font-mono font-semibold text-[#4B5260]">
                  Suggested questions
                </div>
                <div className="flex flex-col gap-1.5">
                  {suggestedPrompts.slice(0, 3).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={sending}
                      onClick={() => sendQuestion(prompt)}
                      className="text-left px-3 py-2 rounded-md bg-[#F3EFE6] hover:bg-[#EAE4D7] border border-[#111317]/15 text-xs font-medium text-[#111317] transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {messages.map((msg) =>
            msg.sender === 'learner' ? (
              <div key={msg.id} data-cf-msg="learner" className="flex justify-end scroll-mt-3">
                <div className="max-w-[85%] rounded-lg bg-[#111317] text-[#FAF8F3] px-3.5 py-2.5 text-[13px] leading-relaxed break-words">
                  {msg.text}
                </div>
              </div>
            ) : (
              <article
                key={msg.id}
                data-cf-msg="mentor"
                className="rounded-lg bg-[#FAF8F3] border border-[#111317]/15 p-3.5 space-y-2.5 scroll-mt-3"
              >
                {msg.guardrailTriggered && (
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#B45309]/10 border border-[#B45309]/35 text-xs font-mono font-semibold text-[#92400E]">
                    <ShieldWarning className="w-3.5 h-3.5 shrink-0" weight="bold" />
                    <span>Spoiler Guardrail Active</span>
                  </div>
                )}

                <p className="text-[13px] text-[#111317] leading-relaxed break-words">
                  {msg.answer}
                </p>

                {msg.guidingQuestion && (
                  <div className="rounded-md bg-[#F3EFE6] border border-[#111317]/15 px-3 py-2 space-y-1">
                    <div className="text-xs font-mono font-semibold text-[#4B5260]">
                      Socratic Question
                    </div>
                    <p className="text-[13px] text-[#111317] font-medium leading-snug">
                      {msg.guidingQuestion}
                    </p>
                  </div>
                )}

                {msg.nextStep && (
                  <div className="flex items-start gap-1.5 text-xs text-[#1C1F26] leading-relaxed">
                    <ArrowBendDownRight className="w-3.5 h-3.5 text-[#047857] shrink-0 mt-0.5" weight="bold" />
                    <span>
                      <strong className="text-[#111317]">Next step:</strong> {msg.nextStep}
                    </span>
                  </div>
                )}

                <CitationPanel
                  citations={msg.citations}
                  onJumpToSourceLine={onJumpToSourceLine}
                />
              </article>
            )
          )}

          {sending && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg bg-[#FAF8F3] border border-[#111317]/15 p-3.5 space-y-2.5 motion-reduce:animate-none"
            >
              <div className="text-xs font-mono font-semibold text-[#4B5260]">
                {stageLabels[sendingStage]}
              </div>
              <div className="space-y-1.5 animate-pulse motion-reduce:animate-none">
                <div className="h-3 w-11/12 rounded bg-[#EAE4D7]" />
                <div className="h-3 w-4/5 rounded bg-[#EAE4D7]" />
                <div className="h-3 w-3/5 rounded bg-[#EAE4D7]" />
              </div>
            </div>
          )}

          {messages.length > 0 && !sending && suggestedPrompts.length > 0 && (
            <div className="pt-1 flex flex-wrap gap-1.5">
              {suggestedPrompts.slice(0, 2).map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendQuestion(prompt)}
                  className="px-2.5 py-1.5 rounded-md bg-[#FAF8F3] hover:bg-[#EAE4D7] border border-[#111317]/15 text-xs text-[#1C1F26] transition-colors text-left"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Error Strip */}
        {error && (
          <div
            role="alert"
            className="mx-4 mb-2 px-3 py-2.5 rounded-md bg-[#D92D20]/10 border border-[#D92D20]/30 text-xs font-medium text-[#B42318] flex items-start justify-between gap-2 shrink-0"
          >
            <span className="leading-snug">{error}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              {lastFailedPrompt && (
                <button
                  type="button"
                  onClick={() => sendQuestion(lastFailedPrompt)}
                  className="px-2 py-1 rounded bg-[#B42318] hover:bg-[#912018] text-[#FAF8F3] font-semibold transition-colors"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setLastFailedPrompt('');
                }}
                className="px-2 py-1 rounded border border-[#D92D20]/35 hover:bg-[#D92D20]/10 text-[#B42318] font-semibold transition-colors"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleFormSubmit}
          className="px-4 py-3 bg-[#FAF8F3] border-t border-[#111317]/15 space-y-2 shrink-0"
        >
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(evt) => setInput(evt.target.value)}
              onKeyDown={(evt) => {
                if (evt.key === 'Enter' && !evt.shiftKey) {
                  evt.preventDefault();
                  sendQuestion(input);
                }
              }}
              rows={2}
              maxLength={600}
              placeholder="Ask why a guard breaks, cite a line, or ask about architecture..."
              className="flex-1 min-w-0 resize-none rounded-md bg-[#F3EFE6] border border-[#111317]/20 focus:border-[#111317] focus:outline-none px-3 py-2 text-[13px] text-[#111317] placeholder:text-[#4B5260]"
            />
            <button
              type="submit"
              disabled={sending || input.trim().length < 3}
              aria-label="Send question to AI Tutor"
              className={[
                'inline-flex items-center justify-center w-10 h-10 rounded-md transition-colors shrink-0 disabled:opacity-45 disabled:cursor-not-allowed',
                accentBtn,
              ].join(' ')}
            >
              <PaperPlaneTilt className="w-4 h-4" weight="bold" />
            </button>
          </div>
          <div className="flex items-center justify-between text-xs font-mono text-[#4B5260]">
            <span>Zero PII sent · Enter to send</span>
            <span className="tabular-nums">{input.length}/600</span>
          </div>
        </form>
      </aside>
    </div>
  );
}
