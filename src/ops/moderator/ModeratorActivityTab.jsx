import React, { useMemo, useState } from 'react';
import { DownloadSimple, MagnifyingGlass, Pulse } from '@phosphor-icons/react';
import { downloadAuthenticatedCsv, exportActivityCsvUrl } from '../api/opsApi';
import { formatUtcTimestamp } from '../../shared/utils/formatters';
import { AlertBanner, Badge, Button, EmptyState, Select, SkeletonRows } from '../../components/ui/primitives';
import { PaginationBar, SlideOverInspector } from '../../components/ui/spells';
import { TabPillGlide, ToggleSquash } from '../../components/ui/microSpells';
import {
  OPS_PAGE_SIZE,
  downloadClientCsv,
  getActivityKindMeta,
  getActivityStatusVariant,
} from '../opsUtils';

const STREAM_FILTERS = [
  { id: 'all', label: 'All Signals' },
  { id: 'alert', label: 'Alerts' },
  { id: 'attempt', label: 'Red Attempts' },
  { id: 'defense', label: 'Blue Defenses' },
];

export default function ModeratorActivityTab({
  challenges = [],
  attackers = [],
  defenders = [],
  activity = [],
  eventTypeFilter,
  onEventTypeChange,
  challengeFilter,
  onChallengeFilterChange,
  searchQuery,
  onSearchChange,
  autoPoll,
  onAutoPollChange,
  loading,
  error,
  compactTables = false,
  onInspectLab,
  pushToast,
}) {
  const [page, setPage] = useState(1);
  const [exportingAudit, setExportingAudit] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);

  const totalPages = Math.max(1, Math.ceil(activity.length / OPS_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * OPS_PAGE_SIZE;
    return activity.slice(start, start + OPS_PAGE_SIZE);
  }, [activity, safePage]);

  async function handleExportAuditCsv() {
    if (exportingAudit) return;
    setExportingAudit(true);
    try {
      const url = exportActivityCsvUrl({
        event_type: eventTypeFilter,
        challenge_id: challengeFilter,
        search: searchQuery,
      });
      await downloadAuthenticatedCsv(url, 'cyberforge-class-activity.csv');
      pushToast?.({ variant: 'success', title: 'Activity CSV Exported', message: 'Downloaded DDE-safe activity CSV.' });
    } catch (err) {
      pushToast?.({ variant: 'error', title: 'CSV Export Failed', message: err?.message || 'Unable to export CSV.' });
    } finally {
      setExportingAudit(false);
    }
  }

  function handleExportGradebookCsv() {
    const headers = ['Role', 'Username', 'Email', 'Cohort Status', 'Submissions', 'Total Score'];
    const rows = [
      ...attackers.map((a) => [
        'Red Team (Attacker)',
        a.username,
        a.email,
        a.moderator_id == null ? 'Unassigned' : 'Assigned',
        a.attempts_count ?? 0,
        a.total_score ?? 0,
      ]),
      ...defenders.map((d) => [
        'Blue Team (Defender)',
        d.username,
        d.email,
        d.moderator_id == null ? 'Unassigned' : 'Assigned',
        d.defenses_count ?? 0,
        d.total_score ?? 0,
      ]),
    ];
    downloadClientCsv(headers, rows, 'cyberforge-class-gradebook.csv');
    pushToast?.({ variant: 'success', title: 'Gradebook Exported', message: `Exported ${rows.length} student grades.` });
  }

  const cellPad = compactTables ? 'py-2.5 px-4' : 'py-3.5 px-4';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#B45309] font-semibold">
            Classroom Telemetry &amp; Exports
          </p>
          <h1 className="font-editorial font-normal text-3xl sm:text-[34px] text-[#111317] leading-tight text-balance">
            Live Class Feed &amp; Reports
          </h1>
          <p className="text-[14px] text-[#4B5260] mt-1 text-pretty">
            Watch live Red and Blue student submissions, inspect raw escaped payloads, and export grading spreadsheets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#FAF8F3] border border-[#111317]/15">
            <span className="text-xs font-semibold text-[#111317]">Auto-Poll 15s</span>
            <ToggleSquash
              id="cf-mod-autopoll"
              label="Auto-Poll 15s"
              accent="amber"
              checked={Boolean(autoPoll)}
              onChange={onAutoPollChange}
            />
          </div>
          <Button variant="secondary" size="sm" onClick={handleExportGradebookCsv}>
            <DownloadSimple className="w-4 h-4" />
            <span>Gradebook CSV</span>
          </Button>
          <Button variant="primary" size="sm" onClick={handleExportAuditCsv} loading={exportingAudit}>
            <DownloadSimple className="w-4 h-4" />
            <span>Activity CSV</span>
          </Button>
        </div>
      </div>

      {error && <AlertBanner variant="error" message={error} />}

      <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <TabPillGlide
          ariaLabel="Stream event type filter"
          activeId={eventTypeFilter}
          onChange={(next) => {
            onEventTypeChange(next);
            setPage(1);
          }}
          size="sm"
          tone="ink"
          items={STREAM_FILTERS}
        />

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filter by lab"
            value={challengeFilter}
            onChange={(e) => {
              onChallengeFilterChange(e.target.value);
              setPage(1);
            }}
            className="h-9 text-[13px] w-48"
          >
            <option value="">All Labs</option>
            {challenges.map((ch) => (
              <option key={ch.challenge_id} value={String(ch.challenge_id)}>
                {ch.title}
              </option>
            ))}
          </Select>

          <div className="relative w-56">
            <MagnifyingGlass className="w-4 h-4 text-[#4B5260] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setPage(1);
              }}
              placeholder="Search student or payload..."
              aria-label="Search live feed"
              className="w-full h-9 pl-9 pr-3 text-[13px] bg-[#F3EFE6] border border-[#111317]/20 rounded-md focus:outline-none focus:border-[#111317]"
            />
          </div>
        </div>
      </div>

      {loading && activity.length === 0 ? (
        <SkeletonRows rows={6} columns={4} />
      ) : activity.length === 0 ? (
        <EmptyState
          icon={Pulse}
          title="No matching classroom activity"
          description="Try clearing your search or switching back to All Signals."
        />
      ) : (
        <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden">
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#EAE4D7] border-b border-[#111317]/15 text-xs font-mono uppercase tracking-wider text-[#4B5260]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Student / Actor</th>
                  <th className="py-3 px-4 font-semibold">Submission / Event</th>
                  <th className="py-3 px-4 font-semibold">Signal &amp; Status</th>
                  <th className="py-3 px-4 font-semibold">Time (UTC)</th>
                  <th className="py-3 px-4 text-right font-semibold sticky right-0 bg-[#EAE4D7]">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111317]/10 text-[13px]">
                {paginated.map((item) => {
                  const kind = getActivityKindMeta(item.kind);
                  return (
                    <tr key={item.id} className="hover:bg-[#EAE4D7]/35 transition-colors">
                      <td className={`${cellPad} font-mono font-semibold text-[#111317] whitespace-nowrap`}>
                        {item.actor}
                      </td>
                      <td className={cellPad}>
                        <div className="font-semibold text-[#111317] truncate max-w-md">{item.title}</div>
                        <div className="text-xs text-[#4B5260] truncate max-w-md font-mono">{item.subtitle}</div>
                      </td>
                      <td className={cellPad}>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant={kind.variant}>{kind.label}</Badge>
                          <Badge variant={getActivityStatusVariant(item.status)}>{item.status}</Badge>
                        </div>
                      </td>
                      <td className={`${cellPad} font-mono text-xs text-[#4B5260] whitespace-nowrap tabular-nums`}>
                        {formatUtcTimestamp(item.timestamp)}
                      </td>
                      <td className={`${cellPad} text-right sticky right-0 bg-[#FAF8F3]/95`}>
                        <Button variant="secondary" size="sm" onClick={() => setSelectedItem(item)}>
                          Payload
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
              totalItems={activity.length}
              pageSize={OPS_PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}

      <SlideOverInspector
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem?.title || 'Submission Payload'}
        subtitle={selectedItem ? `${selectedItem.actor} · ${formatUtcTimestamp(selectedItem.timestamp)}` : ''}
        badge={selectedItem ? <Badge variant={getActivityStatusVariant(selectedItem.status)}>{selectedItem.status}</Badge> : null}
        footer={
          selectedItem ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => setSelectedItem(null)}>
                Close
              </Button>
              {onInspectLab &&
                selectedItem.challenge_id != null &&
                challenges.some((ch) => ch.challenge_id === selectedItem.challenge_id) && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      const cid = selectedItem.challenge_id;
                      setSelectedItem(null);
                      onInspectLab(cid);
                    }}
                  >
                    Inspect Lab
                  </Button>
                )}
            </>
          ) : null
        }
      >
        {selectedItem && (
          <div className="space-y-4">
            <div className="text-xs font-mono uppercase tracking-wider text-[#4B5260] font-bold">
              Escaped Raw Student Payload / Telemetry
            </div>
            <pre className="cf-darkroom rounded-lg p-4 text-xs font-mono leading-relaxed whitespace-pre-wrap break-all border border-[#111317]/20">
              {selectedItem.subtitle}
            </pre>
          </div>
        )}
      </SlideOverInspector>
    </div>
  );
}
