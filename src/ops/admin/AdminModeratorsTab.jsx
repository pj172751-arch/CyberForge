import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  ArrowsClockwise,
  CheckCircle,
  Eye,
  EyeSlash,
  Key,
  MagnifyingGlass,
  Plus,
  ShieldCheck,
  Sword,
  Target,
  UserPlus,
  UsersThree,
} from '@phosphor-icons/react';
import { apiFetch } from '../../shared/api/client';
import { formatShortDate, formatUtcTimestamp, getInitials, utf8ByteLength } from '../../shared/utils/formatters';
import {
  AlertBanner,
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Select,
  SkeletonRows,
} from '../../components/ui/primitives';
import { PaginationBar, SlideOverInspector } from '../../components/ui/spells';
import { HoldToConfirmButton } from '../../components/ui/microSpells';
import { ENGINE_META, OPS_PAGE_SIZE, generateSecurePassphrase } from '../opsUtils';

const EMPTY_FORM = { username: '', email: '', password: '' };

export default function AdminModeratorsTab({
  moderators = [],
  stats,
  loading,
  compactTables = false,
  openCreateSignal = 0,
  onRefresh,
  pushToast,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const inspectParam = Number(searchParams.get('inspect') || 0);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState('create'); // 'create' | 'dossier'
  const [selectedMod, setSelectedMod] = useState(null);
  const [dossier, setDossier] = useState(null);
  const [loadingDossier, setLoadingDossier] = useState(false);
  const [dossierError, setDossierError] = useState('');

  const [formState, setFormState] = useState(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [assigningId, setAssigningId] = useState('');
  const mountedRef = useRef(true);
  const handledOpenIdRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadDossier = useCallback(async (modId) => {
    setLoadingDossier(true);
    setDossierError('');
    try {
      const data = await apiFetch(`/api/moderators/${modId}/dossier`);
      setDossier(data);
    } catch (err) {
      setDossierError(err?.message || 'Unable to load instructor dossier.');
    } finally {
      setLoadingDossier(false);
    }
  }, []);

  const openCreateDrawer = useCallback(() => {
    setSelectedMod(null);
    setDossier(null);
    setFormState(EMPTY_FORM);
    setShowPassword(false);
    setFormError('');
    setDrawerMode('create');
    setDrawerOpen(true);
  }, []);

  const openDossierDrawer = useCallback(
    (mod) => {
      setSelectedMod(mod);
      setFormState({ username: mod.username || '', email: mod.email || '', password: '' });
      setShowPassword(false);
      setFormError('');
      setDrawerMode('dossier');
      setDrawerOpen(true);
      loadDossier(mod.moderator_id);
    },
    [loadDossier]
  );

  useEffect(() => {
    if (openCreateSignal <= 0) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (active) openCreateDrawer();
    });
    return () => {
      active = false;
    };
  }, [openCreateSignal, openCreateDrawer]);

  useEffect(() => {
    if (!inspectParam) {
      handledOpenIdRef.current = null;
      return;
    }
    if (!moderators.length || handledOpenIdRef.current === inspectParam) return;
    const match = moderators.find((m) => m.moderator_id === inspectParam);
    if (!match) return;
    handledOpenIdRef.current = inspectParam;
    queueMicrotask(() => {
      if (!mountedRef.current) return;
      openDossierDrawer(match);
    });
  }, [inspectParam, moderators, openDossierDrawer]);

  const maxWorkload = useMemo(() => {
    if (!moderators.length) return 1;
    return Math.max(1, ...moderators.map((m) => (m.challenges_count || 0) + (m.accounts_managed || 0)));
  }, [moderators]);

  const filteredModerators = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    const list = moderators.filter((m) => {
      if (!term) return true;
      return (
        m.username?.toLowerCase().includes(term) ||
        m.email?.toLowerCase().includes(term) ||
        String(m.moderator_id).includes(term)
      );
    });
    const sorted = [...list];
    if (sortBy === 'challenges') {
      sorted.sort((a, b) => (b.challenges_count || 0) - (a.challenges_count || 0));
    } else if (sortBy === 'trainees') {
      sorted.sort((a, b) => (b.accounts_managed || 0) - (a.accounts_managed || 0));
    } else {
      sorted.sort((a, b) => (b.moderator_id || 0) - (a.moderator_id || 0));
    }
    return sorted;
  }, [moderators, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredModerators.length / OPS_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * OPS_PAGE_SIZE;
    return filteredModerators.slice(start, start + OPS_PAGE_SIZE);
  }, [filteredModerators, safePage]);

  async function handleSaveModerator(event) {
    event.preventDefault();
    setFormError('');

    const username = formState.username.trim();
    const email = formState.email.trim().toLowerCase();
    const password = formState.password;

    if (username.length < 2) {
      setFormError('Username must be at least 2 characters.');
      return;
    }
    if (!email || !email.includes('@')) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (drawerMode === 'create' || password) {
      if (password.length < 10) {
        setFormError('Password must be at least 10 characters with a letter and number/symbol.');
        return;
      }
      if (utf8ByteLength(password) > 72) {
        setFormError('Password must be at most 72 UTF-8 bytes.');
        return;
      }
    }

    setSaving(true);
    try {
      if (drawerMode === 'create') {
        await apiFetch('/api/moderators', {
          method: 'POST',
          body: { username, email, password },
        });
        pushToast?.({ variant: 'success', title: 'Instructor Deployed', message: `Provisioned "${username}".` });
        setDrawerOpen(false);
      } else if (selectedMod) {
        await apiFetch(`/api/moderators/${selectedMod.moderator_id}`, {
          method: 'PUT',
          body: { username, email, ...(password ? { password } : {}) },
        });
        pushToast?.({ variant: 'success', title: 'Instructor Updated', message: `Saved changes for "${username}".` });
        await loadDossier(selectedMod.moderator_id);
      }
      await onRefresh?.();
    } catch (err) {
      setFormError(err?.message || 'Unable to save instructor.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAssignTrainee(role, traineeId, username) {
    if (!selectedMod?.moderator_id) return;
    const key = `${role}-${traineeId}`;
    setAssigningId(key);
    try {
      const endpoint = role === 'attacker' ? `/api/attackers/${traineeId}` : `/api/defenders/${traineeId}`;
      await apiFetch(endpoint, {
        method: 'PUT',
        body: { moderator_id: selectedMod.moderator_id },
      });
      pushToast?.({
        variant: 'success',
        title: 'Student Assigned',
        message: `Assigned ${username} to ${selectedMod.username}'s cohort.`,
      });
      await Promise.all([loadDossier(selectedMod.moderator_id), onRefresh?.()]);
    } catch (err) {
      setDossierError(err?.message || 'Failed to assign student.');
    } finally {
      setAssigningId('');
    }
  }

  async function handleRevokeModerator() {
    if (!selectedMod?.moderator_id) return;
    setSaving(true);
    setFormError('');
    try {
      await apiFetch(`/api/moderators/${selectedMod.moderator_id}`, { method: 'DELETE' });
      pushToast?.({
        variant: 'success',
        title: 'Instructor Revoked',
        message: `Removed "${selectedMod.username}". Students & labs remain safe in Unassigned pool.`,
      });
      setDrawerOpen(false);
      await onRefresh?.();
    } catch (err) {
      setFormError(err?.message || 'Failed to revoke instructor.');
    } finally {
      setSaving(false);
    }
  }

  const cellPad = compactTables ? 'py-2.5 px-4' : 'py-3.5 px-4';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#047857] font-semibold">
            Staff Deployment &amp; Cohort Assignment
          </p>
          <h1 className="font-editorial font-normal text-3xl sm:text-[34px] text-[#111317] leading-tight text-balance">
            Staff &amp; Instructors
          </h1>
          <p className="text-[14px] text-[#4B5260] mt-1 text-pretty">
            Deploy new instructors, inspect their classroom workload, and assign unassigned learners.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="amber">{stats?.unassigned_trainees_count ?? 0} Unassigned Students</Badge>
          <Button variant="primary" size="sm" onClick={openCreateDrawer}>
            <Plus className="w-4 h-4" weight="bold" />
            <span>Deploy Instructor</span>
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <MagnifyingGlass className="w-4 h-4 text-[#4B5260] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Filter instructors by username, email, or ID..."
            aria-label="Filter instructors"
            className="w-full h-9 pl-9 pr-3 text-[14px] bg-[#F3EFE6] border border-[#111317]/20 rounded-md focus:outline-none focus:border-[#111317]"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-[#4B5260]">Sort:</span>
          <Select
            aria-label="Sort instructors"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className="h-9 text-[13px] w-44"
          >
            <option value="newest">Newest Provisioned</option>
            <option value="trainees">Most Students</option>
            <option value="challenges">Most Labs</option>
          </Select>
        </div>
      </div>

      {/* Sticky Header Staff Table */}
      {loading && moderators.length === 0 ? (
        <SkeletonRows rows={5} columns={5} />
      ) : filteredModerators.length === 0 ? (
        <EmptyState
          icon={UsersThree}
          title="No instructors match your filter"
          description="Deploy a range instructor to oversee Red & Blue cohorts and author custom labs."
          action={
            <Button variant="primary" size="sm" onClick={openCreateDrawer}>
              <Plus className="w-4 h-4" />
              <span>Deploy First Instructor</span>
            </Button>
          }
        />
      ) : (
        <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden">
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#EAE4D7] border-b border-[#111317]/15 text-xs font-mono uppercase tracking-wider text-[#4B5260]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Instructor</th>
                  <th className="py-3 px-4 font-semibold">Students Managed</th>
                  <th className="py-3 px-4 font-semibold">Authored Labs</th>
                  <th className="py-3 px-4 font-semibold">Workload</th>
                  <th className="py-3 px-4 font-semibold">Provisioned</th>
                  <th className="py-3 px-4 text-right font-semibold sticky right-0 bg-[#EAE4D7]">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111317]/10 text-[14px]">
                {paginated.map((mod) => {
                  const workload = (mod.challenges_count || 0) + (mod.accounts_managed || 0);
                  const pct = Math.min(100, Math.round((workload / maxWorkload) * 100));
                  return (
                    <tr key={mod.moderator_id} className="hover:bg-[#EAE4D7]/35 transition-colors">
                      <td className={cellPad}>
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-md bg-[#B45309]/10 border border-[#B45309]/35 flex items-center justify-center text-xs font-mono font-bold text-[#92400E] shrink-0">
                            {getInitials(mod)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-[#111317] truncate">
                              {mod.username}{' '}
                              <span className="font-mono text-xs font-normal text-[#4B5260]">
                                #{mod.moderator_id}
                              </span>
                            </div>
                            <div className="text-xs text-[#4B5260] truncate">{mod.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className={`${cellPad} font-mono tabular-nums font-semibold text-[#111317]`}>
                        {mod.accounts_managed ?? 0}
                      </td>
                      <td className={`${cellPad} font-mono tabular-nums font-semibold text-[#111317]`}>
                        {mod.challenges_count ?? 0}
                      </td>
                      <td className={cellPad}>
                        <div className="w-28 space-y-1">
                          <div className="h-2 rounded-full bg-[#EAE4D7] overflow-hidden">
                            <div className="h-full bg-[#B45309] rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs font-mono text-[#4B5260] tabular-nums">{workload} items</span>
                        </div>
                      </td>
                      <td className={`${cellPad} text-xs font-mono text-[#4B5260] whitespace-nowrap`}>
                        {formatShortDate(mod.created_at)}
                      </td>
                      <td className={`${cellPad} text-right sticky right-0 bg-[#FAF8F3]/95`}>
                        <Button variant="secondary" size="sm" onClick={() => openDossierDrawer(mod)}>
                          Open Dossier
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-[#111317]/15 bg-[#EAE4D7]/35">
            <PaginationBar
              page={safePage}
              totalPages={totalPages}
              totalItems={filteredModerators.length}
              pageSize={OPS_PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}

      {/* Create / Instructor Dossier Slide-Over */}
      <SlideOverInspector
        open={drawerOpen}
        onClose={() => {
          if (saving) return;
          setDrawerOpen(false);
          if (searchParams.has('inspect')) {
            const next = new URLSearchParams(searchParams);
            next.delete('inspect');
            setSearchParams(next, { replace: true });
            handledOpenIdRef.current = null;
          }
        }}
        title={drawerMode === 'create' ? 'Deploy New Instructor' : `Instructor Dossier · ${selectedMod?.username || ''}`}
        subtitle={
          drawerMode === 'create'
            ? 'Provision a Range Director account scoped to Ops Plane (:8443).'
            : `ID #${selectedMod?.moderator_id} · Created ${formatUtcTimestamp(selectedMod?.created_at)}`
        }
        badge={<Badge variant="amber">INSTRUCTOR</Badge>}
      >
        <div className="space-y-6">
          {formError && <AlertBanner variant="error" message={formError} onDismiss={() => setFormError('')} />}
          {dossierError && (
            <AlertBanner variant="error" message={dossierError} onDismiss={() => setDossierError('')} />
          )}

          {/* Section 1: Credentials & Profile Form */}
          <form onSubmit={handleSaveModerator} className="space-y-3.5 pb-5 border-b border-[#111317]/15">
            <div className="text-xs font-mono uppercase tracking-wider font-bold text-[#4B5260]">
              {drawerMode === 'create' ? 'Account Details' : 'Update Instructor Account'}
            </div>

            <Field label="Username" htmlFor="cf-mod-username" required>
              <Input
                id="cf-mod-username"
                value={formState.username}
                onChange={(e) => setFormState((prev) => ({ ...prev, username: e.target.value }))}
                placeholder="instructor_lead_02"
                required
              />
            </Field>

            <Field label="Staff Email" htmlFor="cf-mod-email" required>
              <Input
                id="cf-mod-email"
                type="email"
                value={formState.email}
                onChange={(e) => setFormState((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="instructor@cyberforge.dev"
                required
              />
            </Field>

            <Field
              label={drawerMode === 'create' ? 'Initial Password' : 'Reset Password (optional)'}
              htmlFor="cf-mod-pw"
              hint="Minimum 10 chars, mixed case + number/symbol."
              required={drawerMode === 'create'}
            >
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Input
                    id="cf-mod-pw"
                    type={showPassword ? 'text' : 'password'}
                    value={formState.password}
                    onChange={(e) => setFormState((prev) => ({ ...prev, password: e.target.value }))}
                    placeholder={drawerMode === 'create' ? 'Generate or type passphrase' : 'Leave blank to keep unchanged'}
                    className="pr-10"
                    required={drawerMode === 'create'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4B5260] hover:text-[#111317]"
                  >
                    {showPassword ? <EyeSlash className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const generated = generateSecurePassphrase(16);
                    setFormState((prev) => ({ ...prev, password: generated }));
                    setShowPassword(true);
                  }}
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Generate</span>
                </Button>
              </div>
            </Field>

            <div className="pt-2 flex justify-end">
              <Button type="submit" variant="primary" size="sm" loading={saving}>
                <span>{drawerMode === 'create' ? 'Deploy Instructor' : 'Save Updates'}</span>
              </Button>
            </div>
          </form>

          {/* Section 2: Dossier Breakdown + 1-Click Unassigned Cohort Assignment */}
          {drawerMode === 'dossier' && (
            <>
              <div className="space-y-3 pb-5 border-b border-[#111317]/15">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider font-bold text-[#4B5260]">
                    Assigned Cohort &amp; Authored Labs
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => selectedMod && loadDossier(selectedMod.moderator_id)}
                    loading={loadingDossier}
                  >
                    <ArrowsClockwise className="w-3.5 h-3.5" />
                  </Button>
                </div>

                {loadingDossier && !dossier ? (
                  <p className="text-xs font-mono text-[#4B5260]">Loading instructor dossier...</p>
                ) : dossier ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2.5 rounded bg-[#F3EFE6] border border-[#111317]/15">
                        <div className="text-lg font-bold font-mono text-[#D92D20]">
                          {dossier.assigned_attackers_count}
                        </div>
                        <div className="text-xs text-[#4B5260]">Red Team</div>
                      </div>
                      <div className="p-2.5 rounded bg-[#F3EFE6] border border-[#111317]/15">
                        <div className="text-lg font-bold font-mono text-[#1E40AF]">
                          {dossier.assigned_defenders_count}
                        </div>
                        <div className="text-xs text-[#4B5260]">Blue Team</div>
                      </div>
                      <div className="p-2.5 rounded bg-[#F3EFE6] border border-[#111317]/15">
                        <div className="text-lg font-bold font-mono text-[#111317]">
                          {dossier.authored_challenges?.length || 0}
                        </div>
                        <div className="text-xs text-[#4B5260]">Custom Labs</div>
                      </div>
                    </div>

                    {/* Assign Unassigned Students */}
                    {(dossier.unassigned_attackers_count > 0 || dossier.unassigned_defenders_count > 0) && (
                      <div className="rounded-md bg-[#F3EFE6] border border-[#111317]/15 p-3 space-y-2.5">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#111317]">
                          <UserPlus className="w-4 h-4 text-[#047857]" />
                          <span>Assign Unassigned Students Here</span>
                        </div>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {(dossier.unassigned_attackers || []).map((att) => (
                            <div
                              key={`un-att-${att.id}`}
                              className="flex items-center justify-between gap-2 text-xs bg-[#FAF8F3] px-2.5 py-1.5 rounded border border-[#111317]/10"
                            >
                              <span className="inline-flex items-center gap-1.5 font-medium truncate">
                                <Sword className="w-3.5 h-3.5 text-[#D92D20] shrink-0" />
                                <span className="truncate">{att.username}</span>
                              </span>
                              <Button
                                size="sm"
                                variant="secondary"
                                loading={assigningId === `attacker-${att.id}`}
                                onClick={() => handleAssignTrainee('attacker', att.id, att.username)}
                              >
                                Assign
                              </Button>
                            </div>
                          ))}
                          {(dossier.unassigned_defenders || []).map((def) => (
                            <div
                              key={`un-def-${def.id}`}
                              className="flex items-center justify-between gap-2 text-xs bg-[#FAF8F3] px-2.5 py-1.5 rounded border border-[#111317]/10"
                            >
                              <span className="inline-flex items-center gap-1.5 font-medium truncate">
                                <ShieldCheck className="w-3.5 h-3.5 text-[#1E40AF] shrink-0" />
                                <span className="truncate">{def.username}</span>
                              </span>
                              <Button
                                size="sm"
                                variant="secondary"
                                loading={assigningId === `defender-${def.id}`}
                                onClick={() => handleAssignTrainee('defender', def.id, def.username)}
                              >
                                Assign
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Authored Challenges */}
                    {dossier.authored_challenges?.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-[#111317] flex items-center gap-1.5">
                          <Target className="w-3.5 h-3.5 text-[#B45309]" />
                          <span>Custom Labs Built ({dossier.authored_challenges.length})</span>
                        </div>
                        <div className="space-y-1">
                          {dossier.authored_challenges.slice(0, 6).map((ch) => {
                            const eng = ENGINE_META[ch.target_engine] || ENGINE_META.dvwa;
                            return (
                              <div
                                key={ch.challenge_id}
                                className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded bg-[#F3EFE6] border border-[#111317]/10"
                              >
                                <span className="font-medium text-[#111317] truncate">{ch.title}</span>
                                <Badge variant={eng.badgeVariant}>{eng.shortLabel}</Badge>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Recent Governance Trail */}
                    {dossier.recent_governance_actions?.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-[#111317] flex items-center gap-1.5">
                          <CheckCircle className="w-3.5 h-3.5 text-[#047857]" />
                          <span>Recent Audit Trail</span>
                        </div>
                        <div className="space-y-1.5">
                          {dossier.recent_governance_actions.slice(0, 5).map((item) => (
                            <div
                              key={item.alert_id}
                              className="text-xs p-2 rounded bg-[#0E1014] text-[#ECEFF4] font-mono break-words"
                            >
                              {item.message}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Section 3: Pre-consequence Revoke Safeguard (`oil-ux`) */}
              <div className="rounded-lg border border-[#D92D20]/35 bg-[#D92D20]/[0.05] p-4 space-y-3">
                <div className="text-[14px] font-bold text-[#111317]">Revoke Instructor Access</div>
                <p className="text-xs text-[#4B5260] leading-relaxed">
                  Removing <strong>{selectedMod?.username}</strong> unlinks{' '}
                  <strong>{dossier?.assigned_attackers_count ?? 0}</strong> Red Team students,{' '}
                  <strong>{dossier?.assigned_defenders_count ?? 0}</strong> Blue Team students, and{' '}
                  <strong>{dossier?.authored_challenges?.length ?? 0}</strong> labs safely back to the Unassigned pool (nothing is erased).
                </p>
                <HoldToConfirmButton
                  holdMs={1500}
                  variant="danger"
                  disabled={saving}
                  label="Hold 1.5s to Revoke Instructor"
                  holdingLabel="Keep holding to revoke..."
                  onConfirm={handleRevokeModerator}
                />
              </div>
            </>
          )}
        </div>
      </SlideOverInspector>
    </div>
  );
}
