import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  Gear,
  HardDrives,
  Plus,
  ShieldWarning,
  SquaresFour,
  UserCircle,
  UsersThree,
} from '@phosphor-icons/react';
import { apiFetch } from '../../shared/api/client';
import { fetchRagIndexStatus, triggerRagReindex } from '../api/opsApi';
import { getUserPrefs, PREFS_UPDATED_EVENT } from '../../shared/api/sessionSync';
import { adminPathForTab, classifyOpsPath, getOpsDocumentTitle } from '../../utils/opsRoutes';
import { RouteFeedback } from '../../components/ui/RouteFeedback';
import { AlertBanner, SkeletonRows } from '../../components/ui/primitives';
import { TactileToast } from '../../components/ui/spells';
import OpsSidebarShell from '../layout/OpsSidebarShell';
import { parseAuditFilterParam, useOpsToasts } from '../opsUtils';

const OpsAccountPanel = lazy(() => import('../components/OpsAccountPanel'));
const AdminOverviewTab = lazy(() => import('./AdminOverviewTab'));
const AdminModeratorsTab = lazy(() => import('./AdminModeratorsTab'));
const AdminAuditTab = lazy(() => import('./AdminAuditTab'));
const AdminInfrastructureTab = lazy(() => import('./AdminInfrastructureTab'));

export default function AdminWorkspace({ user, onSignOut, onOpenOverview }) {
  const location = useLocation();
  const navigate = useNavigate();

  const routeInfo = useMemo(() => classifyOpsPath(location.pathname, 'admin'), [location.pathname]);
  const activeTab = routeInfo.tab;

  useEffect(() => {
    document.title = getOpsDocumentTitle(location.pathname, 'admin');
  }, [location.pathname]);

  const setActiveTab = useCallback(
    (tab) => {
      const target = adminPathForTab(tab);
      if (location.pathname !== target) navigate(target);
    },
    [navigate, location.pathname]
  );

  const [stats, setStats] = useState(null);
  const [moderators, setModerators] = useState([]);
  const [activity, setActivity] = useState([]);
  const [dbHealth, setDbHealth] = useState({ status: 'checking', database: 'checking' });
  const [rangesHealth, setRangesHealth] = useState({
    dvwa: { status: 'checking' },
    modern: { status: 'checking' },
    ai: { status: 'checking' },
  });
  const [ragStatus, setRagStatus] = useState(null);
  const [ragSyncing, setRagSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [deploySignal, setDeploySignal] = useState(0);

  const [compactTables, setCompactTables] = useState(() => getUserPrefs(user).compactTables);
  const [autoRefresh, setAutoRefresh] = useState(() => getUserPrefs(user).autoRefreshActivity);

  const { toasts, pushToast, dismissToast } = useOpsToasts();

  const syncAdminData = useCallback(
    async ({ notify = false, forceProbe = false } = {}) => {
      setRefreshing(true);
      try {
        const healthPath = forceProbe ? '/health/ranges?force=1' : '/health/ranges';
        const [statsRes, modsRes, actRes, dbRes, rngRes, ragRes] = await Promise.all([
          apiFetch('/api/admin/stats'),
          apiFetch('/api/moderators'),
          apiFetch('/api/activity?event_type=all&limit=120'),
          apiFetch('/health/db').catch(() => ({ status: 'error', database: 'offline' })),
          apiFetch(healthPath).catch(() => ({
            dvwa: { status: 'offline', reachable: false },
            modern: { status: 'offline', reachable: false },
            ai: { status: 'offline', reachable: false },
          })),
          fetchRagIndexStatus(apiFetch).catch(() => null),
        ]);
        setStats(statsRes);
        setModerators(Array.isArray(modsRes) ? modsRes : []);
        setActivity(Array.isArray(actRes) ? actRes : []);
        setDbHealth(dbRes || { status: 'error', database: 'offline' });
        setRangesHealth(rngRes || {});
        if (ragRes) setRagStatus(ragRes);
        setLastSyncedAt(new Date().toISOString());
        setError('');
        if (notify) {
          pushToast({ variant: 'info', title: 'Telemetry Updated', message: 'Stats, staff roster, and audit logs synced.' });
        }
      } catch (err) {
        const msg = err?.message || 'Unable to synchronize Root Admin data.';
        setError(msg);
        if (notify) pushToast({ variant: 'error', title: 'Sync Error', message: msg });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [pushToast]
  );

  const handleSyncRagIndex = useCallback(async () => {
    setRagSyncing(true);
    try {
      const result = await triggerRagReindex(apiFetch, { force: false });
      const nextStatus = await fetchRagIndexStatus(apiFetch).catch(() => null);
      if (nextStatus) setRagStatus(nextStatus);
      pushToast({
        variant: 'success',
        title: 'RAG Index Synced',
        message: `${result?.total_chunks ?? 0} chunks checked (${result?.indexed_new ?? 0} new, ${result?.reused_cached ?? 0} reused).`,
      });
    } catch (err) {
      pushToast({
        variant: err?.status === 409 ? 'warning' : 'error',
        title: err?.status === 409 ? 'Sync Already Running' : 'RAG Sync Failed',
        message: err?.message || 'Unable to sync RAG vector index.',
      });
    } finally {
      setRagSyncing(false);
    }
  }, [pushToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) syncAdminData();
    });
    return () => {
      active = false;
    };
  }, [syncAdminData]);

  useEffect(() => {
    const syncPrefs = () => {
      const next = getUserPrefs(user);
      setCompactTables(next.compactTables);
      setAutoRefresh(next.autoRefreshActivity);
    };
    window.addEventListener(PREFS_UPDATED_EVENT, syncPrefs);
    return () => window.removeEventListener(PREFS_UPDATED_EVENT, syncPrefs);
  }, [user]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') syncAdminData();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, syncAdminData]);

  const navItems = useMemo(
    () => [
      { id: 'overview', label: 'Control Room', icon: SquaresFour },
      { id: 'moderators', label: 'Staff & Instructors', icon: UsersThree, badge: moderators.length },
      {
        id: 'audit',
        label: 'Security Audit Log',
        icon: ShieldWarning,
        badge: (stats?.governance_audits_count || 0) + (stats?.recon_blocked_count || 0) || undefined,
      },
      { id: 'infrastructure', label: 'Servers & Health', icon: HardDrives },
    ],
    [moderators.length, stats?.governance_audits_count, stats?.recon_blocked_count]
  );

  const commandGroups = useMemo(
    () => [
      {
        heading: 'Admin Workspaces',
        items: [
          ...navItems.map((item, idx) => ({
            id: `admin-${item.id}`,
            label: item.label,
            hint: `Switch to ${item.label}`,
            shortcut: String(idx + 1),
            icon: item.icon,
            onSelect: () => setActiveTab(item.id),
          })),
          {
            id: 'admin-profile',
            label: 'Operator Profile & Settings',
            hint: 'Rotate password or adjust console settings',
            icon: UserCircle,
            onSelect: () => setActiveTab('profile'),
          },
          {
            id: 'admin-deploy-mod',
            label: 'Deploy New Instructor',
            hint: 'Provision a new range moderator account',
            icon: Plus,
            onSelect: () => {
              setActiveTab('moderators');
              setDeploySignal((n) => n + 1);
            },
          },
          {
            id: 'admin-settings',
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
          primaryLabel="Return to Control Room"
          onPrimary={() => {
            if (typeof onOpenOverview === 'function') onOpenOverview();
            else navigate('/admin/overview', { replace: true });
          }}
        />
      </div>
    );
  }

  return (
    <OpsSidebarShell
      user={user}
      roleTheme="admin"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      commandGroups={commandGroups}
      onSignOut={onSignOut}
      collapsedStorageKey="cyberforge_admin_sidebar_collapsed"
    >
      {error && activeTab !== 'audit' && (
        <AlertBanner variant="error" message={error} onDismiss={() => setError('')} className="mb-4" />
      )}

      <Suspense fallback={<div className="p-6"><SkeletonRows rows={6} /></div>}>
        {activeTab === 'overview' && (
          <AdminOverviewTab
            stats={stats}
            moderators={moderators}
            recentActivity={activity}
            dbHealth={dbHealth}
            rangesHealth={rangesHealth}
            ragStatus={ragStatus}
            loading={loading}
            refreshing={refreshing}
            onSyncNow={() => syncAdminData({ notify: true, forceProbe: true })}
            onNavigateTab={setActiveTab}
            onNavigateAudit={(filter) => {
              const safe = parseAuditFilterParam(filter);
              const qs = safe === 'all' ? '' : `?filter=${encodeURIComponent(safe)}`;
              navigate(`${adminPathForTab('audit')}${qs}`);
            }}
            onDeployInstructor={() => {
              setActiveTab('moderators');
              setDeploySignal((n) => n + 1);
            }}
            onInspectInstructor={(modId) => {
              if (!modId) return;
              navigate(`${adminPathForTab('moderators')}?inspect=${encodeURIComponent(modId)}`);
            }}
          />
        )}

        {activeTab === 'moderators' && (
          <AdminModeratorsTab
            moderators={moderators}
            stats={stats}
            loading={loading}
            compactTables={compactTables}
            openCreateSignal={deploySignal}
            onRefresh={() => syncAdminData()}
            pushToast={pushToast}
          />
        )}

        {activeTab === 'audit' && (
          <AdminAuditTab
            activity={activity}
            loading={loading}
            error={error}
            compactTables={compactTables}
            pushToast={pushToast}
          />
        )}

        {activeTab === 'infrastructure' && (
          <AdminInfrastructureTab
            dbHealth={dbHealth}
            rangesHealth={rangesHealth}
            ragStatus={ragStatus}
            ragSyncing={ragSyncing}
            onSyncRagIndex={handleSyncRagIndex}
            lastSyncedAt={lastSyncedAt}
            refreshing={refreshing}
            onForceProbe={() => syncAdminData({ notify: true, forceProbe: true })}
          />
        )}

        {(activeTab === 'profile' || activeTab === 'settings') && (
          <OpsAccountPanel
            user={user}
            section={activeTab}
            onSectionChange={setActiveTab}
            onAccountDeleted={onSignOut}
            stats={[
              { label: 'Instructors', value: stats?.moderators_count ?? moderators.length, accent: 'amber' },
              { label: 'Students', value: (stats?.attackers_count || 0) + (stats?.defenders_count || 0), accent: 'green' },
              { label: 'Labs Live', value: stats?.challenges_count ?? 0, accent: 'blue' },
              { label: 'Audit Records', value: stats?.governance_audits_count ?? 0, accent: 'default' },
            ]}
          />
        )}
      </Suspense>

      <TactileToast toasts={toasts} onDismiss={dismissToast} />
    </OpsSidebarShell>
  );
}
