import { matchPath } from 'react-router';

function normalizePath(pathname) {
  const clean = String(pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '');
  return clean || '/';
}

const PUBLIC_MARKETING_ROUTE_SET = new Set([
  '/',
  '/ranges',
  '/curriculum',
  '/terms',
  '/privacy',
  '/acceptable-use',
]);

export function isPublicMarketingPath(pathname) {
  return PUBLIC_MARKETING_ROUTE_SET.has(normalizePath(pathname));
}

const COURSE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const ATTACKER_COURSE_RE = /^a\d+/i;
const DEFENDER_COURSE_RE = /^d\d+/i;

const SHARED_PUBLIC_TABS = {
  learn: '/dashboard',
  courses: '/courses',
  profile: '/profile',
  settings: '/settings',
};

const PUBLIC_ROLE_MANIFEST = {
  attacker: {
    homePath: '/home',
    defaultPath: '/dashboard',
    consolePath: '/courses',
    tabs: {
      ...SHARED_PUBLIC_TABS,
      studio: '/studio',
      attempts: '/attempts',
    },
  },
  defender: {
    homePath: '/home',
    defaultPath: '/dashboard',
    consolePath: '/courses',
    tabs: {
      ...SHARED_PUBLIC_TABS,
      remediate: '/remediate',
      defenses: '/defenses',
      alerts: '/alerts',
    },
  },
};

export function defaultRouteForPublicRole(role) {
  return PUBLIC_ROLE_MANIFEST[role]?.defaultPath || '/dashboard';
}

function isValidCourseId(courseId) {
  return typeof courseId === 'string' && COURSE_ID_RE.test(courseId);
}

function getCourseIdFromPath(pathname) {
  const match = matchPath('/courses/:courseId', normalizePath(pathname));
  const courseId = match?.params?.courseId;
  return isValidCourseId(courseId) ? courseId : null;
}

/** Validated `?course=<id>` carried from a Course Room into `/studio/:id` or `/remediate/:id`. */
export function getLabCourseQuery(search) {
  const raw = new URLSearchParams(search || '').get('course');
  return isValidCourseId(raw) ? raw : null;
}

export function buildLabSearch({ tier = null, courseId = null, tiers = null } = {}) {
  const params = new URLSearchParams();
  if (tier && (!tiers || tiers.has(tier))) params.set('tier', tier);
  if (isValidCourseId(courseId)) params.set('course', courseId);
  const str = params.toString();
  return str ? `?${str}` : '';
}

export function coursePath(courseId, unitId = null) {
  if (!isValidCourseId(courseId)) return '/courses';
  const base = `/courses/${courseId}`;
  return unitId ? `${base}?unit=${encodeURIComponent(unitId)}` : base;
}

function sharedTabFromPath(path) {
  if (path === '/dashboard') return { tab: 'learn', challengeId: null, courseId: null, valid: true };
  if (path === '/courses' || path === '/tracks') {
    return { tab: 'courses', challengeId: null, courseId: null, valid: true };
  }
  const courseId = getCourseIdFromPath(path);
  if (courseId) return { tab: 'course_room', challengeId: null, courseId, valid: true };
  if (path === '/profile') return { tab: 'profile', challengeId: null, courseId: null, valid: true };
  if (path === '/settings') return { tab: 'settings', challengeId: null, courseId: null, valid: true };
  return null;
}

function attackerTabFromPath(pathname) {
  const path = normalizePath(pathname);
  const shared = sharedTabFromPath(path);
  if (shared) return shared;
  if (path === '/studio') return { tab: 'studio', challengeId: null, courseId: null, valid: true };
  const studioMatch = matchPath('/studio/:challengeId', path);
  if (studioMatch?.params?.challengeId) {
    return { tab: 'studio', challengeId: studioMatch.params.challengeId, courseId: null, valid: true };
  }
  if (path === '/attempts') return { tab: 'attempts', challengeId: null, courseId: null, valid: true };
  return { tab: 'courses', challengeId: null, courseId: null, valid: false };
}

export function attackerPathForTab(tab, challengeId = null) {
  switch (tab) {
    case 'studio':
    case 'labs':
      return challengeId !== null && challengeId !== undefined ? `/studio/${challengeId}` : '/studio';
    case 'attempts':
      return '/attempts';
    case 'profile':
      return '/profile';
    case 'settings':
      return '/settings';
    case 'learn':
      return '/dashboard';
    case 'courses':
    case 'paths':
    default:
      return '/courses';
  }
}

function defenderTabFromPath(pathname) {
  const path = normalizePath(pathname);
  const shared = sharedTabFromPath(path);
  if (shared) return shared;
  if (path === '/remediate') return { tab: 'remediate', challengeId: null, courseId: null, valid: true };
  const remediateMatch = matchPath('/remediate/:challengeId', path);
  if (remediateMatch?.params?.challengeId) {
    return {
      tab: 'remediate',
      challengeId: remediateMatch.params.challengeId,
      courseId: null,
      valid: true,
    };
  }
  if (path === '/defenses') return { tab: 'defenses', challengeId: null, courseId: null, valid: true };
  if (path === '/alerts') return { tab: 'alerts', challengeId: null, courseId: null, valid: true };
  return { tab: 'courses', challengeId: null, courseId: null, valid: false };
}

export function defenderPathForTab(tab, challengeId = null) {
  switch (tab) {
    case 'remediate':
      return challengeId !== null && challengeId !== undefined
        ? `/remediate/${challengeId}`
        : '/remediate';
    case 'defenses':
      return '/defenses';
    case 'alerts':
      return '/alerts';
    case 'profile':
      return '/profile';
    case 'settings':
      return '/settings';
    case 'learn':
      return '/dashboard';
    case 'courses':
    case 'paths':
    default:
      return '/courses';
  }
}

export function classifyPublicPath(pathname, role) {
  const path = normalizePath(pathname);
  if (path === '/home') {
    return { status: 'ok', tab: 'home', challengeId: null, courseId: null };
  }

  if (role === 'attacker') {
    const res = attackerTabFromPath(path);
    if (res.valid) {
      if (res.tab === 'course_room' && res.courseId && DEFENDER_COURSE_RE.test(res.courseId)) {
        return { status: 'forbidden', tab: 'courses', challengeId: null, courseId: res.courseId };
      }
      return { status: 'ok', tab: res.tab, challengeId: res.challengeId, courseId: res.courseId };
    }
    const defenderCheck = defenderTabFromPath(path);
    if (defenderCheck.valid) {
      return { status: 'forbidden', tab: 'courses', challengeId: null, courseId: null };
    }
    return { status: 'not_found', tab: 'courses', challengeId: null, courseId: null };
  }

  if (role === 'defender') {
    const res = defenderTabFromPath(path);
    if (res.valid) {
      if (res.tab === 'course_room' && res.courseId && ATTACKER_COURSE_RE.test(res.courseId)) {
        return { status: 'forbidden', tab: 'courses', challengeId: null, courseId: res.courseId };
      }
      return { status: 'ok', tab: res.tab, challengeId: res.challengeId, courseId: res.courseId };
    }
    const attackerCheck = attackerTabFromPath(path);
    if (attackerCheck.valid) {
      return { status: 'forbidden', tab: 'courses', challengeId: null, courseId: null };
    }
    return { status: 'not_found', tab: 'courses', challengeId: null, courseId: null };
  }

  return { status: 'forbidden', tab: 'courses', challengeId: null, courseId: null };
}

const SAFE_RELATIVE_PATH_RE = /^\/[a-z0-9/_-]+$/i;

export function sanitizePublicNextPath(next, role) {
  if (typeof next !== 'string') return null;
  const trimmed = next.trim();
  if (!trimmed || trimmed.length > 256 || !trimmed.startsWith('/')) return null;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;
  if (/[\r\n\0\\]/.test(trimmed) || trimmed.includes('://')) return null;

  let parsed;
  try {
    parsed = new URL(trimmed, 'https://cyberforge.local');
  } catch {
    return null;
  }
  if (parsed.origin !== 'https://cyberforge.local') return null;

  const cleanPath = normalizePath(parsed.pathname);
  if (!SAFE_RELATIVE_PATH_RE.test(cleanPath)) return null;
  if (isPublicMarketingPath(cleanPath) || cleanPath === '/login' || cleanPath === '/signup') {
    return null;
  }

  if (role && classifyPublicPath(cleanPath, role).status !== 'ok') {
    return null;
  }
  if (!role && cleanPath !== '/home') {
    const attackerOk = attackerTabFromPath(cleanPath).valid;
    const defenderOk = defenderTabFromPath(cleanPath).valid;
    if (!attackerOk && !defenderOk) return null;
  }

  parsed.searchParams.delete('next');
  const cleanSearch = parsed.searchParams.toString();
  return cleanSearch ? `${cleanPath}?${cleanSearch}` : cleanPath;
}

export function resolvePostAuthPublicNext(next, role) {
  const direct = sanitizePublicNextPath(next, role);
  if (direct) return { path: direct, bridged: false };

  const anyValid = sanitizePublicNextPath(next);
  if (!anyValid || !role) return { path: null, bridged: false };

  const parsed = new URL(anyValid, 'https://cyberforge.local');
  const bridge = resolveCrossRoleBridgePath(parsed.pathname, role);
  if (bridge?.path) {
    parsed.searchParams.delete('next');
    const qs = parsed.searchParams.toString();
    return { path: qs ? `${bridge.path}?${qs}` : bridge.path, bridged: true };
  }

  const courseId = getCourseIdFromPath(parsed.pathname);
  if (courseId) {
    return { path: '/courses', bridged: false };
  }

  return { path: null, bridged: false };
}

export function resolveCrossRoleBridgePath(pathname, role) {
  const path = normalizePath(pathname);
  if (role === 'defender') {
    const studioMatch = matchPath('/studio/:challengeId', path);
    if (studioMatch?.params?.challengeId) {
      const { challengeId } = studioMatch.params;
      return {
        path: `/remediate/${challengeId}`,
        label: `Open Challenge #${challengeId} in Defense Studio`,
        challengeId,
      };
    }
    if (path === '/studio') {
      return {
        path: '/remediate',
        label: 'Open Defense Studio',
        challengeId: null,
      };
    }
  }

  if (role === 'attacker') {
    const remediateMatch = matchPath('/remediate/:challengeId', path);
    if (remediateMatch?.params?.challengeId) {
      const { challengeId } = remediateMatch.params;
      return {
        path: `/studio/${challengeId}`,
        label: `Open Challenge #${challengeId} in Lab Studio`,
        challengeId,
      };
    }
    if (path === '/remediate') {
      return {
        path: '/studio',
        label: 'Open Lab Studio',
        challengeId: null,
      };
    }
  }

  return null;
}

const DESTINATION_LABELS = {
  '/dashboard': 'Learning Dashboard',
  '/courses': 'Course Catalog',
  '/home': '3D Range Map',
  '/courses/a00_foundations': 'Course A00 · Cybersecurity 101: How Websites Work & How Attackers Think',
  '/courses/a01_sqli': 'Course A01 · SQL Injection: Tricking a Database With Unchecked Input',
  '/courses/a02_exec': 'Course A02 · Command Injection: Sneaking Extra Commands Into a Server',
  '/courses/a03_auth_tokens': 'Course A03 · Weak Logins & Predictable Session Cookies',
  '/courses/a04_xss': 'Course A04 · Cross-Site Scripting (XSS): Running Sneaky Code in a Browser',
  '/courses/a05_csp_js': 'Course A05 · Bypassing Content Security Policy & Client-Side Checks',
  '/courses/a06_csrf_captcha': 'Course A06 · Tricking Logged-In Users (CSRF) & Skipping Multi-Step Checks',
  '/courses/a07_files_upload': 'Course A07 · File Inclusion & Unsafe File Uploads',
  '/courses/a08_rest_bola_mass': 'Course A08 · Broken API Permissions & Sneaky Extra Fields',
  '/courses/a09_jwt_auth': 'Course A09 · JWT Token Traps: Fake Badges & Algorithm Tricks',
  '/courses/a10_graphql': 'Course A10 · GraphQL API Flaws: Hidden Schemas & Batching Tricks',
  '/courses/a11_ai_chat_docs': 'Course A11 · Breaking AI Chatbots & Document Search (Prompt Injection & RAG)',
  '/courses/a12_ai_agents_plugins': 'Course A12 · Exploiting AI Agents, Plugins & Security Bots',
  '/courses/d00_threat_triage': 'Course D00 · Academy 1: Web Trust Boundaries & Defense-in-Depth',
  '/courses/d00b_soc_triage': 'Course D00B · Academy 2: SOC Alert Triage & Reading Attack Evidence',
  '/courses/d00c_validation_guards': 'Course D00C · Academy 3: Input Validation, Blocklist Traps & Allowlists',
  '/courses/d00d_patch_craft': 'Course D00D · Academy 4: Secure Code Reading & Patch-Slot Construction',
  '/courses/d01_soc_injection': 'Course D01 · Stopping SQL & Command Injection at the Root',
  '/courses/d02_session_entropy': 'Course D02 · Hardening Logins & Generating Unpredictable Sessions',
  '/courses/d03_xss_encoding': 'Course D03 · Blocking XSS With Smart Output Encoding',
  '/courses/d04_csp_integrity': 'Course D04 · Locking Down Script Policies (CSP) & Server-Side Trust',
  '/courses/d05_csrf_workflow': 'Course D05 · Defending Forms (CSRF) & Multi-Step Server Flows',
  '/courses/d06_upload_paths': 'Course D06 · Safe File Serving & Locked-Down Uploads',
  '/courses/d07_api_rebac_dto': 'Course D07 · API Defense: Ownership Checks & Strict Input Schemas',
  '/courses/d08_jwt_pinning': 'Course D08 · Securing JWT Badges: Algorithm Pinning & Key Safety',
  '/courses/d09_graphql_ast': 'Course D09 · Hardening GraphQL: Depth Caps, Alias Limits & Auth',
  '/courses/d10_ai_chat_docs': 'Course D10 · Locking Down AI Chatbots & Document Search',
  '/courses/d11_ai_agents_plugins': 'Course D11 · Securing AI Plugins, Tool Limits & Security Bots',
};

export function describePublicNextPath(nextPath) {
  const safe = sanitizePublicNextPath(nextPath);
  if (!safe) return null;
  const cleanPath = normalizePath(safe);
  if (DESTINATION_LABELS[cleanPath]) return DESTINATION_LABELS[cleanPath];
  const courseId = getCourseIdFromPath(cleanPath);
  if (courseId) return `Course ${courseId.toUpperCase()}`;
  return cleanPath;
}

export function getPublicDocumentTitle(pathname, role, challengeTitle = '') {
  const path = normalizePath(pathname);
  if (path === '/') return 'CyberForge | White-Box Cybersecurity Range';
  if (path === '/ranges') return 'Live Ranges | CyberForge';
  if (path === '/curriculum') return 'Curriculum (28 Courses) | CyberForge';
  if (path === '/terms') return 'Terms of Service | CyberForge';
  if (path === '/privacy') return 'Privacy Policy | CyberForge';
  if (path === '/acceptable-use') return 'Acceptable Use Policy | CyberForge';
  if (path === '/login') return 'Sign In | CyberForge';
  if (path === '/signup') return 'Create Account | CyberForge';
  if (path === '/home') return 'Mission Hub | CyberForge';

  const info = classifyPublicPath(path, role);
  if (info.status === 'forbidden') return 'Clearance Required | CyberForge';
  if (info.status === 'not_found') return 'Route Not Found | CyberForge';

  switch (info.tab) {
    case 'learn':
      return 'Learning Dashboard | CyberForge';
    case 'courses':
      return 'Course Catalog | CyberForge';
    case 'course_room':
      return 'Course Room | CyberForge';
    case 'studio':
      return challengeTitle ? `${challengeTitle} · Studio | CyberForge` : 'Lab Studio | CyberForge';
    case 'remediate':
      return challengeTitle
        ? `${challengeTitle} · Remediate | CyberForge`
        : 'Defense Studio | CyberForge';
    case 'attempts':
      return 'Attempt History | CyberForge';
    case 'defenses':
      return 'Defense Ledger | CyberForge';
    case 'alerts':
      return 'Security Alerts | CyberForge';
    case 'profile':
      return 'Operator Profile | CyberForge';
    case 'settings':
      return 'Console Settings | CyberForge';
    default:
      return 'CyberForge // Security Console';
  }
}
