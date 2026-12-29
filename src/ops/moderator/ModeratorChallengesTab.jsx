import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Lock,
  MagnifyingGlass,
  Plus,
  Sparkle,
  Target,
} from '@phosphor-icons/react';
import { apiFetch } from '../../shared/api/client';
import {
  AlertBanner,
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Select,
  SkeletonRows,
  Textarea,
} from '../../components/ui/primitives';
import { PaginationBar, SlideOverInspector } from '../../components/ui/spells';
import { HoldToConfirmButton, TabPillGlide } from '../../components/ui/microSpells';
import { HairlineDitherVeil } from '../components/HairlinePrimitives';
import {
  ENGINE_META,
  LAB_STARTER_TEMPLATES,
  OPS_PAGE_SIZE,
  parsePositiveIntParam,
  resolveEngineFromRef,
} from '../opsUtils';

const EMPTY_FORM = {
  title: '',
  vulnerability_type: '',
  difficulty: 'Medium',
  dvwa_page_ref: '',
  reference_payload: '',
};

const ENGINE_FILTERS = [
  { id: 'all', label: 'All Engines' },
  { id: 'dvwa', label: 'Classic Web :8081' },
  { id: 'modern', label: 'Modern API :8082' },
  { id: 'ai', label: 'AI & Agents :8083' },
];

export default function ModeratorChallengesTab({
  user,
  challenges = [],
  loading,
  compactTables = false,
  openCreateSignal = 0,
  onRefresh,
  pushToast,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [engineFilter, setEngineFilter] = useState('all');
  const [ownershipFilter, setOwnershipFilter] = useState('all'); // 'all' | 'mine' | 'shared'
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState('create');
  const [selectedLab, setSelectedLab] = useState(null);
  const [formState, setFormState] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const urlChallengeId = parsePositiveIntParam(searchParams.get('challenge'));

  const clearChallengeParam = useCallback(() => {
    if (!searchParams.has('challenge')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('challenge');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const openCreateDrawer = useCallback(() => {
    clearChallengeParam();
    setSelectedLab(null);
    setFormState(EMPTY_FORM);
    setFormError('');
    setDrawerMode('create');
    setDrawerOpen(true);
  }, [clearChallengeParam]);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    clearChallengeParam();
  }, [clearChallengeParam]);

  const openEditDrawer = useCallback(
    (ch, { syncUrl = true } = {}) => {
      setSelectedLab(ch);
      setFormState({
        title: ch.title || '',
        vulnerability_type: ch.vulnerability_type || '',
        difficulty: ch.difficulty || 'Medium',
        dvwa_page_ref: ch.dvwa_page_ref || '',
        reference_payload: ch.reference_payload || '',
      });
      setFormError('');
      setDrawerMode('edit');
      setDrawerOpen(true);
      if (syncUrl && String(searchParams.get('challenge') || '') !== String(ch.challenge_id)) {
        const next = new URLSearchParams(searchParams);
        next.set('challenge', String(ch.challenge_id));
        setSearchParams(next, { replace: true });
      }
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    if (loading || !searchParams.has('challenge')) return undefined;
    if (!urlChallengeId) {
      clearChallengeParam();
      return undefined;
    }
    const matched = challenges.find((ch) => ch.challenge_id === urlChallengeId);
    if (!matched) {
      clearChallengeParam();
      return undefined;
    }
    if (drawerOpen && drawerMode === 'edit' && selectedLab?.challenge_id === matched.challenge_id) {
      return undefined;
    }
    let active = true;
    Promise.resolve().then(() => {
      if (active) openEditDrawer(matched, { syncUrl: false });
    });
    return () => {
      active = false;
    };
  }, [loading, challenges, urlChallengeId, searchParams, drawerOpen, drawerMode, selectedLab?.challenge_id, clearChallengeParam, openEditDrawer]);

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
    return challenges.filter((ch) => {
      const eng = resolveEngineFromRef(ch.dvwa_page_ref);
      if (engineFilter !== 'all' && eng !== engineFilter) return false;
      const isMine = ch.moderator_id != null && ch.moderator_id === user?.id;
      if (ownershipFilter === 'mine' && !isMine) return false;
      if (ownershipFilter === 'shared' && ch.moderator_id !== null) return false;
      if (!q) return true;
      return (
        ch.title?.toLowerCase().includes(q) ||
        ch.vulnerability_type?.toLowerCase().includes(q) ||
        ch.dvwa_page_ref?.toLowerCase().includes(q)
      );
    });
  }, [challenges, engineFilter, ownershipFilter, searchQuery, user?.id]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / OPS_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * OPS_PAGE_SIZE;
    return filtered.slice(start, start + OPS_PAGE_SIZE);
  }, [filtered, safePage]);

  function applyTemplate(tpl) {
    setFormState({
      title: tpl.title,
      vulnerability_type: tpl.vulnerability_type,
      difficulty: tpl.difficulty,
      dvwa_page_ref: tpl.dvwa_page_ref,
      reference_payload: tpl.reference_payload,
    });
    setFormError('');
  }

  const isSharedCanonicalEdit =
    drawerMode === 'edit' && user?.role === 'moderator' && selectedLab?.moderator_id == null;

  async function handleSaveLab(event) {
    event.preventDefault();
    setFormError('');
    const payload = {
      title: formState.title.trim(),
      vulnerability_type: formState.vulnerability_type.trim(),
      difficulty: formState.difficulty.trim(),
      dvwa_page_ref: formState.dvwa_page_ref.trim(),
      reference_payload: formState.reference_payload.trim(),
    };
    if (!payload.title || !payload.vulnerability_type || !payload.dvwa_page_ref || !payload.reference_payload) {
      setFormError('All lab fields are required.');
      return;
    }

    setSaving(true);
    try {
      if (drawerMode === 'create') {
        await apiFetch('/api/challenges', {
          method: 'POST',
          body: { ...payload, ...(user?.role === 'moderator' && user?.id ? { moderator_id: user.id } : {}) },
        });
        pushToast?.({ variant: 'success', title: 'Lab Published', message: `"${payload.title}" is now live.` });
      } else if (selectedLab) {
        await apiFetch(`/api/challenges/${selectedLab.challenge_id}`, { method: 'PUT', body: payload });
        pushToast?.({ variant: 'success', title: 'Lab Updated', message: `Saved changes to "${payload.title}".` });
      }
      closeDrawer();
      await onRefresh?.();
    } catch (err) {
      setFormError(err?.message || 'Unable to save lab.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteLab() {
    if (!selectedLab?.challenge_id) return;
    setSaving(true);
    setFormError('');
    try {
      await apiFetch(`/api/challenges/${selectedLab.challenge_id}`, { method: 'DELETE' });
      pushToast?.({
        variant: 'success',
        title: 'Lab Removed',
        message: `Deleted "${selectedLab.title}" and linked submissions.`,
      });
      closeDrawer();
      await onRefresh?.();
    } catch (err) {
      setFormError(err?.message || 'Unable to remove lab.');
    } finally {
      setSaving(false);
    }
  }

  const detectedFormEngine = ENGINE_META[resolveEngineFromRef(formState.dvwa_page_ref)];
  const cellPad = compactTables ? 'py-2.5 px-4' : 'py-3.5 px-4';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#B45309] font-semibold">
            3-Engine Lab Authoring &amp; Library
          </p>
          <h1 className="font-editorial font-normal text-3xl sm:text-[34px] text-[#111317] leading-tight text-balance">
            3-Engine Lab Studio
          </h1>
          <p className="text-[14px] text-[#4B5260] mt-1 text-pretty">
            Publish labs for Classic Web, Modern API, or AI &amp; Agents. Reference answers stay masked while teaching in class.
          </p>
        </div>

        <Button variant="primary" size="sm" onClick={openCreateDrawer}>
          <Plus className="w-4 h-4" weight="bold" />
          <span>Create Custom Lab</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <TabPillGlide
          ariaLabel="Target engine filter"
          activeId={engineFilter}
          onChange={(next) => {
            setEngineFilter(next);
            setPage(1);
          }}
          size="sm"
          tone="ink"
          items={ENGINE_FILTERS}
        />

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Ownership filter"
            value={ownershipFilter}
            onChange={(e) => {
              setOwnershipFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 text-[13px] w-40"
          >
            <option value="all">All Labs</option>
            <option value="shared">Shared Core (24)</option>
            <option value="mine">My Custom Labs</option>
          </Select>

          <div className="relative w-56">
            <MagnifyingGlass className="w-4 h-4 text-[#4B5260] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search title or path..."
              aria-label="Search labs"
              className="w-full h-9 pl-9 pr-3 text-[13px] bg-[#F3EFE6] border border-[#111317]/20 rounded-md focus:outline-none focus:border-[#111317]"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      {loading && challenges.length === 0 ? (
        <SkeletonRows rows={6} columns={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No labs match this filter"
          description="Try another engine tab or create a custom lab using guided starter templates."
          action={
            <Button variant="primary" size="sm" onClick={openCreateDrawer}>
              <span>Create Custom Lab</span>
            </Button>
          }
        />
      ) : (
        <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden">
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#EAE4D7] border-b border-[#111317]/15 text-xs font-mono uppercase tracking-wider text-[#4B5260]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Lab Title</th>
                  <th className="py-3 px-4 font-semibold">Engine</th>
                  <th className="py-3 px-4 font-semibold">Difficulty</th>
                  <th className="py-3 px-4 font-semibold">Reference Answer (Masked)</th>
                  <th className="py-3 px-4 text-right font-semibold sticky right-0 bg-[#EAE4D7]">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111317]/10 text-[13px]">
                {paginated.map((ch) => {
                  const eng = ENGINE_META[resolveEngineFromRef(ch.dvwa_page_ref)] || ENGINE_META.dvwa;
                  const diffVariant =
                    ch.difficulty === 'Hard' ? 'red' : ch.difficulty === 'Easy' ? 'green' : 'amber';
                  return (
                    <tr key={ch.challenge_id} className="hover:bg-[#EAE4D7]/35 transition-colors">
                      <td className={cellPad}>
                        <div className="font-bold text-[#111317]">{ch.title}</div>
                        <div className="text-xs font-mono text-[#4B5260]">
                          {ch.vulnerability_type} · {ch.dvwa_page_ref}
                        </div>
                      </td>
                      <td className={cellPad}>
                        <Badge variant={eng.badgeVariant}>{eng.shortLabel}</Badge>
                      </td>
                      <td className={cellPad}>
                        <Badge variant={diffVariant}>{ch.difficulty}</Badge>
                      </td>
                      <td className={cellPad}>
                        <HairlineDitherVeil
                          secret={ch.reference_payload || ''}
                          label={`${ch.title} reference payload`}
                          onCopied={() =>
                            pushToast?.({
                              variant: 'info',
                              title: 'Reference payload copied',
                              message: 'Copied to clipboard without revealing on screen.',
                            })
                          }
                        />
                      </td>
                      <td className={`${cellPad} text-right sticky right-0 bg-[#FAF8F3]/95`}>
                        <Button variant="secondary" size="sm" onClick={() => openEditDrawer(ch)}>
                          {ch.moderator_id == null ? 'Inspect' : 'Edit Lab'}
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

      {/* Guided Authoring & Edit Slide-Over */}
      <SlideOverInspector
        open={drawerOpen}
        onClose={() => !saving && closeDrawer()}
        title={drawerMode === 'create' ? 'Create Custom Lab' : selectedLab?.title || 'Inspect Lab'}
        subtitle={
          drawerMode === 'create'
            ? 'Start from a 1-click template or enter your own 3-engine lab path.'
            : `Lab #${selectedLab?.challenge_id} · Target: ${detectedFormEngine.label}`
        }
        badge={<Badge variant={detectedFormEngine.badgeVariant}>{detectedFormEngine.shortLabel}</Badge>}
      >
        <div className="space-y-5">
          {formError && <AlertBanner variant="error" message={formError} onDismiss={() => setFormError('')} />}

          {drawerMode === 'create' && (
            <div className="rounded-lg bg-[#F3EFE6] border border-[#111317]/15 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#111317]">
                <Sparkle className="w-3.5 h-3.5 text-[#B45309]" weight="bold" />
                <span>1-Click Starter Templates</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {LAB_STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="cf-tactile-press text-left px-2.5 py-2 rounded border border-[#111317]/15 bg-[#FAF8F3] hover:border-[#B45309] text-xs"
                  >
                    <div className="font-semibold text-[#111317] truncate">{tpl.label}</div>
                    <div className="font-mono text-[#4B5260] truncate">{tpl.dvwa_page_ref}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {isSharedCanonicalEdit && (
            <AlertBanner
              variant="info"
              title="Shared Canonical Core Lab (Read-Only)"
              message="Core 24 labs belong to the shared platform and cannot be modified by instructors. Clone it into a new custom lab if you want custom variations."
            />
          )}

          <form onSubmit={handleSaveLab} className="space-y-3.5">
            <Field label="Lab Title" htmlFor="cf-lab-title" required>
              <Input
                id="cf-lab-title"
                value={formState.title}
                onChange={(e) => setFormState((prev) => ({ ...prev, title: e.target.value }))}
                disabled={isSharedCanonicalEdit}
                required
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Topic / Category" htmlFor="cf-lab-type" required>
                <Input
                  id="cf-lab-type"
                  value={formState.vulnerability_type}
                  onChange={(e) => setFormState((prev) => ({ ...prev, vulnerability_type: e.target.value }))}
                  disabled={isSharedCanonicalEdit}
                  required
                />
              </Field>
              <Field label="Difficulty" htmlFor="cf-lab-diff" required>
                <Select
                  id="cf-lab-diff"
                  value={formState.difficulty}
                  onChange={(e) => setFormState((prev) => ({ ...prev, difficulty: e.target.value }))}
                  disabled={isSharedCanonicalEdit}
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </Select>
              </Field>
            </div>

            <Field
              label="Target Engine Path"
              htmlFor="cf-lab-ref"
              hint="Prefix with vulnerabilities/<module>/ (:8081), modern/<module>/ (:8082), or ai/<module>/ (:8083)"
              required
            >
              <Input
                id="cf-lab-ref"
                value={formState.dvwa_page_ref}
                onChange={(e) => setFormState((prev) => ({ ...prev, dvwa_page_ref: e.target.value }))}
                disabled={isSharedCanonicalEdit}
                required
              />
            </Field>

            <Field label="Reference Payload (Grading Baseline)" htmlFor="cf-lab-payload" required>
              <Textarea
                id="cf-lab-payload"
                rows={3}
                value={formState.reference_payload}
                onChange={(e) => setFormState((prev) => ({ ...prev, reference_payload: e.target.value }))}
                disabled={isSharedCanonicalEdit}
                required
              />
            </Field>

            {!isSharedCanonicalEdit && (
              <div className="pt-2 flex justify-end">
                <Button type="submit" variant="primary" size="sm" loading={saving}>
                  <span>{drawerMode === 'create' ? 'Publish Lab' : 'Save Changes'}</span>
                </Button>
              </div>
            )}

            {isSharedCanonicalEdit && (
              <div className="pt-2 flex items-center gap-2 text-xs font-mono text-[#4B5260]">
                <Lock className="w-3.5 h-3.5" />
                <span>Canonical core lab locked for safety.</span>
              </div>
            )}
          </form>

          {drawerMode === 'edit' && !isSharedCanonicalEdit && (
            <div className="pt-4 border-t border-[#111317]/15 space-y-2.5">
              <div className="text-xs font-bold text-[#B42318]">Danger Zone</div>
              <p className="text-xs text-[#4B5260]">
                Deleting this custom lab permanently erases all student attempts, defense records, and alerts linked to it.
              </p>
              <HoldToConfirmButton
                holdMs={1500}
                variant="danger"
                disabled={saving}
                label="Hold 1.5s to Delete Lab"
                holdingLabel="Keep holding..."
                onConfirm={handleDeleteLab}
              />
            </div>
          )}
        </div>
      </SlideOverInspector>
    </div>
  );
}
