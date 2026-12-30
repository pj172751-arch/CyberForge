import React from 'react';

/**
 * Hand-crafted Dune-inspired open-stroke geometric wordmark for the public `/` hero.
 * Pure declarative SVG inside semantic <h1>: zero font swap, crisp at every DPR, zero XSS sinks.
 */
export default function HeroDuneWordmark({ className = '' }) {
  return (
    <h1
      id="hero-heading"
      className={`mx-auto w-full max-w-[300px] sm:max-w-[460px] lg:max-w-[540px] ${className}`}
    >
      <span className="sr-only">CYBERFORGE</span>
      <svg
        width="684"
        height="48"
        viewBox="0 0 684 48"
        fill="none"
        aria-hidden="true"
        className="block w-full h-auto overflow-visible"
      >
        <g
          stroke="#0E1726"
          strokeWidth="3.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* C */}
          <path d="M44 10.5C38.5 6.5 32.5 5 25 5C12.5 5 5 13.5 5 24.25C5 35 12.5 43.5 25 43.5C32.5 43.5 38.5 42 44 38" />

          {/* Y (open-gap lower stem) */}
          <path d="M75 5.5L95 25.5L115 5.5" />
          <path d="M95 31.5V43.5" />

          {/* B (open-spine dual lobes) */}
          <path d="M147 5H170.5C179.5 5 184.5 9 184.5 14.5C184.5 19.5 179.5 23.5 170.5 23.5H153" />
          <path d="M153 24.5H172.5C181.5 24.5 186.5 29 186.5 34.5C186.5 40 181.5 43.5 172.5 43.5H147" />

          {/* E (open-spine) */}
          <path d="M254 5H225C218.5 5 215.5 8 215.5 13" />
          <path d="M227 24.25H248.5" />
          <path d="M215.5 35.5C215.5 40.5 218.5 43.5 225 43.5H254" />

          {/* R (open-spine + detached lower leg) */}
          <path d="M286 5H311C320.5 5 325.5 9.8 325.5 15.8C325.5 21.8 320.5 26.2 311 26.2H293L325 43.5" />
          <path d="M286 28V43.5" />

          {/* F (open-spine) */}
          <path d="M394 5H364.5C358 5 355 8 355 13" />
          <path d="M366.5 24.5H388.5" />
          <path d="M355 26.5V43.5" />

          {/* O (monolithic rounded ring) */}
          <rect x="424" y="5" width="44" height="38.5" rx="19" />

          {/* R (open-spine + detached lower leg) */}
          <path d="M498 5H523C532.5 5 537.5 9.8 537.5 15.8C537.5 21.8 532.5 26.2 523 26.2H505L537 43.5" />
          <path d="M498 28V43.5" />

          {/* G (open geometric arc) */}
          <path d="M607 11C601.5 6.8 595.5 5 588 5C575.5 5 568 13.5 568 24.25C568 35 575.5 43.5 588 43.5C599.5 43.5 607.5 36.5 607.5 26.5H590" />

          {/* E (open-spine) */}
          <path d="M679 5H650C643.5 5 640.5 8 640.5 13" />
          <path d="M652 24.25H673.5" />
          <path d="M640.5 35.5C640.5 40.5 643.5 43.5 650 43.5H679" />
        </g>
      </svg>
    </h1>
  );
}
