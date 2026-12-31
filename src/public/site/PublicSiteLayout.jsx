import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { ArrowRight, List, X } from '@phosphor-icons/react';
import CyberForgeWordmark from './CyberForgeWordmark';
import { ShieldWardSprite } from './CyberSprites';
import './site.css';

const HEADER_LINKS = [
  { to: '/ranges', label: 'Ranges', prefetch: () => import('./RangesPage') },
  { to: '/curriculum', label: 'Curriculum', prefetch: () => import('./CurriculumPage') },
];

export default function PublicSiteLayout({
  children,
  currentUser = null,
  defaultAuthLanding = '/dashboard',
  onPrefetchApp,
  transparentHeader = false,
}) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const mobileToggleRef = useRef(null);
  const firstMobileLinkRef = useRef(null);
  const wasMobileOpenRef = useRef(false);
  const suppressToggleRefocusRef = useRef(false);

  const closeMobileDrawer = () => {
    setMobileOpen(false);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (event) => {
      if (event.matches) setMobileOpen(false);
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) {
      if (wasMobileOpenRef.current) {
        wasMobileOpenRef.current = false;
        if (suppressToggleRefocusRef.current) {
          suppressToggleRefocusRef.current = false;
        } else {
          mobileToggleRef.current?.focus();
        }
      }
      return undefined;
    }

    wasMobileOpenRef.current = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const rafId = window.requestAnimationFrame(() => {
      firstMobileLinkRef.current?.focus({ preventScroll: true });
    });

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const isActive = (path) => location.pathname === path;

  const isFloatingTransparent = transparentHeader && !scrolled && !mobileOpen;

  return (
    <div className="cf-site-surface min-h-[100dvh] flex flex-col">
      <a
        href="#main-content"
        onClick={(event) => {
          if (mobileOpen) {
            event.preventDefault();
            suppressToggleRefocusRef.current = true;
            setMobileOpen(false);
            window.requestAnimationFrame(() => {
              document.getElementById('main-content')?.focus({ preventScroll: false });
            });
          }
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-3 focus:py-2 focus:rounded focus:bg-[#0E1726] focus:text-[#FFF8EE] focus:text-xs focus:font-mono focus:font-semibold"
      >
        Skip to main content
      </a>
      {/* Elevated header: fully transparent over the hero at scrollY=0, opaque frosted sunlit-vellum on scroll */}
      <header
        className={[
          'cf-dune-header shrink-0',
          transparentHeader ? 'cf-dune-header-overlay' : 'cf-dune-header-sticky',
          isFloatingTransparent ? 'cf-dune-header-transparent' : 'cf-dune-header-scrolled',
        ].join(' ')}
      >
        <div className="relative z-10 mx-auto max-w-[1360px] h-full px-5 sm:px-8 flex items-center justify-between gap-4">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E1726] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCF6EC]"
          >
            <CyberForgeWordmark size={34} surface="light" />
          </Link>

          {/* Centered wide-tracked editorial nav */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            {HEADER_LINKS.map((item, idx) => {
              const active = isActive(item.to);
              return (
                <React.Fragment key={item.to}>
                  {idx > 0 && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#B88746]/80"
                    />
                  )}
                  <Link
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    onMouseEnter={item.prefetch}
                    onFocus={item.prefetch}
                    className="cf-nav-link rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E1726] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCF6EC]"
                  >
                    {item.label}
                  </Link>
                </React.Fragment>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-5">
            {currentUser ? (
              <Link
                to={defaultAuthLanding}
                onMouseEnter={onPrefetchApp}
                onFocus={onPrefetchApp}
                className="cf-header-cta whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E1726] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCF6EC]"
              >
                <span>Resume Workspace</span>
                <ArrowRight className="w-4 h-4" weight="bold" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="text-[14px] font-semibold tracking-[0.12em] uppercase text-[#16222E] hover:text-[#7A5527] transition-colors whitespace-nowrap rounded-sm px-1 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E1726]"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  onMouseEnter={onPrefetchApp}
                  onFocus={onPrefetchApp}
                  className="cf-header-cta whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E1726] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCF6EC]"
                >
                  <span>Start Free</span>
                  <ArrowRight className="w-4 h-4" weight="bold" />
                </Link>
              </>
            )}
          </div>

          <button
            ref={mobileToggleRef}
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="cf-mobile-drawer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-full border border-[#B88746]/45 bg-[#FFFBF4]/90 text-[#0E1726] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E1726]"
          >
            {mobileOpen ? <X className="w-5 h-5" weight="bold" /> : <List className="w-5 h-5" weight="bold" />}
          </button>
        </div>

        <div
          id="cf-mobile-drawer"
          aria-hidden={!mobileOpen}
          data-open={mobileOpen ? 'true' : 'false'}
          className={[
            'cf-mobile-drawer md:hidden absolute top-[80px] inset-x-0 max-h-[calc(100dvh-80px)] overflow-y-auto bg-[#FCF6EC]/[0.98] backdrop-blur-md border-b border-[#B88746]/40 px-5 py-5 space-y-4 shadow-xl z-50',
            mobileOpen ? 'cf-mobile-drawer-open' : '',
          ].join(' ')}
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {HEADER_LINKS.map((item, idx) => {
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  ref={idx === 0 ? firstMobileLinkRef : undefined}
                  to={item.to}
                  tabIndex={mobileOpen ? 0 : -1}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => closeMobileDrawer()}
                  className={[
                    'px-3 py-2.5 text-[13px] font-medium tracking-[0.16em] uppercase rounded-sm',
                    active
                      ? 'bg-[#0F1A24] text-[#FFF8EE]'
                      : 'text-[#16222E] hover:bg-[#B88746]/[0.12]',
                  ].join(' ')}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="pt-3 border-t border-[#B88746]/25 flex flex-col gap-2.5">
            {currentUser ? (
              <Link
                to={defaultAuthLanding}
                tabIndex={mobileOpen ? 0 : -1}
                onClick={() => closeMobileDrawer()}
                className="cf-header-cta w-full py-3"
              >
                <span>Resume Workspace</span>
                <ArrowRight className="w-4 h-4" weight="bold" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={() => closeMobileDrawer()}
                  className="w-full py-2.5 rounded-full border border-[#0F1A24]/25 text-center text-[13px] font-medium tracking-[0.1em] uppercase text-[#0E1726] hover:bg-[#0F1A24]/5"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={() => closeMobileDrawer()}
                  className="cf-header-cta w-full py-3"
                >
                  <span>Start Free</span>
                  <ArrowRight className="w-4 h-4" weight="bold" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} inert={mobileOpen} className="flex-1 w-full focus:outline-none">{children}</main>

      {/* Monumental footer.design-inspired footer (Heron AI Swiss grid + Baseten telemetry bar + Atmos scale contrast) */}
      <footer inert={mobileOpen} className="cf-pine-surface relative overflow-x-clip border-t-2 border-[#381932]">
        {/* TOP MONUMENTAL PRE-FOOTER WORDMARK BAND */}
        <div className="relative border-b border-[#B7F2E0]/20">
          <div className="mx-auto max-w-[1360px] px-5 sm:px-8 pt-11 pb-11 sm:pt-14 sm:pb-12 relative">
            {/* Swiss corner registration crosshairs (Heron AI homage) */}
            <span className="cf-reg-tick text-[#B7F2E0]/60 absolute top-4 left-5 sm:left-8" aria-hidden="true" />
            <span className="cf-reg-tick text-[#B7F2E0]/60 absolute top-4 right-5 sm:right-8" aria-hidden="true" />
            <span className="cf-reg-tick text-[#B7F2E0]/60 absolute bottom-4 left-5 sm:left-8" aria-hidden="true" />
            <span className="cf-reg-tick text-[#B7F2E0]/60 absolute bottom-4 right-5 sm:right-8" aria-hidden="true" />

            <div className="flex items-center justify-between gap-4 mb-4 sm:mb-6 pt-3">
              <p className="cf-mono text-[12px] tracking-[0.06em] uppercase text-[#B7F2E0]">
                White-Box Range · Edition 2026.12
              </p>
              {/* Crisp 4-color brand ink swatch */}
              <div className="inline-flex items-center gap-1.5" aria-hidden="true">
                <span className="w-3 h-3 bg-[#FFF3E6] border border-[#B7F2E0]/40" />
                <span className="w-3 h-3 bg-[#B7F2E0]" />
                <span className="w-3 h-3 bg-[#004437] border border-[#B7F2E0]/60" />
                <span className="w-3 h-3 bg-[#381932] border border-[#B7F2E0]/50" />
              </div>
            </div>

            {/* Humongous edge-to-edge CYBERFORGE SVG wordmark (zero overflow 390px->1440px) */}
            <div data-cf-monumental className="overflow-hidden pt-1">
              <svg
                viewBox="0 0 1200 162"
                className="cf-monumental-svg"
                role="img"
                aria-label="CyberForge"
                preserveAspectRatio="xMidYMax meet"
              >
                <text
                  x="600"
                  y="144"
                  textAnchor="middle"
                  fill="#B7F2E0"
                  fontFamily="'Cooper BT', 'Caprasimo', Georgia, serif"
                  fontSize="158"
                  fontWeight="400"
                  textLength="1182"
                  lengthAdjust="spacing"
                >
                  CYBERFORGE
                </text>
              </svg>
            </div>
          </div>
        </div>

        {/* Baseten-style slim hairline telemetry utility bar */}
        <div className="border-b border-[#B7F2E0]/20 bg-[#002E25]">
          <div className="mx-auto max-w-[1360px] px-5 sm:px-8 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="inline-flex items-center gap-2.5 cf-mono text-[12px] text-[#FFF3E6]">
              <span className="w-2 h-2 rounded-full bg-[#B7F2E0] shrink-0" aria-hidden="true" />
              <span>24 Hands-On Labs · Isolated Practice Sandbox · Offline Safe</span>
            </div>
            <div className="cf-mono text-[12px] text-[#B7F2E0] tracking-[0.04em]">
              LEARNER EDITION · VER 2026.12
            </div>
          </div>
        </div>

        {/* Structured 4-Column Swiss Matrix (collapses cleanly to 2x2 on mobile) */}
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8 py-12 sm:py-14">
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-y-10 gap-x-8">
            {/* Col 1: Brand statement */}
            <div className="col-span-2 lg:col-span-5 lg:pr-10 space-y-4">
              <CyberForgeWordmark size={34} surface="dark" />
              <p className="text-[14px] leading-relaxed text-[#FFF3E6]/85 max-w-[38ch]">
                Hands-on security engineering across live PHP, REST/GraphQL, and AI/MCP targets. Break from the source, verify the patch against benign traffic.
              </p>
              <div className="inline-flex items-center gap-2.5 px-3 py-1.5 border border-[#B7F2E0]/30 bg-[#381932]">
                <ShieldWardSprite size={22} />
                <span className="cf-mono text-[12px] text-[#B7F2E0]">
                  Zero External API Keys Required
                </span>
              </div>
            </div>

            {/* Col 2: Platform */}
            <div className="col-span-1 lg:col-span-2 space-y-3">
              <h2 className="inline-block bg-[#B7F2E0] text-[#002E25] px-2 py-0.5 cf-mono text-[12px] font-semibold uppercase tracking-[0.06em]">
                Platform
              </h2>
              <ul className="space-y-2.5 text-[14px]">
                <li>
                  <Link to="/" className="text-[#FFF3E6]/90 hover:text-[#B7F2E0] transition-colors">
                    Overview
                  </Link>
                </li>
                <li>
                  <Link to="/ranges" className="text-[#FFF3E6]/90 hover:text-[#B7F2E0] transition-colors">
                    Live Ranges
                  </Link>
                </li>
                <li>
                  <Link to="/curriculum" className="text-[#FFF3E6]/90 hover:text-[#B7F2E0] transition-colors">
                    Curriculum (25)
                  </Link>
                </li>
              </ul>
            </div>

            {/* Col 3: Role Entry */}
            <div className="col-span-1 lg:col-span-2 space-y-3">
              <h2 className="inline-block bg-[#B7F2E0] text-[#002E25] px-2 py-0.5 cf-mono text-[12px] font-semibold uppercase tracking-[0.06em]">
                Role Entry
              </h2>
              <ul className="space-y-2.5 text-[14px]">
                <li>
                  <Link
                    to="/signup?role=attacker"
                    className="text-[#FFF3E6]/90 hover:text-[#B7F2E0] transition-colors"
                  >
                    Start as Attacker
                  </Link>
                </li>
                <li>
                  <Link
                    to="/signup?role=defender"
                    className="text-[#FFF3E6]/90 hover:text-[#B7F2E0] transition-colors"
                  >
                    Start as Defender
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="text-[#FFF3E6]/90 hover:text-[#B7F2E0] transition-colors">
                    Sign In
                  </Link>
                </li>
                {currentUser && (
                  <li>
                    <Link
                      to={defaultAuthLanding}
                      className="text-[#B7F2E0] font-semibold hover:underline underline-offset-4"
                    >
                      Resume Workspace
                    </Link>
                  </li>
                )}
              </ul>
            </div>

            {/* Col 4: Legal & Ethics (Routes 4-6 live EXCLUSIVELY in footer!) */}
            <div className="col-span-2 sm:col-span-1 lg:col-span-3 space-y-3">
              <h2 className="inline-block bg-[#B7F2E0] text-[#002E25] px-2 py-0.5 cf-mono text-[12px] font-semibold uppercase tracking-[0.06em]">
                Legal &amp; Ethics
              </h2>
              <ul className="space-y-2.5 text-[14px]">
                <li>
                  <Link to="/terms" className="text-[#FFF3E6]/90 hover:text-[#B7F2E0] transition-colors">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link to="/privacy" className="text-[#FFF3E6]/90 hover:text-[#B7F2E0] transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link
                    to="/acceptable-use"
                    className="text-[#FFF3E6]/90 hover:text-[#B7F2E0] transition-colors"
                  >
                    Acceptable Use Policy
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Edge-aligned bottom micro-colophon (strictly >= 12px) */}
        <div className="border-t border-[#B7F2E0]/20">
          <div className="mx-auto max-w-[1360px] px-5 sm:px-8 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 cf-mono text-[12px] text-[#FFF3E6]/80">
            <span>© 2026 CyberForge · White-Box Range (Demo Legal v2026-12-demo-v2)</span>
            <span>24 LIVE LABS · 96 CODE STATES · ZERO EXTERNAL TARGETING</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
