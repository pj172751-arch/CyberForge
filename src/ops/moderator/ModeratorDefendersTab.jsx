import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { MagnifyingGlass, Plus, ShieldCheck } from '@phosphor-icons/react';
import { apiFetch } from '../../shared/api/client';
import { formatShortDate, formatUtcTimestamp, getInitials } from '../../shared/utils/formatters';
import { Badge, Button, EmptyState, SkeletonRows } from '../../components/ui/primitives';
import { PaginationBar } from '../../components/ui/spells';
import { TabPillGlide } from '../../components/ui/microSpells';
import { OPS_PAGE_SIZE, parseBlueTriageParam } from '../opsUtils';
import StudentRosterDrawer from './StudentRosterDrawer';

const EMPTY_FORM = { username: '', email: '', password: '' };

const BLUE_TRIAGE = [
  { id: 'all', label: 'All Blue Students' },
  { id: 'guidance', label: 'Needs Guidance' },
  { id: 'idle', label: 'Not Started' },
  { id: 'top', label: 'Top Guardians' },
];

function getBlueRank(score) {
  if (score >= 600) return { label: 'Sentinel', variant: 'green' };
  if (score >= 250) return { label: 'Hardener', variant: 'blue' };
  if (score > 0) return { label: 'Responder', variant: 'amber' };
  return { label: 'Trainee', variant: 'neutral' };
}

export default function ModeratorDefendersTab({
  user,
  defenders = [],
  activity = [],
  loading,
  compactTables = false,
  openCreateSignal = 0,
  onRefresh,
  pushToast,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTriageParam = searchParams.get('triage');
  const triage = parseBlueTriageParam(rawTriageParam);

  useEffect(() => {
    if (!searchParams.has('triage')) return;
    if (triage === 'all' || rawTriageParam !== triage) {
      const next = new URLSearchParams(searchParams);
      if (triage === 'all') next.delete('triage');
      else next.set('triage', triage);
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, triage, rawTriageParam, setSearchParams]);

  const setTriage = (nextVal) => {
    const safe = parseBlueTriageParam(nextVal);
    const next = new URLSearchParams(searchParams);
    if (safe === 'all') next.delete('triage');
    else next.set('triage', safe);
    setSearchParams(next, { replace: true });
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState('create');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [formState, setFormState] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [dossierRows, setDossierRows] = useState([]);
  const [dossierLoading, setDossierLoading] = useState(false);
  const [dossierError, setDossierError] = useState('');

  const verificationStatsByUser = useMemo(() => {
    const map = Object.create(null);
    for (const item of activity) {
      if (item.kind !== 'defense') continue;
      const entry = (map[item.actor] ||= { verified: 0, unverified: 0, traps: 0 });
      if (item.status === 'verified') {
        entry.verified += 1;
      } else {
        entry.unverified += 1;
        if (String(item.title || '').toLowerCase().includes('(medium)')) {
          entry.traps += 1;
        }
      }
    }
    return map;
  }, [activity]);

  const openCreateDrawer = useCallback(() => {
    setSelectedStudent(null);
    setFormState(EMPTY_FORM);
    setFormError('');
    setDossierRows([]);
    setDossierError('');
    setDrawerMode('create');
    setDrawerOpen(true);
  }, []);

  const openDossierDrawer = useCallback(async (student) => {
    setSelectedStudent(student);
    setFormState({ username: student.username || '', email: student.email || '', password: '' });
    setFormError('');
    setDossierRows([]);
    setDossierError('');
    setDrawerMode('dossier');
    setDrawerOpen(true);

    setDossierLoading(true);
    try {
      const rows = await apiFetch(`/api/defenses?defender_id=${student.defender_id}`);
      setDossierRows(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setDossierError(err?.message || 'Unable to load defense history.');
    } finally {
      setDossierLoading(false);
    }
  }, []);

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

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return defenders.filter((d) => {
      const vStats = verificationStatsByUser[d.username];
      const needsGuidance =
        (vStats?.traps || 0) > 0 || ((d.defenses_count || 0) >= 4 && (vStats?.verified || 0) === 0);
      if (triage === 'guidance' && !needsGuidance) return false;
      if (triage === 'idle' && (d.defenses_count || 0) > 0) return false;
      if (triage === 'top' && (d.total_score || 0) < 250) return false;
      if (!q) return true;
      return (
        d.username?.toLowerCase().includes(q) ||
        d.email?.toLowerCase().includes(q) ||
        String(d.defender_id).includes(q)
      );
    });
  }, [defenders, verificationStatsByUser, triage, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / OPS_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * OPS_PAGE_SIZE;
    return filtered.slice(start, start + OPS_PAGE_SIZE);
  }, [filtered, safePage]);

  async function handleSave(validationMsg) {
    if (validationMsg) {
      setFormError(validationMsg);
      return;
    }
    setFormError('');
    setSaving(true);
    const username = formState.username.trim();
    const email = formState.email.trim().toLowerCase();
    const password = formState.password;
    try {
      if (drawerMode === 'create') {
        await apiFetch('/api/defenders', {
          method: 'POST',
          body: { username, email, password, ...(user?.id ? { moderator_id: user.id } : {}) },
        });
        pushToast?.({ variant: 'success', title: 'Blue Student Added', message: `Provisioned "${username}".` });
      } else if (selectedStudent) {
        await apiFetch(`/api/defenders/${selectedStudent.defender_id}`, {
          method: 'PUT',
          body: { username, email, ...(password ? { password } : {}) },
        });
        pushToast?.({ variant: 'success', title: 'Blue Student Updated', message: `Saved "${username}".` });
      }
      setDrawerOpen(false);
      await onRefresh?.();
    } catch (err) {
      setFormError(err?.message || 'Unable to save Blue Team student.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!selectedStudent?.defender_id) return;
    setSaving(true);
    setFormError('');
    try {
      await apiFetch(`/api/defenders/${selectedStudent.defender_id}`, { method: 'DELETE' });
      pushToast?.({ variant: 'success', title: 'Blue Student Removed', message: `Deleted "${selectedStudent.username}".` });
      setDrawerOpen(false);
      await onRefresh?.();
    } catch (err) {
      setFormError(err?.message || 'Unable to remove student.');
    } finally {
      setSaving(false);
    }
  }

  const cellPad = compactTables ? 'py-2.5 px-4' : 'py-3.5 px-4';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#1E40AF] font-semibold">
            Defensive Hardening &amp; Triage Desk
          </p>
          <h1 className="font-editorial font-normal text-3xl sm:text-[34px] text-[#111317] leading-tight text-balance">
            Blue Team Roster
          </h1>
          <p className="text-[14px] text-[#4B5260] mt-1 text-pretty">
            Spot defenders getting tripped by weak Medium blocklists vs. shipping verified root-cause fixes.
          </p>
        </div>

        <Button variant="defender" size="sm" onClick={openCreateDrawer}>
          <Plus className="w-4 h-4" weight="bold" />
          <span>Add Blue Student</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <TabPillGlide
          ariaLabel="Blue team coaching triage"
          activeId={triage}
          onChange={(next) => {
            setTriage(next);
            setPage(1);
          }}
          size="sm"
          tone="defender"
          items={BLUE_TRIAGE}
        />

        <div className="relative w-full lg:w-64">
          <MagnifyingGlass className="w-4 h-4 text-[#4B5260] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search Blue Team student..."
            aria-label="Search Blue Team students"
            className="w-full h-9 pl-9 pr-3 text-[13px] bg-[#F3EFE6] border border-[#111317]/20 rounded-md focus:outline-none focus:border-[#1E40AF]"
          />
        </div>
      </div>

      {loading && defenders.length === 0 ? (
        <SkeletonRows rows={5} columns={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No Blue Team students match this filter"
          description="Provision a defensive student seat or adjust your coaching filter."
          action={
            <Button variant="defender" size="sm" onClick={openCreateDrawer}>
              <span>Add Blue Student</span>
            </Button>
          }
        />
      ) : (
        <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden">
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#EAE4D7] border-b border-[#111317]/15 text-xs font-mono uppercase tracking-wider text-[#4B5260]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Blue Guardian</th>
                  <th className="py-3 px-4 font-semibold">Guardian Rank</th>
                  <th className="py-3 px-4 font-semibold">Verified vs. Unverified</th>
                  <th className="py-3 px-4 font-semibold">Defense Score</th>
                  <th className="py-3 px-4 font-semibold">Joined</th>
                  <th className="py-3 px-4 text-right font-semibold sticky right-0 bg-[#EAE4D7]">Dossier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111317]/10 text-[13px]">
                {paginated.map((d) => {
                  const rank = getBlueRank(d.total_score || 0);
                  const vStats = verificationStatsByUser[d.username];
                  const hasTraps = (vStats?.traps || 0) > 0;
                  return (
                    <tr key={d.defender_id} className="hover:bg-[#EAE4D7]/35 transition-colors">
                      <td className={cellPad}>
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-md bg-[#1E40AF]/10 border border-[#1E40AF]/35 flex items-center justify-center text-xs font-mono font-bold text-[#1E3A8A] shrink-0">
                            {getInitials(d)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-[#111317] truncate flex items-center gap-1.5">
                              <span>{d.username}</span>
                              {d.moderator_id == null && <Badge variant="neutral">Unassigned</Badge>}
                              {hasTraps && <Badge variant="amber">Weak-Fix Trap ({vStats.traps})</Badge>}
                            </div>
                            <div className="text-xs text-[#4B5260] truncate">{d.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className={cellPad}>
                        <Badge variant={rank.variant}>{rank.label}</Badge>
                      </td>
                      <td className={cellPad}>
                        <div className="font-mono tabular-nums font-semibold text-[#111317]">
                          {d.defenses_count ?? 0} total checks
                        </div>
                        <div className="text-xs font-mono text-[#4B5260]">
                          {vStats ? `${vStats.verified} verified · ${vStats.unverified} failed` : 'No recent telemetry'}
                        </div>
                      </td>
                      <td className={`${cellPad} font-mono tabular-nums font-bold text-[#1E3A8A]`}>
                        {d.total_score ?? 0} pts
                      </td>
                      <td className={`${cellPad} text-xs font-mono text-[#4B5260]`}>
                        {formatShortDate(d.created_at)}
                      </td>
                      <td className={`${cellPad} text-right sticky right-0 bg-[#FAF8F3]/95`}>
                        <Button variant="secondary" size="sm" onClick={() => openDossierDrawer(d)}>
                          Inspect Dossier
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
              totalItems={filtered.length}
              pageSize={OPS_PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}

      <StudentRosterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        mode={drawerMode}
        role="defender"
        user={user}
        student={selectedStudent}
        formState={formState}
        onFormChange={setFormState}
        onSave={handleSave}
        onDelete={handleDelete}
        saving={saving}
        error={formError}
        onClearError={() => setFormError('')}
        dossierLoading={dossierLoading}
        dossierError={dossierError}
        dossierRows={dossierRows}
        renderDossierRow={(row) => (
          <div key={row.defense_id} className="p-3 rounded-md bg-[#F3EFE6] border border-[#111317]/15 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#111317] truncate">{row.challenge_title}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <Badge variant={row.verified ? 'green' : 'amber'}>
                  {row.verified ? 'Verified Patch' : 'Unverified / Bypassed'}
                </Badge>
                <span className="font-mono font-semibold text-[#111317]">+{row.score_earned}</span>
              </div>
            </div>
            <div className="text-xs font-mono text-[#4B5260] flex justify-between">
              <span>Applied Tier: {row.security_level_applied}</span>
              <span>{formatUtcTimestamp(row.timestamp)}</span>
            </div>
          </div>
        )}
      />
    </div>
  );
}
