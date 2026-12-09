import { matchPath } from 'react-router';

function normalizePath(pathname) {
  const clean = String(pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '');
  return clean || '/';
}

const PUBLIC_ROLE_MANIFEST = {
  attacker: {
    homePath: '/home',
    consolePath: '/tracks',
    tabs: {
      paths: '/tracks',
      labs: '/studio',
      attempts: '/attempts',
      profile: '/profile',
      settings: '/settings',
    },
  },
  defender: {
    homePath: '/home',
    consolePath: '/tracks',
    tabs: {
      paths: '/tracks',
      remediate: '/remediate',
      defenses: '/defenses',
      alerts: '/alerts',
      profile: '/profile',
      settings: '/settings',
    },
  },
};

export function defaultRouteForPublicRole(role) {
  return PUBLIC_ROLE_MANIFEST[role]?.homePath || '/home';
}

function attackerTabFromPath(pathname) {
  const path = normalizePath(pathname);
  if (path === '/tracks') return { tab: 'paths', challengeId: null, valid: true };
  if (path === '/studio') return { tab: 'labs', challengeId: null, valid: true };
  const studioMatch = matchPath('/studio/:challengeId', path);
  if (studioMatch?.params?.challengeId) {
    return { tab: 'labs', challengeId: studioMatch.params.challengeId, valid: true };
  }
  if (path === '/attempts') return { tab: 'attempts', challengeId: null, valid: true };
  if (path === '/profile') return { tab: 'profile', challengeId: null, valid: true };
  if (path === '/settings') return { tab: 'settings', challengeId: null, valid: true };
  return { tab: 'paths', challengeId: null, valid: false };
}

export function attackerPathForTab(tab, challengeId = null) {
  switch (tab) {
    case 'labs':
      return challengeId !== null && challengeId !== undefined ? `/studio/${challengeId}` : '/studio';
    case 'attempts':
      return '/attempts';
    case 'profile':
      return '/profile';
    case 'settings':
      return '/settings';
    case 'paths':
    default:
      return '/tracks';
  }
}

function defenderTabFromPath(pathname) {
  const path = normalizePath(pathname);
  if (path === '/tracks') return { tab: 'paths', challengeId: null, valid: true };
  if (path === '/remediate') return { tab: 'remediate', challengeId: null, valid: true };
  const remediateMatch = matchPath('/remediate/:challengeId', path);
  if (remediateMatch?.params?.challengeId) {
    return { tab: 'remediate', challengeId: remediateMatch.params.challengeId, valid: true };
  }
  if (path === '/defenses') return { tab: 'defenses', challengeId: null, valid: true };
  if (path === '/alerts') return { tab: 'alerts', challengeId: null, valid: true };
  if (path === '/profile') return { tab: 'profile', challengeId: null, valid: true };
  if (path === '/settings') return { tab: 'settings', challengeId: null, valid: true };
  return { tab: 'paths', challengeId: null, valid: false };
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
    case 'paths':
    default:
      return '/tracks';
  }
}

export function classifyPublicPath(pathname, role) {
  const path = normalizePath(pathname);
  if (path === '/home') {
    return { status: 'ok', tab: 'home', challengeId: null };
  }

  if (role === 'attacker') {
    const res = attackerTabFromPath(path);
    if (res.valid) {
      return { status: 'ok', tab: res.tab, challengeId: res.challengeId };
    }
    const defenderCheck = defenderTabFromPath(path);
    if (defenderCheck.valid) {
      return { status: 'forbidden', tab: 'paths', challengeId: null };
    }
    return { status: 'not_found', tab: 'paths', challengeId: null };
  }

  if (role === 'defender') {
    const res = defenderTabFromPath(path);
    if (res.valid) {
      return { status: 'ok', tab: res.tab, challengeId: res.challengeId };
    }
    const attackerCheck = attackerTabFromPath(path);
    if (attackerCheck.valid) {
      return { status: 'forbidden', tab: 'paths', challengeId: null };
    }
    return { status: 'not_found', tab: 'paths', challengeId: null };
  }

  return { status: 'forbidden', tab: 'paths', challengeId: null };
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
  if (cleanPath === '/' || cleanPath === '/login' || cleanPath === '/signup') return null;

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

export function getPublicDocumentTitle(pathname, role, challengeTitle = '') {
  const path = normalizePath(pathname);
  if (path === '/login') return 'Sign In — CyberForge';
  if (path === '/signup') return 'Create Account — CyberForge';
  if (path === '/home') return 'Mission Hub — CyberForge';

  const info = classifyPublicPath(path, role);
  if (info.status === 'forbidden') return 'Clearance Required — CyberForge';
  if (info.status === 'not_found') return 'Route Not Found — CyberForge';

  switch (info.tab) {
    case 'paths':
      return 'Track Atlas — CyberForge';
    case 'labs':
      return challengeTitle ? `${challengeTitle} · Studio — CyberForge` : 'Lab Studio — CyberForge';
    case 'remediate':
      return challengeTitle
        ? `${challengeTitle} · Remediate — CyberForge`
        : 'Defense Studio — CyberForge';
    case 'attempts':
      return 'Attempt History — CyberForge';
    case 'defenses':
      return 'Defense Ledger — CyberForge';
    case 'alerts':
      return 'Security Alerts — CyberForge';
    case 'profile':
      return 'Operator Profile — CyberForge';
    case 'settings':
      return 'Console Settings — CyberForge';
    default:
      return 'CyberForge // Security Console';
  }
}
