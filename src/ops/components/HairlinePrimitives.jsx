import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Eye, EyeSlash } from '@phosphor-icons/react';
import { useOpsReducedMotion } from '../opsUtils';

const AUTO_VEIL_MS = 15000;

/**
 * Hairline UI-inspired tabular odometer numeral.
 * Uses crisp editorial deceleration (`cubic-bezier(0.22, 1, 0.36, 1)`) and
 * snaps instantaneously when `prefers-reduced-motion` or Calm Motion is active.
 */
export function HairlineNumberRoll({ value = 0, suffix = '', className = '' }) {
  const reducedMotion = useOpsReducedMotion();
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [display, setDisplay] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const startVal = fromRef.current;
    if (reducedMotion || startVal === target) {
      fromRef.current = target;
      setDisplay(target);
      return undefined;
    }
    const durationMs = 340;
    const startAt = performance.now();
    let rafId = 0;
    const step = (now) => {
      const t = Math.min(1, (now - startAt) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + (target - startVal) * eased);
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        fromRef.current = target;
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, reducedMotion]);

  return (
    <span className={`font-mono tabular-nums inline-flex items-baseline ${className}`}>
      <span>{display.toLocaleString()}</span>
      {suffix ? <span className="ml-0.5 text-[0.7em] opacity-80">{suffix}</span> : null}
    </span>
  );
}

/**
 * True DOM-masking privacy shield inspired by Hairline UI Dither Veil.
 * Never mounts plaintext `secret` into DOM text/attributes while veiled.
 */
export function HairlineDitherVeil({
  secret = '',
  label = 'Reference payload',
  onCopied,
  maxWidthClass = 'max-w-[210px]',
}) {
  const [revealState, setRevealState] = useState({ key: secret, open: false });
  const [copiedState, setCopiedState] = useState({ key: secret, active: false });
  const veilTimerRef = useRef(null);
  const copiedTimerRef = useRef(null);

  const revealed = revealState.key === secret && revealState.open;
  const copied = copiedState.key === secret && copiedState.active;

  const setRevealed = (updater) => {
    setRevealState((prev) => {
      const current = prev.key === secret ? prev.open : false;
      const next = typeof updater === 'function' ? updater(current) : Boolean(updater);
      return { key: secret, open: next };
    });
  };

  useEffect(() => {
    return () => {
      if (veilTimerRef.current) clearTimeout(veilTimerRef.current);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!revealed) return undefined;
    veilTimerRef.current = setTimeout(() => {
      setRevealState((prev) => (prev.open ? { key: prev.key, open: false } : prev));
    }, AUTO_VEIL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        setRevealState((prev) => (prev.open ? { key: prev.key, open: false } : prev));
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (veilTimerRef.current) {
        clearTimeout(veilTimerRef.current);
        veilTimerRef.current = null;
      }
    };
  }, [revealed, secret]);

  async function handleCopy() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopiedState({ key: secret, active: true });
      onCopied?.();
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(
        () => setCopiedState((prev) => (prev.active ? { key: prev.key, active: false } : prev)),
        1800
      );
    } catch {
      setCopiedState({ key: secret, active: false });
    }
  }

  return (
    <div className="inline-flex items-center gap-1.5">
      {revealed ? (
        <code
          className={`px-2 py-1 rounded border border-[#B45309]/40 bg-[#FAF8F3] text-xs font-mono text-[#111317] truncate ${maxWidthClass}`}
          title={secret}
        >
          {secret}
        </code>
      ) : (
        <button
          type="button"
          onClick={() => setRevealed(true)}
          aria-expanded={false}
          aria-label={`Reveal ${label}`}
          className={`cf-dither-veil cf-tactile-press px-2.5 py-1 rounded border border-[#111317]/20 text-xs font-mono text-[#111317]/80 hover:border-[#111317]/40 inline-flex items-center gap-1.5 ${maxWidthClass}`}
        >
          <span className="tracking-widest select-none" aria-hidden="true">
            ••••••••
          </span>
        </button>
      )}

      <button
        type="button"
        onClick={() => setRevealed((prev) => !prev)}
        aria-expanded={revealed}
        aria-label={revealed ? `Hide ${label}` : `Reveal ${label}`}
        className="cf-tactile-press p-1.5 rounded text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7]"
      >
        {revealed ? <EyeSlash className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
      </button>

      <button
        type="button"
        onClick={handleCopy}
        aria-label={copied ? `${label} copied` : `Copy ${label} without revealing`}
        className="cf-tactile-press p-1.5 rounded text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7]"
      >
        {copied ? (
          <Check className="w-3.5 h-3.5 text-[#047857]" weight="bold" />
        ) : (
          <Copy className="w-3.5 h-3.5" />
        )}
      </button>
    </div>
  );
}

/**
 * Architectural 1px hairline-framed surface card with corner registration ticks.
 */
export function HairlineCard({
  eyebrow,
  title,
  subtitle,
  badge,
  action,
  footer,
  children,
  className = '',
  bodyClassName = 'p-5',
}) {
  const hasHeader = Boolean(eyebrow || title || subtitle || badge || action);
  return (
    <section
      className={`cf-hairline-ticks bg-[#FAF8F3] border border-[#111317]/15 rounded-lg flex flex-col min-w-0 ${className}`}
    >
      {hasHeader && (
        <div className="px-5 py-3.5 border-b border-[#111317]/12 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {(eyebrow || badge) && (
              <div className="flex items-center gap-2 mb-0.5">
                {eyebrow && (
                  <span className="text-xs font-mono uppercase tracking-[0.1em] text-[#4B5260]">
                    {eyebrow}
                  </span>
                )}
                {badge}
              </div>
            )}
            {title && (
              <h2 className="text-[15px] font-semibold text-[#111317] leading-snug">{title}</h2>
            )}
            {subtitle && (
              <p className="text-xs text-[#4B5260] mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      )}
      <div className={`flex-1 min-w-0 ${bodyClassName}`}>{children}</div>
      {footer ? (
        <div className="px-5 py-3 border-t border-[#111317]/12 bg-[#F3EFE6]/50">{footer}</div>
      ) : null}
    </section>
  );
}
