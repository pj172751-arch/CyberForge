import React, { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from '@phosphor-icons/react';
import { COURSES, ORBITAL_BANDS } from './siteData';
import { RogueDroneSprite, ShieldWardSprite } from './CyberSprites';

function polarToCartesian(cx, cy, r, deg) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

const BAND_DEPTH_SCALE = {
  foundations: 0.25,
  classic_web: 0.5,
  modern_api: 0.75,
  ai_agents: 1,
};

export default function OrbitalCompass({ currentUser = null }) {
  const [activeId, setActiveId] = useState(ORBITAL_BANDS[3].id);
  const activeBand = ORBITAL_BANDS.find((b) => b.id === activeId) || ORBITAL_BANDS[0];
  const depthRatio = BAND_DEPTH_SCALE[activeBand.id] || 0.5;
  const bandCourses = activeBand.courseIds
    .map((cid) => COURSES.find((c) => c.course_id === cid))
    .filter(Boolean);

  const ticks = Array.from({ length: 36 }, (_, i) => i * 10);

  return (
    <section
      aria-labelledby="orbital-compass-heading"
      className="relative bg-gradient-to-b from-[#FFF3E6] via-[#FFF3E6]/75 to-transparent"
    >
      <div className="mx-auto max-w-[1360px] px-5 sm:px-8 pt-10 pb-14 sm:pt-14 sm:pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div className="space-y-1.5">
          <p className="cf-imperial text-[12px] text-[#381932]">
            Curriculum Compass · 25 Courses
          </p>
          <h2
            id="orbital-compass-heading"
            className="cf-display text-[32px] sm:text-[42px] leading-[1.06] text-[#004437] text-balance"
          >
            Four tracks from basics to AI agents.
          </h2>
        </div>
        <Link
          to="/curriculum"
          className="cf-btn-secondary px-4 py-2 text-[14px] font-semibold rounded-sm self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <span>All 25 courses</span>
          <ArrowRight className="w-4 h-4" weight="bold" />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Compact living radar-sweep dial */}
        <div className="lg:col-span-5 flex items-center justify-center px-5 sm:px-0">
          <div className="relative w-full max-w-[290px] sm:max-w-[330px] aspect-square">
            <svg
              viewBox="0 0 420 420"
              className="w-full h-full overflow-visible"
              aria-hidden="true"
            >
              {/* Soft outer compass plate */}
              <circle cx="210" cy="210" r="186" fill="#FFF3E6" fillOpacity="0.86" stroke="#004437" strokeOpacity="0.22" strokeWidth="1.5" />
              <circle
                cx="210"
                cy="210"
                r="142"
                fill="none"
                stroke="#381932"
                strokeOpacity="0.26"
                strokeWidth="1.5"
                strokeDasharray="6 6"
              />
              <circle cx="210" cy="210" r="106" fill="none" stroke="#004437" strokeOpacity="0.14" strokeWidth="1" />

              {/* Rotating mint radar sweep wedge + degree pointer needle */}
              <g
                className="cf-compass-rotor"
                style={{ transform: `rotate(${activeBand.degree}deg)` }}
              >
                <path
                  d="M210 210 L166 56 A160 160 0 0 1 254 56 Z"
                  fill="#B7F2E0"
                  fillOpacity="0.52"
                />
                <line
                  x1="210"
                  y1="130"
                  x2="210"
                  y2="34"
                  stroke="#004437"
                  strokeWidth="3"
                />
                <circle cx="210" cy="34" r="5" fill="#381932" stroke="#B7F2E0" strokeWidth="2" />
              </g>

              {/* Center telemetry hub */}
              <circle cx="210" cy="210" r="80" fill="#004437" stroke="#381932" strokeWidth="2" />
              <circle cx="210" cy="210" r="68" fill="none" stroke="#B7F2E0" strokeOpacity="0.4" strokeWidth="1" />

              {/* Degree ticks around outer perimeter */}
              {ticks.map((deg) => {
                const isMajor = deg % 90 === 0;
                const p1 = polarToCartesian(210, 210, isMajor ? 174 : 180, deg);
                const p2 = polarToCartesian(210, 210, 186, deg);
                return (
                  <line
                    key={deg}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#004437"
                    strokeOpacity={isMajor ? 0.72 : 0.25}
                    strokeWidth={isMajor ? 2 : 1}
                  />
                );
              })}

              {/* Center degree readout */}
              <text
                x="210"
                y="204"
                textAnchor="middle"
                fill="#B7F2E0"
                fontFamily="'IBM Plex Mono', monospace"
                fontSize="14"
                fontWeight="600"
              >
                {`${String(activeBand.degree).padStart(3, '0')}°`}
              </text>
              <text
                x="210"
                y="225"
                textAnchor="middle"
                fill="#FFF3E6"
                fontFamily="'Jost', sans-serif"
                fontSize="15"
                fontWeight="600"
              >
                {activeBand.shortLabel}
              </text>
            </svg>

            {/* Accessible clickable orbital buttons */}
            {ORBITAL_BANDS.map((band) => {
              const pt = polarToCartesian(210, 210, 142, band.degree);
              const active = band.id === activeBand.id;
              return (
                <button
                  key={band.id}
                  type="button"
                  onClick={() => setActiveId(band.id)}
                  aria-pressed={active}
                  style={{
                    left: `${(pt.x / 420) * 100}%`,
                    top: `${(pt.y / 420) * 100}%`,
                  }}
                  className={[
                    'absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-sm border-2 cf-mono text-[12px] font-semibold whitespace-nowrap cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFF3E6]',
                    active
                      ? 'bg-[#381932] text-[#B7F2E0] border-[#B7F2E0] shadow-[3px_3px_0_#004437] z-20'
                      : 'bg-[#FFF3E6] text-[#004437] border-[#004437] hover:bg-[#004437] hover:text-[#FFF3E6] z-10',
                  ].join(' ')}
                >
                  {band.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Compact visual track instrument */}
        <div className="lg:col-span-7 space-y-3.5 min-w-0">
          <div
            className="flex flex-nowrap overflow-x-auto gap-1.5 pb-1"
            role="tablist"
            aria-label="Curriculum tracks"
          >
            {ORBITAL_BANDS.map((band) => {
              const active = band.id === activeBand.id;
              return (
                <button
                  key={`tab-${band.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveId(band.id)}
                  className={[
                    'px-3 py-1 cf-mono text-[12px] font-semibold border cursor-pointer whitespace-nowrap shrink-0',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]',
                    active
                      ? 'bg-[#004437] text-[#FFF3E6] border-[#004437]'
                      : 'bg-[#FFF3E6] text-[#0B2620] border-[#004437]/25 hover:border-[#004437]',
                  ].join(' ')}
                >
                  {band.codeRange}
                </button>
              );
            })}
          </div>

          <div className="cf-poster-frame bg-[#FFF3E6] p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="cf-mono text-[12px] font-semibold text-[#381932]">
                  {activeBand.engineTag}
                </p>
                <h3 className="cf-display text-[26px] sm:text-[30px] leading-[1.08] text-[#004437]">
                  {activeBand.title}
                </h3>
              </div>
              {activeBand.roleFlavor === 'defender' ? (
                <ShieldWardSprite size={32} />
              ) : (
                <RogueDroneSprite size={32} />
              )}
            </div>

            {/* Visual Track Depth Meter (pure GPU scaleX transform) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between cf-mono text-[12px] text-[#2D5148]">
                <span>Track Depth</span>
                <span>{Math.round(depthRatio * 100)}%</span>
              </div>
              <div className="h-2.5 w-full bg-[#F5E5D4] border border-[#004437]/25 overflow-hidden">
                <div
                  className="cf-compass-meter-fill h-full w-full bg-[#004437]"
                  style={{ transform: `scaleX(${depthRatio})` }}
                />
              </div>
            </div>

            <p className="text-[15px] leading-snug text-[#2D5148] text-pretty">
              {activeBand.summary}
            </p>

            <div className="divide-y divide-[#004437]/15 border-y border-[#004437]/15">
              {bandCourses.map((course) => {
                const targetHref = currentUser
                  ? `/courses/${course.course_id}`
                  : `/signup?role=${course.role_scope}&next=${encodeURIComponent(`/courses/${course.course_id}`)}`;
                return (
                  <Link
                    key={course.course_id}
                    to={targetHref}
                    className="group py-2.5 flex items-center justify-between gap-4 hover:bg-[#004437]/5 px-2 -mx-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span
                        className={[
                          'cf-mono text-[12px] font-semibold px-1.5 py-0.5 border shrink-0',
                          course.role_scope === 'attacker'
                            ? 'border-[#381932] text-[#381932] bg-[#F5E5D4]'
                            : 'border-[#004437] text-[#004437] bg-[#FFF3E6]',
                        ].join(' ')}
                      >
                        {course.code}
                      </span>
                      <span className="text-[14px] font-semibold text-[#0B2620] line-clamp-2 leading-snug">
                        {course.title}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-2 cf-mono text-[12px] text-[#2D5148] shrink-0">
                      <span className="hidden sm:inline">{course.estimated_mins}m</span>
                      <ArrowRight
                        className="w-4 h-4 text-[#004437] transition-transform group-hover:translate-x-1"
                        weight="bold"
                      />
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      </div>
    </section>
  );
}
