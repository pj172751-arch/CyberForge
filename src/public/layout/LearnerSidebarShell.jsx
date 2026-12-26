import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CaretUpDown,
  Command,
  Cube,
  Database,
  Gear,
  MagnifyingGlass,
  SidebarSimple,
  SignOut,
  User,
} from '@phosphor-icons/react';
import { API_BASE, apiFetch } from '../../shared/api/client';
import { getInitials } from '../../shared/utils/formatters';
import BrandMark from '../../components/ui/BrandMark';
import { CommandPaletteModal } from '../../components/ui/spells';
import { OriginAwareMenu } from '../../components/ui/microSpells';

const ROLE_THEMES = {
  attacker: {
    accentHex: '#D92D20',
    roleBadge: 'ATTACKER',
    defaultLabel: 'RED TEAM OPS',
    activeDotClass: 'bg-[#D92D20]',
    avatarClass: 'bg-[#D92D20]/10 border-[#D92D20]/40 text-[#B42318]',
    mobileActiveClass: 'bg-[#D92D20]/10 text-[#B42318] border-[#D92D20]/35',
    focusRingClass: 'focus-visible:ring-[#D92D20]',
  },
  defender: {
    accentHex: '#1E40AF',
    roleBadge: 'DEFENDER',
    defaultLabel: 'BLUE TEAM DEFENSE',
    activeDotClass: 'bg-[#1E40AF]',
    avatarClass: 'bg-[#1E40AF]/10 border-[#1E40AF]/40 text-[#1E3A8A]',
    mobileActiveClass: 'bg-[#1E40AF]/10 text-[#1E3A8A] border-[#1E40AF]/35',
    focusRingClass: 'focus-visible:ring-[#1E40AF]',
  },
};

function deriveRangeState(range) {
  if (!range) return 'offline';
  if (range.status === 'ok' || (range.reachable && range.initialized)) return 'ok';
  if (range.status === 'setup_required' || (range.reachable && !range.initialized)) {
    return 'setup_required';
  }
  return 'offline';
}

function getRangeStatusMeta(state) {
  if (state === 'ok') return { label: 'ONLINE', cls: 'text-[#047857]' };
  if (state === 'setup_required') return { label: 'SETUP', cls: 'text-[#B45309]' };
  if (state === 'checking') return { label: 'CHECKING', cls: 'text-[#B45309]' };
  return { label: 'OFFLINE', cls: 'text-[#B42318]' };
}

function isEditableTarget(target) {
  const tag = target?.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target?.isContentEditable);
}

function useRangeHealth() {
  const [health, setHealth] = useState({
    db: 'checking',
    dvwa: 'checking',
    modern: 'checking',
    ai: 'checking',
    dvwaUrl: 'http://localhost:8081',
    modernUrl: 'http://localhost:8082',
    aiUrl: 'http://localhost:8083',
  });

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      const [dbRes, rangesRes] = await Promise.allSettled([
        apiFetch('/health/db'),
        apiFetch('/health/ranges').catch(() =>
          apiFetch('/health/dvwa').then((dvwa) => ({ dvwa, modern: null, ai: null }))
        ),
      ]);
      if (cancelled) return;
      const dbOk = dbRes.status === 'fulfilled' && dbRes.value?.status === 'ok' && dbRes.value?.database === 'connected';
      const rangesOk = rangesRes.status === 'fulfilled' && rangesRes.value;
      const dvwa = rangesOk ? rangesRes.value.dvwa ?? rangesRes.value : null;
      const modern = rangesOk ? rangesRes.value.modern ?? null : null;
      const ai = rangesOk ? rangesRes.value.ai ?? null : null;
      setHealth((prev) => ({
        db: dbOk ? 'ok' : 'error',
        dvwa: rangesOk ? deriveRangeState(dvwa) : 'offline',
        modern: modern ? deriveRangeState(modern) : 'offline',
        ai: ai ? deriveRangeState(ai) : 'offline',
        dvwaUrl: dvwa?.base_url || prev.dvwaUrl,
        modernUrl: modern?.base_url || prev.modernUrl,
        aiUrl: ai?.base_url || prev.aiUrl,
      }));
    }
    poll();
    const timer = window.setInterval(poll, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  return health;
}

function RailNavButton({ item, isActive, collapsed, theme, onClick }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={isActive ? 'page' : undefined}
      aria-label={item.label}
      title={item.title || item.label}
      className={[
        'rounded-md border flex items-center transition-colors duration-150 select-none active:scale-[0.98]',
        'focus-visible:outline-none focus-visible:ring-2',
        theme.focusRingClass,
        collapsed ? 'w-10 h-10 mx-auto justify-center' : 'w-full h-9 px-2.5 gap-2.5',
        isActive
          ? 'bg-[#111317] text-[#FAF8F3] border-[#111317]'
          : 'border-transparent text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7]/75',
      ].join(' ')}
    >
      {Icon && <Icon className="w-4 h-4 shrink-0" weight={isActive ? 'fill' : 'regular'} />}
      {!collapsed && (
        <>
          <span className="flex-1 min-w-0 truncate text-left text-[14px] font-semibold">
            {item.label}
          </span>
          {item.badge !== undefined && item.badge !== null ? (
            <span
              className={[
                'inline-flex items-center px-1.5 py-0.5 rounded border text-xs font-mono font-semibold tabular-nums leading-none shrink-0',
                isActive
                  ? 'bg-[#FAF8F3]/15 border-[#FAF8F3]/25 text-[#FAF8F3]'
                  : 'bg-[#EAE4D7] border-[#111317]/15 text-[#1C1F26]',
              ].join(' ')}
            >
              {item.badge}
            </span>
          ) : isActive ? (
            <span aria-hidden="true" className={['w-1.5 h-1.5 rounded-full shrink-0', theme.activeDotClass].join(' ')} />
          ) : null}
        </>
      )}
    </button>
  );
}

export default function LearnerSidebarShell({
  user,
  roleTheme = 'attacker',
  navItems = [],
  activeTab,
  onTabChange,
  extraLinks = [],
  commandGroups = [],
  searchPlaceholder = 'Jump to course, lab, or view...',
  autoCollapse = false,
  railCollapsed = false,
  onToggleRail,
  keyboardShortcuts = true,
  onOpenHome,
  onSignOut,
  children,
}) {
  const theme = ROLE_THEMES[roleTheme] || ROLE_THEMES.attacker;
  const health = useRangeHealth();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [autoState, setAutoState] = useState({ autoCollapse, override: null });

  const telemetryAnchorRef = useRef(null);
  const accountAnchorRef = useRef(null);
  const signOutTimerRef = useRef(null);

  if (autoState.autoCollapse !== autoCollapse) {
    setAutoState({ autoCollapse, override: null });
  }
  const effectiveCollapsed =
    autoState.override !== null ? autoState.override : Boolean(autoCollapse || railCollapsed);

  const handleRailToggle = useCallback(() => {
    const nextCollapsed = !effectiveCollapsed;
    if (autoCollapse) {
      setAutoState({ autoCollapse, override: nextCollapsed });
    }
    onToggleRail?.(nextCollapsed);
  }, [autoCollapse, effectiveCollapsed, onToggleRail]);

  const closeAccountMenu = useCallback(() => {
    setAccountOpen(false);
    window.clearTimeout(signOutTimerRef.current);
    setConfirmSignOut(false);
  }, []);

  useEffect(() => () => window.clearTimeout(signOutTimerRef.current), []);

  function handleImmediateSignOut() {
    closeAccountMenu();
    onSignOut?.();
  }

  function handleMobileSignOutClick() {
    if (!confirmSignOut) {
      setConfirmSignOut(true);
      window.clearTimeout(signOutTimerRef.current);
      signOutTimerRef.current = window.setTimeout(() => setConfirmSignOut(false), 4000);
      return;
    }
    closeAccountMenu();
    onSignOut?.();
  }

  useEffect(() => {
    if (!keyboardShortcuts) return undefined;
    function handleKeyDown(event) {
      if (isEditableTarget(event.target)) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if (paletteOpen || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === '/') {
        event.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (event.key === '[') {
        event.preventDefault();
        handleRailToggle();
        return;
      }
      const num = Number(event.key);
      if (Number.isInteger(num) && num >= 1 && num <= navItems.length) {
        const targetItem = navItems[num - 1];
        if (targetItem?.id) onTabChange?.(targetItem.id);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [keyboardShortcuts, paletteOpen, handleRailToggle, navItems, onTabChange]);

  const resolvedGroups = useMemo(() => {
    const baseGroups =
      Array.isArray(commandGroups) && commandGroups.length > 0
        ? commandGroups
        : navItems.length > 0
          ? [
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
            ]
          : [];
    if (!onSignOut) return baseGroups;
    return [
      ...baseGroups,
      {
        heading: 'Session',
        items: [
          {
            id: 'session-sign-out',
            label: 'Sign Out',
            hint: 'End session and clear cookies',
            icon: SignOut,
            onSelect: () => {
              setPaletteOpen(false);
              onSignOut();
            },
          },
        ],
      },
    ];
  }, [commandGroups, navItems, onTabChange, onSignOut]);

  const mobileNavItems = useMemo(() => {
    const hasProfile = navItems.some((item) => item.id === 'profile');
    return hasProfile ? navItems : [...navItems, { id: 'profile', label: 'Profile', icon: User }];
  }, [navItems]);

  const allRangesOk = health.dvwa === 'ok' && health.modern === 'ok' && health.ai === 'ok';
  const anyChecking = health.dvwa === 'checking' || health.modern === 'checking' || health.ai === 'checking';
  const statusDot =
    health.db === 'error'
      ? 'bg-[#D92D20]'
      : health.db === 'checking' || anyChecking || !(health.db === 'ok' && allRangesOk)
        ? 'bg-[#B45309]'
        : 'bg-[#047857]';
  const statusText =
    health.db === 'error'
      ? 'DEGRADED'
      : health.db === 'checking' || anyChecking
        ? 'SYNC'
        : health.db === 'ok' && allRangesOk
          ? 'ONLINE'
          : health.dvwa === 'setup_required'
            ? 'SETUP'
            : 'PARTIAL';

  const dvwaMeta = getRangeStatusMeta(health.dvwa);
  const modernMeta = getRangeStatusMeta(health.modern);
  const aiMeta = getRangeStatusMeta(health.ai);
  const resolvedApiEndpoint =
    API_BASE || (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'Same-Origin BFF');

  const secondaryItems = [
    ...(typeof onOpenHome === 'function'
      ? [{ id: '__home_3d__', label: '3D Map', icon: Cube, onClick: onOpenHome, title: 'Open optional 3D Range Map' }]
      : []),
    ...extraLinks,
  ];

  return (
    <div className="cf-archival-canvas min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden bg-[#F3EFE6] text-[#111317] flex flex-col lg:flex-row w-full max-w-full overflow-x-clip">
      {/* Desktop Headerless App Rail (lg+) */}
      <aside
        aria-label="Learner workspace navigation"
        className={[
          'hidden lg:flex flex-col shrink-0 bg-[#FAF8F3] border-r border-[#111317]/15 transition-[width] duration-200 motion-reduce:transition-none z-30',
          effectiveCollapsed ? 'w-[64px]' : 'w-[240px]',
        ].join(' ')}
      >
        {/* Rail Top: BrandMark + Collapse/Expand Toggle */}
        <div
          className={[
            'shrink-0',
            effectiveCollapsed
              ? 'px-2 pt-3 pb-2 flex flex-col items-center gap-2'
              : 'px-2.5 pt-3 pb-2 flex items-center justify-between gap-1.5 min-w-0',
          ].join(' ')}
        >
          <button
            type="button"
            onClick={() => onTabChange?.('learn')}
            aria-label="CyberForge Dashboard"
            title="Back to Dashboard"
            className={[
              'inline-flex items-center rounded-md min-w-0 text-left transition-opacity hover:opacity-80',
              'focus-visible:outline-none focus-visible:ring-2',
              theme.focusRingClass,
            ].join(' ')}
          >
            <BrandMark
              size={20}
              surface="light"
              showWordmark={!effectiveCollapsed}
              roleBadge={!effectiveCollapsed ? theme.roleBadge : ''}
              className="!gap-1.5 min-w-0"
            />
          </button>
          <button
            type="button"
            onClick={handleRailToggle}
            aria-label={effectiveCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
            title={effectiveCollapsed ? 'Expand rail ([)' : 'Collapse rail ([)'}
            className={[
              'w-8 h-8 rounded-md flex items-center justify-center text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7] transition-colors shrink-0 active:scale-[0.98]',
              'focus-visible:outline-none focus-visible:ring-2',
              theme.focusRingClass,
            ].join(' ')}
          >
            <SidebarSimple className="w-4 h-4" weight="regular" />
          </button>
        </div>

        {/* Command Trigger */}
        <div className="px-2.5 pb-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open command palette"
            title="Search or jump (Ctrl+K)"
            className={[
              'rounded-md bg-[#F3EFE6] hover:bg-[#EAE4D7] border border-[#111317]/20 flex items-center text-xs font-semibold text-[#4B5260] hover:text-[#111317] transition-colors active:scale-[0.98]',
              'focus-visible:outline-none focus-visible:ring-2',
              theme.focusRingClass,
              effectiveCollapsed ? 'w-10 h-9 mx-auto justify-center' : 'w-full h-9 px-2.5 justify-between gap-2',
            ].join(' ')}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <MagnifyingGlass className="w-4 h-4 shrink-0" weight="regular" />
              {!effectiveCollapsed && <span className="truncate">Search...</span>}
            </span>
            {!effectiveCollapsed && (
              <kbd className="px-1.5 py-0.5 rounded bg-[#FAF8F3] border border-[#111317]/15 font-mono text-xs text-[#1C1F26] shrink-0">
                Ctrl+K
              </kbd>
            )}
          </button>
        </div>

        {/* Primary Navigation */}
        <nav aria-label="Primary learner navigation" className="flex-1 min-h-0 overflow-y-auto px-2.5 py-1.5 space-y-1">
          {navItems.map((item, idx) => (
            <RailNavButton
              key={item.id}
              item={{ ...item, title: idx < 9 ? `${item.label} (${idx + 1})` : item.label }}
              isActive={item.id === activeTab}
              collapsed={effectiveCollapsed}
              theme={theme}
              onClick={() => onTabChange?.(item.id)}
            />
          ))}

          {secondaryItems.length > 0 && (
            <div className="pt-2 mt-2 border-t border-[#111317]/12 space-y-1">
              {secondaryItems.map((item) => (
                <RailNavButton
                  key={item.id}
                  item={item}
                  isActive={Boolean(item.active)}
                  collapsed={effectiveCollapsed}
                  theme={theme}
                  onClick={() => item.onClick?.()}
                />
              ))}
            </div>
          )}
        </nav>

        {/* Pinned Footer Dock */}
        <div className="border-t border-[#111317]/15 px-2.5 py-2.5 space-y-1.5 shrink-0">
          {/* Range Telemetry Trigger & OriginAwareMenu */}
          <div className="relative">
            <button
              ref={telemetryAnchorRef}
              type="button"
              onClick={() => {
                closeAccountMenu();
                setTelemetryOpen((prev) => !prev);
              }}
              aria-expanded={telemetryOpen}
              aria-label={`Infrastructure telemetry: ${statusText}`}
              title={`Range Telemetry: ${statusText}`}
              className={[
                'rounded-md bg-[#F3EFE6] hover:bg-[#EAE4D7] border border-[#111317]/20 flex items-center text-xs font-mono font-semibold text-[#111317] transition-colors active:scale-[0.98]',
                'focus-visible:outline-none focus-visible:ring-2',
                theme.focusRingClass,
                effectiveCollapsed ? 'w-10 h-9 mx-auto justify-center' : 'w-full h-9 px-2.5 justify-between gap-2',
              ].join(' ')}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <span className={['w-2 h-2 rounded-full shrink-0', statusDot].join(' ')} />
                {!effectiveCollapsed && <span className="truncate">{statusText}</span>}
              </span>
              {!effectiveCollapsed && <Database className="w-3.5 h-3.5 text-[#4B5260] shrink-0" weight="regular" />}
            </button>

            <OriginAwareMenu
              open={telemetryOpen}
              onClose={() => setTelemetryOpen(false)}
              anchorRef={telemetryAnchorRef}
              origin="bottom-left"
              ariaLabel="Runtime endpoints telemetry"
              className="w-72 p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between border-b border-[#111317]/15 pb-2">
                <span className="text-[13px] font-bold text-[#111317] flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-[#1E40AF]" weight="regular" />
                  Runtime Endpoints
                </span>
                <span className="text-xs font-mono text-[#4B5260]">{statusText}</span>
              </div>
              <div className="space-y-1.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4B5260]">FastAPI :8000</span>
                  <span className="font-mono text-xs font-semibold text-[#047857]">
                    {health.db === 'error' ? 'CHECK' : 'ACTIVE'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4B5260]">Postgres :5432</span>
                  <span className={['font-mono text-xs font-semibold', getRangeStatusMeta(health.db).cls].join(' ')}>
                    {health.db === 'ok' ? 'CONNECTED' : health.db === 'checking' ? 'CHECKING' : 'OFFLINE'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4B5260]">DVWA Target :8081</span>
                  <span className={['font-mono text-xs font-semibold', dvwaMeta.cls].join(' ')}>{dvwaMeta.label}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4B5260]">Modern Range :8082</span>
                  <span className={['font-mono text-xs font-semibold', modernMeta.cls].join(' ')}>{modernMeta.label}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4B5260]">AI Range :8083</span>
                  <span className={['font-mono text-xs font-semibold', aiMeta.cls].join(' ')}>{aiMeta.label}</span>
                </div>
              </div>
              <div
                className="pt-2 border-t border-[#111317]/15 text-xs font-mono text-[#4B5260] truncate"
                title={`${resolvedApiEndpoint} · ${health.dvwaUrl} · ${health.modernUrl} · ${health.aiUrl}`}
              >
                {resolvedApiEndpoint}
              </div>
            </OriginAwareMenu>
          </div>

          {/* Profile & Account Dock Card + OriginAwareMenu */}
          <div className="relative">
            <button
              ref={accountAnchorRef}
              type="button"
              onClick={() => {
                setTelemetryOpen(false);
                setAccountOpen((prev) => !prev);
              }}
              aria-expanded={accountOpen}
              aria-label="Open profile and workspace menu"
              title={`${user?.username || 'Operator'} — Account menu`}
              className={[
                'rounded-md border transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2',
                theme.focusRingClass,
                effectiveCollapsed
                  ? ['w-10 h-10 mx-auto flex items-center justify-center text-xs font-mono font-bold', theme.avatarClass].join(' ')
                  : 'w-full p-1.5 border-[#111317]/15 bg-[#F3EFE6]/70 hover:bg-[#EAE4D7] flex items-center gap-2.5 text-left',
              ].join(' ')}
            >
              {effectiveCollapsed ? (
                getInitials(user)
              ) : (
                <>
                  <span
                    className={[
                      'w-8 h-8 rounded-md border flex items-center justify-center text-xs font-mono font-bold shrink-0',
                      theme.avatarClass,
                    ].join(' ')}
                  >
                    {getInitials(user)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-[#111317] truncate leading-tight">
                      {user?.username || 'Operator'}
                    </span>
                    <span className="block text-xs font-mono text-[#4B5260] truncate leading-tight">
                      {theme.defaultLabel}
                    </span>
                  </span>
                  <CaretUpDown className="w-3.5 h-3.5 text-[#4B5260] shrink-0" weight="bold" />
                </>
              )}
            </button>

            <OriginAwareMenu
              open={accountOpen}
              onClose={closeAccountMenu}
              anchorRef={accountAnchorRef}
              origin="bottom-left"
              ariaLabel="Account and workspace actions"
              className="w-60 p-1.5 space-y-1"
            >
              <div className="px-2.5 py-2 border-b border-[#111317]/15 mb-1">
                <div className="text-[13px] font-bold text-[#111317] truncate">{user?.username || 'Operator'}</div>
                <div className="text-xs font-mono text-[#4B5260] truncate">{theme.defaultLabel}</div>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeAccountMenu();
                  onTabChange?.('profile');
                }}
                className="w-full px-2.5 py-2 rounded-md text-left text-[13px] font-semibold text-[#111317] hover:bg-[#EAE4D7] flex items-center gap-2 transition-colors"
              >
                <User className="w-4 h-4 text-[#4B5260] shrink-0" weight="regular" />
                <span>Profile &amp; Security</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeAccountMenu();
                  onTabChange?.('settings');
                }}
                className="w-full px-2.5 py-2 rounded-md text-left text-[13px] font-semibold text-[#111317] hover:bg-[#EAE4D7] flex items-center gap-2 transition-colors"
              >
                <Gear className="w-4 h-4 text-[#4B5260] shrink-0" weight="regular" />
                <span>Workspace Settings</span>
              </button>
              {onSignOut && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleImmediateSignOut}
                  className="w-full px-2.5 py-2 rounded-md text-left text-[13px] font-semibold flex items-center gap-2 transition-colors text-[#B42318] hover:bg-[#D92D20]/10"
                >
                  <SignOut className="w-4 h-4 shrink-0" weight="regular" />
                  <span>Sign Out</span>
                </button>
              )}
            </OriginAwareMenu>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header (<lg) */}
      <header className="lg:hidden sticky top-0 h-[56px] shrink-0 bg-[#FAF8F3] border-b border-[#111317]/15 z-30 px-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onTabChange?.('learn')}
          aria-label="CyberForge Dashboard"
          title="Back to Dashboard"
          className={[
            'inline-flex items-center rounded-md min-w-0 text-left transition-opacity hover:opacity-80',
            'focus-visible:outline-none focus-visible:ring-2',
            theme.focusRingClass,
          ].join(' ')}
        >
          <BrandMark size={18} surface="light" showWordmark roleBadge="" className="!gap-1.5 min-w-0 sm:hidden" />
          <BrandMark size={18} surface="light" showWordmark roleBadge={theme.roleBadge} className="!gap-1.5 min-w-0 hidden sm:inline-flex" />
        </button>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open command palette"
            className={['h-9 w-9 rounded-md bg-[#F3EFE6] hover:bg-[#EAE4D7] border border-[#111317]/20 flex items-center justify-center text-[#111317] focus-visible:outline-none focus-visible:ring-2', theme.focusRingClass].join(' ')}
          >
            <Command className="w-4 h-4 text-[#4B5260]" weight="regular" />
          </button>
          <button
            type="button"
            onClick={() => onTabChange?.('profile')}
            aria-label="Open operator profile"
            className={['h-9 w-9 rounded-md border flex items-center justify-center text-xs font-mono font-bold focus-visible:outline-none focus-visible:ring-2', theme.focusRingClass, theme.avatarClass].join(' ')}
          >
            {getInitials(user)}
          </button>
          {onSignOut && (
            <button
              type="button"
              onClick={handleMobileSignOutClick}
              aria-label={confirmSignOut ? 'Confirm sign out' : 'Sign out'}
              className={[
                'h-9 px-2.5 rounded-md border flex items-center gap-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2',
                theme.focusRingClass,
                confirmSignOut ? 'bg-[#D92D20] border-[#D92D20] text-[#FAF8F3]' : 'bg-[#F3EFE6] border-[#111317]/20 text-[#111317]',
              ].join(' ')}
            >
              <SignOut className="w-4 h-4 shrink-0" weight="regular" />
              {confirmSignOut && <span>Confirm?</span>}
            </button>
          )}
        </div>
      </header>

      {/* Main Content Canvas — Flush at y:0 on desktop */}
      <main className="flex-1 min-w-0 lg:min-h-0 lg:overflow-hidden flex flex-col px-4 lg:px-6 py-4 overflow-x-clip">
        <div className="flex-1 lg:min-h-0 flex flex-col min-w-0 max-w-full">{children}</div>
      </main>

      {/* Mobile Sticky Bottom Navigation (<lg) */}
      <nav
        aria-label="Mobile learner navigation"
        className="lg:hidden sticky bottom-0 z-30 bg-[#FAF8F3] border-t border-[#111317]/15 px-1.5 py-1.5 w-full max-w-full overflow-x-hidden"
      >
        <div className="grid grid-flow-col auto-cols-fr items-center gap-1 w-full max-w-full">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange?.(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-1 sm:px-2.5 py-1.5 rounded-md border text-xs font-semibold min-w-0 transition-colors focus-visible:outline-none focus-visible:ring-2',
                  theme.focusRingClass,
                  isActive ? theme.mobileActiveClass : 'border-transparent text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7]',
                ].join(' ')}
              >
                {Icon && <Icon className="w-4 h-4 shrink-0" weight={isActive ? 'fill' : 'regular'} />}
                <span className="truncate max-w-full leading-tight">{item.label}</span>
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
