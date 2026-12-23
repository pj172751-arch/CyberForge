import { matchPath } from 'react-router';

function normalizePath(pathname) {
  const clean = String(pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '');
  return clean || '/';
}

const MODERATOR_TABS = new Set([
  'overview',
  'readiness',
  'challenges',
  'attackers',
  'defenders',
  'activity',
  'profile',
  'settings',
]);

const ADMIN_TABS = new Set([
  'overview',
  'moderators',
  'audit',
  'infrastructure',
  'profile',
  'settings',
]);

const OPS_ROLE_MANIFEST = {
  moderator: {
    defaultPath: '/moderator/overview',
    tabs: Array.from(MODERATOR_TABS),
  },
  admin: {
    defaultPath: '/admin/overview',
    tabs: Array.from(ADMIN_TABS),
  },
};

export function defaultRouteForOpsRole(role) {
  return OPS_ROLE_MANIFEST[role]?.defaultPath || '/moderator/overview';
}

function moderatorTabFromPath(pathname) {
  const path = normalizePath(pathname);
  if (path === '/moderator') return { tab: 'overview', valid: true };
  const tabMatch = matchPath('/moderator/:tab', path);
  const tab = tabMatch?.params?.tab;
  if (tab && MODERATOR_TABS.has(tab)) {
    return { tab, valid: true };
  }
  return { tab: 'overview', valid: false };
}

export function moderatorPathForTab(tab) {
  return MODERATOR_TABS.has(tab) ? `/moderator/${tab}` : '/moderator/overview';
}

function adminTabFromPath(pathname) {
  const path = normalizePath(pathname);
  if (path === '/admin') return { tab: 'overview', valid: true };
  const tabMatch = matchPath('/admin/:tab', path);
  const tab = tabMatch?.params?.tab;
  if (tab && ADMIN_TABS.has(tab)) {
    return { tab, valid: true };
  }
  return { tab: 'overview', valid: false };
}

export function adminPathForTab(tab) {
  return ADMIN_TABS.has(tab) ? `/admin/${tab}` : '/admin/overview';
}

export function classifyOpsPath(pathname, role) {
  const path = normalizePath(pathname);

  if (role === 'moderator') {
    const res = moderatorTabFromPath(path);
    if (res.valid) {
      return { status: 'ok', tab: res.tab };
    }
    if (path === '/admin' || path.startsWith('/admin/')) {
      return { status: 'forbidden', tab: 'overview' };
    }
    return { status: 'not_found', tab: 'overview' };
  }

  if (role === 'admin') {
    const res = adminTabFromPath(path);
    if (res.valid) {
      return { status: 'ok', tab: res.tab };
    }
    if (path === '/moderator' || path.startsWith('/moderator/')) {
      return { status: 'forbidden', tab: 'overview' };
    }
    return { status: 'not_found', tab: 'overview' };
  }

  return { status: 'forbidden', tab: 'overview' };
}

const SAFE_RELATIVE_PATH_RE = /^\/[a-z0-9/_-]+$/i;

export function sanitizeOpsNextPath(next, role) {
  if (typeof next !== 'string') return null;
  const trimmed = next.trim();
  if (!trimmed || trimmed.length > 256 || !trimmed.startsWith('/')) return null;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;
  if (/[\r\n\0\\]/.test(trimmed) || trimmed.includes('://')) return null;

  let parsed;
  try {
    parsed = new URL(trimmed, 'https://ops.cyberforge.local');
  } catch {
    return null;
  }
  if (parsed.origin !== 'https://ops.cyberforge.local') return null;

  const cleanPath = normalizePath(parsed.pathname);
  if (!SAFE_RELATIVE_PATH_RE.test(cleanPath)) return null;
  if (cleanPath === '/' || cleanPath === '/login' || cleanPath === '/signup') return null;

  if (role && classifyOpsPath(cleanPath, role).status !== 'ok') {
    return null;
  }
  if (!role) {
    const modOk = moderatorTabFromPath(cleanPath).valid;
    const adminOk = adminTabFromPath(cleanPath).valid;
    if (!modOk && !adminOk) return null;
  }

  parsed.searchParams.delete('next');
  const cleanSearch = parsed.searchParams.toString();
  return cleanSearch ? `${cleanPath}?${cleanSearch}` : cleanPath;
}

export function getOpsDocumentTitle(pathname, role) {
  const path = normalizePath(pathname);
  if (path === '/login' || path === '/') {
    return 'Governance Sign In — CyberForge Ops';
  }

  const info = classifyOpsPath(path, role);
  if (info.status === 'forbidden') return 'Clearance Required — CyberForge Ops';
  if (info.status === 'not_found') return 'Route Not Found — CyberForge Ops';

  const prefix = role === 'admin' ? 'Admin' : 'Moderator';
  switch (info.tab) {
    case 'overview':
      return `${prefix} Overview — CyberForge Ops`;
    case 'readiness':
      return 'Skill Gaps & Readiness — CyberForge Ops';
    case 'challenges':
      return 'Lab Studio — CyberForge Ops';
    case 'attackers':
      return 'Red Team Roster — CyberForge Ops';
    case 'defenders':
      return 'Blue Team Roster — CyberForge Ops';
    case 'activity':
      return 'Live Feed & Reports — CyberForge Ops';
    case 'moderators':
      return 'Staff & Instructors — CyberForge Ops';
    case 'audit':
      return 'Security Audit Log — CyberForge Ops';
    case 'infrastructure':
      return 'Servers & Data Health — CyberForge Ops';
    case 'profile':
      return 'Operator Profile — CyberForge Ops';
    case 'settings':
      return 'Console Settings — CyberForge Ops';
    default:
      return 'CyberForge // Internal Governance';
  }
}
