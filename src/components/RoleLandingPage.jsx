import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import RolePosterBackdrop from './RolePosterBackdrop';

const AttackerParticles = lazy(() => import('./AttackerParticles'));
const DefenderParticles = lazy(() => import('./DefenderParticles'));
import {
  ArrowRight,
  CaretDown,
  CheckCircle,
  SignOut,
} from '@phosphor-icons/react';
import { apiFetch } from '../shared/api/client';
import { getLastLab } from '../shared/api/sessionSync';
import { formatLabRoute } from '../public/learning/learningUtils';
import './StickyGridScroll.css';

gsap.registerPlugin(ScrollTrigger);

const ROMAN_TRACKS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

// Minimal fallback metadata used only when /api/curriculum/roadmap is unavailable.
const FALLBACK_MODULE_META = {
  sqli: { trackOrder: 1, engine: 'dvwa', summary: 'Break out of unsanitized SQL string concatenation or bind PDO parameters.' },
  sqli_blind: { trackOrder: 1, engine: 'dvwa', summary: 'Infer hidden rows via boolean/time probes or enforce parameterized queries.' },
  exec: { trackOrder: 1, engine: 'dvwa', summary: 'Chain shell metacharacters or enforce strict IP allowlists without shell calls.' },
  xss_r: { trackOrder: 2, engine: 'dvwa', summary: 'Reflect script payloads or apply context-aware HTML output encoding.' },
  xss_s: { trackOrder: 2, engine: 'dvwa', summary: 'Persist stored scripts in guestbooks or sanitize and enforce strict CSP.' },
  xss_d: { trackOrder: 2, engine: 'dvwa', summary: 'Exploit unsafe DOM sinks or replace them with textContent allowlists.' },
  csp: { trackOrder: 2, engine: 'dvwa', summary: 'Bypass permissive script allowlists or lock down nonces without unsafe-inline.' },
  javascript: { trackOrder: 2, engine: 'dvwa', summary: 'Reverse weak client-side token signing or move verification server-side.' },
  brute: { trackOrder: 3, engine: 'dvwa', summary: 'Automate credential guesses or enforce lockout, anti-CSRF, and backoff.' },
  weak_id: { trackOrder: 3, engine: 'dvwa', summary: 'Predict weak session IDs or issue CSPRNG HttpOnly SameSite session tokens.' },
  csrf: { trackOrder: 3, engine: 'dvwa', summary: 'Forge cross-origin password updates or require anti-CSRF synchronizer tokens.' },
  captcha: { trackOrder: 3, engine: 'dvwa', summary: 'Skip verification steps or bind verification state to server sessions.' },
  fi: { trackOrder: 4, engine: 'dvwa', summary: 'Traverse local file paths or map page keys to an explicit allowlist.' },
  upload: { trackOrder: 4, engine: 'dvwa', summary: 'Bypass upload MIME checks or validate magic bytes and store off-root.' },
  idor_bola: { trackOrder: 5, engine: 'modern', summary: 'Access cross-tenant invoices or enforce object-level ownership checks.' },
  jwt_auth: { trackOrder: 5, engine: 'modern', summary: 'Exploit alg:none / weak kid claims or pin asymmetric JWT verification.' },
  mass_assign: { trackOrder: 5, engine: 'modern', summary: 'Bind privileged role fields via JSON or enforce strict field allowlists.' },
  gql_introspect_idor: { trackOrder: 6, engine: 'modern', summary: 'Enumerate hidden GraphQL resolvers or gate schema introspection & auth.' },
  gql_batch_auth: { trackOrder: 6, engine: 'modern', summary: 'Amplify OTP checks via GraphQL aliases or enforce query cost & rate limits.' },
  prompt_inject: { trackOrder: 7, engine: 'ai', summary: 'Separate customer chat and ticket notes from company instructions.' },
  rag_poison: { trackOrder: 7, engine: 'ai', summary: 'Isolate tenant knowledge bases and quarantine uploaded search notes.' },
  mcp_tool_poison: { trackOrder: 8, engine: 'ai', summary: 'Pin third-party plugin manifests with SHA-256 lockfiles on every call.' },
  agent_excessive_agency: { trackOrder: 8, engine: 'ai', summary: 'Enforce role permissions and refund limits on every chained AI step.' },
  ai_triage_evasion: { trackOrder: 8, engine: 'ai', summary: 'Prevent log notes from downgrading security bot severity findings.' },
};

const FALLBACK_KEYS_SORTED = Object.keys(FALLBACK_MODULE_META).sort((a, b) => b.length - a.length);

function resolveModuleKey(pageRef, sortedKnownKeys) {
  const segments = String(pageRef || '')
    .toLowerCase()
    .split(/[/?]+/)
    .filter(Boolean);
  for (const key of sortedKnownKeys) {
    if (segments.includes(key)) {
      return key;
    }
  }
  return 'custom';
}

function renderModuleSvg(moduleKey, isAttacker) {
  const strokeClass = isAttacker ? 'w-5 h-5 text-red-400' : 'w-5 h-5 text-[#38bdf8]';
  switch (moduleKey) {
    case 'sqli':
    case 'sqli_blind':
    case 'gql_introspect_idor':
      return (
        <svg className={strokeClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <ellipse cx="12" cy="5" rx="9" ry="3" />
          <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
          <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
        </svg>
      );
    case 'xss_r':
    case 'xss_s':
    case 'xss_d':
    case 'javascript':
    case 'mass_assign':
    case 'gql_batch_auth':
      return (
        <svg className={strokeClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
          <line x1="14" y1="4" x2="10" y2="20" />
        </svg>
      );
    case 'exec':
      return (
        <svg className={strokeClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="4 17 10 11 4 5" />
          <line x1="12" y1="19" x2="20" y2="19" />
        </svg>
      );
    case 'fi':
    case 'upload':
      return (
        <svg className={strokeClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
        </svg>
      );
    case 'csrf':
    case 'weak_id':
    case 'brute':
    case 'captcha':
    case 'idor_bola':
    case 'jwt_auth':
      return (
        <svg className={strokeClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      );
    default:
      return (
        <svg className={strokeClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
        </svg>
      );
  }
}

function CyberForgeHubMark({ isAttacker }) {
  const accent = isAttacker ? '#EF4444' : '#38BDF8';
  return (
    <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true" className="shrink-0">
      <polygon
        points="14,2 25,8.25 25,19.75 14,26 3,19.75 3,8.25"
        stroke="rgba(255,255,255,0.2)"
        strokeWidth="1.5"
        fill="#0A0B0F"
      />
      <polygon
        points="14,6 21,10 21,18 14,22 7,18 7,10"
        stroke={accent}
        strokeWidth="1.5"
        fill="none"
      />
      <path d="M14 10L17.5 12V16L14 18L10.5 16V12L14 10Z" fill={accent} />
    </svg>
  );
}

function shortTrackTag(track, fallbackOrder = 0) {
  if (!track && !fallbackOrder) return 'Custom';
  const match = String(track?.title || '').match(/Track\s+[IVX]+/i);
  if (match) return match[0];
  const order = Number(track?.track_order || fallbackOrder || 0);
  const roman = ROMAN_TRACKS[order] || (order ? String(order) : '');
  return roman ? `Track ${roman}` : 'Track';
}

export default function RoleLandingPage({
  user,
  role = 'attacker',
  email = '',
  onSignOut,
  onNavigateToTasks,
  onSelectChallenge,
}) {
  const navigate = useNavigate();
  const effectiveRole = (user?.role || role || 'attacker').toLowerCase();
  const isAttacker = effectiveRole === 'attacker';
  const operatorId = user?.id;

  const [challenges, setChallenges] = useState([]);
  const [tracks, setTracks] = useState([]);
  const [roadmap, setRoadmap] = useState(null);
  const [progressRows, setProgressRows] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState('');
  const [engineFilter, setEngineFilter] = useState('all'); // 'all' | 'dvwa' | 'modern'
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const signOutTimerRef = useRef(null);
  const blockRef = useRef(null);
  const titleRef = useRef(null);
  const descRef = useRef(null);
  const buttonRef = useRef(null);
  const gridRef = useRef(null);

  const lastLab = useMemo(() => getLastLab(user), [user]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!confirmSignOut) return undefined;
    function handleKey(event) {
      if (event.key === 'Escape') {
        window.clearTimeout(signOutTimerRef.current);
        setConfirmSignOut(false);
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [confirmSignOut]);

  useEffect(
    () => () => {
      window.clearTimeout(signOutTimerRef.current);
    },
    []
  );

  function handleSignOutClick() {
    if (!confirmSignOut) {
      setConfirmSignOut(true);
      window.clearTimeout(signOutTimerRef.current);
      signOutTimerRef.current = window.setTimeout(() => {
        setConfirmSignOut(false);
      }, 4000);
      return;
    }
    window.clearTimeout(signOutTimerRef.current);
    setConfirmSignOut(false);
    onSignOut?.();
  }

  useEffect(() => {
    let cancelled = false;

    async function loadHubData() {
      setLoadingData(true);
      setDataError('');
      try {
        const progressEndpoint = isAttacker
          ? operatorId
            ? `/api/attempts?attacker_id=${encodeURIComponent(operatorId)}`
            : '/api/attempts'
          : operatorId
            ? `/api/defenses?defender_id=${encodeURIComponent(operatorId)}`
            : '/api/defenses';

        const [challengeList, trackList, roadmapData, roleLogs] = await Promise.all([
          apiFetch('/api/challenges'),
          apiFetch('/api/tracks').catch(() => []),
          apiFetch('/api/curriculum/roadmap').catch(() => null),
          apiFetch(progressEndpoint).catch(() => []),
        ]);

        if (!cancelled) {
          setChallenges(Array.isArray(challengeList) ? challengeList : []);
          setTracks(Array.isArray(trackList) ? trackList : []);
          setRoadmap(roadmapData);
          setProgressRows(Array.isArray(roleLogs) ? roleLogs : []);
        }
      } catch (err) {
        if (!cancelled) {
          setDataError(err?.message || 'Unable to sync live curriculum targets.');
        }
      } finally {
        if (!cancelled) {
          setLoadingData(false);
        }
      }
    }

    loadHubData();
    return () => {
      cancelled = true;
    };
  }, [isAttacker, operatorId]);

  const progressMap = useMemo(() => {
    const map = new Map();
    if (isAttacker) {
      for (const item of progressRows) {
        const prev = map.get(item.challenge_id) || {
          count: 0,
          solved: false,
          solvedTiers: new Set(),
        };
        const isSuccess = item.status === 'success';
        const nextTiers = new Set(prev.solvedTiers);
        if (isSuccess) {
          nextTiers.add(
            String(item.target_security_level || item.dvwa_security_level || 'low').toLowerCase()
          );
        }
        map.set(item.challenge_id, {
          count: prev.count + 1,
          solved: prev.solved || isSuccess,
          solvedTiers: nextTiers,
        });
      }
    } else {
      for (const item of progressRows) {
        const prev = map.get(item.challenge_id);
        if (!prev) {
          map.set(item.challenge_id, {
            count: 1,
            verified: Boolean(item.verified),
            latestLevel: item.security_level_applied || null,
          });
        } else {
          map.set(item.challenge_id, {
            count: prev.count + 1,
            verified: prev.verified || Boolean(item.verified),
            latestLevel: prev.latestLevel || item.security_level_applied || null,
          });
        }
      }
    }
    return map;
  }, [isAttacker, progressRows]);

  const moduleCards = useMemo(() => {
    const merged = { ...(roadmap?.module_cards || {}) };
    for (const tr of tracks || []) {
      if (tr?.module_meta) {
        for (const [k, v] of Object.entries(tr.module_meta)) {
          merged[k] = { ...(merged[k] || {}), ...v, module_key: k };
        }
      }
    }
    return merged;
  }, [roadmap, tracks]);

  const sortedKnownKeys = useMemo(() => {
    const keys = new Set([...FALLBACK_KEYS_SORTED, ...Object.keys(moduleCards)]);
    return Array.from(keys).sort((a, b) => b.length - a.length);
  }, [moduleCards]);

  const trackByModule = useMemo(() => {
    const map = new Map();
    const apiCourses = Array.isArray(roadmap?.courses) ? roadmap.courses : [];
    const sourceTracks = [
      ...apiCourses.filter(
        (c) =>
          c.status === 'live' &&
          c.target_engine !== 'client'
      ),
      ...(tracks || []),
    ];
    for (const tr of sourceTracks) {
      for (const mod of tr.modules || []) {
        const key = String(mod).toLowerCase();
        if (!map.has(key)) {
          map.set(key, tr);
        }
      }
      for (const ch of tr.challenges || []) {
        const mod = resolveModuleKey(ch.dvwa_page_ref, sortedKnownKeys);
        if (mod !== 'custom' && !map.has(mod)) {
          map.set(mod, tr);
        }
      }
    }
    return map;
  }, [roadmap, tracks, sortedKnownKeys]);

  const enrichedChallenges = useMemo(() => {
    return challenges.map((ch) => {
      const moduleKey = resolveModuleKey(ch.dvwa_page_ref, sortedKnownKeys);
      const track = trackByModule.get(moduleKey);
      const cardMeta = moduleCards[moduleKey] || track?.module_meta?.[moduleKey] || null;
      const fallbackMeta = FALLBACK_MODULE_META[moduleKey] || null;
      const isAi =
        cardMeta?.target_engine === 'ai' ||
        fallbackMeta?.engine === 'ai' ||
        String(ch.dvwa_page_ref || '').toLowerCase().startsWith('ai/');
      const isModern =
        !isAi &&
        (cardMeta?.target_engine === 'modern' ||
          fallbackMeta?.engine === 'modern' ||
          String(ch.dvwa_page_ref || '').toLowerCase().startsWith('modern/'));
      const summary = progressMap.get(ch.challenge_id);
      const cleared = isAttacker ? Boolean(summary?.solved) : Boolean(summary?.verified);

      return {
        ...ch,
        moduleKey,
        isAi,
        isModern,
        engineLabel: isAi ? 'AI & Agent Lab' : isModern ? 'API Security Lab' : 'Web Security Lab',
        trackTag: shortTrackTag(track, fallbackMeta?.trackOrder),
        summary,
        cleared,
        description:
          cardMeta?.summary ||
          fallbackMeta?.summary ||
          (isAttacker
            ? `Exploit ${ch.vulnerability_type} at ${formatLabRoute(ch.dvwa_page_ref)}.`
            : `Audit and remediate ${ch.vulnerability_type} at ${formatLabRoute(ch.dvwa_page_ref)}.`),
      };
    });
  }, [challenges, sortedKnownKeys, trackByModule, moduleCards, progressMap, isAttacker]);

  const dvwaCount = useMemo(
    () => enrichedChallenges.filter((ch) => !ch.isModern && !ch.isAi).length,
    [enrichedChallenges]
  );
  const modernCount = useMemo(
    () => enrichedChallenges.filter((ch) => ch.isModern).length,
    [enrichedChallenges]
  );
  const aiCount = useMemo(
    () => enrichedChallenges.filter((ch) => ch.isAi).length,
    [enrichedChallenges]
  );

  const visibleChallenges = useMemo(() => {
    if (engineFilter === 'dvwa') return enrichedChallenges.filter((ch) => !ch.isModern && !ch.isAi);
    if (engineFilter === 'modern') return enrichedChallenges.filter((ch) => ch.isModern);
    if (engineFilter === 'ai') return enrichedChallenges.filter((ch) => ch.isAi);
    return enrichedChallenges;
  }, [enrichedChallenges, engineFilter]);

  const clearedCount = useMemo(
    () => enrichedChallenges.filter((ch) => ch.cleared).length,
    [enrichedChallenges]
  );

  const nextMissionChallenge = useMemo(() => {
    if (enrichedChallenges.length === 0) return null;
    return enrichedChallenges.find((ch) => !ch.cleared) || enrichedChallenges[0];
  }, [enrichedChallenges]);

  const handleCardLaunch = useCallback(
    (challenge) => {
      if (typeof onSelectChallenge === 'function') {
        onSelectChallenge(challenge);
      } else if (challenge?.challenge_id) {
        navigate(isAttacker ? `/studio/${challenge.challenge_id}` : `/remediate/${challenge.challenge_id}`);
      } else if (typeof onNavigateToTasks === 'function') {
        onNavigateToTasks();
      } else {
        navigate('/courses');
      }
    },
    [onSelectChallenge, onNavigateToTasks, navigate, isAttacker]
  );

  const handleContinueMission = useCallback(() => {
    if (typeof onNavigateToTasks === 'function') {
      onNavigateToTasks();
    } else if (nextMissionChallenge && typeof onSelectChallenge === 'function') {
      onSelectChallenge(nextMissionChallenge);
    } else {
      navigate('/courses');
    }
  }, [nextMissionChallenge, onSelectChallenge, onNavigateToTasks, navigate]);

  const handleResumeLastLab = useCallback(() => {
    if (lastLab?.path) {
      navigate(lastLab.path);
      return;
    }
    handleContinueMission();
  }, [lastLab, navigate, handleContinueMission]);

  const challengesSignature = useMemo(
    () => visibleChallenges.map((ch) => ch.challenge_id).join(','),
    [visibleChallenges]
  );

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const block = blockRef.current;
    const title = titleRef.current;
    const description = descRef.current;
    const button = buttonRef.current;
    const grid = gridRef.current;

    if (reducedMotion) {
      const items = grid ? Array.from(grid.querySelectorAll('.gallery__item')) : [];
      const cardButtons = grid ? Array.from(grid.querySelectorAll('.gallery__item button')) : [];
      gsap.set([title, description, button, ...items, ...cardButtons].filter(Boolean), {
        clearProps: 'all',
        opacity: 1,
        pointerEvents: 'auto',
      });
      if (grid) {
        gsap.set(grid, { clearProps: 'all', opacity: 1 });
      }
      return undefined;
    }

    const lenis = new Lenis({
      lerp: 0.08,
      wheelMultiplier: 1.4,
    });

    lenis.on('scroll', ScrollTrigger.update);

    const tickerCb = (time) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tickerCb);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      let items = [];
      let cardButtons = [];
      if (grid) {
        items = Array.from(grid.querySelectorAll('.gallery__item'));
        cardButtons = Array.from(grid.querySelectorAll('.gallery__item button'));
      }

      if (!block || items.length === 0) return;

      const isMobileGrid = window.innerWidth < 640;
      const numColumns = isMobileGrid ? 2 : 3;
      const columns = Array.from({ length: numColumns }, () => []);
      items.forEach((item, index) => {
        columns[index % numColumns].push(item);
      });

      const textTargets = [title, description].filter(Boolean);
      const allContentTargets = [title, description, button].filter(Boolean);
      if (allContentTargets.length) {
        gsap.set(allContentTargets, { opacity: 0, yPercent: 18, pointerEvents: 'none' });
      }

      const wh = window.innerHeight || 900;
      const enterOffset = Math.round(wh * 0.42);

      const masterTimeline = gsap.timeline({
        scrollTrigger: {
          trigger: block,
          start: 'top 55%',
          end: 'bottom bottom',
          scrub: true,
        },
      });

      // Phase 1 (0.85): bring all columns into centered view
      columns.forEach((column, colIndex) => {
        if (!column.length) return;
        const fromTop = colIndex % 2 === 0;
        masterTimeline.fromTo(
          column,
          { y: fromTop ? -enterOffset : enterOffset, opacity: 0.25 },
          {
            y: 0,
            opacity: 1,
            duration: 0.85,
            stagger: {
              each: 0.04,
              from: fromTop ? 'end' : 'start',
            },
            ease: 'power1.out',
          },
          0
        );
      });

      // Phase 2: Interactive Hold Plateau (cards stay stationary & clickable mid-scroll)
      masterTimeline.to({}, { duration: 1.5 });

      // Phase 3 (1.0): Scale & part grid, fade cards, reveal title/description/CTA
      const phase3Start = masterTimeline.duration();
      if (grid) {
        masterTimeline.fromTo(
          grid,
          { scale: 1, opacity: 1 },
          {
            scale: isMobileGrid ? 1.5 : 1.9,
            opacity: 0.08,
            duration: 1.0,
            ease: 'power2.inOut',
          },
          phase3Start
        );
      }

      if (numColumns === 2) {
        if (columns[0]?.length) {
          masterTimeline.fromTo(
            columns[0],
            { xPercent: 0 },
            { xPercent: -70, duration: 1.0, ease: 'power2.inOut' },
            phase3Start
          );
        }
        if (columns[1]?.length) {
          masterTimeline.fromTo(
            columns[1],
            { xPercent: 0 },
            { xPercent: 70, duration: 1.0, ease: 'power2.inOut' },
            phase3Start
          );
        }
      } else {
        if (columns[0]?.length) {
          masterTimeline.fromTo(
            columns[0],
            { xPercent: 0 },
            { xPercent: -70, duration: 1.0, ease: 'power2.inOut' },
            phase3Start
          );
        }
        if (columns[2]?.length) {
          masterTimeline.fromTo(
            columns[2],
            { xPercent: 0 },
            { xPercent: 70, duration: 1.0, ease: 'power2.inOut' },
            phase3Start
          );
        }
        if (columns[1]?.length) {
          const splitIdx = Math.ceil(columns[1].length / 2);
          masterTimeline.fromTo(
            columns[1],
            { yPercent: 0, opacity: 1 },
            {
              yPercent: (index) => (index < splitIdx ? -120 : 120),
              opacity: 0,
              duration: 0.85,
              ease: 'power2.inOut',
            },
            phase3Start + 0.1
          );
        }
      }

      if (cardButtons.length) {
        masterTimeline.fromTo(
          cardButtons,
          { pointerEvents: 'auto' },
          { pointerEvents: 'none', duration: 0.01 },
          phase3Start + 0.35
        );
      }

      if (textTargets.length) {
        masterTimeline.fromTo(
          textTargets,
          { opacity: 0, yPercent: 18 },
          { opacity: 1, yPercent: 0, duration: 0.55, ease: 'power2.out' },
          phase3Start + 0.35
        );
      }

      if (button) {
        masterTimeline.fromTo(
          button,
          { opacity: 0, yPercent: 18, pointerEvents: 'none' },
          { opacity: 1, yPercent: 0, pointerEvents: 'auto', duration: 0.55, ease: 'power2.out' },
          phase3Start + 0.35
        );
      }

      // Brief trailing hold so bottom scroll keeps CTA crisp and clickable
      masterTimeline.to({}, { duration: 0.25 });
    }, blockRef);

    ScrollTrigger.refresh();
    const rafId = requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
    const timer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 220);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
      lenis.destroy();
      gsap.ticker.remove(tickerCb);
      ctx.revert();
    };
  }, [effectiveRole, challengesSignature]);

  const operatorHandle = user?.username || email || (isAttacker ? 'attacker' : 'defender');

  return (
    <div className="scroll-page overflow-x-clip selection:bg-white/20">
      {/* Persistent Top Command HUD Bar */}
      <header className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between gap-2 sm:gap-4 px-4 sm:px-6 py-3 bg-black/75 backdrop-blur-md border-b border-white/15 pointer-events-auto">
        <div className="flex items-center gap-2.5 min-w-0">
          <CyberForgeHubMark isAttacker={isAttacker} />
          <div className="min-w-0">
            <span className="text-sm font-bold tracking-[0.12em] text-white uppercase block leading-tight">
              CyberForge
            </span>
            <span
              className={`text-xs font-mono tracking-wider uppercase block leading-tight ${
                isAttacker ? 'text-red-300' : 'text-sky-300'
              }`}
            >
              {isAttacker ? 'Attacker Protocol' : 'Defender Shield'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#121417] border border-white/15 text-xs font-mono text-zinc-200">
            <span
              className={`w-2 h-2 rounded-full ${
                isAttacker ? 'bg-red-500' : 'bg-[#38BDF8]'
              }`}
            />
            <span className="truncate max-w-[160px]">{operatorHandle}</span>
          </div>

          <div className="px-3 py-1.5 rounded-md bg-[#121417] border border-white/15 text-xs font-mono font-semibold tabular-nums text-zinc-100">
            {loadingData
              ? 'Syncing...'
              : `${clearedCount} / ${enrichedChallenges.length} Cleared`}
          </div>

          {lastLab ? (
            <>
              <button
                type="button"
                onClick={handleResumeLastLab}
                title={`Resume ${lastLab.title}`}
                className={`min-h-[38px] px-3.5 sm:px-4 rounded-md text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-w-[240px] ${
                  isAttacker
                    ? 'bg-[#D92D20] hover:bg-[#B42318]'
                    : 'bg-[#1E40AF] hover:bg-[#1E3A8A]'
                }`}
              >
                <span className="truncate">Resume: {lastLab.title}</span>
                <ArrowRight className="w-4 h-4 shrink-0" weight="bold" />
              </button>
              <button
                type="button"
                onClick={handleContinueMission}
                className="hidden sm:inline-flex min-h-[38px] px-3 rounded-md bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs sm:text-sm font-medium text-zinc-100 items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>Curriculum Atlas</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleContinueMission}
              className={`min-h-[38px] px-3.5 sm:px-4 rounded-md text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                isAttacker
                  ? 'bg-[#D92D20] hover:bg-[#B42318]'
                  : 'bg-[#1E40AF] hover:bg-[#1E3A8A]'
              }`}
            >
              <span>Continue Mission</span>
              <ArrowRight className="w-4 h-4" weight="bold" />
            </button>
          )}

          <button
            type="button"
            onClick={handleSignOutClick}
            aria-label={confirmSignOut ? 'Confirm sign out' : 'Sign out'}
            className={`min-h-[38px] px-2.5 sm:px-3 rounded-md border text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              confirmSignOut
                ? 'bg-[#D92D20] hover:bg-[#B42318] border-red-400 text-white font-semibold'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-zinc-200 hover:text-white'
            }`}
          >
            <SignOut className="w-4 h-4" />
            <span className={confirmSignOut ? 'inline' : 'hidden sm:inline'}>
              {confirmSignOut ? 'Confirm Sign Out?' : 'Sign Out'}
            </span>
          </button>
        </div>
      </header>

      {/* BLOCK INTRO: 3D Particle Simulation & Editorial Poster Backdrop */}
      <section className="block block--intro">
        <RolePosterBackdrop role={effectiveRole} />
        <Suspense fallback={null}>
          {isAttacker ? <AttackerParticles /> : <DefenderParticles />}
        </Suspense>

        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 pointer-events-none">
          <span
            className={`text-xs font-mono tracking-widest uppercase ${
              isAttacker ? 'text-red-200' : 'text-sky-200'
            }`}
          >
            Scroll to Explode & Launch Any Lab
          </span>
          <CaretDown
            className={`w-4 h-4 ${
              isAttacker ? 'text-red-400' : 'text-[#38bdf8]'
            }`}
            weight="bold"
          />
        </div>
      </section>

      {/* BLOCK MAIN: 425vh Sticky Parallax & Interactive 3-Column DVWA Matrix */}
      <section className="block block--main motion-reduce:min-h-0 motion-reduce:py-12" ref={blockRef}>
        <div className="block__wrapper motion-reduce:!relative motion-reduce:!h-auto motion-reduce:!overflow-visible">
          <div className="content motion-reduce:!relative motion-reduce:!transform-none motion-reduce:!left-auto motion-reduce:!top-auto motion-reduce:mb-8">
            <h2
              className="content__title text-[#FAF8F3]"
              ref={titleRef}
            >
              {isAttacker ? 'Offensive Exploitation Suite' : 'Perimeter Defense Architecture'}
            </h2>

            <p className="content__description !text-[15px] !text-zinc-200 !normal-case !tracking-normal" ref={descRef}>
              {isAttacker
                ? `${enrichedChallenges.length || 24} live labs across Web, API, and AI/MCP tracks. Inspect real PHP & Python handlers and escalate through Low, Medium, and High filter tiers.`
                : `${enrichedChallenges.length || 24} live labs across Web, API, and AI/MCP tracks. Inspect real PHP & Python handlers, select the root-cause fix, and block live exploit replays.`}
            </p>

            <div className="pointer-events-auto flex items-center justify-center gap-3 flex-wrap">
              <button
                type="button"
                ref={buttonRef}
                onClick={lastLab ? handleResumeLastLab : handleContinueMission}
                className={`content__button ${
                  isAttacker ? 'text-red-300 hover:text-red-200' : 'text-sky-300 hover:text-sky-200'
                }`}
              >
                <span>{lastLab ? `Resume: ${lastLab.title}` : 'Continue Mission'}</span>
                <ArrowRight className="w-4 h-4" weight="bold" />
              </button>
              {lastLab && (
                <button
                  type="button"
                  onClick={handleContinueMission}
                  className="text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border border-white/25 text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
                >
                  Curriculum Atlas
                </button>
              )}
            </div>
          </div>

          <div className="gallery !w-[min(960px,94vw)] space-y-2">
            {enrichedChallenges.length > 0 && (
              <div
                role="tablist"
                aria-label="Filter labs by target engine"
                className="pointer-events-auto flex items-center justify-center gap-1.5 flex-wrap"
              >
                {[
                  { id: 'all', label: `All (${enrichedChallenges.length})` },
                  { id: 'dvwa', label: `Web Security (${dvwaCount})` },
                  { id: 'modern', label: `API Security (${modernCount})` },
                  { id: 'ai', label: `AI & Agents (${aiCount})` },
                ].map((opt) => {
                  const active = engineFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setEngineFilter(opt.id)}
                      className={[
                        'px-3 py-1 rounded-md border text-xs font-mono font-semibold transition-colors',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white',
                        active
                          ? isAttacker
                            ? 'bg-[#D92D20] border-[#D92D20] text-white'
                            : 'bg-[#1E40AF] border-[#38BDF8] text-white'
                          : 'bg-[#0E1014]/85 border-white/15 text-zinc-300 hover:text-white hover:border-white/35',
                      ].join(' ')}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
            {dataError && enrichedChallenges.length === 0 ? (
              <div className="pointer-events-auto max-w-md mx-auto p-6 rounded-xl bg-[#0E1014]/95 border border-red-500/40 text-center space-y-3">
                <p className="text-sm text-red-200 font-medium">{dataError}</p>
                <button
                  type="button"
                  onClick={handleContinueMission}
                  className="px-4 py-2 rounded-md bg-[#D92D20] hover:bg-[#B42318] text-white text-sm font-semibold transition-colors"
                >
                  Open Studio Console
                </button>
              </div>
            ) : (
              <ul className="gallery__grid !grid-cols-2 sm:!grid-cols-3 !gap-2 sm:!gap-x-3.5 sm:!gap-y-2" ref={gridRef}>
                {visibleChallenges.map((ch) => {
                  const isAttempted = !ch.cleared && (ch.summary?.count || 0) > 0;
                  const solvedTiers = ch.summary?.solvedTiers || new Set();
                  const latestLevel = ch.summary?.latestLevel;

                  const statusLabel = isAttacker
                    ? ch.cleared
                      ? 'SOLVED'
                      : isAttempted
                        ? 'ATTEMPTED'
                        : 'READY'
                    : ch.cleared
                      ? 'BLOCKED'
                      : isAttempted
                        ? 'EXPOSED'
                        : 'PENDING';

                  const statusClass = ch.cleared
                    ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/45'
                    : isAttempted
                      ? 'bg-amber-950/80 text-amber-300 border-amber-500/45'
                      : isAttacker
                        ? 'bg-red-950/70 text-red-200 border-red-500/35'
                        : 'bg-sky-950/70 text-sky-200 border-sky-400/35';

                  return (
                    <li
                      key={ch.challenge_id}
                      className="gallery__item !aspect-auto !min-h-0 h-[96px] sm:h-[106px]"
                    >
                      <button
                        type="button"
                        onClick={() => handleCardLaunch(ch)}
                        aria-label={`Launch ${ch.title} lab`}
                        className={`pointer-events-auto cursor-pointer text-left w-full h-full !p-2 !rounded-xl gallery__task-box ${
                          isAttacker ? 'gallery__task-box--attacker' : 'gallery__task-box--defender'
                        } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white`}
                      >
                        {/* Top Row: Icon (sm+) + Track Tag + Engine Pill + Live Status */}
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div
                              className={`hidden sm:flex p-1 rounded-md shrink-0 ${
                                isAttacker
                                  ? 'bg-red-950/60 border border-red-500/35'
                                  : 'bg-sky-950/60 border border-[#38bdf8]/35'
                              }`}
                            >
                              {renderModuleSvg(ch.moduleKey, isAttacker)}
                            </div>
                            <span className="text-xs font-mono text-zinc-300 truncate">
                              {ch.trackTag}
                            </span>
                            <span
                              className={`hidden md:inline-flex text-xs font-mono px-1.5 py-0.5 rounded border shrink-0 leading-none ${
                                ch.isAi
                                  ? 'bg-emerald-950/80 text-emerald-200 border-emerald-400/40'
                                  : ch.isModern
                                    ? 'bg-indigo-950/80 text-indigo-200 border-indigo-400/40'
                                    : 'bg-white/[0.05] text-zinc-300 border-white/15'
                              }`}
                            >
                              {ch.engineLabel}
                            </span>
                          </div>

                          <span
                            className={`text-xs font-mono font-semibold px-1.5 py-0.5 rounded border shrink-0 inline-flex items-center gap-1 ${statusClass}`}
                          >
                            {ch.cleared && <CheckCircle className="w-3.5 h-3.5" weight="bold" />}
                            {statusLabel}
                          </span>
                        </div>

                        {/* Middle: Title & Real Description */}
                        <div className="my-auto">
                          <h3 className="text-sm sm:text-[15px] font-bold text-white leading-snug line-clamp-1">
                            {ch.title}
                          </h3>
                          <p className="hidden sm:line-clamp-1 text-sm text-zinc-300 leading-snug">
                            {ch.description}
                          </p>
                        </div>

                        {/* Bottom Row: Difficulty + Tier Badges */}
                        <div className="flex items-center justify-between gap-1.5 sm:gap-2 pt-1 border-t border-white/10">
                          <div className="flex items-center gap-1.5 text-xs font-mono text-zinc-300 truncate">
                            <span
                              className={
                                ch.difficulty === 'Hard'
                                  ? 'text-red-300 font-semibold'
                                  : ch.difficulty === 'Medium'
                                    ? 'text-amber-300 font-semibold'
                                    : 'text-emerald-300 font-semibold'
                              }
                            >
                              {ch.difficulty}
                            </span>
                            <span className="hidden sm:inline" aria-hidden="true">·</span>
                            <span className="hidden sm:inline truncate">{ch.vulnerability_type}</span>
                          </div>

                          {isAttacker ? (
                            <div className="flex items-center gap-1 font-mono text-xs shrink-0">
                              {['low', 'medium', 'high'].map((tier) => {
                                const clearedTier =
                                  solvedTiers.has(tier) || (tier === 'low' && ch.cleared);
                                return (
                                  <span
                                    key={tier}
                                    className={`px-1 sm:px-1.5 py-0.5 rounded border uppercase ${
                                      clearedTier
                                        ? 'bg-emerald-950/90 border-emerald-400/60 text-emerald-300'
                                        : 'bg-white/[0.04] border-white/15 text-zinc-300'
                                    }`}
                                  >
                                    {tier[0]}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-xs font-mono uppercase px-1.5 sm:px-2 py-0.5 rounded border border-white/15 bg-white/[0.04] text-zinc-200 shrink-0">
                              {latestLevel || 'low'}
                            </span>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
