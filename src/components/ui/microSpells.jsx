import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, CircleNotch } from '@phosphor-icons/react';
import { PREFS_UPDATED_EVENT } from '../../shared/api/sessionSync';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317] focus-visible:ring-offset-1 focus-visible:ring-offset-[#F3EFE6]';

function isMotionReduced() {
  if (typeof window === 'undefined') return false;
  const mediaReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const calmAttr =
    typeof document !== 'undefined' &&
    document.documentElement?.dataset?.calmMotion === 'true';
  return Boolean(mediaReduced || calmAttr);
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(isMotionReduced);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const update = () => setReduced(isMotionReduced());
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    mq?.addEventListener?.('change', update);
    window.addEventListener(PREFS_UPDATED_EVENT, update);
    const observer =
      typeof MutationObserver === 'function' && document.documentElement
        ? new MutationObserver(update)
        : null;
    observer?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-calm-motion'],
    });
    update();
    return () => {
      mq?.removeEventListener?.('change', update);
      window.removeEventListener(PREFS_UPDATED_EVENT, update);
      observer?.disconnect();
    };
  }, []);

  return reduced;
}

const TOGGLE_ACCENTS = {
  ink: 'bg-[#111317] border-[#111317]',
  attacker: 'bg-[#D92D20] border-[#D92D20]',
  crimson: 'bg-[#D92D20] border-[#D92D20]',
  defender: 'bg-[#1E40AF] border-[#1E40AF]',
  cobalt: 'bg-[#1E40AF] border-[#1E40AF]',
  emerald: 'bg-[#047857] border-[#047857]',
  amber: 'bg-[#B45309] border-[#B45309]',
};

export function ToggleSquash({
  checked = false,
  onChange,
  label,
  id,
  disabled = false,
  accent = 'ink',
}) {
  const [squashing, setSquashing] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  function handleToggle() {
    if (disabled) return;
    if (!isMotionReduced()) {
      setSquashing(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setSquashing(false), 220);
    }
    onChange?.(!checked);
  }

  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={label}
      disabled={disabled}
      onClick={handleToggle}
      className={[
        'relative inline-flex items-center w-11 h-6 rounded-full border p-0.5 shrink-0 transition-colors duration-150',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        FOCUS_RING,
        checked
          ? TOGGLE_ACCENTS[accent] || TOGGLE_ACCENTS.ink
          : 'bg-[#EAE4D7] border-[#111317]/25',
      ].join(' ')}
    >
      <span
        className="cf-toggle-squash-carrier block w-[18px] h-[18px]"
        style={{
          transform: checked ? 'translate3d(20px, 0, 0)' : 'translate3d(0, 0, 0)',
        }}
      >
        <span
          data-squashing={squashing ? 'true' : 'false'}
          className="cf-toggle-squash-thumb block w-full h-full rounded-full bg-[#FAF8F3] border border-[#111317]/20"
        />
      </span>
    </button>
  );
}

const HOLD_VARIANTS = {
  danger: {
    base: 'bg-[#D92D20]/10 text-[#B42318] border-[#D92D20]/35 hover:border-[#D92D20]/65',
    fill: 'bg-[#D92D20]/25',
  },
  attacker: {
    base: 'bg-[#D92D20] text-[#FAF8F3] border-[#D92D20] hover:bg-[#B42318]',
    fill: 'bg-[#FAF8F3]/25',
  },
  defender: {
    base: 'bg-[#1E40AF] text-[#FAF8F3] border-[#1E40AF] hover:bg-[#1E3A8A]',
    fill: 'bg-[#FAF8F3]/25',
  },
  primary: {
    base: 'bg-[#111317] text-[#FAF8F3] border-[#111317] hover:bg-[#1C1F26]',
    fill: 'bg-[#FAF8F3]/20',
  },
  secondary: {
    base: 'bg-[#FAF8F3] text-[#111317] border-[#111317]/25 hover:bg-[#EAE4D7]',
    fill: 'bg-[#111317]/15',
  },
};

export function HoldToConfirmButton({
  onConfirm,
  holdMs = 1500,
  label = 'Hold to Delete Account',
  holdingLabel = 'Keep holding to confirm...',
  disabled = false,
  variant = 'danger',
  className = '',
}) {
  const reducedMotion = useReducedMotion();
  const [holding, setHolding] = useState(false);
  const rafRef = useRef(0);
  const startRef = useRef(0);
  const fillRef = useRef(null);
  const safeHoldMs = Math.max(200, Number(holdMs) || 1500);
  const theme = HOLD_VARIANTS[variant] || HOLD_VARIANTS.danger;

  const stopHoldRaf = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (fillRef.current) {
      fillRef.current.style.transform = 'scaleX(0)';
    }
  }, []);

  const cancelHold = useCallback(() => {
    stopHoldRaf();
    setHolding(false);
  }, [stopHoldRaf]);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    if (disabled) stopHoldRaf();
  }, [disabled, stopHoldRaf]);

  const isHolding = holding && !disabled && !reducedMotion;

  function beginHold() {
    if (disabled || isMotionReduced() || rafRef.current) return;
    setHolding(true);
    startRef.current = performance.now();

    const step = (now) => {
      const ratio = Math.min((now - startRef.current) / safeHoldMs, 1);
      if (fillRef.current) {
        fillRef.current.style.transform = `scaleX(${ratio})`;
      }
      if (ratio >= 1) {
        rafRef.current = 0;
        if (fillRef.current) fillRef.current.style.transform = 'scaleX(0)';
        setHolding(false);
        onConfirm?.();
        return;
      }
      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
  }

  const secondsText = (safeHoldMs / 1000).toFixed(1).replace(/\.0$/, '');

  return (
    <button
      type="button"
      role="button"
      disabled={disabled}
      aria-label={reducedMotion ? `${label} (press to confirm)` : `${label} (press and hold ${secondsText}s)`}
      onPointerDown={(event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        beginHold();
      }}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(event) => {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        if (isMotionReduced()) return;
        event.preventDefault();
        if (!event.repeat) beginHold();
      }}
      onKeyUp={(event) => {
        if (event.key === ' ' || event.key === 'Enter') cancelHold();
      }}
      onBlur={cancelHold}
      onClick={() => {
        if (disabled || !isMotionReduced()) return;
        onConfirm?.();
      }}
      className={[
        'relative overflow-hidden inline-flex items-center justify-center h-10 px-4 rounded-md border text-[14px] font-semibold select-none whitespace-nowrap transition-transform duration-150',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        FOCUS_RING,
        isHolding ? 'scale-[0.985]' : '',
        theme.base,
        className,
      ].join(' ')}
    >
      <span
        ref={fillRef}
        aria-hidden="true"
        className={['absolute inset-0 pointer-events-none origin-left', theme.fill].join(' ')}
        style={{ transform: 'scaleX(0)' }}
      />
      <span className="relative z-10">{isHolding ? holdingLabel : label}</span>
    </button>
  );
}

const TAB_TONES = {
  ink: {
    pill: 'bg-[#111317]',
    activeText: 'text-[#FAF8F3]',
    idleText: 'text-[#4B5260] hover:text-[#111317]',
  },
  attacker: {
    pill: 'bg-[#D92D20]',
    activeText: 'text-[#FAF8F3]',
    idleText: 'text-[#4B5260] hover:text-[#111317]',
  },
  defender: {
    pill: 'bg-[#1E40AF]',
    activeText: 'text-[#FAF8F3]',
    idleText: 'text-[#4B5260] hover:text-[#111317]',
  },
  paper: {
    pill: 'bg-[#FAF8F3] border border-[#111317]/15',
    activeText: 'text-[#111317]',
    idleText: 'text-[#4B5260] hover:text-[#111317]',
  },
};

const TAB_SIZES = {
  sm: 'h-8 px-2.5 text-xs gap-1.5',
  md: 'h-9 px-3 text-[13px] gap-2',
};

export function TabPillGlide({
  items = [],
  activeId,
  onChange,
  ariaLabel,
  size = 'md',
  tone = 'ink',
  className = '',
}) {
  const reducedMotion = useReducedMotion();
  const containerRef = useRef(null);
  const itemRefs = useRef(new Map());
  const [pill, setPill] = useState({ left: 0, width: 0, ready: false });

  const measure = useCallback(() => {
    const activeNode = itemRefs.current.get(activeId);
    if (!activeNode) {
      setPill((prev) => (prev.ready ? { left: 0, width: 0, ready: false } : prev));
      return;
    }
    const left = activeNode.offsetLeft;
    const width = activeNode.offsetWidth;
    setPill((prev) =>
      prev.ready && prev.left === left && prev.width === width
        ? prev
        : { left, width, ready: true }
    );
  }, [activeId]);

  useLayoutEffect(() => {
    measure();
    const container = containerRef.current;
    const activeNode = itemRefs.current.get(activeId);
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(measure);
      if (container) ro.observe(container);
      if (activeNode) ro.observe(activeNode);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure, activeId, items, size]);

  const theme = TAB_TONES[tone] || TAB_TONES.ink;
  const sizeClass = TAB_SIZES[size] || TAB_SIZES.md;

  function moveFocus(currentIndex, delta) {
    const enabled = items.filter((item) => !item.disabled);
    if (enabled.length === 0) return;
    const currentItem = items[currentIndex];
    const enabledIdx = enabled.findIndex((item) => item.id === currentItem?.id);
    const nextItem = enabled[(enabledIdx + delta + enabled.length) % enabled.length];
    if (!nextItem) return;
    itemRefs.current.get(nextItem.id)?.focus();
    onChange?.(nextItem.id);
  }

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={[
        'relative inline-flex items-center p-1 rounded-lg bg-[#EAE4D7]/80 border border-[#111317]/15 max-w-full overflow-x-auto cf-no-scrollbar',
        className,
      ].join(' ')}
    >
      <span
        aria-hidden="true"
        className={[
          'absolute top-1 bottom-1 left-0 rounded-md pointer-events-none',
          theme.pill,
        ].join(' ')}
        style={{
          width: `${pill.width}px`,
          opacity: pill.ready ? 1 : 0,
          transform: `translate3d(${pill.left}px, 0, 0)`,
          transition: reducedMotion ? 'none' : 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      />
      {items.map((item, idx) => {
        const Icon = item.icon;
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(node) => {
              if (node) itemRefs.current.set(item.id, node);
              else itemRefs.current.delete(item.id);
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            disabled={item.disabled}
            onClick={() => !item.disabled && onChange?.(item.id)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') {
                event.preventDefault();
                moveFocus(idx, 1);
              } else if (event.key === 'ArrowLeft') {
                event.preventDefault();
                moveFocus(idx, -1);
              }
            }}
            className={[
              'relative z-10 inline-flex items-center justify-center rounded-md font-semibold whitespace-nowrap transition-colors duration-150 shrink-0',
              'disabled:opacity-45 disabled:cursor-not-allowed',
              FOCUS_RING,
              sizeClass,
              isActive ? theme.activeText : theme.idleText,
            ].join(' ')}
          >
            {Icon && <Icon className="w-4 h-4 shrink-0" weight={isActive ? 'bold' : 'regular'} />}
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge !== null && item.badge !== '' && (
              <span
                className={[
                  'px-1.5 py-0.5 rounded text-xs font-mono tabular-nums leading-none',
                  isActive ? 'bg-[#FAF8F3]/20 text-current' : 'bg-[#FAF8F3] text-[#111317]',
                ].join(' ')}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function SkeletonPreset({ variant }) {
  if (variant === 'dashboard') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-lg border border-[#111317]/15 bg-[#FAF8F3] p-4 space-y-2.5">
              <div className="cf-shimmer h-3 w-20 rounded" />
              <div className="cf-shimmer h-7 w-16 rounded" />
            </div>
          ))}
        </div>
        <div className="rounded-lg border border-[#111317]/15 bg-[#FAF8F3] p-4 space-y-3">
          <div className="cf-shimmer h-4 w-44 rounded" />
          <div className="cf-shimmer h-12 w-full rounded" />
          <div className="cf-shimmer h-12 w-full rounded" />
        </div>
      </div>
    );
  }
  if (variant === 'courseRoom') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 rounded-lg border border-[#111317]/15 bg-[#FAF8F3] p-5 space-y-3">
          <div className="cf-shimmer h-5 w-48 rounded" />
          <div className="cf-shimmer h-3.5 w-full rounded" />
          <div className="cf-shimmer h-3.5 w-5/6 rounded" />
          <div className="cf-shimmer h-36 w-full rounded" />
        </div>
        <div className="lg:col-span-6 rounded-lg border border-[#111317]/15 bg-[#FAF8F3] p-5 space-y-3">
          <div className="cf-shimmer h-5 w-36 rounded" />
          <div className="cf-shimmer h-48 w-full rounded" />
        </div>
      </div>
    );
  }
  if (variant === 'codePane') {
    return (
      <div className="rounded-lg border border-[#111317]/15 bg-[#FAF8F3] p-4 space-y-2.5">
        <div className="cf-shimmer h-4 w-40 rounded" />
        <div className="cf-shimmer h-3.5 w-11/12 rounded" />
        <div className="cf-shimmer h-3.5 w-4/5 rounded" />
        <div className="cf-shimmer h-3.5 w-full rounded" />
        <div className="cf-shimmer h-3.5 w-2/3 rounded" />
      </div>
    );
  }
  if (variant === 'profile') {
    return (
      <div className="rounded-lg border border-[#111317]/15 bg-[#FAF8F3] p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="cf-shimmer h-12 w-12 rounded-md shrink-0" />
          <div className="space-y-2 flex-1">
            <div className="cf-shimmer h-4 w-36 rounded" />
            <div className="cf-shimmer h-3.5 w-52 rounded" />
          </div>
        </div>
        <div className="cf-shimmer h-10 w-full rounded" />
        <div className="cf-shimmer h-10 w-full rounded" />
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-lg border border-[#111317]/15 bg-[#FAF8F3] p-4 space-y-2.5">
          <div className="cf-shimmer h-4 w-28 rounded" />
          <div className="cf-shimmer h-3.5 w-full rounded" />
          <div className="cf-shimmer h-3.5 w-3/4 rounded" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonHandoff({
  loading = false,
  variant = 'cards',
  className = '',
  children,
}) {
  if (loading) {
    return (
      <div className={className} aria-busy="true" aria-label="Loading content">
        <SkeletonPreset variant={variant} />
      </div>
    );
  }
  return <div className={['cf-fade-in', className].filter(Boolean).join(' ')}>{children}</div>;
}

const PROGRESS_VARIANTS = {
  primary: 'bg-[#111317] text-[#FAF8F3] border-[#111317] hover:bg-[#1C1F26]',
  attacker: 'bg-[#D92D20] text-[#FAF8F3] border-[#D92D20] hover:bg-[#B42318]',
  defender: 'bg-[#1E40AF] text-[#FAF8F3] border-[#1E40AF] hover:bg-[#1E3A8A]',
  secondary: 'bg-[#FAF8F3] text-[#111317] border-[#111317]/25 hover:bg-[#EAE4D7]',
  danger: 'bg-[#D92D20]/10 text-[#B42318] border-[#D92D20]/35 hover:bg-[#D92D20]/18',
};

export function ButtonToProgress({
  loading = false,
  success = false,
  idleLabel,
  loadingLabel = 'Processing...',
  successLabel = 'Done',
  onClick,
  type = 'button',
  form,
  disabled = false,
  variant = 'primary',
  icon: Icon,
  className = '',
}) {
  const reducedMotion = useReducedMotion();
  const isSuccess = !loading && Boolean(success);
  const styleClass = isSuccess
    ? 'bg-[#047857] text-[#FAF8F3] border-[#047857]'
    : PROGRESS_VARIANTS[variant] || PROGRESS_VARIANTS.primary;

  return (
    <button
      type={type}
      form={form}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-live="polite"
      onClick={onClick}
      className={[
        'relative overflow-hidden inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md border text-[14px] font-semibold whitespace-nowrap select-none transition-colors duration-150 active:scale-[0.98]',
        'disabled:opacity-75 disabled:cursor-not-allowed disabled:active:scale-100',
        FOCUS_RING,
        styleClass,
        className,
      ].join(' ')}
    >
      {loading && (
        <span
          aria-hidden="true"
          className={[
            'absolute inset-y-0 left-0 w-2/5 bg-[#FAF8F3]/20 pointer-events-none',
            reducedMotion ? '' : 'cf-progress-sweep',
          ].join(' ')}
        />
      )}
      {loading ? (
        <CircleNotch
          className={['w-4 h-4 shrink-0 relative z-10', reducedMotion ? '' : 'animate-spin'].join(' ')}
          weight="bold"
        />
      ) : isSuccess ? (
        <Check className="w-4 h-4 shrink-0 relative z-10" weight="bold" />
      ) : Icon ? (
        <Icon className="w-4 h-4 shrink-0 relative z-10" weight="bold" />
      ) : null}
      <span className="relative z-10">
        {loading ? loadingLabel : isSuccess ? successLabel : idleLabel}
      </span>
    </button>
  );
}

const ORIGIN_STYLES = {
  'bottom-left': {
    transformOrigin: 'bottom left',
    offsetX: '-4px',
    offsetY: '4px',
    placement: 'bottom-full left-0 mb-2',
  },
  'bottom-right': {
    transformOrigin: 'bottom right',
    offsetX: '4px',
    offsetY: '4px',
    placement: 'bottom-full right-0 mb-2',
  },
  'top-right': {
    transformOrigin: 'top right',
    offsetX: '4px',
    offsetY: '-4px',
    placement: 'top-full right-0 mt-2',
  },
  'top-left': {
    transformOrigin: 'top left',
    offsetX: '-4px',
    offsetY: '-4px',
    placement: 'top-full left-0 mt-2',
  },
};

export function OriginAwareMenu({
  open = false,
  onClose,
  anchorRef,
  origin = 'bottom-left',
  ariaLabel = 'Menu',
  className = '',
  children,
}) {
  const menuRef = useRef(null);
  const wasOpenRef = useRef(false);
  const cfg = ORIGIN_STYLES[origin] || ORIGIN_STYLES['bottom-left'];

  useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) {
        const active = document.activeElement;
        if (!active || active === document.body || menuRef.current?.contains(active)) {
          anchorRef?.current?.focus?.();
        }
      }
      wasOpenRef.current = false;
      return undefined;
    }

    wasOpenRef.current = true;

    function handlePointerDown(event) {
      if (menuRef.current?.contains(event.target)) return;
      if (anchorRef?.current?.contains(event.target)) return;
      onClose?.();
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose?.();
        anchorRef?.current?.focus?.();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, anchorRef]);

  if (!open) return null;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={ariaLabel}
      style={{
        transformOrigin: cfg.transformOrigin,
        '--cf-origin-x': cfg.offsetX,
        '--cf-origin-y': cfg.offsetY,
      }}
      className={[
        'cf-origin-in absolute z-40 rounded-lg bg-[#FAF8F3] border border-[#111317]/25 text-[#111317] shadow-[0_12px_28px_-12px_rgba(17,19,23,0.18)]',
        cfg.placement,
        className,
      ].join(' ')}
    >
      {children}
    </div>
  );
}

export function ArchivalArtBackdrop({
  src,
  alt = '',
  tone = 'light',
  interactive = true,
  className = '',
}) {
  const rootRef = useRef(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const el = rootRef.current;
    if (!el || (!reducedMotion && interactive)) return;
    el.style.setProperty('--px', '0px');
    el.style.setProperty('--py', '0px');
  }, [reducedMotion, interactive]);

  function handlePointerMove(event) {
    if (!interactive || isMotionReduced()) return;
    const el = rootRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    const px = Math.max(-6, Math.min(6, nx * 12));
    const py = Math.max(-6, Math.min(6, ny * 12));
    el.style.setProperty('--px', `${px.toFixed(2)}px`);
    el.style.setProperty('--py', `${py.toFixed(2)}px`);
    el.style.setProperty('--mx', `${(event.clientX - rect.left).toFixed(1)}px`);
    el.style.setProperty('--my', `${(event.clientY - rect.top).toFixed(1)}px`);
  }

  function handlePointerLeave() {
    const el = rootRef.current;
    if (!el) return;
    el.style.setProperty('--px', '0px');
    el.style.setProperty('--py', '0px');
  }

  const isDark = tone === 'dark';

  return (
    <div
      ref={rootRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={[
        'relative overflow-hidden select-none',
        isDark ? 'bg-[#0E1014]' : 'bg-[#F3EFE6]',
        className,
      ].join(' ')}
    >
      {src && (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover pointer-events-none transition-transform duration-200 ease-out"
          style={{
            transform: 'translate3d(var(--px, 0px), var(--py, 0px), 0) scale(1.03)',
          }}
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: isDark
            ? 'radial-gradient(280px circle at var(--mx, 50%) var(--my, 50%), rgba(236, 239, 244, 0.14), rgba(14, 16, 20, 0.68) 72%)'
            : 'radial-gradient(280px circle at var(--mx, 50%) var(--my, 50%), rgba(250, 248, 243, 0.12), rgba(243, 239, 230, 0.72) 72%)',
        }}
      />
    </div>
  );
}
