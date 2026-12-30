import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { DownloadSimple, MagnifyingGlass, ShieldWarning } from '@phosphor-icons/react';
import { downloadAuthenticatedCsv, exportActivityCsvUrl } from '../api/opsApi';
import { formatUtcTimestamp } from '../../shared/utils/formatters';
import { AlertBanner, Badge, Button, EmptyState, SkeletonRows } from '../../components/ui/primitives';
import { PaginationBar, SlideOverInspector } from '../../components/ui/spells';
import { TabPillGlide } from '../../components/ui/microSpells';
import {
  OPS_PAGE_SIZE,
  getActivityKindMeta,
  getActivityStatusVariant,
  parseAuditFilterParam,
} from '../opsUtils';

const AUDIT_FILTERS = [
  { id: 'all', label: 'All Events' },
  { id: 'governance', label: 'Staff Audits' },
  { id: 'recon', label: 'Blocked Recon' },
  { id: 'attempt', label: 'Exploit Attempts' },
  { id: 'defense', label: 'Defense Checks' },
];

export default function AdminAuditTab({
  activity = [],
  loading,
  error,
  compactTables = false,
  pushToast,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawFilterParam = searchParams.get('filter');
  const filterId = parseAuditFilterParam(rawFilterParam);

  useEffect(() => {
    if (!searchParams.has('filter')) return;
    if (filterId === 'all' || rawFilterParam !== filterId) {
      const next = new URLSearchParams(searchParams);
      if (filterId === 'all') next.delete('filter');
      else next.set('filter', filterId);
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, filterId, rawFilterParam, setSearchParams]);

  const setFilterId = (nextVal) => {
    const safe = parseAuditFilterParam(nextVal);
    const next = new URLSearchParams(searchParams);
    if (safe === 'all') next.delete('filter');
    else next.set('filter', safe);
    setSearchParams(next, { replace: true });
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activity.filter((item) => {
      if (filterId === 'governance' && item.status !== 'GOVERNANCE_AUDIT') return false;
      if (filterId === 'recon' && item.status !== 'RECON_BLOCKED') return false;
      if (filterId === 'attempt' && item.kind !== 'attempt') return false;
      if (filterId === 'defense' && item.kind !== 'defense') return false;
      if (!q) return true;
      return (
        item.title?.toLowerCase().includes(q) ||
        item.subtitle?.toLowerCase().includes(q) ||
        item.actor?.toLowerCase().includes(q) ||
        item.status?.toLowerCase().includes(q) ||
        item.challenge_title?.toLowerCase().includes(q)
      );
    });
  }, [activity, filterId, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / OPS_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * OPS_PAGE_SIZE;
    return filtered.slice(start, start + OPS_PAGE_SIZE);
  }, [filtered, safePage]);

  async function handleExportCsv() {
    if (exporting) return;
    setExporting(true);
    try {
      const apiEventType = filterId === 'attempt' || filterId === 'defense' ? filterId : 'all';
      const url = exportActivityCsvUrl({ event_type: apiEventType, search: searchQuery });
      await downloadAuthenticatedCsv(url, 'cyberforge-security-audit.csv');
      pushToast?.({ variant: 'success', title: 'Audit CSV Exported', message: 'Downloaded DDE-safe audit log.' });
    } catch (err) {
      pushToast?.({ variant: 'error', title: 'Export Failed', message: err?.message || 'Unable to export CSV.' });
    } finally {
      setExporting(false);
    }
  }

  const cellPad = compactTables ? 'py-2.5 px-4' : 'py-3.5 px-4';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#047857] font-semibold">
            Compliance &amp; Threat Telemetry
          </p>
          <h1 className="font-editorial font-normal text-3xl sm:text-[34px] text-[#111317] leading-tight text-balance">
            Security &amp; Governance Audit Log
          </h1>
          <p className="text-[14px] text-[#4B5260] mt-1 text-pretty">
            Immutable trail of instructor deployments, deletions, CSV exports, and blocked probing attempts.
          </p>
        </div>

        <Button variant="secondary" size="sm" onClick={handleExportCsv} loading={exporting}>
          <DownloadSimple className="w-4 h-4" />
          <span>Export Audit CSV</span>
        </Button>
      </div>

      {error && <AlertBanner variant="error" message={error} />}

      <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <TabPillGlide
          ariaLabel="Audit log signal filter"
          activeId={filterId}
          onChange={(next) => {
            setFilterId(next);
            setPage(1);
          }}
          size="sm"
          tone="ink"
          items={AUDIT_FILTERS}
        />

        <div className="relative w-full lg:w-72">
          <MagnifyingGlass className="w-4 h-4 text-[#4B5260] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search actor, event, or target..."
            aria-label="Search audit events"
            className="w-full h-9 pl-9 pr-3 text-[13px] bg-[#F3EFE6] border border-[#111317]/20 rounded-md focus:outline-none focus:border-[#111317]"
          />
        </div>
      </div>

      {loading && activity.length === 0 ? (
        <SkeletonRows rows={6} columns={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ShieldWarning}
          title="No matching audit records"
          description="Try switching filter categories or clearing your search query."
        />
      ) : (
        <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden">
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#EAE4D7] border-b border-[#111317]/15 text-xs font-mono uppercase tracking-wider text-[#4B5260]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Actor</th>
                  <th className="py-3 px-4 font-semibold">What Happened</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">When (UTC)</th>
                  <th className="py-3 px-4 text-right font-semibold sticky right-0 bg-[#EAE4D7]">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111317]/10 text-[13px]">
                {paginated.map((item) => {
                  const kindMeta = getActivityKindMeta(item.kind);
                  return (
                    <tr key={item.id} className="hover:bg-[#EAE4D7]/35 transition-colors">
                      <td className={`${cellPad} font-mono font-semibold text-[#111317] whitespace-nowrap`}>
                        {item.actor || 'system'}
                      </td>
                      <td className={cellPad}>
                        <div className="font-semibold text-[#111317] truncate max-w-md">{item.title}</div>
                        <div className="text-xs text-[#4B5260] truncate max-w-md">{item.subtitle}</div>
                      </td>
                      <td className={cellPad}>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant={kindMeta.variant}>{kindMeta.label}</Badge>
                          <Badge variant={getActivityStatusVariant(item.status)}>{item.status}</Badge>
                        </div>
                      </td>
                      <td className={`${cellPad} font-mono text-xs text-[#4B5260] whitespace-nowrap tabular-nums`}>
                        {formatUtcTimestamp(item.timestamp)}
                      </td>
                      <td className={`${cellPad} text-right sticky right-0 bg-[#FAF8F3]/95`}>
                        <Button variant="secondary" size="sm" onClick={() => setSelectedItem(item)}>
                          Details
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

      <SlideOverInspector
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem?.title || 'Event Detail'}
        subtitle={selectedItem ? `${selectedItem.id} · ${formatUtcTimestamp(selectedItem.timestamp)}` : ''}
        badge={selectedItem ? <Badge variant={getActivityStatusVariant(selectedItem.status)}>{selectedItem.status}</Badge> : null}
      >
        {selectedItem && (
          <div className="space-y-4">
            <dl className="divide-y divide-[#111317]/10 rounded-md border border-[#111317]/15 bg-[#F3EFE6]">
              <div className="px-4 py-2.5 flex justify-between gap-4 text-[13px]">
                <dt className="text-[#4B5260]">Actor</dt>
                <dd className="font-mono font-semibold text-[#111317]">{selectedItem.actor}</dd>
              </div>
              <div className="px-4 py-2.5 flex justify-between gap-4 text-[13px]">
                <dt className="text-[#4B5260]">Category</dt>
                <dd className="font-mono font-semibold text-[#111317]">{selectedItem.kind}</dd>
              </div>
              <div className="px-4 py-2.5 flex justify-between gap-4 text-[13px]">
                <dt className="text-[#4B5260]">Target Lab</dt>
                <dd className="font-semibold text-[#111317]">{selectedItem.challenge_title || 'Platform-Wide'}</dd>
              </div>
            </dl>

            <div className="space-y-1.5">
              <div className="text-xs font-mono uppercase tracking-wider text-[#4B5260] font-bold">
                Raw Escaped Payload / Event Body
              </div>
              <pre className="cf-darkroom rounded-lg p-4 text-xs font-mono leading-relaxed whitespace-pre-wrap break-words overflow-x-auto border border-[#111317]/20">
                {selectedItem.subtitle}
              </pre>
            </div>
          </div>
        )}
      </SlideOverInspector>
    </div>
  );
}
