import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TabPillGlide } from '../../components/ui/microSpells';
import { ENGINE_META, resolveEngineFromRef, useOpsReducedMotion } from '../opsUtils';
import { HairlineCard, HairlineNumberRoll } from './HairlinePrimitives';

const RANGE_OPTIONS = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
  { id: 'all', label: 'All' },
];

const CHART_COLORS = {
  red: '#D92D20',
  blue: '#1E40AF',
  emerald: '#047857',
  brass: '#B45309',
  untouched: '#D8D2C5',
  grid: 'rgba(17, 19, 23, 0.08)',
  tick: '#4B5260',
};

function parseEventTime(raw) {
  if (!raw) return null;
  const normalized = typeof raw === 'string' && !raw.endsWith('Z') && !raw.includes('+') ? `${raw}Z` : raw;
  const ts = Date.parse(normalized);
  return Number.isFinite(ts) ? ts : null;
}

function formatDayKey(ts) {
  const d = new Date(ts);
  return d.toISOString().slice(0, 10);
}

function formatDayLabel(dayKey) {
  const d = new Date(`${dayKey}T00:00:00Z`);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatHourLabel(ts) {
  const d = new Date(ts);
  return `${String(d.getUTCHours()).padStart(2, '0')}:00`;
}

function bucketActivitySeries(events = [], rangeKey = '7d') {
  const parsed = events
    .map((e) => ({ e, ts: parseEventTime(e?.timestamp) }))
    .filter((x) => x.ts !== null);

  const now = Date.now();
  const useHourly =
    rangeKey === '24h' ||
    (rangeKey === 'all' &&
      parsed.length > 0 &&
      Math.max(...parsed.map((x) => x.ts)) - Math.min(...parsed.map((x) => x.ts)) <= 48 * 3600 * 1000);

  if (useHourly) {
    const stepMs = 3 * 3600 * 1000;
    const bucketCount = 8;
    const endAnchor = Math.ceil(now / stepMs) * stepMs;
    const startAnchor = endAnchor - bucketCount * stepMs;
    const buckets = Array.from({ length: bucketCount }, (_, i) => {
      const slotTs = startAnchor + i * stepMs;
      return { key: String(slotTs), label: formatHourLabel(slotTs), exploits: 0, defenses: 0, audits: 0, slotTs };
    });
    for (const { e, ts } of parsed) {
      if (ts < startAnchor || ts > endAnchor) continue;
      const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor((ts - startAnchor) / stepMs)));
      if (e.status === 'GOVERNANCE_AUDIT' || e.status === 'RECON_BLOCKED') buckets[idx].audits += 1;
      else if (e.kind === 'attempt') buckets[idx].exploits += 1;
      else if (e.kind === 'defense') buckets[idx].defenses += 1;
    }
    return { rows: buckets, totalInWindow: buckets.reduce((s, b) => s + b.exploits + b.defenses + b.audits, 0) };
  }

  let days = rangeKey === '30d' ? 30 : 7;
  if (rangeKey === 'all' && parsed.length > 0) {
    const minTs = Math.min(...parsed.map((x) => x.ts));
    const spanDays = Math.ceil((now - minTs) / 86400000) + 1;
    days = Math.min(60, Math.max(7, spanDays));
  }

  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  const map = new Map();
  const ordered = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const ts = todayUtc.getTime() - i * 86400000;
    const key = formatDayKey(ts);
    const row = { key, label: formatDayLabel(key), exploits: 0, defenses: 0, audits: 0 };
    map.set(key, row);
    ordered.push(row);
  }
  for (const { e, ts } of parsed) {
    const row = map.get(formatDayKey(ts));
    if (!row) continue;
    if (e.status === 'GOVERNANCE_AUDIT' || e.status === 'RECON_BLOCKED') row.audits += 1;
    else if (e.kind === 'attempt') row.exploits += 1;
    else if (e.kind === 'defense') row.defenses += 1;
  }
  return { rows: ordered, totalInWindow: ordered.reduce((s, b) => s + b.exploits + b.defenses + b.audits, 0) };
}

function OpsChartTooltip({ active, payload, label, valueSuffix = '', extraNote }) {
  if (!active || !payload || payload.length === 0) return null;
  const visible = payload.filter((entry) => entry && entry.dataKey !== '__empty');
  if (visible.length === 0) return null;
  return (
    <div className="rounded-md border border-[#111317]/20 bg-[#FAF8F3] px-3 py-2 shadow-sm text-xs">
      {label ? <div className="font-semibold text-[#111317] mb-1.5">{String(label)}</div> : null}
      <div className="space-y-1">
        {visible.map((entry) => (
          <div key={String(entry.dataKey || entry.name)} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-[#4B5260]">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: entry.color || '#111317' }} />
              <span className="truncate max-w-[160px]">{String(entry.name || entry.dataKey)}</span>
            </span>
            <span className="font-mono tabular-nums font-semibold text-[#111317]">
              {String(entry.value ?? 0)}
              {valueSuffix}
            </span>
          </div>
        ))}
      </div>
      {extraNote ? <div className="mt-1.5 pt-1.5 border-t border-[#111317]/10 text-xs text-[#4B5260]">{extraNote(visible[0]?.payload)}</div> : null}
    </div>
  );
}

export function PlatformActivityAreaChart({ activity = [], range = '7d', onRangeChange }) {
  const reducedMotion = useOpsReducedMotion();
  const { rows, totalInWindow } = useMemo(() => bucketActivitySeries(activity, range), [activity, range]);

  return (
    <HairlineCard
      eyebrow="Recent Telemetry Window"
      title="Platform Activity & Security Signals"
      subtitle={`Latest ${activity.length || 0} platform events (exploits, verified patches, audits & blocked recon).`}
      action={
        <TabPillGlide
          ariaLabel="Platform telemetry window"
          activeId={range}
          onChange={onRangeChange}
          size="sm"
          tone="paper"
          items={RANGE_OPTIONS}
        />
      }
      footer={
        <div className="flex flex-wrap items-center gap-5 text-xs text-[#4B5260]">
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-0.5 bg-[#D92D20] inline-block" />Exploits</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-0.5 bg-[#047857] inline-block" />Patches</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-0.5 bg-[#B45309] inline-block" />Audits &amp; Recon</span>
          <span className="ml-auto font-mono tabular-nums">{totalInWindow} events in window</span>
        </div>
      }
    >
      <div className="h-[224px] min-w-0 relative">
        <ResponsiveContainer width="100%" height="100%" debounce={80}>
          <AreaChart data={rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="cfAdminExploits" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={CHART_COLORS.red} stopOpacity={0.22} />
                <stop offset="95%" stopColor={CHART_COLORS.red} stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id="cfAdminDefenses" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={CHART_COLORS.emerald} stopOpacity={0.2} />
                <stop offset="95%" stopColor={CHART_COLORS.emerald} stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id="cfAdminAudits" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={CHART_COLORS.brass} stopOpacity={0.22} />
                <stop offset="95%" stopColor={CHART_COLORS.brass} stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} strokeDasharray="3 3" />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: CHART_COLORS.tick }} axisLine={false} tickLine={false} minTickGap={18} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: CHART_COLORS.tick }} axisLine={false} tickLine={false} width={38} />
            <Tooltip content={<OpsChartTooltip />} />
            <Area type="monotone" dataKey="exploits" name="Exploits" stroke={CHART_COLORS.red} strokeWidth={2} fill="url(#cfAdminExploits)" isAnimationActive={!reducedMotion} />
            <Area type="monotone" dataKey="defenses" name="Defenses" stroke={CHART_COLORS.emerald} strokeWidth={2} fill="url(#cfAdminDefenses)" isAnimationActive={!reducedMotion} />
            <Area type="monotone" dataKey="audits" name="Audits & Recon" stroke={CHART_COLORS.brass} strokeWidth={1.75} fill="url(#cfAdminAudits)" isAnimationActive={!reducedMotion} />
          </AreaChart>
        </ResponsiveContainer>
        {totalInWindow === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="px-3 py-1 rounded border border-[#111317]/15 bg-[#FAF8F3]/95 text-xs font-mono text-[#4B5260]">
              No activity recorded in this window
            </span>
          </div>
        )}
      </div>
    </HairlineCard>
  );
}

export function AdminSeatDonutChart({
  moderatorsCount = 0,
  attackersCount = 0,
  defendersCount = 0,
  unassignedCount = 0,
  onInspectUnassigned,
}) {
  const reducedMotion = useOpsReducedMotion();
  const totalLearners = Math.max(0, attackersCount + defendersCount);
  const assignedLearners = Math.max(0, totalLearners - unassignedCount);
  const totalSeats = moderatorsCount + totalLearners;

  const slices = useMemo(() => {
    const raw = [
      { key: 'instructors', name: 'Instructors', value: moderatorsCount, color: CHART_COLORS.brass },
      { key: 'assigned', name: 'Assigned Learners', value: assignedLearners, color: CHART_COLORS.emerald },
      { key: 'unassigned', name: 'Unassigned Learners', value: unassignedCount, color: CHART_COLORS.red },
    ].filter((s) => s.value > 0);
    return raw.length > 0 ? raw : [{ key: '__empty', name: 'Empty', value: 1, color: '#EAE4D7' }];
  }, [moderatorsCount, assignedLearners, unassignedCount]);

  return (
    <HairlineCard
      eyebrow="Seat Allocation"
      title="Staff & Student Assignment"
      subtitle={`Exact counts: ${attackersCount} Red · ${defendersCount} Blue`}
      footer={
        <div className="space-y-1.5 text-xs">
          {[
            { label: 'Instructors', count: moderatorsCount, color: 'bg-[#B45309]' },
            { label: 'Assigned Learners', count: assignedLearners, color: 'bg-[#047857]' },
            { label: 'Unassigned Learners', count: unassignedCount, color: 'bg-[#D92D20]', action: unassignedCount > 0 ? onInspectUnassigned : null },
          ].map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-[#4B5260]">
                <span className={`w-2 h-2 rounded-sm ${item.color}`} />
                {item.action ? (
                  <button type="button" onClick={item.action} className="underline decoration-[#D92D20]/50 hover:text-[#111317] font-medium">
                    {item.label}
                  </button>
                ) : (
                  <span>{item.label}</span>
                )}
              </span>
              <span className="font-mono tabular-nums font-semibold text-[#111317]">{item.count}</span>
            </div>
          ))}
        </div>
      }
    >
      <div className="h-[192px] min-w-0 relative">
        <ResponsiveContainer width="100%" height="100%" debounce={80}>
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={58}
              outerRadius={80}
              paddingAngle={totalSeats > 0 ? 2 : 0}
              stroke="none"
              isAnimationActive={!reducedMotion}
              onClick={(_entry, idx) => {
                if (slices[idx]?.key === 'unassigned') onInspectUnassigned?.();
              }}
              style={{ cursor: unassignedCount > 0 ? 'pointer' : 'default' }}
            >
              {slices.map((s) => (
                <Cell key={s.key} fill={s.color} />
              ))}
            </Pie>
            {totalSeats > 0 && <Tooltip content={<OpsChartTooltip />} />}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <HairlineNumberRoll value={totalSeats} className="text-2xl font-bold text-[#111317]" />
          <span className="text-xs font-mono text-[#4B5260]">total seats</span>
        </div>
      </div>
    </HairlineCard>
  );
}

export function InstructorWorkloadBarChart({ moderators = [], onSelectInstructor }) {
  const reducedMotion = useOpsReducedMotion();
  const data = useMemo(
    () =>
      [...moderators]
        .map((m) => ({
          id: m.moderator_id,
          name: (m.username || `#${m.moderator_id}`).slice(0, 14),
          fullName: m.username || `Moderator #${m.moderator_id}`,
          students: m.accounts_managed ?? (m.assigned_attackers_count ?? 0) + (m.assigned_defenders_count ?? 0),
          labs: m.challenges_count ?? m.authored_challenges_count ?? 0,
        }))
        .sort((a, b) => b.students + b.labs - (a.students + a.labs))
        .slice(0, 6),
    [moderators]
  );

  const handleBarClick = (entry, idx) => {
    const id = entry?.payload?.id ?? entry?.id ?? data[idx]?.id;
    if (id != null) onSelectInstructor?.(id);
  };

  return (
    <HairlineCard
      eyebrow="Staff Workload"
      title="Students & Authored Labs per Instructor"
      subtitle="Top 6 instructors. Click any bar to inspect that instructor's dossier."
    >
      {data.length === 0 ? (
        <div className="h-[196px] flex items-center justify-center text-xs font-mono text-[#4B5260]">
          No instructors provisioned yet.
        </div>
      ) : (
        <div className="h-[196px] min-w-0">
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 4, right: 14, left: 6, bottom: 4 }}
            >
              <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} strokeDasharray="3 3" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: CHART_COLORS.tick }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" width={104} tick={{ fontSize: 12, fill: '#111317' }} axisLine={false} tickLine={false} />
              <Tooltip
                content={
                  <OpsChartTooltip extraNote={(row) => (row?.fullName ? `Instructor: ${row.fullName} (click to open)` : null)} />
                }
              />
              <Bar dataKey="students" name="Students" stackId="a" fill={CHART_COLORS.blue} radius={[0, 0, 0, 0]} isAnimationActive={!reducedMotion} cursor="pointer" onClick={handleBarClick} />
              <Bar dataKey="labs" name="Authored Labs" stackId="a" fill={CHART_COLORS.brass} radius={[0, 4, 4, 0]} isAnimationActive={!reducedMotion} cursor="pointer" onClick={handleBarClick} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </HairlineCard>
  );
}

export function EngineReadinessBarChart({ readiness = [], onSelectEngine, title = '3-Engine Red vs. Blue Mastery (%)' }) {
  const reducedMotion = useOpsReducedMotion();
  const data = useMemo(() => {
    const groups = ['dvwa', 'modern', 'ai'].map((eng) => {
      const items = readiness.filter((r) => resolveEngineFromRef(r.module_key, r.target_engine) === eng);
      const total = items.length;
      const redSolved = items.filter((r) => (r.red_solves || 0) > 0).length;
      const bluePatched = items.filter((r) => (r.blue_verified || 0) > 0).length;
      const traps = items.reduce((s, r) => s + (r.medium_trap_failures || 0), 0);
      return {
        engine: eng,
        label: ENGINE_META[eng].shortLabel,
        total,
        redSolved,
        bluePatched,
        traps,
        redPct: total > 0 ? Math.round((redSolved / total) * 100) : 0,
        bluePct: total > 0 ? Math.round((bluePatched / total) * 100) : 0,
      };
    });
    return groups;
  }, [readiness]);

  const handleBarClick = (entry, idx) => {
    const eng = entry?.payload?.engine ?? entry?.engine ?? data[idx]?.engine;
    if (eng) onSelectEngine?.(eng);
  };

  return (
    <HairlineCard
      eyebrow="Normalized Across Engines"
      title={title}
      subtitle="Percentage of labs solved (Red) vs. verified patched (Blue). Click a bar to filter Skill Gaps."
      footer={
        <div className="flex flex-wrap items-center gap-5 text-xs text-[#4B5260]">
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#D92D20]" />Red Solved %</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#1E40AF]" />Blue Verified %</span>
        </div>
      }
    >
      <div className="h-[224px] min-w-0">
        <ResponsiveContainer width="100%" height="100%" debounce={80}>
          <BarChart
            data={data}
            margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
            barGap={6}
          >
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} strokeDasharray="3 3" />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#111317' }} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 12, fill: CHART_COLORS.tick }} axisLine={false} tickLine={false} width={48} />
            <Tooltip
              content={
                <OpsChartTooltip
                  valueSuffix="%"
                  extraNote={(row) =>
                    row ? `${row.redSolved}/${row.total} Red · ${row.bluePatched}/${row.total} Blue · ${row.traps} Weak-Fix Trap(s)` : null
                  }
                />
              }
            />
            <Bar dataKey="redPct" name="Red Solved" fill={CHART_COLORS.red} radius={[4, 4, 0, 0]} isAnimationActive={!reducedMotion} cursor="pointer" onClick={handleBarClick} />
            <Bar dataKey="bluePct" name="Blue Verified" fill={CHART_COLORS.blue} radius={[4, 4, 0, 0]} isAnimationActive={!reducedMotion} cursor="pointer" onClick={handleBarClick} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </HairlineCard>
  );
}

export function LabCoverageDonutChart({ readiness = [], onSelectTriage }) {
  const reducedMotion = useOpsReducedMotion();
  const counts = useMemo(() => {
    const out = { patched: 0, trap: 0, unpatched: 0, untouched: 0 };
    for (const r of readiness) {
      if ((r.blue_verified || 0) > 0) out.patched += 1;
      else if ((r.medium_trap_failures || 0) > 0) out.trap += 1;
      else if ((r.red_solves || 0) > 0) out.unpatched += 1;
      else out.untouched += 1;
    }
    return out;
  }, [readiness]);

  const total = readiness.length;
  const masteryPct = total > 0 ? Math.round((counts.patched / total) * 100) : 0;
  const slices = useMemo(() => {
    const raw = [
      { key: 'all', name: 'Verified Patched', value: counts.patched, color: CHART_COLORS.emerald },
      { key: 'traps', name: 'Weak-Fix Trap', value: counts.trap, color: CHART_COLORS.brass },
      { key: 'unpatched', name: 'Unpatched Gap', value: counts.unpatched, color: CHART_COLORS.red },
      { key: 'inactive', name: 'Untouched', value: counts.untouched, color: CHART_COLORS.untouched },
    ].filter((s) => s.value > 0);
    return raw.length > 0 ? raw : [{ key: '__empty', name: 'Empty', value: 1, color: '#EAE4D7' }];
  }, [counts]);

  return (
    <HairlineCard
      eyebrow="Mutually Exclusive Status"
      title="Lab Coverage Breakdown"
      subtitle={`Each of ${total} labs counted once by highest triage priority.`}
      footer={
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
          {[
            { key: 'all', label: 'Patched', count: counts.patched, dot: 'bg-[#047857]' },
            { key: 'traps', label: 'Weak-Fix', count: counts.trap, dot: 'bg-[#B45309]' },
            { key: 'unpatched', label: 'Unpatched', count: counts.unpatched, dot: 'bg-[#D92D20]' },
            { key: 'inactive', label: 'Untouched', count: counts.untouched, dot: 'bg-[#D8D2C5]' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectTriage?.(item.key)}
              className="flex items-center justify-between gap-2 text-[#4B5260] hover:text-[#111317] text-left"
            >
              <span className="inline-flex items-center gap-1.5"><span className={`w-2 h-2 rounded-sm ${item.dot}`} />{item.label}</span>
              <span className="font-mono tabular-nums font-semibold text-[#111317]">{item.count}</span>
            </button>
          ))}
        </div>
      }
    >
      <div className="h-[192px] min-w-0 relative">
        <ResponsiveContainer width="100%" height="100%" debounce={80}>
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={58}
              outerRadius={80}
              paddingAngle={total > 0 ? 2 : 0}
              stroke="none"
              isAnimationActive={!reducedMotion}
              cursor="pointer"
              onClick={(_entry, idx) => {
                const k = slices[idx]?.key;
                if (k && k !== '__empty') onSelectTriage?.(k);
              }}
            >
              {slices.map((s) => (
                <Cell key={s.key} fill={s.color} />
              ))}
            </Pie>
            {total > 0 && <Tooltip content={<OpsChartTooltip />} />}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <HairlineNumberRoll value={masteryPct} suffix="%" className="text-2xl font-bold text-[#111317]" />
          <span className="text-xs font-mono text-[#4B5260]">patched</span>
        </div>
      </div>
    </HairlineCard>
  );
}

export function CohortActivityAreaChart({ activity = [], range = '7d', onRangeChange }) {
  const reducedMotion = useOpsReducedMotion();
  const { rows, totalInWindow } = useMemo(() => bucketActivitySeries(activity, range), [activity, range]);

  return (
    <HairlineCard
      eyebrow="Recent Telemetry Window"
      title="Cohort Exploits vs. Defenses"
      subtitle={`Latest ${activity.length || 0} cohort events. Auto-switches to 3h slots inside 48h bursts.`}
      action={
        <TabPillGlide
          ariaLabel="Cohort activity window"
          activeId={range}
          onChange={onRangeChange}
          size="sm"
          tone="paper"
          items={RANGE_OPTIONS}
        />
      }
      footer={
        <div className="flex flex-wrap items-center gap-5 text-xs text-[#4B5260]">
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-0.5 bg-[#D92D20] inline-block" />Red Exploits</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-0.5 bg-[#1E40AF] inline-block" />Blue Defenses</span>
          <span className="ml-auto font-mono tabular-nums">{totalInWindow} events in window</span>
        </div>
      }
    >
      <div className="h-[214px] min-w-0 relative">
        <ResponsiveContainer width="100%" height="100%" debounce={80}>
          <AreaChart data={rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="cfModExploits" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={CHART_COLORS.red} stopOpacity={0.22} />
                <stop offset="95%" stopColor={CHART_COLORS.red} stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id="cfModDefenses" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={CHART_COLORS.blue} stopOpacity={0.22} />
                <stop offset="95%" stopColor={CHART_COLORS.blue} stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} strokeDasharray="3 3" />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: CHART_COLORS.tick }} axisLine={false} tickLine={false} minTickGap={18} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: CHART_COLORS.tick }} axisLine={false} tickLine={false} width={38} />
            <Tooltip content={<OpsChartTooltip />} />
            <Area type="monotone" dataKey="exploits" name="Red Exploits" stroke={CHART_COLORS.red} strokeWidth={2} fill="url(#cfModExploits)" isAnimationActive={!reducedMotion} />
            <Area type="monotone" dataKey="defenses" name="Blue Defenses" stroke={CHART_COLORS.blue} strokeWidth={2} fill="url(#cfModDefenses)" isAnimationActive={!reducedMotion} />
          </AreaChart>
        </ResponsiveContainer>
        {totalInWindow === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="px-3 py-1 rounded border border-[#111317]/15 bg-[#FAF8F3]/95 text-xs font-mono text-[#4B5260]">
              No cohort activity in this window
            </span>
          </div>
        )}
      </div>
    </HairlineCard>
  );
}
