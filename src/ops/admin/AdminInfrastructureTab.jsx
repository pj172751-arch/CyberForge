import React from 'react';
import { ArrowsClockwise, Database, HardDrives, ShieldCheck } from '@phosphor-icons/react';
import { API_BASE } from '../../shared/api/client';
import { formatUtcTimestamp } from '../../shared/utils/formatters';
import { Badge, Button } from '../../components/ui/primitives';
import { ENGINE_META, deriveRangeStatus, getRangeStatusBadge } from '../opsUtils';

const FROZEN_TABLES = [
  { name: 'admin', desc: 'Root Admin accounts' },
  { name: 'moderator', desc: 'Range Instructors' },
  { name: 'attacker', desc: 'Red Team students' },
  { name: 'defender', desc: 'Blue Team students' },
  { name: 'challenges', desc: '3-engine lab definitions' },
  { name: 'attempts', desc: 'Exploit submissions' },
  { name: 'defenses', desc: 'Defense verifications' },
  { name: 'alerts', desc: 'Security & audit log' },
];

export default function AdminInfrastructureTab({
  dbHealth,
  rangesHealth,
  ragStatus = null,
  ragSyncing = false,
  onSyncRagIndex,
  lastSyncedAt,
  refreshing,
  onForceProbe,
}) {
  const ragBadge = !ragStatus
    ? { variant: 'neutral', label: 'CHECKING' }
    : ragStatus.status === 'ok'
      ? { variant: 'green', label: 'INDEX READY' }
      : ragStatus.status === 'partial'
        ? { variant: 'amber', label: 'PARTIAL INDEX' }
        : ragStatus.status === 'bm25_only'
          ? { variant: 'cobalt', label: 'BM25 ONLY' }
          : { variant: 'red', label: String(ragStatus.status || 'DEGRADED').toUpperCase() };
  const dbOk = dbHealth?.status === 'ok' && dbHealth?.database === 'connected';
  const resolvedApi =
    API_BASE || (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : ':8443');

  const engines = [
    { ...ENGINE_META.dvwa, raw: rangesHealth?.dvwa, status: deriveRangeStatus(rangesHealth?.dvwa), subtitle: 'PHP / SQL / XSS / CSRF / Upload (14 Labs)' },
    { ...ENGINE_META.modern, raw: rangesHealth?.modern, status: deriveRangeStatus(rangesHealth?.modern), subtitle: 'Python REST JWT / IDOR / GraphQL (5 Labs)' },
    { ...ENGINE_META.ai, raw: rangesHealth?.ai, status: deriveRangeStatus(rangesHealth?.ai), subtitle: 'Prompt Injection / RAG / MCP / SOC (5 Labs)' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#047857] font-semibold">
            9-Container Zero-Egress Topology
          </p>
          <h1 className="font-editorial font-normal text-3xl sm:text-[34px] text-[#111317] leading-tight text-balance">
            Servers &amp; Data Health
          </h1>
          <p className="text-[14px] text-[#4B5260] mt-1 text-pretty">
            Verify live connectivity across PostgreSQL and all 3 isolated range networks (zero internet egress).
          </p>
        </div>

        <div className="flex items-center gap-3">
          {lastSyncedAt && (
            <span className="text-xs font-mono text-[#4B5260]">
              Checked {formatUtcTimestamp(lastSyncedAt)}
            </span>
          )}
          <Button variant="primary" size="sm" onClick={onForceProbe} loading={refreshing}>
            <ArrowsClockwise className="w-4 h-4" />
            <span>Run Live Health Check</span>
          </Button>
        </div>
      </div>

      {/* Interactive Architectural SVG Schematic */}
      <section className="cf-darkroom rounded-lg border border-[#111317]/25 p-5 overflow-x-auto">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <HardDrives className="w-4 h-4 text-[#047857]" weight="bold" />
            <span className="text-sm font-bold text-[#FAF8F3]">Dual-Origin BFF &amp; Isolated Lab Networks</span>
          </div>
          <Badge variant={dbOk ? 'green' : 'amber'}>{dbOk ? 'CONTROL PLANE READY' : 'CHECK DB'}</Badge>
        </div>

        <svg
          viewBox="0 0 880 180"
          className="w-full min-w-[640px] h-auto block"
          role="img"
          aria-label="CyberForge architecture diagram connecting Gateway, FastAPI, PostgreSQL, and 3 isolated target engines"
        >
          {/* Gateway Node */}
          <rect x="16" y="46" width="184" height="88" rx="8" fill="#181C24" stroke="#475569" strokeWidth="1.5" />
          <text x="30" y="76" fill="#FAF8F3" fontSize="13" fontWeight="700">Gateway BFF</text>
          <text x="30" y="98" fill="#94A3B8" fontSize="12" fontFamily="monospace">:8080 Public · :8443 Ops</text>
          <text x="30" y="118" fill="#10B981" fontSize="12" fontFamily="monospace">Signed Plane Headers</text>

          {/* Line to FastAPI */}
          <line x1="200" y1="90" x2="244" y2="90" stroke="#10B981" strokeWidth="2" />

          {/* FastAPI Control Plane */}
          <rect x="244" y="46" width="198" height="88" rx="8" fill="#181C24" stroke="#F59E0B" strokeWidth="1.5" />
          <text x="260" y="76" fill="#FAF8F3" fontSize="13" fontWeight="700">FastAPI API (:8000)</text>
          <text x="260" y="98" fill="#94A3B8" fontSize="12" fontFamily="monospace">RBAC + ABAC + ReBAC</text>
          <text x="260" y="118" fill="#F59E0B" fontSize="12" fontFamily="monospace">Origin: {resolvedApi.replace(/^https?:\/\//, '')}</text>

          {/* Branches to DB & 3 Engines */}
          <line x1="442" y1="90" x2="490" y2="28" stroke={dbOk ? '#10B981' : '#EF4444'} strokeWidth="2" />
          <line x1="442" y1="90" x2="490" y2="70" stroke={engines[0].status === 'ok' ? '#F59E0B' : '#EF4444'} strokeWidth="2" />
          <line x1="442" y1="90" x2="490" y2="112" stroke={engines[1].status === 'ok' ? '#60A5FA' : '#EF4444'} strokeWidth="2" />
          <line x1="442" y1="90" x2="490" y2="154" stroke={engines[2].status === 'ok' ? '#10B981' : '#EF4444'} strokeWidth="2" />

          {/* Targets */}
          {[
            { y: 12, label: 'PostgreSQL 16 (:5433)', status: dbOk ? 'ONLINE' : 'OFFLINE', color: dbOk ? '#10B981' : '#EF4444' },
            { y: 54, label: 'Classic Web (:8081 · range_isolated)', status: getRangeStatusBadge(engines[0].status).label, color: engines[0].status === 'ok' ? '#10B981' : '#F59E0B' },
            { y: 96, label: 'Modern API (:8082 · modern_isolated)', status: getRangeStatusBadge(engines[1].status).label, color: engines[1].status === 'ok' ? '#10B981' : '#EF4444' },
            { y: 138, label: 'AI & Agents (:8083 · ai_isolated)', status: getRangeStatusBadge(engines[2].status).label, color: engines[2].status === 'ok' ? '#10B981' : '#EF4444' },
          ].map((node) => (
            <g key={node.label}>
              <rect x="490" y={node.y} width="374" height="32" rx="6" fill="#181C24" stroke="#334155" strokeWidth="1" />
              <circle cx="508" cy={node.y + 16} r="4.5" fill={node.color} />
              <text x="522" y={node.y + 20} fill="#ECEFF4" fontSize="12" fontFamily="monospace">{node.label}</text>
              <text x="850" y={node.y + 20} textAnchor="end" fill={node.color} fontSize="12" fontWeight="700" fontFamily="monospace">{node.status}</text>
            </g>
          ))}
        </svg>
      </section>

      {/* Spacious 2-Row Cards (Postgres + 3 Engines) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-[#111317]">
              <Database className="w-4 h-4 text-[#047857]" weight="bold" />
              <span>PostgreSQL 16 (app_db)</span>
            </div>
            <Badge variant={dbOk ? 'green' : 'red'}>{dbOk ? 'CONNECTED' : 'DEGRADED'}</Badge>
          </div>
          <p className="text-[13px] text-[#4B5260]">
            Stores all 8 core tables on the internal bridge network. Host telemetry exposed strictly on 127.0.0.1.
          </p>
          <div className="text-xs font-mono text-[#4B5260]">Database: {dbHealth?.database || 'cyberforge'}</div>
        </div>

        {engines.map((eng) => {
          const badge = getRangeStatusBadge(eng.status);
          return (
            <div key={eng.id} className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-[#111317]">
                  <ShieldCheck className="w-4 h-4 text-[#111317]" weight="bold" />
                  <span>{eng.label}</span>
                </div>
                <Badge variant={badge.variant}>{badge.label}</Badge>
              </div>
              <p className="text-[13px] text-[#4B5260]">{eng.subtitle}</p>
              <div className="text-xs font-mono text-[#4B5260]">
                Loopback Proxy: {eng.raw?.base_url || eng.url} · Zero internet egress
              </div>
            </div>
          );
        })}
      </div>

      {/* RAG Tutor Knowledge Index Card */}
      <section className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#047857]" weight="bold" />
              <h2 className="text-base font-bold text-[#111317]">RAG Tutor Knowledge Index</h2>
              <Badge variant={ragBadge.variant}>{ragBadge.label}</Badge>
            </div>
            <p className="text-[13px] text-[#4B5260]">
              Hybrid BM25 + Gemini vector index powering the learner Socratic AI Tutor.
            </p>
          </div>
          {typeof onSyncRagIndex === 'function' && (
            <Button variant="secondary" size="sm" onClick={onSyncRagIndex} loading={ragSyncing}>
              <ArrowsClockwise className="w-4 h-4" />
              <span>Sync RAG Index</span>
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-md bg-[#F3EFE6] border border-[#111317]/15">
            <div className="text-xs font-mono uppercase text-[#4B5260]">Indexed Coverage</div>
            <div className="font-mono text-sm font-bold text-[#111317] tabular-nums mt-0.5">
              {ragStatus ? `${ragStatus.indexed_chunks} / ${ragStatus.total_chunks} chunks` : 'Pending...'}
            </div>
          </div>
          <div className="p-3 rounded-md bg-[#F3EFE6] border border-[#111317]/15">
            <div className="text-xs font-mono uppercase text-[#4B5260]">Embedding Model</div>
            <div className="font-mono text-sm font-bold text-[#111317] mt-0.5 truncate">
              {ragStatus ? `${ragStatus.embed_model} (${ragStatus.embed_dim}d)` : 'gemini-embedding-001'}
            </div>
          </div>
          <div className="p-3 rounded-md bg-[#F3EFE6] border border-[#111317]/15">
            <div className="text-xs font-mono uppercase text-[#4B5260]">Store Backend</div>
            <div className="font-mono text-sm font-bold text-[#111317] mt-0.5">
              {ragStatus ? ragStatus.backend : 'simple'}
            </div>
          </div>
        </div>
        {ragStatus?.last_error && (
          <p className="text-xs font-mono text-[#92400E]">{ragStatus.last_error}</p>
        )}
      </section>

      {/* 8-Table Frozen Storage Ledger (spacious 2/4-col layout) */}
      <section className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#111317]">Frozen 8-Table Data Contract</h2>
          <Badge variant="ink">Gate 4 Enforced</Badge>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {FROZEN_TABLES.map((tbl) => (
            <div key={tbl.name} className="p-3 rounded-md bg-[#F3EFE6] border border-[#111317]/15">
              <div className="font-mono text-xs font-bold text-[#111317]">{tbl.name}</div>
              <div className="text-xs text-[#4B5260] mt-0.5">{tbl.desc}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
