import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowsClockwise,
  DownloadSimple,
  Lightning,
  Plus,
  Pulse,
  ShieldCheck,
  Sword,
  Target,
  Warning,
} from '@phosphor-icons/react';
import { formatUtcTimestamp } from '../../shared/utils/formatters';
import { Badge, Button, EmptyState } from '../../components/ui/primitives';
import { SpotlightSurface } from '../../components/ui/spells';
import { HairlineCard, HairlineNumberRoll } from '../components/HairlinePrimitives';
import {
  CohortActivityAreaChart,
  EngineReadinessBarChart,
  LabCoverageDonutChart,
} from '../components/OpsCharts';
import { getActivityKindMeta, getActivityStatusVariant, resolveEngineFromRef } from '../opsUtils';

export default function ModeratorOverviewTab({
  challenges = [],
  attackers = [],
  defenders = [],
  readiness = [],
  activity = [],
  loading,
  syncing,
  onSyncNow,
  onNavigateTab,
  onCoachRed,
  onCoachBlue,
  onOpenTelemetryItem,
  onDrillReadiness,
  onNewLab,
  onAddAttacker,
  onAddDefender,
  onExportCsv,
}) {
  const [activityRange, setActivityRange] = useState('7d');

  const stuckAttackers = useMemo(
    () => attackers.filter((a) => (a.attempts_count || 0) >= 5 && (a.total_score || 0) === 0),
    [attackers]
  );
  const guidanceDefenders = useMemo(() => {
    const byActor = Object.create(null);
    for (const item of activity) {
      if (item.kind !== 'defense') continue;
      const entry = (byActor[item.actor] ||= { verified: 0, traps: 0 });
      if (item.status === 'verified') entry.verified += 1;
      else if (String(item.title || '').toLowerCase().includes('(medium)')) entry.traps += 1;
    }
    return defenders.filter((d) => {
      const vStats = byActor[d.username];
      return (vStats?.traps || 0) > 0 || ((d.defenses_count || 0) >= 4 && (vStats?.verified || 0) === 0);
    });
  }, [defenders, activity]);
  const unpatchedLabs = useMemo(
    () => readiness.filter((r) => (r.red_solves || 0) > 0 && (r.blue_verified || 0) === 0),
    [readiness]
  );
  const trapHeavyLabs = useMemo(
    () => readiness.filter((r) => (r.medium_trap_failures || 0) > 0),
    [readiness]
  );

  const patchedLabsCount = useMemo(
    () => readiness.filter((r) => (r.blue_verified || 0) > 0).length,
    [readiness]
  );
  const masteryPct = readiness.length > 0 ? Math.round((patchedLabsCount / readiness.length) * 100) : 0;

  const engineCounts = useMemo(() => {
    const counts = { dvwa: 0, modern: 0, ai: 0 };
    for (const ch of challenges) {
      counts[resolveEngineFromRef(ch.dvwa_page_ref)] += 1;
    }
    return counts;
  }, [challenges]);

  const handleEngineDrill = (engine) => {
    if (!engine) return;
    if (onDrillReadiness) onDrillReadiness({ engine, triage: 'all' });
    else onNavigateTab('readiness');
  };

  const handleTriageDrill = (triage) => {
    if (!triage) return;
    if (onDrillReadiness) onDrillReadiness({ triage, engine: 'all' });
    else onNavigateTab('readiness');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#B45309] font-semibold">
            Range Director · Class Command
          </p>
          <h1 className="font-editorial font-normal text-3xl sm:text-[36px] text-[#111317] leading-tight text-balance">
            Instructor Classroom Overview
          </h1>
          <p className="text-[14px] text-[#4B5260] mt-1 text-pretty">
            See which students need help, spot weak fixes vs. verified patches, and launch new 3-engine labs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onSyncNow} loading={syncing}>
            <ArrowsClockwise className="w-4 h-4" />
            <span>Sync Class</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={onExportCsv}>
            <DownloadSimple className="w-4 h-4" />
            <span>Export CSV</span>
          </Button>
          <Button variant="primary" size="sm" onClick={onNewLab}>
            <Plus className="w-4 h-4" weight="bold" />
            <span>New Lab</span>
          </Button>
        </div>
      </div>

      {/* 4 Hairline Classroom KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SpotlightSurface accent="amber" padding="p-4">
          <div className="flex items-center justify-between text-xs font-mono text-[#4B5260]">
            <span>CLASS SEATS</span>
            <Target className="w-4 h-4 text-[#B45309]" weight="bold" />
          </div>
          <div className="mt-2 text-2xl sm:text-[28px] font-bold text-[#111317]">
            <HairlineNumberRoll value={attackers.length + defenders.length} />
          </div>
          <p className="text-xs text-[#4B5260] mt-1">
            <span className="text-[#B42318] font-semibold">{attackers.length} Red</span> ·{' '}
            <span className="text-[#1E3A8A] font-semibold">{defenders.length} Blue</span>
          </p>
        </SpotlightSurface>

        <SpotlightSurface accent="emerald" padding="p-4">
          <div className="flex items-center justify-between text-xs font-mono text-[#4B5260]">
            <span>BLUE PATCH RATE</span>
            <ShieldCheck className="w-4 h-4 text-[#047857]" weight="bold" />
          </div>
          <div className="mt-2 text-2xl sm:text-[28px] font-bold text-[#111317]">
            <HairlineNumberRoll value={masteryPct} suffix="%" />
          </div>
          <p className="text-xs text-[#4B5260] mt-1">
            {patchedLabsCount} of {readiness.length || challenges.length} labs verified patched
          </p>
        </SpotlightSurface>

        <SpotlightSurface accent="red" padding="p-4">
          <div className="flex items-center justify-between text-xs font-mono text-[#4B5260]">
            <span>ATTENTION FLAGS</span>
            <Warning className="w-4 h-4 text-[#D92D20]" weight="bold" />
          </div>
          <div className="mt-2 text-2xl sm:text-[28px] font-bold text-[#111317]">
            <HairlineNumberRoll value={stuckAttackers.length + guidanceDefenders.length + unpatchedLabs.length + trapHeavyLabs.length} />
          </div>
          <p className="text-xs text-[#4B5260] mt-1">
            {stuckAttackers.length + guidanceDefenders.length} coaching · {unpatchedLabs.length} unpatched · {trapHeavyLabs.length} traps
          </p>
        </SpotlightSurface>

        <SpotlightSurface accent="cobalt" padding="p-4">
          <div className="flex items-center justify-between text-xs font-mono text-[#4B5260]">
            <span>3-ENGINE LABS</span>
            <Pulse className="w-4 h-4 text-[#1E40AF]" weight="bold" />
          </div>
          <div className="mt-2 text-2xl sm:text-[28px] font-bold text-[#111317]">
            <HairlineNumberRoll value={challenges.length} />
          </div>
          <p className="text-xs text-[#4B5260] mt-1">
            {engineCounts.dvwa} Web · {engineCounts.modern} API · {engineCounts.ai} AI
          </p>
        </SpotlightSurface>
      </div>

      {/* Row 1: Normalized 3-Engine Bar Chart + Mutually Exclusive Lab Coverage Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 min-w-0 flex">
          <div className="w-full flex flex-col">
            <EngineReadinessBarChart
              readiness={readiness}
              onSelectEngine={handleEngineDrill}
            />
          </div>
        </div>
        <div className="lg:col-span-5 min-w-0 flex">
          <div className="w-full flex flex-col">
            <LabCoverageDonutChart
              readiness={readiness}
              onSelectTriage={handleTriageDrill}
            />
          </div>
        </div>
      </div>

      {/* Row 2: Cohort Activity Area Chart + Priority Queue & Quick Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5 min-w-0">
          <CohortActivityAreaChart
            activity={activity}
            range={activityRange}
            onRangeChange={setActivityRange}
          />

          <HairlineCard
            eyebrow="Daily Teaching Briefing"
            title="Priority Attention Queue"
            action={<Badge variant="amber">Actionable</Badge>}
          >
            <div className="space-y-3">
              {unpatchedLabs.length > 0 && (
                <div className="p-3.5 rounded-md bg-[#D92D20]/[0.06] border border-[#D92D20]/30 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-[#111317]">
                      {unpatchedLabs.length} Lab{unpatchedLabs.length === 1 ? '' : 's'} Broken by Red, Unpatched by Blue
                    </div>
                    <p className="text-xs text-[#4B5260] mt-0.5 truncate">
                      Top hotspot: {unpatchedLabs[0]?.title} ({unpatchedLabs[0]?.red_solves} exploit solves)
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => handleTriageDrill('unpatched')}>
                    <span>Review Gaps</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              )}

              {trapHeavyLabs.length > 0 && (
                <div className="p-3.5 rounded-md bg-[#B45309]/[0.08] border border-[#B45309]/35 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-[#111317]">
                      Weak Medium-Tier Blocklists Triggered ({trapHeavyLabs.length} Lab{trapHeavyLabs.length === 1 ? '' : 's'})
                    </div>
                    <p className="text-xs text-[#4B5260] mt-0.5 truncate">
                      {trapHeavyLabs[0]?.title} tripped {trapHeavyLabs[0]?.medium_trap_failures} weak fix check(s)
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => handleTriageDrill('traps')}>
                    <span>Inspect Traps</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              )}

              {(stuckAttackers.length > 0 || guidanceDefenders.length > 0) && (
                <div className="p-3.5 rounded-md bg-[#F3EFE6] border border-[#111317]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-[#111317]">
                      {stuckAttackers.length > 0 && guidanceDefenders.length > 0
                        ? `${stuckAttackers.length} Red & ${guidanceDefenders.length} Blue Students Need Check-In`
                        : stuckAttackers.length > 0
                          ? `${stuckAttackers.length} Red Team Student${stuckAttackers.length === 1 ? '' : 's'} Stuck (5+ Attempts, 0 Score)`
                          : `${guidanceDefenders.length} Blue Team Student${guidanceDefenders.length === 1 ? '' : 's'} Need Patch Guidance`}
                    </div>
                    <p className="text-xs text-[#4B5260] mt-0.5 truncate">
                      {stuckAttackers.length > 0
                        ? `Red: ${stuckAttackers[0]?.username}`
                        : `Blue: ${guidanceDefenders[0]?.username}`}
                      {stuckAttackers.length > 0 && guidanceDefenders.length > 0
                        ? ` · Blue: ${guidanceDefenders[0]?.username}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {stuckAttackers.length > 0 && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => (onCoachRed ? onCoachRed() : onNavigateTab('attackers'))}
                      >
                        <span>Coach Red ({stuckAttackers.length})</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    )}
                    {guidanceDefenders.length > 0 && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => (onCoachBlue ? onCoachBlue() : onNavigateTab('defenders'))}
                      >
                        <span>Coach Blue ({guidanceDefenders.length})</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {unpatchedLabs.length === 0 &&
                trapHeavyLabs.length === 0 &&
                stuckAttackers.length === 0 &&
                guidanceDefenders.length === 0 && (
                <div className="p-3.5 rounded-md bg-[#047857]/[0.07] border border-[#047857]/30 flex items-center gap-2.5">
                  <Lightning className="w-4 h-4 text-[#047857] shrink-0" weight="bold" />
                  <p className="text-xs text-[#111317]">
                    Class cohort is on track with zero urgent unpatched or stuck flags right now.
                  </p>
                </div>
              )}

              <div className="pt-2 flex flex-wrap gap-2">
                <Button variant="attacker" size="sm" onClick={onAddAttacker}>
                  <Sword className="w-3.5 h-3.5" />
                  <span>+ Add Red Student</span>
                </Button>
                <Button variant="defender" size="sm" onClick={onAddDefender}>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>+ Add Blue Student</span>
                </Button>
              </div>
            </div>
          </HairlineCard>
        </div>

        <HairlineCard
          eyebrow="Live Cohort"
          title="Recent Class Telemetry"
          subtitle="Latest submissions inside your cohort"
          className="lg:col-span-5"
          bodyClassName="p-0"
          action={
            <Button variant="secondary" size="sm" onClick={() => onNavigateTab('activity')}>
              <span>Open Live Feed</span>
            </Button>
          }
        >
          <div className="divide-y divide-[#111317]/10">
            {loading && activity.length === 0 ? (
              <div className="p-5 text-xs font-mono text-[#4B5260]">Syncing telemetry...</div>
            ) : activity.length === 0 ? (
              <EmptyState
                title="No classroom submissions yet"
                description="As Red and Blue students probe labs and verify fixes, events stream here."
                className="border-0 rounded-none py-8"
              />
            ) : (
              activity.slice(0, 7).map((item) => {
                const kind = getActivityKindMeta(item.kind);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      onOpenTelemetryItem ? onOpenTelemetryItem(item) : onNavigateTab('activity')
                    }
                    className="w-full text-left px-5 py-3 space-y-1 hover:bg-[#EAE4D7]/55 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#B45309] group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Badge variant={kind.variant}>{kind.label}</Badge>
                        <Badge variant={getActivityStatusVariant(item.status)}>{item.status}</Badge>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs font-mono text-[#4B5260] tabular-nums">
                        <span>{formatUtcTimestamp(item.timestamp)}</span>
                        <ArrowRight className="w-3 h-3 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-[transform,opacity]" />
                      </div>
                    </div>
                    <div className="text-[13px] font-medium text-[#111317] truncate">
                      {item.actor} · {item.title}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </HairlineCard>
      </div>
    </div>
  );
}
