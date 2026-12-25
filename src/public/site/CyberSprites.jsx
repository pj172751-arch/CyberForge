import React from 'react';

/**
 * Strict 4-sprite die-cut keyline vocabulary for CyberForge's retro-futuristic public site.
 * Palette locked to #004437 (pine), #381932 (plum), #B7F2E0 (mint), #FFF3E6 (cream).
 * Zero lucide-react, zero emojis, zero dangerouslySetInnerHTML, zero idle bounce loops.
 */

export function RogueDroneSprite({ size = 28, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`cf-sprite-interactive shrink-0 ${className}`}
    >
      {/* Die-cut cream outer keyline */}
      <path
        d="M18 3L25 8L33 11L30 21L23 26L18 33L13 26L6 21L3 11L11 8L18 3Z"
        fill="#FFF3E6"
      />
      {/* Angular plum chassis wings */}
      <path
        d="M18 6L23.5 10L30 12.5L27.5 19.5L21.5 23.5L18 29L14.5 23.5L8.5 19.5L6 12.5L12.5 10L18 6Z"
        fill="#381932"
        stroke="#004437"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Monolithic visor slit */}
      <rect x="11.5" y="13.5" width="13" height="4.5" rx="1" fill="#004437" />
      <rect x="13" y="14.7" width="10" height="2.1" fill="#B7F2E0" />
      {/* Tail emitter */}
      <path d="M18 20L21 24H15L18 20Z" fill="#B7F2E0" />
    </svg>
  );
}

export function ShieldWardSprite({ size = 28, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`cf-sprite-interactive shrink-0 ${className}`}
    >
      {/* Die-cut outer keyline */}
      <path
        d="M18 3L31 8.5V19C31 26.2 25.4 30.8 18 33.5C10.6 30.8 5 26.2 5 19V8.5L18 3Z"
        fill="#FFF3E6"
      />
      {/* Pine teal shield armor */}
      <path
        d="M18 6L28.5 10.5V18.6C28.5 24.4 24 28.2 18 30.5C12 28.2 7.5 24.4 7.5 18.6V10.5L18 6Z"
        fill="#004437"
        stroke="#381932"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Inner verified mint diamond seal */}
      <path d="M18 11L23.5 17.5L18 24L12.5 17.5L18 11Z" fill="#B7F2E0" />
      <path
        d="M15.4 17.6L17.2 19.4L20.8 15.6"
        stroke="#381932"
        strokeWidth="2"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function PacketInterceptorSprite({ size = 28, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`cf-sprite-interactive shrink-0 ${className}`}
    >
      {/* Die-cut backing */}
      <rect x="3" y="6" width="30" height="24" rx="4" fill="#FFF3E6" />
      <rect
        x="5.5"
        y="8.5"
        width="25"
        height="19"
        rx="2"
        fill="#004437"
        stroke="#381932"
        strokeWidth="1.5"
      />
      {/* Wireframe trace lines */}
      <path
        d="M8.5 18H13L15.5 12.5L19.5 23L22.5 16H27.5"
        stroke="#B7F2E0"
        strokeWidth="2"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      {/* Telemetry corner dots */}
      <rect x="8.5" y="11" width="3" height="2" fill="#FFF3E6" />
      <rect x="24.5" y="22.5" width="3" height="2" fill="#FFF3E6" />
    </svg>
  );
}

export function BreachCursorSprite({ size = 22, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={`cf-sprite-interactive shrink-0 ${className}`}
    >
      {/* Die-cut backing */}
      <path d="M5 3L24 12.5L15 15.5L12 24.5L5 3Z" fill="#FFF3E6" />
      <path
        d="M7.5 6.2L20.8 12.6L14.2 14.8L12 21.4L7.5 6.2Z"
        fill="#B7F2E0"
        stroke="#381932"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="22.5" cy="6.5" r="2.5" fill="#381932" />
    </svg>
  );
}
