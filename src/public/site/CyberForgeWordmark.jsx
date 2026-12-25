import React from 'react';

/**
 * Custom retro-futuristic orbital-hex emblem + split-weight CyberForge wordmark.
 * Retires the uppercase box-pill badge on public and auth routes.
 */
export default function CyberForgeWordmark({ size = 34, surface = 'light', showWordmark = true, className = '' }) {
  const isDark = surface === 'dark';
  const primaryFill = isDark ? '#B7F2E0' : '#004437';
  const secondaryStroke = isDark ? '#FFF3E6' : '#381932';
  const coreFill = isDark ? '#381932' : '#FFF3E6';
  const eyeFill = isDark ? '#FFF3E6' : '#B7F2E0';
  const wordPrimary = isDark ? 'text-[#FFF3E6]' : 'text-[#004437]';
  const wordAccent = isDark ? 'text-[#B7F2E0]' : 'text-[#381932]';

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Tilted orbital containment ring */}
        <ellipse
          cx="20"
          cy="20"
          rx="18"
          ry="7.5"
          transform="rotate(-24 20 20)"
          stroke={secondaryStroke}
          strokeWidth="1.75"
        />
        {/* Outer machined hex badge */}
        <path
          d="M20 4.5L33 12V28L20 35.5L7 28V12L20 4.5Z"
          fill={primaryFill}
          stroke={secondaryStroke}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        {/* Inner optical isolation diamond */}
        <path
          d="M20 11L27.5 20L20 29L12.5 20L20 11Z"
          fill={coreFill}
          stroke={secondaryStroke}
          strokeWidth="1.25"
        />
        {/* Luminous core iris */}
        <circle cx="20" cy="20" r="3.4" fill={isDark ? '#B7F2E0' : '#004437'} />
        <circle cx="20" cy="20" r="1.4" fill={eyeFill} />
        {/* Orbital beacon node */}
        <circle cx="34.5" cy="13.5" r="2.6" fill={isDark ? '#B7F2E0' : '#381932'} stroke={isDark ? '#004437' : '#FFF3E6'} strokeWidth="1" />
      </svg>

      {showWordmark && (
        <span className="inline-flex items-baseline leading-none select-none">
          <span className={`cf-display text-[22px] tracking-[-0.02em] ${wordPrimary}`}>
            Cyber
          </span>
          <span className={`cf-ui text-[21px] font-bold tracking-[-0.04em] ${wordAccent}`}>
            Forge
          </span>
        </span>
      )}
    </span>
  );
}
