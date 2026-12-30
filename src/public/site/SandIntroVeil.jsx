import React, { useEffect, useState } from 'react';

const SAND_INTRO_KEY = 'cf_sand_intro_seen';
const MAX_WAIT_MS = 280;
const HARD_UNMOUNT_MS = 1250;

function hasSeenSandIntro() {
  if (typeof window === 'undefined') return true;
  try {
    return window.sessionStorage.getItem(SAND_INTRO_KEY) === '1';
  } catch {
    return false;
  }
}

function markSandIntroSeen() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SAND_INTRO_KEY, '1');
  } catch {
    // Ignore strict/private storage write errors
  }
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Subtle session-once desert sand-drift reveal curtain for the public `/` landing page.
 * Always pointer-events-none so hero/header clicks never stall; skips entirely under reduced motion;
 * sweeps left-to-right on GPU transform/opacity only and unmounts on animationend + hard JS fallback.
 */
export default function SandIntroVeil({ ready = false }) {
  const [visible, setVisible] = useState(() => !hasSeenSandIntro() && !prefersReducedMotion());
  const [timedOut, setTimedOut] = useState(false);

  const sweeping = ready || timedOut;

  // Fallback trigger if hero-1 decode is slow (max 280ms wait)
  useEffect(() => {
    if (!visible || sweeping) return undefined;
    const waitTimer = window.setTimeout(() => setTimedOut(true), MAX_WAIT_MS);
    return () => window.clearTimeout(waitTimer);
  }, [visible, sweeping]);

  // Persist session-once flag & enforce hard unmount fallback for background/throttled tabs
  useEffect(() => {
    if (!visible || !sweeping) return undefined;
    markSandIntroSeen();
    const hardTimer = window.setTimeout(() => setVisible(false), HARD_UNMOUNT_MS);
    return () => window.clearTimeout(hardTimer);
  }, [visible, sweeping]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && sweeping) {
          setVisible(false);
        }
      }}
      className={[
        'cf-sand-veil fixed inset-0 z-50 overflow-hidden pointer-events-none',
        sweeping ? 'cf-sand-veil-sweeping' : '',
      ].join(' ')}
    >
      {/* Lightweight tiled sand-grain sheen (avoids full-viewport feTurbulence raster cost at LCP) */}
      <div className="cf-sand-grain-tile absolute inset-0" />

      {/* Three diagonal translucent sand-drift ribbons sweeping left -> right */}
      <div
        className={[
          'cf-sand-wisp cf-sand-wisp-1',
          sweeping ? 'cf-sand-wisp-active' : '',
        ].join(' ')}
      />
      <div
        className={[
          'cf-sand-wisp cf-sand-wisp-2',
          sweeping ? 'cf-sand-wisp-active' : '',
        ].join(' ')}
      />
      <div
        className={[
          'cf-sand-wisp cf-sand-wisp-3',
          sweeping ? 'cf-sand-wisp-active' : '',
        ].join(' ')}
      />

      {/* Quiet hairline horizon rule dissolving with the wind */}
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-gradient-to-r from-transparent via-[#B88746]/45 to-transparent" />
    </div>
  );
}
