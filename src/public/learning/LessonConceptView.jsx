import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  BookOpenText,
  CheckCircle,
  Clock,
  Code,
  Lightbulb,
  ShieldWarning,
  WarningCircle,
} from '@phosphor-icons/react';
import { Button } from '../../components/ui/primitives';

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

export default function LessonConceptView({
  section,
  palette,
  courseTitle = '',
  onCompleteAndNext,
  onExplainSimpler,
  hasNext = false,
  codeFontSize = 13,
  codeLineWrap = true,
}) {
  const [selectedTermIdx, setSelectedTermIdx] = useState(null);
  const [storyMode, setStoryMode] = useState('normal');

  const keyTerms = Array.isArray(section?.key_terms) ? section.key_terms : [];
  const story = section?.story_compare || null;
  const taintNodes = Array.isArray(section?.taint_nodes) ? section.taint_nodes : [];
  const codeTranslation = Array.isArray(section?.code_translation) ? section.code_translation : [];
  const takeaways = Array.isArray(section?.takeaways) ? section.takeaways : [];

  const activeTerm =
    selectedTermIdx !== null && keyTerms[selectedTermIdx] ? keyTerms[selectedTermIdx] : null;
  const isContrast = storyMode === 'contrast';
  const isRiskyView = palette.isDefender ? !isContrast : isContrast;
  const storySteps = story
    ? (isContrast ? story.contrast_steps : story.normal_steps) || []
    : [];

  function renderInlineCode(text) {
    const raw = String(text || '');
    if (!raw.includes('`')) return raw;
    return raw.split(/(`[^`]+`)/g).map((part, i) =>
      part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
        <code
          key={i}
          className="px-1 py-0.5 rounded bg-[#EAE4D7] border border-[#111317]/15 font-mono text-[0.9em] text-[#111317]"
        >
          {part.slice(1, -1)}
        </code>
      ) : (
        <React.Fragment key={i}>{part}</React.Fragment>
      )
    );
  }

  const explainPrompt = `I am a beginner reading "${section?.title || 'this lesson'}" in ${
    courseTitle || 'my course'
  }. Explain it simply with a fresh everyday analogy and walk me through the key idea step by step.`;

  return (
    <article className="bg-[#FAF8F3] border border-[#D8D2C5] rounded-lg p-5 sm:p-6 space-y-6">
      {/* 1. Header */}
      <header className="space-y-2 pb-4 border-b border-[#D8D2C5]">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase text-[#4B5260]">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#111317]">
            <BookOpen className={['w-4 h-4', palette.accentText].join(' ')} weight="bold" />
            <span>Concept Brief</span>
          </span>
          {section?.estimated_mins ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5" weight="regular" />
              {section.estimated_mins} mins
            </span>
          ) : null}
        </div>
        <h2 className="text-xl font-bold text-[#111317] text-balance">{section?.title}</h2>
        {section?.summary && (
          <p className="text-[15px] text-[#1C1F26] leading-relaxed text-pretty">
            {renderInlineCode(section.summary)}
          </p>
        )}
      </header>

      {/* 2. Everyday Analogy */}
      {section?.plain_english_analogy && (
        <section
          aria-label="Everyday analogy"
          className="rounded-lg border border-[#B45309]/35 bg-[#FEF3C7]/45 p-4 sm:p-5 flex items-start gap-3"
        >
          <span className="w-8 h-8 rounded-md bg-[#B45309]/15 border border-[#B45309]/30 flex items-center justify-center shrink-0 mt-0.5">
            <Lightbulb className="w-4 h-4 text-[#92400E]" weight="bold" />
          </span>
          <div className="space-y-1 min-w-0">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wide text-[#92400E]">
              Think of It Like This
            </h3>
            <p className="text-[14.5px] text-[#1C1F26] leading-relaxed text-pretty">
              {section.plain_english_analogy}
            </p>
          </div>
        </section>
      )}

      {/* 3. Tap-to-Define Key Terms */}
      {keyTerms.length > 0 && (
        <section aria-label="Key terms glossary" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-mono font-bold uppercase text-[#4B5260]">
              Key Terms (tap to define)
            </h3>
            {activeTerm && (
              <button
                type="button"
                onClick={() => setSelectedTermIdx(null)}
                className="text-xs font-mono text-[#4B5260] hover:text-[#111317] underline underline-offset-2"
              >
                Hide
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {keyTerms.map((item, idx) => {
              const isOpen = selectedTermIdx === idx;
              return (
                <button
                  key={`${item.term}-${idx}`}
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setSelectedTermIdx(isOpen ? null : idx)}
                  className={[
                    'px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors duration-150 motion-reduce:transition-none cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-2',
                    palette.ringClass,
                    isOpen
                      ? 'bg-[#111317] border-[#111317] text-[#FAF8F3]'
                      : 'bg-[#F3EFE6] border-[#111317]/20 text-[#111317] hover:bg-[#EAE4D7]',
                  ].join(' ')}
                >
                  {item.term}
                </button>
              );
            })}
          </div>
          {activeTerm && (
            <div
              role="region"
              aria-label={`Definition of ${activeTerm.term}`}
              className="rounded-md border border-[#111317]/20 bg-[#F3EFE6] px-4 py-3 space-y-0.5 transition-opacity duration-150 motion-reduce:transition-none"
            >
              <div className="text-xs font-mono font-bold text-[#111317]">{activeTerm.term}</div>
              <p className="text-[14px] text-[#1C1F26] leading-relaxed text-pretty">
                {activeTerm.plain_english}
              </p>
            </div>
          )}
        </section>
      )}

      {/* 4. Interactive Normal Flow <-> Attack / Fix Flip + 3-Node Pipeline */}
      {story && storySteps.length > 0 && (
        <section aria-label="Interactive flow comparison" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h3 className="text-xs font-mono font-bold uppercase text-[#4B5260]">
              How It Flows (Flip to Compare)
            </h3>
            <div
              role="group"
              aria-label="Toggle between normal flow and contrast flow"
              className="inline-flex rounded-md border border-[#111317]/20 bg-[#EAE4D7] p-0.5"
            >
              <button
                type="button"
                aria-pressed={!isContrast}
                onClick={() => setStoryMode('normal')}
                className={[
                  'px-3 py-1 rounded-[5px] text-xs font-semibold transition-colors duration-150 motion-reduce:transition-none cursor-pointer',
                  !isContrast
                    ? palette.isDefender
                      ? 'bg-[#B45309] text-[#FAF8F3]'
                      : 'bg-[#047857] text-[#FAF8F3]'
                    : 'text-[#1C1F26] hover:bg-[#FAF8F3]/60',
                ].join(' ')}
              >
                {story.normal_title || 'Normal Flow'}
              </button>
              <button
                type="button"
                aria-pressed={isContrast}
                onClick={() => setStoryMode('contrast')}
                className={[
                  'px-3 py-1 rounded-[5px] text-xs font-semibold transition-colors duration-150 motion-reduce:transition-none cursor-pointer',
                  isContrast
                    ? palette.isDefender
                      ? 'bg-[#047857] text-[#FAF8F3]'
                      : 'bg-[#D92D20] text-[#FAF8F3]'
                    : 'text-[#1C1F26] hover:bg-[#FAF8F3]/60',
                ].join(' ')}
              >
                {story.contrast_title || (palette.isDefender ? 'How the Fix Stops It' : 'What Goes Wrong')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {storySteps.slice(0, 3).map((stepText, idx) => (
              <div
                key={`${storyMode}-${idx}`}
                className={[
                  'rounded-md border p-3.5 space-y-2 transition-colors duration-150 motion-reduce:transition-none',
                  !isRiskyView
                    ? 'bg-[#047857]/[0.06] border-[#047857]/30'
                    : palette.isDefender
                      ? 'bg-[#B45309]/[0.07] border-[#B45309]/35'
                      : 'bg-[#D92D20]/[0.06] border-[#D92D20]/30',
                ].join(' ')}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={[
                      'inline-flex items-center justify-center px-2 py-0.5 rounded text-xs font-mono font-bold tabular-nums',
                      !isRiskyView
                        ? 'bg-[#047857] text-[#FAF8F3]'
                        : palette.isDefender
                          ? 'bg-[#B45309] text-[#FAF8F3]'
                          : 'bg-[#D92D20] text-[#FAF8F3]',
                    ].join(' ')}
                  >
                    Step {idx + 1}
                  </span>
                  {idx < 2 && (
                    <ArrowRight className="w-3.5 h-3.5 text-[#4B5260] hidden md:block" weight="bold" />
                  )}
                </div>
                <p className="text-[13.5px] text-[#1C1F26] leading-relaxed text-pretty">
                  {renderInlineCode(stepText)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Compact Source -> Guard -> Sink Technical Strip */}
      {taintNodes.length > 0 && (
        <section className="space-y-2" aria-label="Input to danger zone flow">
          <div className="text-xs font-mono font-bold uppercase text-[#4B5260]">
            Behind the Scenes: Input -&gt; Check -&gt; Danger Zone
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {taintNodes.map((node, idx) => {
              const stageKey = String(node?.stage || 'source').toLowerCase();
              const meta = STAGE_META[stageKey] || STAGE_META.source;
              const sinkClass =
                stageKey === 'sink' && palette.isDefender
                  ? 'bg-[#1E40AF]/10 text-[#1E3A8A] border-[#1E40AF]/30'
                  : meta.badgeClass;
              return (
                <div
                  key={`${stageKey}-${idx}`}
                  className="bg-[#F3EFE6] border border-[#D8D2C5] rounded-md p-3 space-y-1.5 flex flex-col justify-between"
                >
                  <div className="space-y-1">
                    <span className={['inline-flex px-2 py-0.5 rounded border text-xs font-mono font-bold uppercase', sinkClass].join(' ')}>
                      {meta.label}
                    </span>
                    <div className="text-[13.5px] font-bold text-[#111317]">{node.label}</div>
                    <p className="text-xs text-[#4B5260] leading-relaxed text-pretty">{node.detail}</p>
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
      )}

      {/* 5. Real-World Impact Callout */}
      {section?.real_world_example && (
        <section
          aria-label="Real-world impact"
          className="rounded-md border border-[#111317]/18 bg-[#EAE4D7]/55 p-4 flex items-start gap-3"
        >
          {palette.isDefender ? (
            <ShieldWarning className="w-5 h-5 text-[#1E3A8A] shrink-0 mt-0.5" weight="bold" />
          ) : (
            <WarningCircle className="w-5 h-5 text-[#B42318] shrink-0 mt-0.5" weight="bold" />
          )}
          <div className="space-y-1 min-w-0">
            <h3 className="text-xs font-mono font-bold uppercase text-[#111317]">
              Why This Matters in the Real World
            </h3>
            <p className="text-[14px] text-[#1C1F26] leading-relaxed text-pretty">
              {section.real_world_example}
            </p>
          </div>
        </section>
      )}

      {/* 6. Wrapped Darkroom Code Well + Plain-English Translation */}
      {section?.code_snippet && (
        <section className="space-y-3" aria-label="Code example and translation">
          <div className="cf-darkroom rounded-lg bg-[#0E1014] text-[#ECEFF4] border border-[#111317] overflow-hidden">
            <div className="px-4 py-2 border-b border-white/[0.1] bg-[#14171D] flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-[#ECEFF4]">
                <Code className="w-4 h-4 text-[#9CA3AF]" weight="bold" />
                <span>Pattern Reference</span>
              </span>
              {section?.language && (
                <span className="text-xs font-mono uppercase text-[#9CA3AF]">
                  {section.language}
                </span>
              )}
            </div>
            <div className="px-4 py-1.5 bg-[#92400E]/30 border-b border-[#F59E0B]/35 text-xs font-mono font-bold tracking-wider uppercase text-[#FDE68A]">
              What the Server Runs
            </div>
            <pre
              className={[
                'p-4 font-mono leading-relaxed text-[#E5E9F0] m-0',
                codeLineWrap ? 'whitespace-pre-wrap break-words overflow-x-hidden' : 'overflow-x-auto',
              ].join(' ')}
              style={{ fontSize: `${codeFontSize}px` }}
            >
              <code>{section.code_snippet}</code>
            </pre>
          </div>

          {codeTranslation.length > 0 && (
            <div className="rounded-md border border-[#D8D2C5] bg-[#F3EFE6] p-3.5 space-y-1.5">
              <h3 className="text-xs font-mono font-bold uppercase text-[#4B5260]">
                Line-by-Line in Plain English
              </h3>
              <ul className="space-y-1.5">
                {codeTranslation.map((line, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-[13.5px] text-[#1C1F26] leading-relaxed"
                  >
                    <span className="font-mono text-xs font-bold text-[#111317] mt-0.5 tabular-nums">
                      {idx + 1}.
                    </span>
                    <span className="text-pretty">{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Key Takeaways */}
      {takeaways.length > 0 && (
        <div className="space-y-2 bg-[#F3EFE6]/80 border border-[#D8D2C5] rounded-md p-4">
          <h3 className="text-xs font-mono font-bold uppercase text-[#4B5260]">Key Takeaways</h3>
          <ul className="space-y-2">
            {takeaways.map((point, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-[14px] text-[#1C1F26] leading-relaxed"
              >
                <CheckCircle className="w-4 h-4 text-[#047857] shrink-0 mt-1" weight="bold" />
                <span className="text-pretty">{renderInlineCode(point)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 7. Footer Actions */}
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

        {hasNext && (
          <Button variant={palette.buttonVariant} size="md" onClick={onCompleteAndNext}>
            <span>Mark Complete &amp; Next</span>
            <ArrowRight className="w-4 h-4" weight="bold" />
          </Button>
        )}
      </footer>
    </article>
  );
}
