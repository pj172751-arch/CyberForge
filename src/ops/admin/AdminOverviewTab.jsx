import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowsClockwise,
  CheckCircle,
  Database,
  ShieldWarning,
  UsersThree,
  Warning,
} from '@phosphor-icons/react';
import { formatUtcTimestamp } from '../../shared/utils/formatters';
import { Badge, Button, EmptyState } from '../../components/ui/primitives';
import { SpotlightSurface } from '../../components/ui/spells';
import { HairlineCard, HairlineNumberRoll } from '../components/HairlinePrimitives';
import {
  AdminSeatDonutChart,
  InstructorWorkloadBarChart,
  PlatformActivityAreaChart,
} from '../components/OpsCharts';
import {
  ENGINE_META,
  deriveRangeStatus,
  getActivityStatusVariant,
  getRangeStatusBadge,
  isRagStatusDegraded,
} from '../opsUtils';

export default function AdminOverviewTab({
  stats,
  moderators = [],
  recentActivity = [],
  dbHealth,
  rangesHealth,
  ragStatus = null,
  loading,
  refreshing,
  onSyncNow,
  onNavigateTab,
  onNavigateAudit,
  onDeployInstructor,
  onInspectInstructor,
}) {
  const [activityRange, setActivityRange] = useState('7d');

  const dbOk = dbHealth?.status === 'ok' && dbHealth?.database === 'connected';
  const engineCards = [
    { ...ENGINE_META.dvwa, status: deriveRangeStatus(rangesHealth?.dvwa) },
    { ...ENGINE_META.modern, status: deriveRangeStatus(rangesHealth?.modern) },
    { ...ENGINE_META.ai, status: deriveRangeStatus(rangesHealth?.ai) },
  ];
  const anyEngineDegraded = !dbOk || engineCards.some((e) => e.status !== 'ok');
  const ragDegraded = isRagStatusDegraded(ragStatus);

  const unassignedCount = stats?.unassigned_trainees_count ?? 0;
  const auditCount = stats?.governance_audits_count ?? 0;
  const reconCount = stats?.recon_blocked_count ?? 0;
  const moderatorsCount = stats?.moderators_count ?? moderators.length;
  const attackersCount = stats?.attackers_count ?? 0;
  const defendersCount = stats?.defenders_count ?? 0;
  const ageBracketRows = useMemo(() => {
    const raw = stats?.age_brackets || {};
    const keys = ['13-17', '18-24', '25-34', '35+', 'unspecified'];
    const total = keys.reduce((acc, k) => acc + (Number(raw[k]) || 0), 0);
    return {
      total,
      items: keys.map((k) => {
        const count = Number(raw[k]) || 0;
        return { key: k, label: k === 'unspecified' ? 'Legacy / Unspecified' : k, count, pct: total ? Math.round((count / total) * 100) : 0 };
      }),
    };
  }, [stats?.age_brackets]);

  const auditHighlights = useMemo(
    () =>
      recentActivity
        .filter((item) => item.status === 'GOVERNANCE_AUDIT' || item.status === 'RECON_BLOCKED')
        .slice(0, 5),
    [recentActivity]
  );

  return (
    <div className="space-y-6">
      {/* Editorial Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#047857] font-semibold">
            Root Admin · Building Manager &amp; Security Chief
          </p>
          <h1 className="font-editorial font-normal text-3xl sm:text-[36px] text-[#111317] leading-tight text-balance">
            Platform Control Room
          </h1>
          <p className="text-[14px] text-[#4B5260] mt-1 text-pretty">
            Deploy range instructors, monitor live telemetry across 3 isolated engines, and review governance audits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="secondary" size="sm" onClick={onSyncNow} loading={refreshing}>
            <ArrowsClockwise className="w-4 h-4" />
            <span>Sync Telemetry</span>
          </Button>
          <Button variant="primary" size="sm" onClick={onDeployInstructor}>
            <span>+ Deploy Instructor</span>
          </Button>
        </div>
      </div>

      {/* Proactive Health & Staffing Advisors */}
      {(() => {
        const advisorCount =
          Number(Boolean(anyEngineDegraded)) +
          Number(Boolean(ragDegraded)) +
          Number(unassignedCount > 0);
        if (advisorCount === 0) return null;
        const advisorGridClass =
          advisorCount === 1
            ? 'grid grid-cols-1 gap-3'
            : advisorCount === 3
              ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3'
              : 'grid grid-cols-1 md:grid-cols-2 gap-3';
        return (
          <div className={advisorGridClass}>
          {anyEngineDegraded && (
            <div className="rounded-lg border border-[#B45309]/40 bg-[#B45309]/[0.08] px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Warning className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" weight="bold" />
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#111317]">Infrastructure Attention Needed</div>
                  <p className="text-xs text-[#4B5260] mt-0.5">
                    One or more range engines or Postgres checks reported non-OK status.
                  </p>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => onNavigateTab('infrastructure')}>
                <span>Inspect</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}

          {ragDegraded && (
            <div className="rounded-lg border border-[#B45309]/40 bg-[#B45309]/[0.08] px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Warning className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" weight="bold" />
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#111317]">
                    {ragStatus?.status === 'bm25_only'
                      ? 'AI Tutor in Keyword Mode (BM25)'
                      : `AI Tutor RAG Index Needs Sync (${String(ragStatus?.status || 'degraded').toUpperCase()})`}
                  </div>
                  <p className="text-xs text-[#4B5260] mt-0.5">
                    {ragStatus?.status === 'bm25_only'
                      ? 'Configure GEMINI_API_KEY on the backend to enable vector embeddings.'
                      : `${ragStatus?.indexed_chunks ?? 0} / ${ragStatus?.total_chunks ?? 0} chunks indexed. Sync in Servers & Health.`}
                  </p>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => onNavigateTab('infrastructure')}>
                <span>Inspect RAG</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}

          {unassignedCount > 0 && (
            <div className="rounded-lg border border-[#111317]/20 bg-[#FAF8F3] px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <UsersThree className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" weight="bold" />
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#111317]">
                    {unassignedCount} Unassigned Student{unassignedCount === 1 ? '' : 's'}
                  </div>
                  <p className="text-xs text-[#4B5260] mt-0.5">
                    Self-registered or unlinked learners ready to assign to an instructor.
                  </p>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => onNavigateTab('moderators')}>
                <span>Assign</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}
          </div>
        );
      })()}

      {/* 4 Hairline Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SpotlightSurface accent="ink" padding="p-4">
          <div className="flex items-center justify-between text-xs font-mono text-[#4B5260]">
            <span>INSTRUCTORS</span>
            <UsersThree className="w-4 h-4 text-[#B45309]" weight="bold" />
          </div>
          <div className="mt-2 text-2xl sm:text-[28px] font-bold text-[#111317]">
            <HairlineNumberRoll value={moderatorsCount} />
          </div>
          <p className="text-xs text-[#4B5260] mt-1">Active range moderators</p>
        </SpotlightSurface>

        <SpotlightSurface accent="emerald" padding="p-4">
          <div className="flex items-center justify-between text-xs font-mono text-[#4B5260]">
            <span>TOTAL LEARNERS</span>
            <CheckCircle className="w-4 h-4 text-[#047857]" weight="bold" />
          </div>
          <div className="mt-2 text-2xl sm:text-[28px] font-bold text-[#111317]">
            <HairlineNumberRoll value={attackersCount + defendersCount} />
          </div>
          <p className="text-xs text-[#4B5260] mt-1">
            {attackersCount} Red · {defendersCount} Blue
          </p>
        </SpotlightSurface>

        <SpotlightSurface accent="amber" padding="p-4">
          <div className="flex items-center justify-between text-xs font-mono text-[#4B5260]">
            <span>PUBLISHED LABS</span>
            <Database className="w-4 h-4 text-[#1E40AF]" weight="bold" />
          </div>
          <div className="mt-2 text-2xl sm:text-[28px] font-bold text-[#111317]">
            <HairlineNumberRoll value={stats?.challenges_count ?? 0} />
          </div>
          <p className="text-xs text-[#4B5260] mt-1">Across 3 isolated engines</p>
        </SpotlightSurface>

        <SpotlightSurface accent="red" padding="p-4">
          <div className="flex items-center justify-between text-xs font-mono text-[#4B5260]">
            <span>SECURITY &amp; AUDITS</span>
            <ShieldWarning className="w-4 h-4 text-[#D92D20]" weight="bold" />
          </div>
          <div className="mt-2 text-2xl sm:text-[28px] font-bold text-[#111317]">
            <HairlineNumberRoll value={auditCount + reconCount} />
          </div>
          <p className="text-xs text-[#4B5260] mt-1">
            {auditCount} staff audits · {reconCount} blocked recon
          </p>
        </SpotlightSurface>
      </div>

      {/* Row 1: Primary Telemetry Area Chart + Exact Seat Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 min-w-0 flex">
          <div className="w-full flex flex-col">
            <PlatformActivityAreaChart
              activity={recentActivity}
              range={activityRange}
              onRangeChange={setActivityRange}
            />
          </div>
        </div>
        <div className="lg:col-span-4 min-w-0 flex">
          <div className="w-full flex flex-col">
            <AdminSeatDonutChart
              moderatorsCount={moderatorsCount}
              attackersCount={attackersCount}
              defendersCount={defendersCount}
              unassignedCount={unassignedCount}
              onInspectUnassigned={() => onNavigateTab('moderators')}
            />
          </div>
        </div>
      </div>

      {/* Row 2: Instructor Workload + 3-Engine Pulse + Recent Governance Audit Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5 min-w-0">
          <InstructorWorkloadBarChart
            moderators={moderators}
            onSelectInstructor={(modId) => {
              if (modId && onInspectInstructor) onInspectInstructor(modId);
              else onNavigateTab('moderators');
            }}
          />

          <section className="cf-hairline-ticks bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden">
            <div className="relative h-28 bg-[#EAE4D7] border-b border-[#111317]/12 overflow-hidden">
              <img
                src="/assets/art/ops-governance-vellum-plate.jpg"
                alt="Architectural schematic of CyberForge multi-plane governance topology"
                className="w-full h-full object-cover opacity-85"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#FAF8F3]/95 via-[#FAF8F3]/70 to-transparent px-5 py-4 flex flex-col justify-between">
                <Badge variant="ink" className="self-start">SEPARATION OF DUTIES</Badge>
                <div>
                  <h2 className="text-sm font-semibold text-[#111317]">Platform Governance vs. Classroom Ops</h2>
                  <p className="text-xs text-[#4B5260] max-w-md mt-0.5">
                    3 isolated Docker engines with zero internet egress. Click any engine below to run a live health check.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {engineCards.map((eng) => {
                const badge = getRangeStatusBadge(eng.status);
                return (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => onNavigateTab('infrastructure')}
                    className="cf-tactile-press p-3 rounded-md bg-[#F3EFE6] border border-[#111317]/15 hover:border-[#111317]/35 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#111317]">{eng.shortLabel}</span>
                      <span className={`w-2 h-2 rounded-full ${badge.dotClass}`} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs font-mono text-[#4B5260]">
                      <span>{eng.port}</span>
                      <span>{badge.label}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="lg:col-span-5 space-y-5 min-w-0">
          <HairlineCard
            eyebrow="Anonymized Demographics"
            title="Learner Age Cohorts"
            subtitle="Aggregated buckets only; raw ages are never exposed to staff"
          >
            <div className="space-y-3">
              {ageBracketRows.items.map((row) => (
                <div key={row.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono text-[#111317]">
                    <span>{row.label}</span>
                    <span className="tabular-nums text-[#4B5260]">
                      {row.count} ({row.pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-sm bg-[#EAE4D7] overflow-hidden">
                    <div
                      className="h-full w-full origin-left rounded-sm bg-[#047857] transition-transform duration-300 motion-reduce:transition-none"
                      style={{ transform: `scaleX(${Math.max(0, Math.min(100, row.pct)) / 100})` }}
                    />
                  </div>
                </div>
              ))}
              {ageBracketRows.total === 0 && (
                <p className="text-xs font-mono text-[#4B5260]">No learner accounts registered yet.</p>
              )}
            </div>
          </HairlineCard>

          <HairlineCard
            eyebrow="Audit Trail"
            title="Recent Governance Events"
            subtitle="Staff actions & blocked probes (hidden from learners)"
            bodyClassName="p-0"
            action={
              <Button variant="secondary" size="sm" onClick={() => onNavigateTab('audit')}>
                <span>Full Log</span>
              </Button>
            }
          >
            <div className="divide-y divide-[#111317]/10">
              {loading && auditHighlights.length === 0 ? (
                <div className="p-5 text-xs font-mono text-[#4B5260]">Loading audit feed...</div>
              ) : auditHighlights.length === 0 ? (
                <EmptyState
                  title="No sensitive governance events yet"
                  description="Deploying staff, deleting accounts, exporting CSVs, or blocked recon probes appear here."
                  className="border-0 rounded-none py-8"
                />
              ) : (
                auditHighlights.map((item) => {
                  const targetFilter = item.status === 'RECON_BLOCKED' ? 'recon' : 'governance';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        onNavigateAudit ? onNavigateAudit(targetFilter) : onNavigateTab('audit')
                      }
                      className="w-full text-left px-5 py-3 space-y-1 hover:bg-[#EAE4D7]/55 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#047857] group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant={getActivityStatusVariant(item.status)}>{item.status}</Badge>
                        <div className="flex items-center gap-1.5 text-xs font-mono text-[#4B5260] tabular-nums">
                          <span>{formatUtcTimestamp(item.timestamp)}</span>
                          <ArrowRight className="w-3 h-3 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-[transform,opacity]" />
                        </div>
                      </div>
                      <p className="text-[13px] text-[#111317] font-medium leading-snug break-words">
                        {item.subtitle}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </HairlineCard>
        </div>
      </div>
    </div>
  );
}
