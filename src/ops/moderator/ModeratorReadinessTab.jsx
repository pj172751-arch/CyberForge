import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { ArrowRight, ChartBar, Funnel, Warning } from '@phosphor-icons/react';
import { Badge, Button, EmptyState } from '../../components/ui/primitives';
import { TabPillGlide } from '../../components/ui/microSpells';
import { EngineReadinessBarChart } from '../components/OpsCharts';
import { ENGINE_META, resolveEngineFromRef } from '../opsUtils';

const TRIAGE_CHIPS = [
  { id: 'all', label: 'All Labs' },
  { id: 'unpatched', label: 'Red Broke / Unpatched' },
  { id: 'traps', label: 'Weak-Fix Traps' },
  { id: 'inactive', label: 'Zero Activity' },
];

const ENGINE_CHIPS = [
  { id: 'all', label: 'All 3 Engines' },
  { id: 'dvwa', label: 'Classic Web :8081' },
  { id: 'modern', label: 'Modern API :8082' },
  { id: 'ai', label: 'AI & Agents :8083' },
];

const VALID_TRIAGE_IDS = new Set(TRIAGE_CHIPS.map((c) => c.id));
const VALID_ENGINE_IDS = new Set(ENGINE_CHIPS.map((c) => c.id));

export default function ModeratorReadinessTab({
  readiness = [],
  onOpenLabActivity,
  onInspectLab,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTriage = searchParams.get('triage') || 'all';
  const rawEngine = searchParams.get('engine') || 'all';
  const triageFilter = VALID_TRIAGE_IDS.has(rawTriage) ? rawTriage : 'all';
  const engineFilter = VALID_ENGINE_IDS.has(rawEngine) ? rawEngine : 'all';

  const setTriageFilter = (next) => {
    const value = typeof next === 'function' ? next(triageFilter) : next;
    const nextParams = new URLSearchParams(searchParams);
    if (!value || value === 'all') nextParams.delete('triage');
    else nextParams.set('triage', value);
    setSearchParams(nextParams, { replace: true });
  };

  const setEngineFilter = (next) => {
    const value = typeof next === 'function' ? next(engineFilter) : next;
    const nextParams = new URLSearchParams(searchParams);
    if (!value || value === 'all') nextParams.delete('engine');
    else nextParams.set('engine', value);
    setSearchParams(nextParams, { replace: true });
  };

  const filtered = useMemo(() => {
    return readiness.filter((row) => {
      const eng = resolveEngineFromRef(row.module_key, row.target_engine);
      if (engineFilter !== 'all' && eng !== engineFilter) return false;
      if (triageFilter === 'unpatched') {
        return (row.red_solves || 0) > 0 && (row.blue_verified || 0) === 0;
      }
      if (triageFilter === 'traps') {
        return (row.medium_trap_failures || 0) > 0;
      }
      if (triageFilter === 'inactive') {
        return (row.red_attempts || 0) === 0 && (row.blue_attempts || 0) === 0;
      }
      return true;
    });
  }, [readiness, triageFilter, engineFilter]);

  const unpatchedCount = useMemo(
    () => readiness.filter((r) => (r.red_solves || 0) > 0 && (r.blue_verified || 0) === 0).length,
    [readiness]
  );
  const trapCount = useMemo(
    () => readiness.filter((r) => (r.medium_trap_failures || 0) > 0).length,
    [readiness]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#B45309] font-semibold">
            24-Lab 3-Engine Curriculum Matrix
          </p>
          <h1 className="font-editorial font-normal text-3xl sm:text-[34px] text-[#111317] leading-tight text-balance">
            Skill Gaps &amp; Cohort Readiness
          </h1>
          <p className="text-[14px] text-[#4B5260] mt-1 text-pretty">
            Spot exactly which labs Red Team solves, which ones Blue Team leaves unpatched, and where students fall for weak blocklist fixes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="red">{unpatchedCount} Unpatched Gaps</Badge>
          <Badge variant="amber">{trapCount} Blocklist Traps</Badge>
        </div>
      </div>

      {/* Interactive Normalized 3-Engine Bar Chart */}
      <EngineReadinessBarChart
        readiness={readiness}
        title="Engine Mastery Comparison (%)"
        onSelectEngine={(eng) => {
          if (!eng) return;
          setEngineFilter((prev) => (prev === eng ? 'all' : eng));
        }}
      />

      {/* Filters */}
      <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Funnel className="w-4 h-4 text-[#4B5260] shrink-0" />
          <TabPillGlide
            ariaLabel="Triage focus filter"
            activeId={triageFilter}
            onChange={setTriageFilter}
            size="sm"
            tone="ink"
            items={TRIAGE_CHIPS}
          />
        </div>

        <TabPillGlide
          ariaLabel="Engine filter"
          activeId={engineFilter}
          onChange={setEngineFilter}
          size="sm"
          tone="paper"
          items={ENGINE_CHIPS}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ChartBar}
          title="No labs match this readiness filter"
          description="Switch back to All Labs or select another target engine."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setTriageFilter('all');
                setEngineFilter('all');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((row) => {
            const eng = ENGINE_META[resolveEngineFromRef(row.module_key, row.target_engine)] || ENGINE_META.dvwa;
            const redMax = Math.max(1, row.red_attempts || 0);
            const blueMax = Math.max(1, row.blue_attempts || 0);
            const redPct = Math.round(((row.red_solves || 0) / redMax) * 100);
            const bluePct = Math.round(((row.blue_verified || 0) / blueMax) * 100);
            const isGap = (row.red_solves || 0) > 0 && (row.blue_verified || 0) === 0;

            return (
              <article
                key={row.challenge_id}
                className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg p-4 space-y-3.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-bold text-[#111317] truncate">{row.title}</h2>
                      <p className="text-xs font-mono text-[#4B5260] mt-0.5">
                        {row.vulnerability_type || row.module_key} · {row.difficulty}
                      </p>
                    </div>
                    <Badge variant={eng.badgeVariant}>{eng.shortLabel}</Badge>
                  </div>

                  {/* Paired Red vs Blue Bars */}
                  <div className="space-y-2 pt-1">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#B42318]">Red Team Exploit Solves</span>
                        <span className="font-mono tabular-nums text-[#111317]">
                          {row.red_solves} / {row.red_attempts} ({redPct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#EAE4D7] overflow-hidden">
                        <div className="h-full bg-[#D92D20] rounded-full" style={{ width: `${redPct}%` }} />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#1E3A8A]">Blue Team Verified Patches</span>
                        <span className="font-mono tabular-nums text-[#111317]">
                          {row.blue_verified} / {row.blue_attempts} ({bluePct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#EAE4D7] overflow-hidden">
                        <div className="h-full bg-[#1E40AF] rounded-full" style={{ width: `${bluePct}%` }} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#111317]/10 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isGap && <Badge variant="red">Unpatched Gap</Badge>}
                    {(row.medium_trap_failures || 0) > 0 && (
                      <Badge variant="amber">
                        <Warning className="w-3 h-3" weight="bold" />
                        <span>{row.medium_trap_failures} Weak-Fix Trap(s)</span>
                      </Badge>
                    )}
                    {!isGap && (row.medium_trap_failures || 0) === 0 && (
                      <span className="text-xs font-mono text-[#4B5260]">Balanced / Ready</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {onInspectLab && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onInspectLab(row.challenge_id)}
                      >
                        Inspect Lab
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenLabActivity?.(row.challenge_id)}
                    >
                      <span>Inspect Log</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
