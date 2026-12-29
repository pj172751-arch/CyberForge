import React from 'react';
import { BookOpenText } from '@phosphor-icons/react';

const STAGE_META = {
  source: {
    label: 'Input (Source)',
    badgeClass: 'bg-[#EAE4D7] text-[#111317] border-[#111317]/20',
  },
  guard: {
    label: 'Check (Guard)',
    badgeClass: 'bg-[#B45309]/10 text-[#92400E] border-[#B45309]/30',
  },
  sink: {
    label: 'Danger Zone (Sink)',
    badgeClass: 'bg-[#D92D20]/10 text-[#B42318] border-[#D92D20]/30',
  },
};

/** Safe pure-React inline backtick code component (zero HTML sinks). */
export function InlineCodeText({ text }) {
  const raw = String(text ?? '');
  if (!raw.includes('`')) return raw;
  return raw.split(/(`[^`]+`)/g).map((part, idx) =>
    part.startsWith('`') && part.endsWith('`') && part.slice(1, -1).trim().length > 0 ? (
      <code
        key={idx}
        className="px-1 py-0.5 rounded bg-[#EAE4D7] border border-[#111317]/15 font-mono text-[0.9em] text-[#111317]"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

/** Shared 3-column Input -> Check -> Danger Zone pipeline cards. */
export function TaintPipelineGrid({
  nodes = [],
  palette,
  heading = '',
  ariaLabel = 'Input to danger zone flow',
}) {
  if (!Array.isArray(nodes) || nodes.length === 0) return null;
  const isDefender = Boolean(palette?.isDefender);

  return (
    <section className="space-y-2" aria-label={ariaLabel}>
      {heading && (
        <div className="text-xs font-mono font-bold uppercase text-[#4B5260]">{heading}</div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {nodes.map((node, idx) => {
          const stageKey = String(node?.stage || 'source').toLowerCase();
          const meta = STAGE_META[stageKey] || STAGE_META.source;
          const badgeClass =
            stageKey === 'sink' && isDefender
              ? 'bg-[#1E40AF]/10 text-[#1E3A8A] border-[#1E40AF]/30'
              : meta.badgeClass;

          return (
            <div
              key={`${stageKey}-${idx}`}
              className="bg-[#F3EFE6] border border-[#D8D2C5] rounded-md p-3 space-y-1.5 flex flex-col justify-between"
            >
              <div className="space-y-1">
                <span
                  className={[
                    'inline-flex px-2 py-0.5 rounded border text-xs font-mono font-bold uppercase',
                    badgeClass,
                  ].join(' ')}
                >
                  {meta.label}
                </span>
                <div className="text-[13.5px] font-bold text-[#111317]">{node.label}</div>
                <p className="text-xs text-[#4B5260] leading-relaxed text-pretty">
                  <InlineCodeText text={node.detail} />
                </p>
              </div>
              {node.code_hint && (
                <code className="block px-2 py-1 rounded bg-[#0E1014] text-[#ECEFF4] font-mono text-xs whitespace-pre-wrap break-words">
                  {node.code_hint}
                </code>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Shared beginner-friendly AI Tutor trigger button. */
export function ExplainSimplerButton({ onClick, ringClass = 'focus-visible:ring-[#111317]' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#111317]/20 bg-[#F3EFE6] hover:bg-[#EAE4D7] text-xs font-semibold text-[#111317] transition-colors cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-2',
        ringClass,
      ].join(' ')}
    >
      <BookOpenText className="w-4 h-4 shrink-0" weight="bold" />
      <span>Confused? Explain this simpler (AI Tutor)</span>
    </button>
  );
}
