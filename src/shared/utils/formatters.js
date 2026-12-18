const DIFFICULTY_VARIANT = {
  easy: 'green',
  medium: 'amber',
  hard: 'red',
};

export function utf8ByteLength(str) {
  return new TextEncoder().encode(str || '').length;
}

export function formatUtcTimestamp(value, fallback = '—') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function formatShortDate(value, fallback = '—') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().slice(0, 10);
}

export function formatUtcTimeShort(value, fallback = '—') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().slice(11, 19) + ' UTC';
}

export function getInitials(input, fallback = 'CF') {
  const raw =
    input && typeof input === 'object'
      ? input.username || input.email || ''
      : input || '';
  const source = String(raw || fallback).trim() || fallback;
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function formatDvwaUrl(pageRef) {
  const cleanRef = String(pageRef || '').replace(/^\/+/, '');
  return `http://localhost:8081/${cleanRef}`;
}

export function formatTargetMeta(challenge, source = null, mysteryMode = false) {
  const pageRef = String(challenge?.dvwa_page_ref || '');
  const isAi =
    source?.target_engine === 'ai' || pageRef.startsWith('ai/');
  const isModern =
    !isAi && (source?.target_engine === 'modern' || pageRef.startsWith('modern/'));

  if (mysteryMode) {
    return {
      languageLabel: 'Handler',
      tabLabel: 'Handler Source',
      tierFilename: (tier) => `${tier} handler`,
      copyLabel: 'Copy Source',
      rangeBadge: 'Target Range',
      isModern,
      isAi,
      isMysteryBlind: true,
      showDvwaLinks: false,
    };
  }

  if (isAi) {
    return {
      languageLabel: 'Python (AI)',
      tabLabel: 'Python (AI)',
      tierFilename: (tier) => `${tier}.py`,
      copyLabel: 'Copy Python',
      rangeBadge: 'AI Range :8083',
      isModern: false,
      isAi: true,
      isMysteryBlind: false,
      showDvwaLinks: false,
    };
  }

  if (isModern) {
    return {
      languageLabel: 'Python',
      tabLabel: 'Python Source',
      tierFilename: (tier) => `${tier}.py`,
      copyLabel: 'Copy Python',
      rangeBadge: 'Modern Range :8082',
      isModern: true,
      isAi: false,
      isMysteryBlind: false,
      showDvwaLinks: false,
    };
  }

  return {
    languageLabel: 'PHP',
    tabLabel: 'PHP Source',
    tierFilename: (tier) => `${tier}.php`,
    copyLabel: 'Copy PHP',
    rangeBadge: 'DVWA :8081',
    isModern: false,
    isAi: false,
    isMysteryBlind: false,
    showDvwaLinks: true,
  };
}

export function getDifficultyVariant(difficulty) {
  return DIFFICULTY_VARIANT[(difficulty || '').trim().toLowerCase()] || 'neutral';
}
