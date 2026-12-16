import React from 'react';

const ROLE_BADGE_CONFIG = {
  ATTACKER: {
    label: 'ATTACKER',
    dotHex: '#D92D20',
    lightPill: 'bg-[#D92D20]/10 border-[#D92D20]/35 text-[#B42318]',
    darkPill: 'bg-[#D92D20]/20 border-[#F87171]/40 text-[#FCA5A5]',
  },
  DEFENDER: {
    label: 'DEFENDER',
    dotHex: '#1E40AF',
    lightPill: 'bg-[#1E40AF]/10 border-[#1E40AF]/35 text-[#1E3A8A]',
    darkPill: 'bg-[#1E40AF]/25 border-[#60A5FA]/40 text-[#BFDBFE]',
  },
  OPS: {
    label: 'OPS',
    dotHex: '#B45309',
    lightPill: 'bg-[#B45309]/10 border-[#B45309]/35 text-[#92400E]',
    darkPill: 'bg-[#B45309]/25 border-[#FBBF24]/40 text-[#FDE68A]',
  },
  MODERATOR: {
    label: 'MODERATOR',
    dotHex: '#B45309',
    lightPill: 'bg-[#B45309]/10 border-[#B45309]/35 text-[#92400E]',
    darkPill: 'bg-[#B45309]/25 border-[#FBBF24]/40 text-[#FDE68A]',
  },
  ADMIN: {
    label: 'ADMIN',
    dotHex: '#B45309',
    lightPill: 'bg-[#B45309]/10 border-[#B45309]/35 text-[#92400E]',
    darkPill: 'bg-[#B45309]/25 border-[#FBBF24]/40 text-[#FDE68A]',
  },
};

const WORDMARK_SIZE_CLASSES = {
  16: 'text-base',
  20: 'text-lg',
  24: 'text-2xl',
  40: 'text-3xl',
  64: 'text-4xl',
};

function resolveDotColor(roleBadge, role, surface) {
  const key = String(roleBadge || role || '').trim().toUpperCase();
  if (key === 'ATTACKER') return '#D92D20';
  if (key === 'DEFENDER') return '#1E40AF';
  if (key === 'OPS' || key === 'MODERATOR' || key === 'ADMIN') return '#B45309';
  if (key === 'VERIFIED') return '#047857';
  return surface === 'dark' ? '#ECEFF4' : '#111317';
}

/**
 * Split Aperture Hex canonical brand mark and optional wordmark/role lockup.
 */
export function BrandMark({
  size = 24,
  surface = 'light',
  showWordmark = false,
  roleBadge = null,
  role = null,
  className = '',
}) {
  const numericSize = Math.max(16, Number(size) || 24);
  const isDark = surface === 'dark';
  const bodyInk = isDark ? '#ECEFF4' : '#111317';
  const dotColor = resolveDotColor(roleBadge, role, surface);

  // Widen the diagonal fault seam at <= 18px so sub-pixel rasterization stays crisp.
  const isCompact = numericSize <= 18;
  const leftWedgePoints = isCompact
    ? '16,2 19.2,3.9 8.2,25.5 4,23 4,9'
    : '16,2 20.1,4.4 9.1,26.0 4,23 4,9';
  const rightPlatePoints = isCompact
    ? '23.8,6.5 28,9 28,23 16,30 12.8,28.1'
    : '23.1,6.1 28,9 28,23 16,30 12.1,27.7';
  const dotRadius = isCompact ? 2.4 : numericSize >= 40 ? 2.5 : 2.25;

  const badgeKey = roleBadge ? String(roleBadge).trim().toUpperCase() : '';
  const badgeMeta = badgeKey ? ROLE_BADGE_CONFIG[badgeKey] || null : null;
  const wordmarkClass = WORDMARK_SIZE_CLASSES[numericSize] || 'text-2xl';

  return (
    <span
      className={['inline-flex items-center gap-2.5 select-none shrink-0', className]
        .filter(Boolean)
        .join(' ')}
    >
      <svg
        width={numericSize}
        height={numericSize}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <polygon points={leftWedgePoints} fill={bodyInk} />
        <polygon points={rightPlatePoints} fill={bodyInk} />
        <circle cx="14.2" cy="19.6" r={dotRadius} fill={dotColor} />
      </svg>

      {showWordmark && (
        <span
          className={[
            'font-display font-extrabold uppercase tracking-[0.08em] leading-none',
            wordmarkClass,
            isDark ? 'text-[#ECEFF4]' : 'text-[#111317]',
          ].join(' ')}
        >
          CYBERFORGE
        </span>
      )}

      {showWordmark && badgeMeta && (
        <span
          aria-hidden="true"
          className={['h-4 w-px shrink-0', isDark ? 'bg-[#ECEFF4]/25' : 'bg-[#111317]/25'].join(
            ' '
          )}
        />
      )}

      {badgeMeta && (
        <span
          className={[
            'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border font-mono text-xs font-bold uppercase tabular-nums leading-4',
            isDark ? badgeMeta.darkPill : badgeMeta.lightPill,
          ].join(' ')}
        >
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: badgeMeta.dotHex }}
          />
          <span>{badgeMeta.label}</span>
        </span>
      )}
    </span>
  );
}

export default BrandMark;
