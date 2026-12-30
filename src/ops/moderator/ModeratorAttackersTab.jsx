import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { MagnifyingGlass, Plus, Sword } from '@phosphor-icons/react';
import { apiFetch } from '../../shared/api/client';
import { formatShortDate, formatUtcTimestamp, getInitials } from '../../shared/utils/formatters';
import { Badge, Button, EmptyState, SkeletonRows } from '../../components/ui/primitives';
import { PaginationBar } from '../../components/ui/spells';
import { TabPillGlide } from '../../components/ui/microSpells';
import { OPS_PAGE_SIZE, parseRedTriageParam } from '../opsUtils';
import StudentRosterDrawer from './StudentRosterDrawer';

const EMPTY_FORM = { username: '', email: '', password: '' };

const RED_TRIAGE = [
  { id: 'all', label: 'All Red Students' },
  { id: 'stuck', label: 'Needs Check-in' },
  { id: 'idle', label: 'Not Started' },
  { id: 'top', label: 'Top Performers' },
];

function getRedRank(score) {
  if (score >= 600) return { label: 'Architect', variant: 'red' };
  if (score >= 250) return { label: 'Specialist', variant: 'amber' };
  if (score > 0) return { label: 'Operative', variant: 'blue' };
  return { label: 'Apprentice', variant: 'neutral' };
}

export default function ModeratorAttackersTab({
  user,
  attackers = [],
  activity = [],
  loading,
  compactTables = false,
  openCreateSignal = 0,
  onRefresh,
  pushToast,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTriageParam = searchParams.get('triage');
  const triage = parseRedTriageParam(rawTriageParam);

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
    const safe = parseRedTriageParam(nextVal);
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

  const successRateByUser = useMemo(() => {
    const map = {};
    for (const item of activity) {
      if (item.kind !== 'attempt') continue;
      const entry = (map[item.actor] ||= { total: 0, wins: 0 });
      entry.total += 1;
      if (item.status === 'success') entry.wins += 1;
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
      const rows = await apiFetch(`/api/attempts?attacker_id=${student.attacker_id}`);
      setDossierRows(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setDossierError(err?.message || 'Unable to load exploit attempts.');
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
    return attackers.filter((a) => {
      if (triage === 'stuck' && !((a.attempts_count || 0) >= 5 && (a.total_score || 0) === 0)) {
        return false;
      }
      if (triage === 'idle' && (a.attempts_count || 0) > 0) return false;
      if (triage === 'top' && (a.total_score || 0) < 200) return false;
      if (!q) return true;
      return (
        a.username?.toLowerCase().includes(q) ||
        a.email?.toLowerCase().includes(q) ||
        String(a.attacker_id).includes(q)
      );
    });
  }, [attackers, triage, searchQuery]);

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
        await apiFetch('/api/attackers', {
          method: 'POST',
          body: { username, email, password, ...(user?.id ? { moderator_id: user.id } : {}) },
        });
        pushToast?.({ variant: 'success', title: 'Red Student Added', message: `Provisioned "${username}".` });
      } else if (selectedStudent) {
        await apiFetch(`/api/attackers/${selectedStudent.attacker_id}`, {
          method: 'PUT',
          body: { username, email, ...(password ? { password } : {}) },
        });
        pushToast?.({ variant: 'success', title: 'Red Student Updated', message: `Saved "${username}".` });
      }
      setDrawerOpen(false);
      await onRefresh?.();
    } catch (err) {
      setFormError(err?.message || 'Unable to save Red Team student.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!selectedStudent?.attacker_id) return;
    setSaving(true);
    setFormError('');
    try {
      await apiFetch(`/api/attackers/${selectedStudent.attacker_id}`, { method: 'DELETE' });
      pushToast?.({ variant: 'success', title: 'Red Student Removed', message: `Deleted "${selectedStudent.username}".` });
      setDrawerOpen(false);
      await onRefresh?.();
    } catch (err) {
      setFormError(err?.message || 'Unable to remove student.');
    } finally {
      setSaving(false);
    }
  }

  const stuckCount = attackers.filter((a) => (a.attempts_count || 0) >= 5 && (a.total_score || 0) === 0).length;
  const cellPad = compactTables ? 'py-2.5 px-4' : 'py-3.5 px-4';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#D92D20] font-semibold">
            Offensive Coaching Desk
          </p>
          <h1 className="font-editorial font-normal text-3xl sm:text-[34px] text-[#111317] leading-tight text-balance">
            Red Team Roster
          </h1>
          <p className="text-[14px] text-[#4B5260] mt-1 text-pretty">
            Track offensive operator ranks, exploit accuracy, and open any student dossier to inspect submitted payloads.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {stuckCount > 0 && <Badge variant="amber">{stuckCount} Stuck</Badge>}
          <Button variant="attacker" size="sm" onClick={openCreateDrawer}>
            <Plus className="w-4 h-4" weight="bold" />
            <span>Add Red Student</span>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <TabPillGlide
          ariaLabel="Red team coaching triage"
          activeId={triage}
          onChange={(next) => {
            setTriage(next);
            setPage(1);
          }}
          size="sm"
          tone="attacker"
          items={RED_TRIAGE}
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
            placeholder="Search Red Team student..."
            aria-label="Search Red Team students"
            className="w-full h-9 pl-9 pr-3 text-[13px] bg-[#F3EFE6] border border-[#111317]/20 rounded-md focus:outline-none focus:border-[#D92D20]"
          />
        </div>
      </div>

      {loading && attackers.length === 0 ? (
        <SkeletonRows rows={5} columns={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Sword}
          title="No Red Team students match this filter"
          description="Provision an offensive student account or adjust your coaching filter."
          action={
            <Button variant="attacker" size="sm" onClick={openCreateDrawer}>
              <span>Add Red Student</span>
            </Button>
          }
        />
      ) : (
        <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden">
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#EAE4D7] border-b border-[#111317]/15 text-xs font-mono uppercase tracking-wider text-[#4B5260]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Red Student</th>
                  <th className="py-3 px-4 font-semibold">Operator Rank</th>
                  <th className="py-3 px-4 font-semibold">Attempts / Hit Rate</th>
                  <th className="py-3 px-4 font-semibold">Exploit Score</th>
                  <th className="py-3 px-4 font-semibold">Joined</th>
                  <th className="py-3 px-4 text-right font-semibold sticky right-0 bg-[#EAE4D7]">Dossier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111317]/10 text-[13px]">
                {paginated.map((a) => {
                  const rank = getRedRank(a.total_score || 0);
                  const stats = successRateByUser[a.username];
                  const hitRate =
                    stats && stats.total > 0 ? `${Math.round((stats.wins / stats.total) * 100)}% hits` : '—';
                  const isStuck = (a.attempts_count || 0) >= 5 && (a.total_score || 0) === 0;
                  return (
                    <tr key={a.attacker_id} className="hover:bg-[#EAE4D7]/35 transition-colors">
                      <td className={cellPad}>
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-md bg-[#D92D20]/10 border border-[#D92D20]/35 flex items-center justify-center text-xs font-mono font-bold text-[#B42318] shrink-0">
                            {getInitials(a)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-[#111317] truncate flex items-center gap-1.5">
                              <span>{a.username}</span>
                              {a.moderator_id == null && <Badge variant="neutral">Unassigned</Badge>}
                              {isStuck && <Badge variant="amber">Needs Check-in</Badge>}
                            </div>
                            <div className="text-xs text-[#4B5260] truncate">{a.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className={cellPad}>
                        <Badge variant={rank.variant}>{rank.label}</Badge>
                      </td>
                      <td className={cellPad}>
                        <div className="font-mono tabular-nums font-semibold text-[#111317]">
                          {a.attempts_count ?? 0} attempts
                        </div>
                        <div className="text-xs font-mono text-[#4B5260]">{hitRate}</div>
                      </td>
                      <td className={`${cellPad} font-mono tabular-nums font-bold text-[#B42318]`}>
                        {a.total_score ?? 0} pts
                      </td>
                      <td className={`${cellPad} text-xs font-mono text-[#4B5260]`}>
                        {formatShortDate(a.created_at)}
                      </td>
                      <td className={`${cellPad} text-right sticky right-0 bg-[#FAF8F3]/95`}>
                        <Button variant="secondary" size="sm" onClick={() => openDossierDrawer(a)}>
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
        role="attacker"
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
          <div key={row.attempt_id} className="p-3 rounded-md bg-[#F3EFE6] border border-[#111317]/15 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#111317] truncate">{row.challenge_title}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <Badge variant={row.status === 'success' ? 'green' : 'red'}>{row.status}</Badge>
                <span className="font-mono font-semibold text-[#111317]">+{row.score_earned}</span>
              </div>
            </div>
            <pre className="cf-darkroom rounded px-2.5 py-1.5 text-xs font-mono whitespace-pre-wrap break-all">
              {row.payload_used}
            </pre>
            <div className="text-xs font-mono text-[#4B5260] flex justify-between">
              <span>Tier: {row.target_security_level || 'low'}</span>
              <span>{formatUtcTimestamp(row.timestamp)}</span>
            </div>
          </div>
        )}
      />
    </div>
  );
}
