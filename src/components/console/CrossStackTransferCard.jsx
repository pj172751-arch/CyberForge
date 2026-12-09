import React, { useEffect, useRef, useState } from 'react';
import { ArrowsLeftRight, Check, CheckCircle, Code, Copy, GitPullRequest } from '@phosphor-icons/react';
import { Badge } from '../ui/primitives';

const STACK_TABS = [
  { id: 'php', label: 'PHP (Hardened)' },
  { id: 'python_fastapi', label: 'Python / FastAPI' },
  { id: 'node_express', label: 'Node / Express' },
];

function DarkCopyButton({ value }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    const text = String(value ?? '');
    if (!text) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-xs font-mono font-medium text-[#ECEFF4] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ECEFF4]"
    >
      {copied ? (
        <Check className="w-3.5 h-3.5 text-[#34D399]" weight="bold" />
      ) : (
        <Copy className="w-3.5 h-3.5 text-[#C8CFD8]" weight="regular" />
      )}
      <span>{copied ? 'Copied' : 'Copy snippet'}</span>
    </button>
  );
}

export default function CrossStackTransferCard({
  crossStackFixes = null,
  crossRoleDebrief = null,
  role = 'attacker',
  language = 'php',
}) {
  const defaultLang = language === 'python' ? 'python_fastapi' : 'php';
  const [selection, setSelection] = useState({ forLanguage: language, lang: defaultLang });
  const activeLang = selection.forLanguage === language ? selection.lang : defaultLang;

  if (!crossStackFixes && !crossRoleDebrief) {
    return null;
  }

  const isAttacker = role === 'attacker';
  const availableTabs = STACK_TABS.filter((tab) => Boolean(crossStackFixes?.[tab.id]));
  const effectiveLang =
    availableTabs.some((t) => t.id === activeLang)
      ? activeLang
      : availableTabs[0]?.id || 'php';
  const activeCode = crossStackFixes?.[effectiveLang] || '';
  const checklist = Array.isArray(crossStackFixes?.pr_checklist)
    ? crossStackFixes.pr_checklist
    : [];
  const wireDetail = isAttacker
    ? crossRoleDebrief?.key_diff
    : crossRoleDebrief?.medium_bypass_anatomy;

  return (
    <div className="rounded-lg bg-[#FAF8F3] border border-[#111317]/15 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#111317]/12 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-md bg-[#EAE4D7] border border-[#111317]/15 flex items-center justify-center shrink-0">
            <Code className="w-4 h-4 text-[#111317]" weight="bold" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-[#111317] leading-snug">
              Cross-Stack Transfer &amp; Code Review
            </h3>
            <p className="text-xs text-[#4B5260]">
              Translate this verified pattern into modern production frameworks.
            </p>
          </div>
        </div>
        <Badge variant={isAttacker ? 'red' : 'cobalt'}>Post-Solve Transfer</Badge>
      </div>

      {crossStackFixes && availableTabs.length > 0 && (
        <div className="cf-darkroom rounded-lg bg-[#0E1014] border border-[#111317] overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-white/[0.1] bg-[#14171D] flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Cross-stack remediation languages"
              className="inline-flex flex-wrap items-center gap-1"
            >
              {availableTabs.map((tab) => {
                const selected = effectiveLang === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setSelection({ forLanguage: language, lang: tab.id })}
                    className={[
                      'px-2.5 py-1 rounded text-xs font-mono font-semibold transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ECEFF4]',
                      selected
                        ? isAttacker
                          ? 'bg-[#D92D20] text-[#FAF8F3]'
                          : 'bg-[#1E40AF] text-[#FAF8F3]'
                        : 'text-[#C8CFD8] hover:text-[#FAF8F3] hover:bg-white/[0.06]',
                    ].join(' ')}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            {activeCode && <DarkCopyButton value={activeCode} />}
          </div>
          <pre className="p-4 font-mono text-[13px] leading-relaxed text-[#ECEFF4] whitespace-pre-wrap break-words overflow-x-auto">
            {activeCode}
          </pre>
        </div>
      )}

      {checklist.length > 0 && (
        <div className="rounded-lg bg-[#EAE4D7]/45 border border-[#111317]/15 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-[14px] font-bold text-[#111317]">
            <GitPullRequest className="w-4 h-4 text-[#047857]" weight="bold" />
            <span>3-Point PR Code-Review Checklist</span>
          </div>
          <ul className="space-y-2">
            {checklist.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-[13.5px] text-[#1C1F26] leading-relaxed"
              >
                <CheckCircle
                  className="w-4 h-4 text-[#047857] shrink-0 mt-0.5"
                  weight="fill"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {crossRoleDebrief && (
        <div className="rounded-lg bg-[#F3EFE6] border border-[#111317]/15 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider font-semibold text-[#4B5260]">
            <ArrowsLeftRight className="w-4 h-4 text-[#111317]" weight="bold" />
            <span>Other Side of the Wire</span>
          </div>
          <h4 className="text-[15px] font-bold text-[#111317] leading-snug">
            {crossRoleDebrief.title}
          </h4>
          <p className="text-[13.5px] text-[#1C1F26] leading-relaxed">
            {crossRoleDebrief.summary}
          </p>
          {wireDetail && (
            <div className="p-3 rounded-md bg-[#FAF8F3] border border-[#111317]/12 text-[13px] font-mono text-[#111317] leading-relaxed">
              {wireDetail}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
