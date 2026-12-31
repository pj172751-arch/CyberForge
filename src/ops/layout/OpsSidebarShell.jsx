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
import { useFocusTrap } from '../../shared/hooks/useFocusTrap';
import { deriveRangeStatus } from '../opsUtils';

const ROLE_SIGNATURES = {
  admin: {
    brandAccent: '#111317',
    badgeText: 'ROOT ADMIN · PLATFORM CONTROL',
    badgeClass: 'bg-[#111317] text-[#FAF8F3] border-[#111317]',
    activeItemClass: 'bg-[#111317] text-[#FAF8F3] border-[#111317]',
    activeDotClass: 'bg-[#047857]',
    hairlineClass: 'border-t-2 border-t-[#047857]',
    avatarClass: 'bg-[#047857]/12 border-[#047857]/40 text-[#047857]',
    focusRingClass: 'focus-visible:ring-[#047857]',
  },
  moderator: {
    brandAccent: '#B45309',
    badgeText: 'INSTRUCTOR · RANGE DIRECTOR',
    badgeClass: 'bg-[#B45309]/12 text-[#92400E] border-[#B45309]/35',
    activeItemClass: 'bg-[#FAF8F3] text-[#111317] border-[#B45309]/55 font-semibold',
    activeDotClass: 'bg-[#B45309]',
    hairlineClass: 'border-t-2 border-t-[#B45309]',
    avatarClass: 'bg-[#B45309]/12 border-[#B45309]/40 text-[#92400E]',
    focusRingClass: 'focus-visible:ring-[#B45309]',
  },
};

function getRangeStateLabel(state) {
  if (state === 'ok') return { label: 'ONLINE', cls: 'text-[#047857]' };
  if (state === 'setup_required') return { label: 'SETUP', cls: 'text-[#B45309]' };
  if (state === 'checking') return { label: 'CHECKING', cls: 'text-[#B45309]' };
  return { label: 'OFFLINE', cls: 'text-[#B42318]' };
}

function isEditableElement(target) {
  const tag = target?.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target?.isContentEditable);
}

function useOpsRangeHealth() {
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
        dvwa: rangesOk ? deriveRangeStatus(dvwa) : 'offline',
        modern: modern ? deriveRangeStatus(modern) : 'offline',
        ai: ai ? deriveRangeStatus(ai) : 'offline',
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

function RailItemButton({ item, isActive, collapsed, sig, onClick }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={isActive ? 'page' : undefined}
      aria-label={item.label}
      title={item.title || item.label}
      className={[
        'cf-tactile-press w-full rounded-md border flex items-center select-none overflow-hidden',
        'focus-visible:outline-none focus-visible:ring-2',
        sig.focusRingClass,
        collapsed ? 'h-10 justify-center px-0' : 'h-10 px-2.5 justify-between gap-2 text-left',
        isActive
          ? sig.activeItemClass
          : 'bg-transparent border-transparent text-[#4B5260] hover:bg-[#EAE4D7]/80 hover:text-[#111317]',
      ].join(' ')}
    >
      <span className="inline-flex items-center gap-2.5 min-w-0">
        {Icon && (
          <Icon
            className="w-4 h-4 shrink-0"
            weight={isActive ? 'bold' : 'regular'}
          />
        )}
        <span
          className={[
            'text-[13px] whitespace-nowrap transition-opacity duration-100',
            collapsed ? 'opacity-0 w-0 overflow-hidden' : 'opacity-100 w-[132px] truncate',
          ].join(' ')}
        >
          {item.label}
        </span>
      </span>

      {!collapsed && item.badge !== undefined && item.badge !== null && item.badge !== '' && (
        <span
          className={[
            'px-1.5 py-0.5 rounded text-xs font-mono tabular-nums leading-none shrink-0',
            isActive ? 'bg-[#B45309]/15 text-current' : 'bg-[#EAE4D7] text-[#111317]',
          ].join(' ')}
        >
          {item.badge}
        </span>
      )}
    </button>
  );
}

export default function OpsSidebarShell({
  user,
  roleTheme = 'admin',
  navItems = [],
  activeTab,
  onTabChange,
  commandGroups = [],
  onSignOut,
  collapsedStorageKey = 'cyberforge_ops_sidebar_collapsed',
  children,
}) {
  const sig = ROLE_SIGNATURES[roleTheme] || ROLE_SIGNATURES.admin;
  const health = useOpsRangeHealth();

  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(collapsedStorageKey) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [healthMenuOpen, setHealthMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const healthTriggerRef = useRef(null);
  const mobileHealthTriggerRef = useRef(null);
  const accountTriggerRef = useRef(null);
  const mobileAccountTriggerRef = useRef(null);
  const mainRef = useRef(null);
  const mobileDrawerRef = useRef(null);

  const openMobileDrawer = useCallback(() => {
    setAccountMenuOpen(false);
    setHealthMenuOpen(false);
    setMobileMenuOpen(true);
  }, []);

  const closeMobileDrawer = useCallback(() => {
    setAccountMenuOpen(false);
    setHealthMenuOpen(false);
    setMobileMenuOpen(false);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleChange = (event) => {
      if (event.matches) closeMobileDrawer();
    };
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, [closeMobileDrawer]);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(collapsedStorageKey, String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, [collapsedStorageKey]);

  const handleSelectTab = useCallback(
    (tabId) => {
      setMobileMenuOpen(false);
      setAccountMenuOpen(false);
      setHealthMenuOpen(false);
      onTabChange?.(tabId);
      mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    },
    [onTabChange]
  );

  useEffect(() => {
    function onKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if (event.key === 'Escape' && mobileMenuOpen && !accountMenuOpen && !healthMenuOpen) {
        closeMobileDrawer();
        return;
      }
      if (paletteOpen || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableElement(event.target)) return;
      const idx = Number(event.key) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < navItems.length) {
        const target = navItems[idx];
        if (target?.id) handleSelectTab(target.id);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navItems, paletteOpen, mobileMenuOpen, accountMenuOpen, healthMenuOpen, closeMobileDrawer, handleSelectTab]);

  const resolvedGroups = useMemo(() => {
    if (Array.isArray(commandGroups) && commandGroups.length > 0) return commandGroups;
    return [
      {
        heading: 'Navigation',
        items: navItems.map((item, idx) => ({
          id: `ops-nav-${item.id}`,
          label: item.label,
          hint: `Open ${item.label}`,
          shortcut: String(idx + 1),
          icon: item.icon,
          onSelect: () => handleSelectTab(item.id),
        })),
      },
    ];
  }, [commandGroups, navItems, handleSelectTab]);

  const allRangesOk = health.dvwa === 'ok' && health.modern === 'ok' && health.ai === 'ok';
  const dbOk = health.db === 'ok';
  const overallOnline = allRangesOk && dbOk;
  const resolvedApi =
    API_BASE || (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : ':8443');

  const railContent = (isMobileDrawer = false) => {
    const isRailCollapsed = !isMobileDrawer && collapsed;
    const isMenuActiveForRail = isMobileDrawer ? mobileMenuOpen : !mobileMenuOpen;
    const activeHealthTriggerRef = isMobileDrawer ? mobileHealthTriggerRef : healthTriggerRef;
    const activeAccountTriggerRef = isMobileDrawer ? mobileAccountTriggerRef : accountTriggerRef;
    return (
      <div className="flex flex-col h-full min-h-0">
        {/* Top Brand + Collapse Control */}
        <div
          className={[
            'px-3 py-3.5 border-b border-[#111317]/15 flex items-center shrink-0',
            sig.hairlineClass,
            isRailCollapsed ? 'justify-center flex-col gap-2' : 'justify-between gap-2',
          ].join(' ')}
        >
          <button
            type="button"
            onClick={() => handleSelectTab('overview')}
            aria-label="CyberForge Ops Overview"
            className="inline-flex items-center gap-2 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317] rounded"
          >
            <BrandMark size={26} accent={sig.brandAccent} />
            {!isRailCollapsed && (
              <div className="min-w-0">
                <div className="text-[13px] font-bold tracking-[0.08em] uppercase text-[#111317] truncate">
                  CyberForge
                </div>
                <div className="text-xs font-mono text-[#4B5260] truncate">Ops Portal :8443</div>
              </div>
            )}
          </button>

          {!isMobileDrawer && (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={isRailCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={isRailCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="cf-tactile-press p-1.5 rounded-md text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]"
            >
              <SidebarSimple className="w-4 h-4" weight="bold" />
            </button>
          )}
        </div>

        {/* Role Identity Strip + Red<->Blue accent hairline for Moderator */}
        {!isRailCollapsed && (
          <div className="px-3 pt-3 pb-2 shrink-0 space-y-2">
            <span
              className={[
                'inline-flex w-full items-center justify-center px-2 py-1 rounded border text-xs font-mono font-semibold truncate',
                sig.badgeClass,
              ].join(' ')}
            >
              {sig.badgeText}
            </span>
            {roleTheme === 'moderator' && (
              <div className="h-1 w-full rounded-full overflow-hidden flex" aria-hidden="true">
                <span className="flex-1 bg-[#D92D20]" />
                <span className="flex-1 bg-[#1E40AF]" />
              </div>
            )}
          </div>
        )}

        {/* Command Palette Trigger */}
        <div className="px-3 py-2 shrink-0">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open quick jump palette"
            className={[
              'cf-tactile-press w-full h-9 rounded-md bg-[#FAF8F3] border border-[#111317]/20 text-[#4B5260] hover:text-[#111317] hover:border-[#111317]/35 flex items-center text-xs',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]',
              isRailCollapsed ? 'justify-center px-0' : 'justify-between px-2.5 gap-2',
            ].join(' ')}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <MagnifyingGlass className="w-3.5 h-3.5 shrink-0" weight="bold" />
              {!isRailCollapsed && <span className="truncate">Quick jump...</span>}
            </span>
            {!isRailCollapsed && (
              <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#EAE4D7] border border-[#111317]/15 font-mono text-xs text-[#4B5260]">
                <Command className="w-3 h-3" />K
              </kbd>
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Governance navigation" className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
          {navItems.map((item) => (
            <RailItemButton
              key={item.id}
              item={item}
              isActive={activeTab === item.id}
              collapsed={isRailCollapsed}
              sig={sig}
              onClick={() => handleSelectTab(item.id)}
            />
          ))}
        </nav>

        {/* Bottom Docks: Health + Staff Account Menu */}
        <div className="px-3 py-3 border-t border-[#111317]/15 space-y-2 shrink-0 bg-[#F3EFE6]">
          {/* Range & DB Health Dock */}
          <div className="relative">
            <button
              ref={activeHealthTriggerRef}
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                setHealthMenuOpen((prev) => !prev);
              }}
              aria-expanded={isMenuActiveForRail && healthMenuOpen}
              aria-label="Server and range health status"
              className={[
                'cf-tactile-press w-full h-9 rounded-md border border-[#111317]/15 bg-[#FAF8F3] hover:bg-[#EAE4D7]/70 flex items-center text-xs font-mono text-[#111317]',
                isRailCollapsed ? 'justify-center px-0' : 'justify-between px-2.5 gap-2',
              ].join(' ')}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <span
                  className={[
                    'w-2 h-2 rounded-full shrink-0',
                    overallOnline ? 'bg-[#047857]' : 'bg-[#B45309]',
                  ].join(' ')}
                />
                {!isRailCollapsed && (
                  <span className="truncate font-semibold">
                    {overallOnline ? 'All Systems Online' : 'Check Engine Health'}
                  </span>
                )}
              </span>
              {!isRailCollapsed && <Database className="w-3.5 h-3.5 text-[#4B5260] shrink-0" />}
            </button>

            <OriginAwareMenu
              open={isMenuActiveForRail && healthMenuOpen}
              onClose={() => setHealthMenuOpen(false)}
              anchorRef={activeHealthTriggerRef}
              origin="bottom-left"
              ariaLabel="Infrastructure health summary"
              className="w-64 p-3 space-y-2.5"
            >
              <div className="text-xs font-mono font-bold text-[#111317] uppercase tracking-wider">
                Live Infrastructure Status
              </div>
              <div className="space-y-1.5 text-xs font-mono">
                <div className="flex items-center justify-between">
                  <span className="text-[#4B5260]">PostgreSQL DB</span>
                  <span className={dbOk ? 'text-[#047857] font-semibold' : 'text-[#B42318] font-semibold'}>
                    {dbOk ? 'CONNECTED' : 'DEGRADED'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#4B5260]">Classic Web :8081</span>
                  <span className={`${getRangeStateLabel(health.dvwa).cls} font-semibold`}>
                    {getRangeStateLabel(health.dvwa).label}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#4B5260]">Modern API :8082</span>
                  <span className={`${getRangeStateLabel(health.modern).cls} font-semibold`}>
                    {getRangeStateLabel(health.modern).label}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#4B5260]">AI &amp; Agents :8083</span>
                  <span className={`${getRangeStateLabel(health.ai).cls} font-semibold`}>
                    {getRangeStateLabel(health.ai).label}
                  </span>
                </div>
              </div>
              <div className="pt-2 border-t border-[#111317]/15 text-xs font-mono text-[#4B5260] truncate">
                Origin: {resolvedApi}
              </div>
            </OriginAwareMenu>
          </div>

          {/* Account Dock */}
          <div className="relative">
            <button
              ref={activeAccountTriggerRef}
              type="button"
              onClick={() => {
                setHealthMenuOpen(false);
                setAccountMenuOpen((prev) => !prev);
              }}
              aria-expanded={isMenuActiveForRail && accountMenuOpen}
              aria-label="Open staff account menu"
              className={[
                'cf-tactile-press w-full rounded-md border border-[#111317]/20 bg-[#FAF8F3] hover:bg-[#EAE4D7]/70 flex items-center text-left',
                isRailCollapsed ? 'h-10 justify-center px-0' : 'px-2.5 py-2 justify-between gap-2',
              ].join(' ')}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <span
                  className={[
                    'w-7 h-7 rounded-md border flex items-center justify-center text-xs font-mono font-bold shrink-0',
                    sig.avatarClass,
                  ].join(' ')}
                >
                  {getInitials(user)}
                </span>
                {!isRailCollapsed && (
                  <span className="min-w-0">
                    <span className="block text-[13px] font-bold text-[#111317] truncate">
                      {user?.username || 'Staff'}
                    </span>
                    <span className="block text-xs font-mono text-[#4B5260] truncate">
                      12h session active
                    </span>
                  </span>
                )}
              </span>
              {!isRailCollapsed && <CaretUpDown className="w-3.5 h-3.5 text-[#4B5260] shrink-0" />}
            </button>

            <OriginAwareMenu
              open={isMenuActiveForRail && accountMenuOpen}
              onClose={() => setAccountMenuOpen(false)}
              anchorRef={activeAccountTriggerRef}
              origin="bottom-left"
              ariaLabel="Staff account actions"
              className="w-56 p-1.5 space-y-1"
            >
              <div className="px-2.5 py-2 border-b border-[#111317]/10">
                <div className="text-xs font-bold text-[#111317] truncate">{user?.username}</div>
                <div className="text-xs font-mono text-[#4B5260] truncate">{user?.email}</div>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleSelectTab('profile')}
                className="w-full px-2.5 py-2 rounded text-left text-[13px] font-medium text-[#111317] hover:bg-[#EAE4D7] flex items-center gap-2"
              >
                <User className="w-4 h-4 text-[#4B5260]" />
                <span>Account &amp; Password</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleSelectTab('settings')}
                className="w-full px-2.5 py-2 rounded text-left text-[13px] font-medium text-[#111317] hover:bg-[#EAE4D7] flex items-center gap-2"
              >
                <Gear className="w-4 h-4 text-[#4B5260]" />
                <span>Console Preferences</span>
              </button>
              <div className="pt-1 border-t border-[#111317]/10">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeMobileDrawer();
                    onSignOut?.();
                  }}
                  className="w-full px-2.5 py-2 rounded text-left text-[13px] font-semibold text-[#B42318] hover:bg-[#D92D20]/10 flex items-center gap-2"
                >
                  <SignOut className="w-4 h-4" />
                  <span>Sign Out (:8443)</span>
                </button>
              </div>
            </OriginAwareMenu>
          </div>
        </div>
      </div>
    );
  };

  useFocusTrap({
    open: mobileMenuOpen && !paletteOpen,
    containerRef: mobileDrawerRef,
    onClose: closeMobileDrawer,
  });

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex flex-col lg:flex-row font-sans lg:overflow-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-3 focus:py-2 focus:rounded focus:bg-[#111317] focus:text-[#FAF8F3] focus:text-xs focus:font-mono focus:font-semibold"
      >
        Skip to main content
      </a>
      {/* Desktop Collapsible Left Rail (uses transform/opacity without squishing text) */}
      <aside
        className={[
          'hidden lg:flex flex-col shrink-0 bg-[#EAE4D7]/55 border-r border-[#111317]/15 overflow-visible z-30',
          collapsed ? 'w-[68px]' : 'w-[244px]',
        ].join(' ')}
      >
        {railContent(false)}
      </aside>

      {/* Mobile Compact Header + Slide-Over Navigation */}
      <div className="lg:hidden px-4 py-3 border-b border-[#111317]/15 bg-[#FAF8F3] flex items-center justify-between gap-3 shrink-0">
        <div className="inline-flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={openMobileDrawer}
            aria-label="Open navigation drawer"
            className="cf-tactile-press p-1.5 rounded-md border border-[#111317]/20 bg-[#F3EFE6] text-[#111317]"
          >
            <SidebarSimple className="w-4 h-4" weight="bold" />
          </button>
          <BrandMark size={22} accent={sig.brandAccent} />
          <span className="text-xs font-mono font-bold uppercase tracking-wider truncate">
            {sig.badgeText}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          aria-label="Quick jump"
          className="cf-tactile-press px-2.5 py-1.5 rounded-md border border-[#111317]/20 bg-[#F3EFE6] text-xs font-mono inline-flex items-center gap-1.5"
        >
          <Cube className="w-3.5 h-3.5" />
          <span>Jump</span>
        </button>
      </div>

      {mobileMenuOpen && (
        <div
          ref={mobileDrawerRef}
          className="lg:hidden fixed inset-0 z-50 flex bg-[#111317]/50"
          role="dialog"
          aria-modal="true"
          aria-label="Governance mobile navigation"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeMobileDrawer();
          }}
        >
          <div className="w-72 max-w-[85vw] h-full bg-[#F3EFE6] border-r border-[#111317]/20 flex flex-col">
            {railContent(true)}
          </div>
        </div>
      )}

      {/* Main Content Stage */}
      <main
        id="main-content"
        tabIndex={-1}
        ref={mainRef}
        className="flex-1 min-w-0 lg:overflow-y-auto px-4 py-5 sm:px-6 lg:px-8 lg:py-6 focus:outline-none"
      >
        <div className="max-w-[1360px] mx-auto">{children}</div>
      </main>

      <CommandPaletteModal
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        placeholder="Jump to page, instructor, student, or lab..."
        groups={resolvedGroups}
      />
    </div>
  );
}
