import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, CheckCircle } from '@phosphor-icons/react';
import PublicSiteLayout from './PublicSiteLayout';
import HeroDuneWordmark from './HeroDuneWordmark';
import SandIntroVeil from './SandIntroVeil';
import { usePageSeo } from './usePageSeo';

const OrbitalCompass = lazy(() => import('./OrbitalCompass'));
const RetroWorkbench = lazy(() => import('./RetroWorkbench'));

const HERO_STANCES = [
  {
    id: 'breach',
    code: '01',
    label: 'Defend Under Fire',
    subheader: 'FORGE YOUR DEFENSE.',
    alt: 'Illustrated desert-citadel defense scene: a young defender projects a cyan hexagonal shield against incoming drone and spider-bot fire below an orbital rift',
    objectClass: 'object-[36%_65%] lg:object-center',
  },
  {
    id: 'sanctuary',
    code: '02',
    label: 'Audit the Source',
    subheader: 'MASTER THE SOURCE.',
    alt: 'Sunlit marble and emerald stained-glass sanctuary overlooking desert dunes and a distant citadel as a learner inspects source code on a holographic console',
    objectClass: 'object-[42%_60%] lg:object-center',
  },
];

export default function PublicHomePage({
  currentUser = null,
  defaultAuthLanding = '/dashboard',
  onPrefetchApp,
}) {
  const pageRef = useRef(null);
  const tabRefs = useRef([]);
  const [heroReady, setHeroReady] = useState(false);
  const [stance, setStance] = useState('breach');
  const [sanctuaryRequested, setSanctuaryRequested] = useState(false);
  const [sanctuaryLoaded, setSanctuaryLoaded] = useState(false);

  usePageSeo({
    title: 'CyberForge — Interactive Red & Blue Team Cybersecurity Labs',
    description:
      'Break live PHP, REST/GraphQL API, and AI apps from the source. Patch the bug and verify real attacks fail inside isolated offline sandboxes.',
    path: '/',
  });

  const activeStance = HERO_STANCES.find((item) => item.id === stance) || HERO_STANCES[0];

  const activateStance = (id) => {
    if (id === 'sanctuary') setSanctuaryRequested(true);
    setStance(id);
  };

  const handleStanceKeyDown = (event, idx) => {
    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % HERO_STANCES.length;
    else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + HERO_STANCES.length) % HERO_STANCES.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = HERO_STANCES.length - 1;
    if (nextIdx < 0) return;
    event.preventDefault();
    const nextStance = HERO_STANCES[nextIdx];
    activateStance(nextStance.id);
    tabRefs.current[nextIdx]?.focus();
  };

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

          // Beat 1: Gentle zoomed-out parallax (scale 1.035 keeps 100% panoramic frame while sealing +/-1.5% drift)
          const heroArt = pageRef.current?.querySelector('[data-cf-hero-art]');
          if (heroArt) {
            gsap.fromTo(
              heroArt,
              { yPercent: -1.5, scale: 1.035 },
              {
                yPercent: 1.5,
                scale: 1.035,
                ease: 'none',
                scrollTrigger: {
                  trigger: '[data-cf-hero-stage]',
                  start: 'top top',
                  end: 'bottom top',
                  scrub: 0.6,
                },
              }
            );
          }

          // Beat 2: Containment portal subtle scrubbed vertical drift (scale 1.10 keeps edges sealed)
          const portalImg = pageRef.current?.querySelector('[data-cf-portal-art]');
          if (portalImg) {
            gsap.fromTo(
              portalImg,
              { yPercent: -4, scale: 1.1 },
              {
                yPercent: 4,
                scale: 1.1,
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

          return () => {
            if (tickerFn) gsap.ticker.remove(tickerFn);
            if (lenis) lenis.destroy();
            tickerFn = null;
            lenis = null;
          };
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

  const primaryCtaHref = currentUser ? defaultAuthLanding : '/signup';
  const primaryCtaLabel = currentUser ? 'Resume Workspace' : 'Start Training Free';
  const showSanctuary = stance === 'sanctuary' && sanctuaryLoaded;

  return (
    <PublicSiteLayout
      transparentHeader
      currentUser={currentUser}
      defaultAuthLanding={defaultAuthLanding}
      onPrefetchApp={onPrefetchApp}
    >
      <SandIntroVeil ready={heroReady} />

      <div ref={pageRef} className="cf-riso-paper">
        {/* BEAT 1: FULL-BLEED ZOOMED-OUT DUAL-STANCE HERO (SEAMLESS TRANSITION INTO COMPASS) */}
        <section
          data-cf-hero-stage
          aria-labelledby="hero-heading"
          className="relative w-full min-h-[100dvh] overflow-hidden bg-[#FFF3E6] flex flex-col justify-between"
        >
          {/* Full-bleed dual-slot artwork stage (hero-1 eager LCP, hero-2 lazy-mounted on demand) */}
          <div data-cf-hero-art className="absolute inset-0 will-change-transform">
            <picture
              aria-hidden={showSanctuary}
              className={[
                'block w-full h-full transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
                showSanctuary ? 'opacity-0' : 'opacity-100',
              ].join(' ')}
            >
              <source
                type="image/webp"
                srcSet="/assets/art/hero-1-mobile.webp 960w, /assets/art/hero-1-desktop.webp 1920w"
                sizes="100vw"
              />
              <img
                src="/assets/art/hero-1-desktop.jpg"
                alt={HERO_STANCES[0].alt}
                width="1920"
                height="1080"
                decoding="async"
                fetchPriority="high"
                onLoad={() => setHeroReady(true)}
                onError={() => setHeroReady(true)}
                className={`w-full h-full object-cover ${HERO_STANCES[0].objectClass}`}
              />
            </picture>

            {sanctuaryRequested && (
              <picture
                aria-hidden={!showSanctuary}
                className={[
                  'block w-full h-full absolute inset-0 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
                  showSanctuary ? 'opacity-100' : 'opacity-0',
                ].join(' ')}
              >
                <source
                  type="image/webp"
                  srcSet="/assets/art/hero-2-mobile.webp 960w, /assets/art/hero-2-desktop.webp 1920w"
                  sizes="100vw"
                />
                <img
                  src="/assets/art/hero-2-desktop.jpg"
                  alt={HERO_STANCES[1].alt}
                  width="1920"
                  height="1080"
                  decoding="async"
                  onLoad={() => setSanctuaryLoaded(true)}
                  className={`w-full h-full object-cover ${HERO_STANCES[1].objectClass}`}
                />
              </picture>
            )}
          </div>

          {/* Soft sunlit sky mist scrims for >= 7:1 ink legibility (incl. top-edge header veil) */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse 68% 48% at 50% 24%, rgba(253, 247, 236, 0.88) 0%, rgba(253, 247, 236, 0.5) 56%, rgba(253, 247, 236, 0) 86%)',
            }}
          />
          <div
            aria-hidden="true"
            className="hidden md:block absolute inset-x-0 top-0 h-28 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(253, 247, 236, 0.82) 0%, rgba(253, 247, 236, 0.36) 55%, rgba(253, 247, 236, 0) 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="lg:hidden absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(250, 243, 230, 0.94) 0%, rgba(250, 243, 230, 0.58) 42%, rgba(250, 243, 230, 0) 74%)',
            }}
          />

          {/* Seamless multi-stop mist bridge leveraging built-in bottom cream fade of hero artwork */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-40 sm:h-52 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(255, 243, 230, 0) 0%, rgba(255, 246, 236, 0.42) 38%, rgba(255, 243, 230, 0.88) 76%, #FFF3E6 100%)',
            }}
          />

          {/* Upper-center sunlit sky typography & Liquid Glass primary action */}
          <div className="relative z-10 w-full max-w-[760px] mx-auto px-5 sm:px-8 pt-24 sm:pt-28 lg:pt-28 text-center">
            <HeroDuneWordmark />

            <p
              aria-live="polite"
              className="cf-imperial mt-4 sm:mt-5 text-[14px] sm:text-[18px] lg:text-[20px] text-[#14202C] transition-opacity duration-300"
            >
              {activeStance.subheader}
            </p>

            <p className="mt-3 mx-auto max-w-[44ch] text-[14px] sm:text-[15px] leading-[1.55] text-[#1E2E3A] font-medium">
              Hands-on Red &amp; Blue Team security labs. Exploit live targets, inspect real source code, and verify your fix.
            </p>

            <div className="mt-6 sm:mt-7 flex flex-col items-center gap-3.5">
              <Link
                to={primaryCtaHref}
                onMouseEnter={onPrefetchApp}
                onFocus={onPrefetchApp}
                className="cf-liquid-glass-btn whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E1726] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF3E6]"
              >
                <span>{primaryCtaLabel}</span>
                <ArrowRight className="w-4 h-4" weight="bold" />
              </Link>

              <Link
                to="/curriculum"
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold tracking-[0.14em] uppercase text-[#14202C]/90 hover:text-[#004437] transition-colors rounded-sm px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E1726]"
              >
                <span>Explore 28 Courses &amp; 24 Live Labs</span>
                <ArrowRight className="w-3.5 h-3.5" weight="bold" />
              </Link>
            </div>
          </div>

          {/* Whisper-quiet bottom Liquid Obsidian stance switcher */}
          <div className="relative z-20 flex justify-center px-4 pb-8 sm:pb-10 pt-16 sm:pt-20">
            <div
              role="tablist"
              aria-label="Hero scene stance"
              className="cf-stance-glass inline-flex items-center p-1 rounded-full"
            >
              {HERO_STANCES.map((item, idx) => {
                const isSelected = stance === item.id;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      tabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    onMouseEnter={item.id === 'sanctuary' ? () => setSanctuaryRequested(true) : undefined}
                    onFocus={item.id === 'sanctuary' ? () => setSanctuaryRequested(true) : undefined}
                    onClick={() => activateStance(item.id)}
                    onKeyDown={(event) => handleStanceKeyDown(event, idx)}
                    className={[
                      'px-3.5 sm:px-4 py-1.5 rounded-full text-[12px] font-medium tracking-[0.06em] whitespace-nowrap transition-[transform,color,background-color] duration-150 active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E7CFA8]',
                      isSelected
                        ? 'bg-[#FFFBF4] text-[#0E1726]'
                        : 'text-[#FFF8EC]/90 hover:text-[#FFFFFF]',
                    ].join(' ')}
                  >
                    <span className="cf-mono mr-1.5 opacity-75">{item.code}</span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 2: LAZY INTERACTIVE 0-360° ORBITAL CURRICULUM COMPASS */}
        <Suspense
          fallback={
            <div className="bg-gradient-to-b from-[#FFF3E6] via-[#FFF3E6]/75 to-transparent">
              <div className="mx-auto max-w-[1360px] px-5 sm:px-8 pt-10 pb-14 sm:pt-14 sm:pb-20 min-h-[440px]">
                <div className="h-6 w-48 bg-[#004437]/10 mb-3" />
                <div className="h-10 w-80 bg-[#004437]/10 mb-8" />
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  <div className="lg:col-span-5 h-[300px] bg-[#004437]/5 border border-[#004437]/15" />
                  <div className="lg:col-span-7 h-[300px] bg-[#004437]/5 border border-[#004437]/15" />
                </div>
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
                FIG. 02 · THREE ISOLATED LAB SUITES (WEB · API · AI)
              </p>
            </div>

            <div className="lg:col-span-6 space-y-6">
              <p className="cf-imperial text-[12px] text-[#381932]">
                Containment &amp; Campus Readiness
              </p>
              <h2
                id="containment-heading"
                className="cf-display text-[36px] sm:text-[44px] leading-[1.08] text-[#004437] text-balance"
              >
                Real targets, sealed completely offline.
              </h2>
              <p className="text-[16px] leading-relaxed text-[#2D5148] text-pretty">
                Every lab runs inside an isolated practice environment with no external internet access and no real user data. Safe for classrooms and solo laptops.
              </p>

              <ul className="space-y-3 pt-1">
                {[
                  'Three isolated practice areas (Web, API, and AI)',
                  'Deterministic AI replay under 15ms with zero API bills',
                  'Tracks weak fixes and Red-to-Blue progress per learner',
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
                <p className="cf-imperial text-[12px] text-[#B7F2E0]">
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
