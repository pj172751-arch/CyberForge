import React, { Suspense, lazy, useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { ArrowRight, CheckCircle, Lock } from '@phosphor-icons/react';
import PublicSiteLayout from './PublicSiteLayout';
import { RogueDroneSprite, ShieldWardSprite } from './CyberSprites';

const OrbitalCompass = lazy(() => import('./OrbitalCompass'));
const RetroWorkbench = lazy(() => import('./RetroWorkbench'));

export default function PublicHomePage({
  currentUser = null,
  defaultAuthLanding = '/dashboard',
  onPrefetchApp,
}) {
  const pageRef = useRef(null);

  // Lazy-load GSAP 3.15 + ScrollTrigger + Lenis ONLY on / with full reduced-motion parity & teardown
  useEffect(() => {
    let active = true;
    let mm = null;
    let lenis = null;
    let tickerFn = null;
    let gsapRef = null;
    let resizeObserver = null;
    let resizeTimer = null;

    const initMotion = async () => {
      try {
        const [{ default: gsap }, { ScrollTrigger }, { default: Lenis }] = await Promise.all([
          import('gsap'),
          import('gsap/ScrollTrigger'),
          import('lenis'),
        ]);
        if (!active || !pageRef.current) return;

        gsap.registerPlugin(ScrollTrigger);
        gsapRef = gsap;
        mm = gsap.matchMedia();

        mm.add('(prefers-reduced-motion: no-preference)', () => {
          lenis = new Lenis({ duration: 1.05, smoothWheel: true });
          lenis.on('scroll', ScrollTrigger.update);
          tickerFn = (time) => lenis?.raf(time * 1000);
          gsap.ticker.add(tickerFn);
          gsap.ticker.lagSmoothing(0);

          // Beat 1: Hero poster scrubbed depth parallax (transform only, starts at opacity: 1)
          const heroArt = pageRef.current?.querySelector('[data-cf-hero-art]');
          if (heroArt) {
            gsap.to(heroArt, {
              yPercent: 6,
              scale: 1.04,
              ease: 'none',
              scrollTrigger: {
                trigger: '[data-cf-hero-stage]',
                start: 'top top',
                end: 'bottom top',
                scrub: 0.6,
              },
            });
          }

          // Beat 2: Containment portal subtle scrubbed vertical drift
          const portalImg = pageRef.current?.querySelector('[data-cf-portal-art]');
          if (portalImg) {
            gsap.fromTo(
              portalImg,
              { yPercent: -4, scale: 1.04 },
              {
                yPercent: 4,
                scale: 1.0,
                ease: 'none',
                scrollTrigger: {
                  trigger: '[data-cf-portal-stage]',
                  start: 'top bottom',
                  end: 'bottom top',
                  scrub: 0.7,
                },
              }
            );
          }

          // Beat 3: Monumental footer CYBERFORGE wordmark scrubbed entrance (transform only, opacity stays 1)
          const monumental = pageRef.current?.querySelector('[data-cf-monumental]');
          if (monumental) {
            gsap.fromTo(
              monumental,
              { yPercent: 18 },
              {
                yPercent: 0,
                ease: 'none',
                scrollTrigger: {
                  trigger: 'footer',
                  start: 'top bottom',
                  end: 'top 62%',
                  scrub: 0.6,
                },
              }
            );
          }
        });

        if (typeof ResizeObserver !== 'undefined' && pageRef.current) {
          resizeObserver = new ResizeObserver(() => {
            if (resizeTimer) window.clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(() => {
              if (!active) return;
              lenis?.resize?.();
              ScrollTrigger.refresh();
            }, 120);
          });
          resizeObserver.observe(pageRef.current);
        }
      } catch {
        // Motion is strictly progressive enhancement; static layout already renders at opacity: 1
      }
    };

    initMotion();

    return () => {
      active = false;
      if (resizeTimer) window.clearTimeout(resizeTimer);
      if (resizeObserver) resizeObserver.disconnect();
      if (mm) mm.revert();
      if (gsapRef && tickerFn) gsapRef.ticker.remove(tickerFn);
      if (lenis) lenis.destroy();
    };
  }, []);

  const primaryCtaHref = currentUser ? defaultAuthLanding : '/signup?role=attacker';
  const secondaryCtaHref = currentUser ? '/ranges' : '/signup?role=defender';

  return (
    <PublicSiteLayout
      currentUser={currentUser}
      defaultAuthLanding={defaultAuthLanding}
      onPrefetchApp={onPrefetchApp}
    >
      <div ref={pageRef} className="cf-riso-paper">
        {/* BEAT 1: FULL-WIDTH EDGE-TO-EDGE POSTER HERO (TRUE 12-COL GRID, ZERO TEXT/ART COLLISION) */}
        <section
          data-cf-hero-stage
          aria-labelledby="hero-heading"
          className="relative w-full overflow-hidden bg-[#FFF3E6] border-b-2 border-[#004437]"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch lg:min-h-[calc(100dvh-68px)]">
            <div className="lg:col-span-5 relative z-10 flex flex-col justify-center px-5 sm:px-8 lg:pl-[max(2rem,calc((100vw-1360px)/2+2rem))] lg:pr-8 pt-10 pb-8 lg:py-16 bg-[#FFF3E6]">
              <div className="max-w-[520px] space-y-6">
                <div className="inline-flex flex-wrap items-center gap-4">
                  <span className="cf-stamp-seal cf-mono text-[12px] font-semibold tracking-[0.06em] uppercase">
                    <Lock className="w-3.5 h-3.5 text-[#004437]" weight="bold" />
                    <span>Verified · 0 Egress</span>
                  </span>
                </div>

                <h1
                  id="hero-heading"
                  className="cf-display text-[clamp(34px,3.8vw,62px)] leading-[1.03] text-[#004437] text-balance"
                >
                  AI agents are breaking real web stacks.
                </h1>

                <p className="text-[17px] sm:text-[19px] leading-[1.5] text-[#0B2620] max-w-[38ch] text-pretty">
                  Break live PHP, API, and AI apps from the source. Patch the bug and watch real attacks fail.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-2">
                  <Link
                    to={primaryCtaHref}
                    onMouseEnter={onPrefetchApp}
                    onFocus={onPrefetchApp}
                    className="cf-btn-primary px-5 py-3 text-[15px] font-semibold rounded-sm whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFF3E6]"
                  >
                    <RogueDroneSprite size={20} />
                    <span>{currentUser ? 'Resume Workspace' : 'Start as Attacker'}</span>
                    <ArrowRight className="w-4 h-4" weight="bold" />
                  </Link>

                  <Link
                    to={secondaryCtaHref}
                    onMouseEnter={onPrefetchApp}
                    onFocus={onPrefetchApp}
                    className="cf-btn-secondary px-5 py-3 text-[15px] font-semibold rounded-sm whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#381932] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFF3E6]"
                  >
                    <ShieldWardSprite size={20} />
                    <span>{currentUser ? 'Explore Live Ranges' : 'Start as Defender'}</span>
                  </Link>
                </div>

                <div className="pt-5 border-t border-[#004437]/20 flex flex-wrap items-center gap-x-5 gap-y-2 cf-mono text-[12px] font-semibold text-[#004437]">
                  <span>24 Live Labs</span>
                  <span aria-hidden="true">·</span>
                  <span>96 Code States</span>
                  <span aria-hidden="true">·</span>
                  <span>25 Role Courses</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 relative overflow-hidden bg-[#FFF3E6] min-h-[240px] sm:min-h-[340px] lg:min-h-0">
              <img
                data-cf-hero-art
                src="/assets/art/retro-hero-ai-breach.jpg"
                alt="Retro-futuristic risograph illustration of a rogue AI automaton breaching browser windows, API grids, and firewall panes"
                width="1440"
                height="810"
                decoding="async"
                fetchPriority="high"
                className="w-full h-full object-cover object-right will-change-transform"
              />
              <div
                aria-hidden="true"
                className="hidden lg:block absolute inset-y-0 left-0 w-24 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(90deg, #FFF3E6 0%, rgba(255, 243, 230, 0.55) 45%, rgba(255, 243, 230, 0) 100%)',
                }}
              />
            </div>
          </div>
        </section>

        {/* SECTION 2: LAZY INTERACTIVE 0-360° ORBITAL CURRICULUM COMPASS */}
        <Suspense
          fallback={
            <div className="mx-auto max-w-[1360px] px-5 sm:px-8 py-12 sm:py-16 min-h-[440px]">
              <div className="h-6 w-48 bg-[#004437]/10 mb-3" />
              <div className="h-10 w-80 bg-[#004437]/10 mb-8" />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-5 h-[300px] bg-[#004437]/5 border border-[#004437]/15" />
                <div className="lg:col-span-7 h-[300px] bg-[#004437]/5 border border-[#004437]/15" />
              </div>
            </div>
          }
        >
          <OrbitalCompass currentUser={currentUser} />
        </Suspense>

        {/* SECTION 3: LAZY DEEP PLUM 3-ENGINE WHITE-BOX WORKBENCH */}
        <Suspense
          fallback={
            <div className="cf-plum-blueprint border-y-2 border-[#004437] py-16 sm:py-20 min-h-[560px]">
              <div className="mx-auto max-w-[1360px] px-5 sm:px-8 space-y-6">
                <div className="cf-skeleton-line h-6 w-56" />
                <div className="cf-skeleton-line h-10 w-96 max-w-full" />
                <div className="cf-skeleton-line h-[340px] w-full" />
              </div>
            </div>
          }
        >
          <RetroWorkbench currentUser={currentUser} />
        </Suspense>

        {/* BEAT 2: CONTAINMENT OBSERVATORY & UNIVERSITY COHORT SPLIT */}
        <section
          data-cf-portal-stage
          aria-labelledby="containment-heading"
          className="mx-auto max-w-[1360px] px-5 sm:px-8 py-20 sm:py-24"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-6 relative">
              <div className="cf-poster-frame overflow-hidden bg-[#FFF3E6] relative">
                <span className="cf-reg-tick text-[#004437] absolute top-3 left-3 z-10" aria-hidden="true" />
                <span className="cf-reg-tick text-[#004437] absolute top-3 right-3 z-10" aria-hidden="true" />
                <span className="cf-reg-tick text-[#004437] absolute bottom-3 left-3 z-10" aria-hidden="true" />
                <span className="cf-reg-tick text-[#004437] absolute bottom-3 right-3 z-10" aria-hidden="true" />
                <img
                  data-cf-portal-art
                  src="/assets/art/retro-containment-portal.jpg"
                  alt="Curved retro-futuristic observatory arch framing three isolated server citadels inside mint optical shields deflecting rogue drones"
                  width="1080"
                  height="810"
                  loading="lazy"
                  decoding="async"
                  className="w-full aspect-[4/3] object-cover will-change-transform"
                />
              </div>
              <p className="mt-3 cf-mono text-[12px] text-[#2D5148] tracking-[0.04em]">
                FIG. 02 · THREE ZERO-EGRESS CITADELS (PHP · REST/GRAPHQL · AI/MCP)
              </p>
            </div>

            <div className="lg:col-span-6 space-y-6">
              <p className="cf-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[#381932]">
                Containment &amp; Campus Readiness
              </p>
              <h2
                id="containment-heading"
                className="cf-display text-[36px] sm:text-[44px] leading-[1.08] text-[#004437] text-balance"
              >
                Real targets, sealed completely offline.
              </h2>
              <p className="text-[16px] leading-relaxed text-[#2D5148] text-pretty">
                Every lab runs on its own internal Docker network with zero internet access and zero cloud keys inside the container. Safe for classrooms and solo laptops.
              </p>

              <ul className="space-y-3 pt-1">
                {[
                  'Three isolated networks (:8081 PHP, :8082 API, :8083 AI)',
                  'Deterministic AI replay under 15ms with zero API bills',
                  'Tracks weak fixes and Red-to-Blue progress in Postgres',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-3 text-[15px] text-[#0B2620]">
                    <CheckCircle className="w-5 h-5 text-[#004437] shrink-0 mt-0.5" weight="bold" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2">
                <Link
                  to="/ranges"
                  className="cf-btn-secondary px-5 py-2.5 text-[14px] font-semibold rounded-sm"
                >
                  <span>Inspect isolation &amp; all 3 engines</span>
                  <ArrowRight className="w-4 h-4" weight="bold" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* BEAT 3: GROUNDED AI SOCRATIC TUTOR SHOWCASE */}
        <section
          aria-labelledby="ai-tutor-heading"
          className="mx-auto max-w-[1360px] px-5 sm:px-8 pb-20 sm:pb-24"
        >
          <div className="cf-plum-surface cf-plum-frame relative overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
              <div className="lg:col-span-6 relative">
                <img
                  src="/assets/art/retro-capstone-horizon.jpg"
                  alt="Curved pine-teal cyber planet horizon lit by a mint rim representing grounded AI guidance orbiting live lab code"
                  width="1440"
                  height="810"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full min-h-[260px] object-cover object-left"
                />
              </div>
              <div className="lg:col-span-6 p-8 sm:p-12 lg:p-14 space-y-5 bg-[#381932]">
                <p className="cf-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[#B7F2E0]">
                  Built-In Hybrid RAG · Zero Spoilers
                </p>
                <h2
                  id="ai-tutor-heading"
                  className="cf-display text-[34px] sm:text-[42px] leading-[1.08] text-[#FFF3E6] text-balance"
                >
                  Stuck on a lab? Ask an AI Tutor that reads the exact line.
                </h2>
                <p className="text-[16px] leading-relaxed text-[#FFF3E6]/85">
                  Instead of dumping answers, the Socratic Tutor searches live PHP, API, and AI handler code plus project docs, cites exact line numbers, and guides your next probe.
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <Link
                    to={currentUser ? '/courses/a11_ai_chat_docs' : '/signup?role=attacker'}
                    className="cf-btn-mint px-6 py-3 text-[14px] font-semibold rounded-sm"
                  >
                    <span>Start Attacker Track</span>
                    <ArrowRight className="w-4 h-4" weight="bold" />
                  </Link>
                  <Link
                    to={currentUser ? '/courses/d10_ai_chat_docs' : '/signup?role=defender'}
                    className="px-6 py-3 border-2 border-[#FFF3E6]/50 text-[#FFF3E6] hover:bg-[#FFF3E6] hover:text-[#381932] transition-colors text-[14px] font-semibold rounded-sm inline-flex items-center gap-2"
                  >
                    <span>Start Defender Track</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicSiteLayout>
  );
}
