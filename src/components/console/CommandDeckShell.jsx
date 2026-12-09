import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Command,
  Database,
  MagnifyingGlass,
  SignOut,
  X,
} from '@phosphor-icons/react';
import { API_BASE, apiFetch } from '../../shared/api/client';
import { getInitials } from '../../shared/utils/formatters';
import { CommandPaletteModal } from '../ui/spells';

function CyberForgeDeckMark({ accentColor }) {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <polygon
        points="14,2 25,8.25 25,19.75 14,26 3,19.75 3,8.25"
        stroke="#111317"
        strokeWidth="1.5"
        fill="#FAF8F3"
      />
      <polygon
        points="14,5.75 21.25,9.9 21.25,18.1 14,22.25 6.75,18.1 6.75,9.9"
        stroke={accentColor}
        strokeWidth="1.5"
        fill="none"
      />
      <path
        d="M14 9.5L18 11.75V16.25L14 18.5L10 16.25V11.75L14 9.5Z"
        fill={accentColor}
      />
    </svg>
  );
}

const ROLE_THEMES = {
  admin: {
    accentHex: '#B45309',
    defaultLabel: 'ROOT GOVERNANCE',
    pillClass: 'bg-[#B45309]/10 text-[#92400E] border-[#B45309]/35',
    avatarClass: 'bg-[#B45309]/10 border-[#B45309]/40 text-[#92400E] hover:bg-[#B45309]/20',
    activeTabRule: 'border-[#B45309] text-[#111317]',
    activeBadgeClass: 'bg-[#B45309] text-[#FAF8F3] border-[#B45309]',
    mobileActiveClass: 'bg-[#B45309]/12 text-[#92400E] border-[#B45309]/40',
    focusRingClass: 'focus-visible:ring-[#B45309]',
    inputFocusClass: 'focus:border-[#B45309]',
  },
  moderator: {
    accentHex: '#B45309',
    defaultLabel: 'RANGE OPERATIONS',
    pillClass: 'bg-[#B45309]/10 text-[#92400E] border-[#B45309]/35',
    avatarClass: 'bg-[#B45309]/10 border-[#B45309]/40 text-[#92400E] hover:bg-[#B45309]/20',
    activeTabRule: 'border-[#B45309] text-[#111317]',
    activeBadgeClass: 'bg-[#B45309] text-[#FAF8F3] border-[#B45309]',
    mobileActiveClass: 'bg-[#B45309]/12 text-[#92400E] border-[#B45309]/40',
    focusRingClass: 'focus-visible:ring-[#B45309]',
    inputFocusClass: 'focus:border-[#B45309]',
  },
  attacker: {
    accentHex: '#D92D20',
    defaultLabel: 'RED TEAM OPS',
    pillClass: 'bg-[#D92D20]/10 text-[#B42318] border-[#D92D20]/35',
    avatarClass: 'bg-[#D92D20]/10 border-[#D92D20]/40 text-[#B42318] hover:bg-[#D92D20]/18',
    activeTabRule: 'border-[#D92D20] text-[#111317]',
    activeBadgeClass: 'bg-[#D92D20] text-[#FAF8F3] border-[#D92D20]',
    mobileActiveClass: 'bg-[#D92D20]/10 text-[#B42318] border-[#D92D20]/35',
    focusRingClass: 'focus-visible:ring-[#D92D20]',
    inputFocusClass: 'focus:border-[#D92D20]',
  },
  defender: {
    accentHex: '#1E40AF',
    defaultLabel: 'BLUE TEAM DEFENSE',
    pillClass: 'bg-[#1E40AF]/10 text-[#1E3A8A] border-[#1E40AF]/35',
    avatarClass: 'bg-[#1E40AF]/10 border-[#1E40AF]/40 text-[#1E3A8A] hover:bg-[#1E40AF]/18',
    activeTabRule: 'border-[#1E40AF] text-[#111317]',
    activeBadgeClass: 'bg-[#1E40AF] text-[#FAF8F3] border-[#1E40AF]',
    mobileActiveClass: 'bg-[#1E40AF]/10 text-[#1E3A8A] border-[#1E40AF]/35',
    focusRingClass: 'focus-visible:ring-[#1E40AF]',
    inputFocusClass: 'focus:border-[#1E40AF]',
  },
};

export default function CommandDeckShell({
  user,
  roleTheme = 'admin',
  roleLabel,
  navItems = [],
  activeTab,
  onTabChange,
  searchQuery = '',
  onSearchChange,
  searchPlaceholder = 'Filter or jump...',
  commandGroups = [],
  headerActions,
  onSignOut,
  children,
}) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [dbHealth, setDbHealth] = useState('checking'); // 'checking' | 'ok' | 'error'
  const [dvwaHealth, setDvwaHealth] = useState('checking'); // 'checking' | 'ok' | 'setup_required' | 'offline'
  const [modernHealth, setModernHealth] = useState('checking'); // 'checking' | 'ok' | 'setup_required' | 'offline'
  const [dvwaBaseUrl, setDvwaBaseUrl] = useState('http://localhost:8081');
  const [modernBaseUrl, setModernBaseUrl] = useState('http://localhost:8082');
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const telemetryRef = useRef(null);
  const filterRef = useRef(null);
  const filterInputRef = useRef(null);
  const signOutTimerRef = useRef(null);

  const theme = ROLE_THEMES[roleTheme] || ROLE_THEMES.moderator;
  const accentHex = theme.accentHex;
  const resolvedRoleLabel = roleLabel || theme.defaultLabel;
  const resolvedApiEndpoint =
    API_BASE ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'Same-Origin BFF');

  useEffect(() => {
    let cancelled = false;

    function deriveRangeState(range) {
      if (!range) return 'offline';
      if (range.status === 'ok' || (range.reachable && range.initialized)) return 'ok';
      if (range.status === 'setup_required' || (range.reachable && !range.initialized)) {
        return 'setup_required';
      }
      return 'offline';
    }

    async function checkHealth() {
      const [dbRes, rangesRes] = await Promise.allSettled([
        apiFetch('/health/db'),
        apiFetch('/health/ranges').catch(() => apiFetch('/health/dvwa').then((dvwa) => ({ dvwa, modern: null }))),
      ]);
      if (cancelled) return;

      if (dbRes.status === 'fulfilled') {
        const res = dbRes.value;
        setDbHealth(res?.status === 'ok' && res?.database === 'connected' ? 'ok' : 'error');
      } else {
        setDbHealth('error');
      }

      if (rangesRes.status === 'fulfilled' && rangesRes.value) {
        const dvwa = rangesRes.value.dvwa ?? rangesRes.value;
        const modern = rangesRes.value.modern ?? null;
        if (dvwa?.base_url) setDvwaBaseUrl(dvwa.base_url);
        if (modern?.base_url) setModernBaseUrl(modern.base_url);
        setDvwaHealth(deriveRangeState(dvwa));
        setModernHealth(modern ? deriveRangeState(modern) : 'offline');
      } else {
        setDvwaHealth('offline');
        setModernHealth('offline');
      }
    }

    checkHealth();
    const timer = window.setInterval(checkHealth, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!telemetryOpen && !filterOpen && !confirmSignOut) return undefined;
    function handleOutside(event) {
      if (telemetryOpen && telemetryRef.current && !telemetryRef.current.contains(event.target)) {
        setTelemetryOpen(false);
      }
      if (filterOpen && filterRef.current && !filterRef.current.contains(event.target)) {
        setFilterOpen(false);
      }
    }
    function handleEscape(event) {
      if (event.key === 'Escape') {
        setTelemetryOpen(false);
        setFilterOpen(false);
        if (confirmSignOut) {
          window.clearTimeout(signOutTimerRef.current);
          setConfirmSignOut(false);
        }
      }
    }
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [telemetryOpen, filterOpen, confirmSignOut]);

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
    if (filterOpen) {
      filterInputRef.current?.focus();
    }
  }, [filterOpen]);

  useEffect(() => {
    function handleGlobalKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (paletteOpen || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const target = event.target;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      const num = Number(event.key);
      if (Number.isInteger(num) && num >= 1 && num <= navItems.length) {
        const item = navItems[num - 1];
        if (item?.id) {
          onTabChange?.(item.id);
        }
      }
    }

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [navItems, onTabChange, paletteOpen]);

  const resolvedGroups = useMemo(() => {
    if (Array.isArray(commandGroups) && commandGroups.length > 0) {
      return commandGroups;
    }
    if (!navItems.length) return [];
    return [
      {
        heading: 'Console Views',
        items: navItems.map((item, idx) => ({
          id: `nav-${item.id}`,
          label: item.label,
          hint: `Switch to ${item.label}`,
          shortcut: idx < 9 ? String(idx + 1) : undefined,
          icon: item.icon,
          onSelect: () => onTabChange?.(item.id),
        })),
      },
    ];
  }, [commandGroups, navItems, onTabChange]);

  const allRangesOk = dvwaHealth === 'ok' && modernHealth === 'ok';
  const anyRangeChecking = dvwaHealth === 'checking' || modernHealth === 'checking';

  const statusDot =
    dbHealth === 'error'
      ? 'bg-[#D92D20]'
      : dbHealth === 'checking' || anyRangeChecking
        ? 'bg-[#B45309]'
        : dbHealth === 'ok' && allRangesOk
          ? 'bg-[#047857]'
          : 'bg-[#B45309]';

  const statusText =
    dbHealth === 'error'
      ? 'DEGRADED'
      : dbHealth === 'checking' || anyRangeChecking
        ? 'SYNC'
        : dbHealth === 'ok' && allRangesOk
          ? 'ONLINE'
          : dvwaHealth === 'setup_required'
            ? 'SETUP'
            : 'PARTIAL';

  function formatRangeStatusLabel(state) {
    if (state === 'ok') return 'ONLINE';
    if (state === 'setup_required') return 'SETUP';
    if (state === 'checking') return 'CHECKING';
    return 'OFFLINE';
  }

  function formatRangeStatusClass(state) {
    if (state === 'ok') return 'text-[#047857]';
    if (state === 'setup_required' || state === 'checking') return 'text-[#B45309]';
    return 'text-[#B42318]';
  }

  const dvwaStatusLabel = formatRangeStatusLabel(dvwaHealth);
  const dvwaStatusClass = formatRangeStatusClass(dvwaHealth);
  const modernStatusLabel = formatRangeStatusLabel(modernHealth);
  const modernStatusClass = formatRangeStatusClass(modernHealth);

  return (
    <div className="cf-archival-canvas min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden bg-[#F3EFE6] text-[#111317] flex flex-col w-full max-w-full overflow-x-clip">
      {/* Unified 60px Top Archival Instrument Bar */}
      <header className="sticky top-0 lg:static h-[60px] shrink-0 bg-[#FAF8F3] border-b border-[#111317]/15 z-30">
        <div className="w-full h-full mx-auto max-w-[1440px] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 min-w-0">
          {/* Brand + Role Stamp */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <CyberForgeDeckMark accentColor={accentHex} />
            <span className="font-display text-xl font-extrabold tracking-wide text-[#111317] whitespace-nowrap leading-none">
              CYBERFORGE
            </span>
            <span
              title={resolvedRoleLabel}
              aria-label={resolvedRoleLabel}
              className="2xl:hidden inline-flex items-center justify-center w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: accentHex }}
            />
            <span
              className={[
                'hidden 2xl:inline-flex items-center px-2 py-0.5 rounded border text-xs font-mono font-semibold tracking-wide whitespace-nowrap',
                theme.pillClass,
              ].join(' ')}
            >
              {resolvedRoleLabel}
            </span>
          </div>

          {/* Center Page Nav Tabs (Desktop lg+) */}
          <nav
            aria-label="Primary console navigation"
            className="hidden lg:flex items-center h-full gap-0.5 xl:gap-1 min-w-0 overflow-x-auto cf-no-scrollbar"
          >
            {navItems.map((item, idx) => {
              const Icon = item.icon;
              const isActive = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange?.(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  title={idx < 9 ? `${item.label} (Shortcut ${idx + 1})` : item.label}
                  className={[
                    'h-full px-2.5 xl:px-3 flex items-center gap-1.5 text-[14px] font-semibold whitespace-nowrap border-b-2 transition-colors shrink-0',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset',
                    theme.focusRingClass,
                    isActive
                      ? theme.activeTabRule
                      : 'border-transparent text-[#4B5260] hover:text-[#111317]',
                  ].join(' ')}
                >
                  {Icon && (
                    <Icon
                      className="hidden 2xl:block w-4 h-4 shrink-0"
                      weight={isActive ? 'fill' : 'regular'}
                    />
                  )}
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge !== null && (
                    <span
                      className={[
                        'inline-flex items-center px-1.5 py-0.5 rounded text-xs font-mono font-semibold tabular-nums border leading-none',
                        isActive
                          ? theme.activeBadgeClass
                          : 'bg-[#EAE4D7] border-[#111317]/15 text-[#1C1F26]',
                      ].join(' ')}
                    >
                      {item.badge}
                    </span>
                  )}
                  {idx < 9 && (
                    <span className="hidden 2xl:inline text-xs font-mono tabular-nums text-[#4B5260]">
                      {idx + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Anchored Filter Popover, Ctrl+K, Telemetry, Actions, Profile, Sign Out */}
          <div className="flex items-center gap-1.5 shrink-0">
            {onSearchChange && (
              <div ref={filterRef} className="relative hidden lg:block">
                <button
                  type="button"
                  onClick={() => setFilterOpen((prev) => !prev)}
                  aria-expanded={filterOpen}
                  aria-label="Filter active view"
                  title={searchQuery ? `Filter: ${searchQuery}` : 'Filter active view'}
                  className={[
                    'h-9 px-2.5 rounded-md border flex items-center gap-1.5 text-xs font-semibold transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2',
                    theme.focusRingClass,
                    searchQuery
                      ? 'bg-[#111317] text-[#FAF8F3] border-[#111317]'
                      : 'bg-[#F3EFE6] hover:bg-[#EAE4D7] border-[#111317]/20 text-[#111317]',
                  ].join(' ')}
                >
                  <MagnifyingGlass className="w-4 h-4 shrink-0" weight="regular" />
                  {searchQuery && (
                    <span className="hidden 2xl:inline max-w-[72px] truncate">
                      {searchQuery}
                    </span>
                  )}
                </button>

                {filterOpen && (
                  <div className="absolute right-0 top-full mt-2 w-80 bg-[#FAF8F3] border border-[#111317]/25 rounded-lg p-3 z-50 text-[#111317]">
                    <div className="relative flex items-center">
                      <MagnifyingGlass
                        className="w-4 h-4 text-[#4B5260] absolute left-3 pointer-events-none"
                        weight="regular"
                      />
                      <input
                        ref={filterInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder={searchPlaceholder}
                        aria-label={searchPlaceholder}
                        className={[
                          'w-full h-10 pl-9 pr-8 rounded-md bg-[#F3EFE6] border border-[#111317]/25 text-[14px] text-[#111317] placeholder:text-[#4B5260] focus:outline-none',
                          theme.inputFocusClass,
                        ].join(' ')}
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => onSearchChange('')}
                          aria-label="Clear filter"
                          className="absolute right-2 p-1 rounded text-[#4B5260] hover:text-[#111317] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]"
                        >
                          <X className="w-3.5 h-3.5" weight="bold" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              title="Command Palette (Ctrl+K)"
              className={[
                'h-9 px-2.5 rounded-md bg-[#F3EFE6] hover:bg-[#EAE4D7] border border-[#111317]/20 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#111317] transition-colors shrink-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2',
                theme.focusRingClass,
              ].join(' ')}
            >
              <Command className="w-4 h-4 text-[#4B5260]" weight="regular" />
              <kbd className="hidden xl:inline-flex font-mono text-xs text-[#1C1F26]">
                Ctrl+K
              </kbd>
            </button>

            <div ref={telemetryRef} className="relative">
              <button
                type="button"
                onClick={() => setTelemetryOpen((prev) => !prev)}
                aria-expanded={telemetryOpen}
                aria-label="Infrastructure telemetry status"
                title={`Infrastructure: ${statusText}`}
                className={[
                  'h-9 px-2.5 rounded-md bg-[#F3EFE6] hover:bg-[#EAE4D7] border border-[#111317]/20 flex items-center gap-2 text-xs font-mono font-semibold text-[#111317] transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2',
                  theme.focusRingClass,
                ].join(' ')}
              >
                <span className={['w-2 h-2 rounded-full shrink-0', statusDot].join(' ')} />
                <span className="hidden xl:inline">{statusText}</span>
              </button>

              {telemetryOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 bg-[#FAF8F3] border border-[#111317]/25 rounded-lg p-3.5 z-50 space-y-2.5 text-[#111317]">
                  <div className="flex items-center justify-between border-b border-[#111317]/15 pb-2">
                    <span className="text-[13px] font-bold text-[#111317] flex items-center gap-1.5">
                      <Database className="w-4 h-4 text-[#1E40AF]" weight="regular" />
                      Runtime Endpoints
                    </span>
                    <span className="text-xs font-mono text-[#4B5260]">v1.0.0</span>
                  </div>
                  <div className="space-y-1.5 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#4B5260]">FastAPI :8000</span>
                      <span className="font-mono text-xs font-semibold text-[#047857]">
                        {dbHealth === 'error' ? 'CHECK' : 'ACTIVE'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#4B5260]">Postgres :5432</span>
                      <span
                        className={[
                          'font-mono text-xs font-semibold',
                          dbHealth === 'ok'
                            ? 'text-[#047857]'
                            : dbHealth === 'checking'
                              ? 'text-[#B45309]'
                              : 'text-[#B42318]',
                        ].join(' ')}
                      >
                        {dbHealth === 'ok' ? 'CONNECTED' : dbHealth === 'checking' ? 'CHECKING' : 'OFFLINE'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#4B5260]">DVWA Target :8081</span>
                      <span className={['font-mono text-xs font-semibold', dvwaStatusClass].join(' ')}>
                        {dvwaStatusLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#4B5260]">Modern Range :8082</span>
                      <span className={['font-mono text-xs font-semibold', modernStatusClass].join(' ')}>
                        {modernStatusLabel}
                      </span>
                    </div>
                  </div>
                  <div
                    className="pt-2 border-t border-[#111317]/15 text-xs font-mono text-[#4B5260] truncate"
                    title={`${resolvedApiEndpoint} · ${dvwaBaseUrl} · ${modernBaseUrl}`}
                  >
                    {resolvedApiEndpoint}
                  </div>
                </div>
              )}
            </div>

            {headerActions}

            <button
              type="button"
              onClick={() => onTabChange?.('profile')}
              title={`${user?.username || 'Operator'} — Open Profile`}
              aria-label="Open operator profile"
              className={[
                'h-9 w-9 rounded-md border flex items-center justify-center text-xs font-mono font-bold transition-colors shrink-0 active:scale-[0.98]',
                'focus-visible:outline-none focus-visible:ring-2',
                theme.focusRingClass,
                theme.avatarClass,
              ].join(' ')}
            >
              {getInitials(user)}
            </button>

            {onSignOut && (
              <button
                type="button"
                onClick={handleSignOutClick}
                aria-label={confirmSignOut ? 'Confirm sign out' : 'Sign out'}
                title={confirmSignOut ? 'Click again to sign out' : 'Sign out'}
                className={[
                  'h-9 px-2.5 rounded-md border flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors shrink-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2',
                  theme.focusRingClass,
                  confirmSignOut
                    ? 'bg-[#D92D20] hover:bg-[#B42318] border-[#D92D20] text-[#FAF8F3]'
                    : 'bg-[#F3EFE6] hover:bg-[#EAE4D7] border-[#111317]/20 text-[#111317]',
                ].join(' ')}
              >
                <SignOut
                  className={['w-4 h-4 shrink-0', confirmSignOut ? 'text-[#FAF8F3]' : 'text-[#4B5260]'].join(' ')}
                  weight="regular"
                />
                <span className={confirmSignOut ? 'inline text-xs font-bold' : 'hidden md:inline lg:hidden 2xl:inline'}>
                  {confirmSignOut ? 'Confirm?' : 'Sign Out'}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Chassis — Single-frame bounded on desktop lg+, natural scroll on <lg */}
      <main className="flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col w-full min-w-0 max-w-[1440px] mx-auto px-3 sm:px-6 py-3 sm:py-4 overflow-x-clip">
        {onSearchChange && (
          <div className="lg:hidden mb-3 relative flex items-center shrink-0">
            <MagnifyingGlass
              className="w-4 h-4 text-[#4B5260] absolute left-3 pointer-events-none"
              weight="regular"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className={[
                'w-full h-10 pl-9 pr-9 rounded-md bg-[#FAF8F3] border border-[#111317]/20 text-[15px] text-[#111317] placeholder:text-[#4B5260] focus:outline-none',
                theme.inputFocusClass,
              ].join(' ')}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear filter"
                className="absolute right-2.5 p-1 rounded text-[#4B5260] hover:text-[#111317]"
              >
                <X className="w-4 h-4" weight="bold" />
              </button>
            )}
          </div>
        )}
        <div className="flex-1 lg:min-h-0 flex flex-col min-w-0 max-w-full">{children}</div>
      </main>

      {/* Mobile Bottom Navigation Bar (<lg only) */}
      <nav
        aria-label="Mobile console navigation"
        className="lg:hidden sticky bottom-0 z-30 bg-[#FAF8F3] border-t border-[#111317]/15 px-1.5 py-1.5 w-full max-w-full overflow-x-hidden"
      >
        <div className="grid grid-flow-col auto-cols-fr items-center gap-1 w-full max-w-full">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange?.(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-1 sm:px-2.5 py-1.5 rounded-md border text-xs font-semibold min-w-0 transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2',
                  theme.focusRingClass,
                  isActive
                    ? theme.mobileActiveClass
                    : 'border-transparent text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7]',
                ].join(' ')}
              >
                {Icon && (
                  <Icon
                    className="w-4 h-4 shrink-0"
                    weight={isActive ? 'fill' : 'regular'}
                  />
                )}
                <span className="truncate max-w-full leading-tight">{item.label}</span>
                {item.badge !== undefined && item.badge !== null && (
                  <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-[#EAE4D7] border border-[#111317]/15 text-xs font-mono tabular-nums text-[#111317] leading-none shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <CommandPaletteModal
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        placeholder={searchPlaceholder}
        groups={resolvedGroups}
      />
    </div>
  );
}
