import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import {
  ChartBar,
  Gear,
  Plus,
  Pulse,
  ShieldCheck,
  SquaresFour,
  Sword,
  Target,
  UserCircle,
} from '@phosphor-icons/react';
import { apiFetch } from '../../shared/api/client';
import { getUserPrefs, PREFS_UPDATED_EVENT, saveUserPrefs } from '../../shared/api/sessionSync';
import { downloadAuthenticatedCsv, exportActivityCsvUrl } from '../api/opsApi';
import { classifyOpsPath, getOpsDocumentTitle, moderatorPathForTab } from '../../utils/opsRoutes';
import { RouteFeedback } from '../../components/ui/RouteFeedback';
import { AlertBanner, SkeletonRows } from '../../components/ui/primitives';
import { TactileToast } from '../../components/ui/spells';
import OpsSidebarShell from '../layout/OpsSidebarShell';
import { parseActivityTypeParam, parsePositiveIntParam, useOpsToasts } from '../opsUtils';

const OpsAccountPanel = lazy(() => import('../components/OpsAccountPanel'));
const ModeratorOverviewTab = lazy(() => import('./ModeratorOverviewTab'));
const ModeratorReadinessTab = lazy(() => import('./ModeratorReadinessTab'));
const ModeratorChallengesTab = lazy(() => import('./ModeratorChallengesTab'));
const ModeratorAttackersTab = lazy(() => import('./ModeratorAttackersTab'));
const ModeratorDefendersTab = lazy(() => import('./ModeratorDefendersTab'));
const ModeratorActivityTab = lazy(() => import('./ModeratorActivityTab'));

export default function ModeratorWorkspace({ user, onSignOut, onOpenOverview }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const routeInfo = useMemo(
    () => classifyOpsPath(location.pathname, 'moderator'),
    [location.pathname]
  );
  const activeTab = routeInfo.tab;

  useEffect(() => {
    document.title = getOpsDocumentTitle(location.pathname, 'moderator');
  }, [location.pathname]);

  const setActiveTab = useCallback(
    (tab) => {
      const target = moderatorPathForTab(tab);
      if (location.pathname !== target) navigate(target);
    },
    [navigate, location.pathname]
  );

  const [challenges, setChallenges] = useState([]);
  const [attackers, setAttackers] = useState([]);
  const [defenders, setDefenders] = useState([]);
  const [readiness, setReadiness] = useState([]);
  const [activity, setActivity] = useState([]);

  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  const [newLabSignal, setNewLabSignal] = useState(0);
  const [newAttSignal, setNewAttSignal] = useState(0);
  const [newDefSignal, setNewDefSignal] = useState(0);

  const [compactTables, setCompactTables] = useState(() => getUserPrefs(user).compactTables);
  const [autoPoll, setAutoPoll] = useState(() => getUserPrefs(user).autoRefreshActivity);

  const eventTypeFilter =
    activeTab === 'activity' ? parseActivityTypeParam(searchParams.get('type')) : 'all';
  const rawChallengeParam =
    activeTab === 'activity' ? parsePositiveIntParam(searchParams.get('challenge')) : null;
  const challengeFilter =
    !loading &&
    rawChallengeParam &&
    challenges.some((ch) => ch.challenge_id === rawChallengeParam)
      ? String(rawChallengeParam)
      : '';
  const hasOutOfCohortChallenge =
    activeTab === 'activity' &&
    !loading &&
    !error &&
    searchParams.has('challenge') &&
    !challengeFilter;

  const updateQueryParam = useCallback(
    (key, value) => {
      const next = new URLSearchParams(searchParams);
      if (value == null || value === '') next.delete(key);
      else next.set(key, String(value));
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    if (!hasOutOfCohortChallenge) return;
    updateQueryParam('challenge', null);
  }, [hasOutOfCohortChallenge, updateQueryParam]);

  const setEventTypeFilter = useCallback(
    (nextType) => {
      const safe = parseActivityTypeParam(nextType);
      updateQueryParam('type', safe === 'all' ? null : safe);
    },
    [updateQueryParam]
  );

  const setChallengeFilter = useCallback(
    (nextId) => {
      const safe = parsePositiveIntParam(nextId);
      updateQueryParam('challenge', safe ? String(safe) : null);
    },
    [updateQueryParam]
  );

  const handleInspectLab = useCallback(
    (challengeId) => {
      const safe = parsePositiveIntParam(challengeId);
      if (!safe) return;
      navigate(`${moderatorPathForTab('challenges')}?challenge=${encodeURIComponent(safe)}`);
    },
    [navigate]
  );

  const { toasts, pushToast, dismissToast } = useOpsToasts();

  const buildActivityPath = useCallback(() => {
    const params = new URLSearchParams();
    params.set('event_type', eventTypeFilter || 'all');
    params.set('limit', '120');
    if (challengeFilter) params.set('challenge_id', challengeFilter);
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    return `/api/activity?${params.toString()}`;
  }, [eventTypeFilter, challengeFilter, searchQuery]);

  const syncModeratorData = useCallback(
    async ({ notify = false } = {}) => {
      setSyncing(true);
      try {
        const [chRes, attRes, defRes, readyRes, actRes] = await Promise.all([
          apiFetch('/api/challenges'),
          apiFetch('/api/attackers'),
          apiFetch('/api/defenders'),
          apiFetch('/api/moderator/cohort-readiness').catch(() => ({ challenges: [] })),
          apiFetch(buildActivityPath()),
        ]);
        setChallenges(Array.isArray(chRes) ? chRes : []);
        setAttackers(Array.isArray(attRes) ? attRes : []);
        setDefenders(Array.isArray(defRes) ? defRes : []);
        setReadiness(Array.isArray(readyRes?.challenges) ? readyRes.challenges : []);
        setActivity(Array.isArray(actRes) ? actRes : []);
        setError('');
        if (notify) {
          pushToast({ variant: 'info', title: 'Class Synced', message: 'Rosters, readiness gaps, and live feed refreshed.' });
        }
      } catch (err) {
        const msg = err?.message || 'Unable to sync instructor workspace.';
        setError(msg);
        if (notify) pushToast({ variant: 'error', title: 'Sync Error', message: msg });
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [buildActivityPath, pushToast]
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) syncModeratorData();
    });
    return () => {
      active = false;
    };
  }, [syncModeratorData]);

  useEffect(() => {
    const syncPrefs = () => {
      const next = getUserPrefs(user);
      setCompactTables(next.compactTables);
      setAutoPoll(next.autoRefreshActivity);
    };
    window.addEventListener(PREFS_UPDATED_EVENT, syncPrefs);
    return () => window.removeEventListener(PREFS_UPDATED_EVENT, syncPrefs);
  }, [user]);

  useEffect(() => {
    if (!autoPoll) return undefined;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') syncModeratorData();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [autoPoll, syncModeratorData]);

  const handleToggleAutoPoll = useCallback(
    (next) => {
      setAutoPoll(next);
      saveUserPrefs(user, { autoRefreshActivity: next });
    },
    [user]
  );

  const handleOverviewExportCsv = useCallback(async () => {
    try {
      await downloadAuthenticatedCsv(exportActivityCsvUrl({}), 'cyberforge-class-activity.csv');
      pushToast({ variant: 'success', title: 'Activity CSV Exported', message: 'Downloaded DDE-safe class CSV.' });
    } catch (err) {
      pushToast({ variant: 'error', title: 'CSV Export Failed', message: err?.message || 'Unable to export CSV.' });
    }
  }, [pushToast]);

  const navItems = useMemo(
    () => [
      { id: 'overview', label: 'Class Command', icon: SquaresFour },
      { id: 'readiness', label: 'Skill Gaps', icon: ChartBar, badge: readiness.length || undefined },
      { id: 'challenges', label: 'Lab Studio', icon: Target, badge: challenges.length },
      { id: 'attackers', label: 'Red Team', icon: Sword, badge: attackers.length },
      { id: 'defenders', label: 'Blue Team', icon: ShieldCheck, badge: defenders.length },
      { id: 'activity', label: 'Live Feed & CSV', icon: Pulse, badge: activity.length },
    ],
    [readiness.length, challenges.length, attackers.length, defenders.length, activity.length]
  );

  const commandGroups = useMemo(
    () => [
      {
        heading: 'Instructor Views',
        items: [
          ...navItems.map((item, idx) => ({
            id: `mod-${item.id}`,
            label: item.label,
            hint: `Open ${item.label}`,
            shortcut: String(idx + 1),
            icon: item.icon,
            onSelect: () => setActiveTab(item.id),
          })),
          {
            id: 'mod-profile',
            label: 'Operator Profile & Settings',
            icon: UserCircle,
            onSelect: () => setActiveTab('profile'),
          },
          {
            id: 'mod-new-lab',
            label: 'Create New Lab',
            icon: Plus,
            onSelect: () => {
              setActiveTab('challenges');
              setNewLabSignal((n) => n + 1);
            },
          },
          {
            id: 'mod-settings',
            label: 'Console Preferences',
            icon: Gear,
            onSelect: () => setActiveTab('settings'),
          },
        ],
      },
    ],
    [navItems, setActiveTab]
  );

  if (routeInfo.status === 'forbidden' || routeInfo.status === 'not_found') {
    return (
      <div className="min-h-[100dvh] flex flex-col bg-[#F3EFE6]">
        <RouteFeedback
          code={routeInfo.status === 'forbidden' ? 403 : 404}
          requestedPath={location.pathname}
          primaryLabel="Return to Class Command"
          onPrimary={() => {
            if (typeof onOpenOverview === 'function') onOpenOverview();
            else navigate('/moderator/overview', { replace: true });
          }}
        />
      </div>
    );
  }

  return (
    <OpsSidebarShell
      user={user}
      roleTheme="moderator"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      commandGroups={commandGroups}
      onSignOut={onSignOut}
      collapsedStorageKey="cyberforge_mod_sidebar_collapsed"
    >
      {error && activeTab !== 'activity' && (
        <AlertBanner variant="error" message={error} onDismiss={() => setError('')} className="mb-4" />
      )}

      <Suspense fallback={<div className="p-6"><SkeletonRows rows={6} /></div>}>
        {activeTab === 'overview' && (
          <ModeratorOverviewTab
            challenges={challenges}
            attackers={attackers}
            defenders={defenders}
            readiness={readiness}
            activity={activity}
            loading={loading}
            syncing={syncing}
            onSyncNow={() => syncModeratorData({ notify: true })}
            onNavigateTab={setActiveTab}
            onCoachRed={() => navigate(`${moderatorPathForTab('attackers')}?triage=stuck`)}
            onCoachBlue={() => navigate(`${moderatorPathForTab('defenders')}?triage=guidance`)}
            onOpenTelemetryItem={(item) => {
              const qs = new URLSearchParams();
              const safeCid = parsePositiveIntParam(item?.challenge_id);
              if (safeCid && challenges.some((c) => c.challenge_id === safeCid)) {
                qs.set('challenge', String(safeCid));
              }
              const safeType = parseActivityTypeParam(item?.kind);
              if (safeType !== 'all') qs.set('type', safeType);
              const suffix = qs.toString() ? `?${qs.toString()}` : '';
              navigate(`${moderatorPathForTab('activity')}${suffix}`);
            }}
            onDrillReadiness={(preset) => {
              const qs = new URLSearchParams();
              if (preset?.engine && preset.engine !== 'all') qs.set('engine', preset.engine);
              if (preset?.triage && preset.triage !== 'all') qs.set('triage', preset.triage);
              const suffix = qs.toString() ? `?${qs.toString()}` : '';
              navigate(`${moderatorPathForTab('readiness')}${suffix}`);
            }}
            onNewLab={() => {
              setActiveTab('challenges');
              setNewLabSignal((n) => n + 1);
            }}
            onAddAttacker={() => {
              setActiveTab('attackers');
              setNewAttSignal((n) => n + 1);
            }}
            onAddDefender={() => {
              setActiveTab('defenders');
              setNewDefSignal((n) => n + 1);
            }}
            onExportCsv={handleOverviewExportCsv}
          />
        )}

        {activeTab === 'readiness' && (
          <ModeratorReadinessTab
            readiness={readiness}
            onOpenLabActivity={(challengeId) => {
              const safe = parsePositiveIntParam(challengeId);
              const qs = safe ? `?challenge=${encodeURIComponent(safe)}` : '';
              navigate(`${moderatorPathForTab('activity')}${qs}`);
            }}
            onInspectLab={handleInspectLab}
          />
        )}

        {activeTab === 'challenges' && (
          <ModeratorChallengesTab
            user={user}
            challenges={challenges}
            loading={loading}
            compactTables={compactTables}
            openCreateSignal={newLabSignal}
            onRefresh={() => syncModeratorData()}
            pushToast={pushToast}
          />
        )}

        {activeTab === 'attackers' && (
          <ModeratorAttackersTab
            user={user}
            attackers={attackers}
            activity={activity}
            loading={loading}
            compactTables={compactTables}
            openCreateSignal={newAttSignal}
            onRefresh={() => syncModeratorData()}
            pushToast={pushToast}
          />
        )}

        {activeTab === 'defenders' && (
          <ModeratorDefendersTab
            user={user}
            defenders={defenders}
            activity={activity}
            loading={loading}
            compactTables={compactTables}
            openCreateSignal={newDefSignal}
            onRefresh={() => syncModeratorData()}
            pushToast={pushToast}
          />
        )}

        {activeTab === 'activity' && (
          <ModeratorActivityTab
            challenges={challenges}
            attackers={attackers}
            defenders={defenders}
            activity={activity}
            eventTypeFilter={eventTypeFilter}
            onEventTypeChange={setEventTypeFilter}
            challengeFilter={challengeFilter}
            onChallengeFilterChange={setChallengeFilter}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            autoPoll={autoPoll}
            onAutoPollChange={handleToggleAutoPoll}
            loading={loading}
            error={error}
            compactTables={compactTables}
            onInspectLab={handleInspectLab}
            pushToast={pushToast}
          />
        )}

        {(activeTab === 'profile' || activeTab === 'settings') && (
          <OpsAccountPanel
            user={user}
            section={activeTab}
            onSectionChange={setActiveTab}
            onAccountDeleted={onSignOut}
            stats={[
              { label: 'Labs Live', value: challenges.length, accent: 'blue' },
              { label: 'Red Team', value: attackers.length, accent: 'red' },
              { label: 'Blue Team', value: defenders.length, accent: 'teal' },
              { label: 'Feed Items', value: activity.length, accent: 'amber' },
            ]}
          />
        )}
      </Suspense>

      <TactileToast toasts={toasts} onDismiss={dismissToast} />
    </OpsSidebarShell>
  );
}
