import React from 'react';
import { Link } from 'react-router';
import { ArrowRight, CheckCircle, Lock } from '@phosphor-icons/react';
import PublicSiteLayout from './PublicSiteLayout';
import { ENGINE_CARDS, ESCALATION_TIERS } from './siteData';
import { PacketInterceptorSprite, RogueDroneSprite, ShieldWardSprite } from './CyberSprites';
import { usePageSeo } from './usePageSeo';

export default function RangesPage({
  currentUser = null,
  defaultAuthLanding = '/dashboard',
  onPrefetchApp,
}) {
  usePageSeo({
    title: 'Live Target Ranges — 24 Isolated Security Labs | CyberForge',
    description:
      'Inspect CyberForge’s three isolated practice environments spanning Classic Web PHP, Modern REST/GraphQL APIs, and deterministic AI & Agentic security.',
    path: '/ranges',
  });

  return (
    <PublicSiteLayout
      currentUser={currentUser}
      defaultAuthLanding={defaultAuthLanding}
      onPrefetchApp={onPrefetchApp}
    >
      <div className="cf-riso-paper">
        {/* Page Header */}
        <section className="border-b-2 border-[#004437] mx-auto max-w-[1360px] px-5 sm:px-8 pt-14 pb-12 sm:pt-20 sm:pb-16">
          <div className="max-w-[70ch] space-y-4">
            <p className="cf-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[#381932]">
              Live Target Ranges · 24 Verified Labs
            </p>
            <h1 className="cf-display text-[42px] sm:text-[54px] leading-[1.03] text-[#004437] text-balance">
              Three isolated engines. Real running code.
            </h1>
            <p className="text-[17px] leading-relaxed text-[#2D5148]">
              Each bug ships across four hardening tiers. Break the target, inspect HTTP traffic, and prove your patch stops attacks while keeping normal users working.
            </p>
          </div>
        </section>

        {/* 3 Engine Cards */}
        <section className="mx-auto max-w-[1360px] px-5 sm:px-8 py-16 sm:py-20 space-y-8">
          {ENGINE_CARDS.map((eng) => {
            const redHref = currentUser
              ? `/courses/${eng.redCourse}`
              : `/signup?role=attacker&next=${encodeURIComponent(`/courses/${eng.redCourse}`)}`;
            const blueHref = currentUser
              ? `/courses/${eng.blueCourse}`
              : `/signup?role=defender&next=${encodeURIComponent(`/courses/${eng.blueCourse}`)}`;

            return (
              <article
                key={eng.id}
                className="cf-poster-frame bg-[#FFF3E6] grid grid-cols-1 lg:grid-cols-12"
              >
                <div className="lg:col-span-4 cf-pine-surface p-6 sm:p-8 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r-2 border-[#381932]">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="cf-mono text-[12px] font-semibold bg-[#B7F2E0] text-[#002E25] px-2 py-0.5">
                        LAB SUITE {eng.index}
                      </span>
                      <span className="cf-mono text-[12px] text-[#B7F2E0]">{eng.labs}</span>
                    </div>
                    <h2 className="cf-display text-[30px] leading-[1.08] text-[#FFF3E6]">
                      {eng.name}
                    </h2>
                    <p className="cf-mono text-[12px] text-[#FFF3E6]/85">
                      {eng.stack} · {eng.port}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-2.5 cf-mono text-[12px] text-[#B7F2E0] border-t border-[#B7F2E0]/20 pt-4">
                    <Lock className="w-4 h-4 shrink-0" weight="bold" />
                    <span>{eng.network} · Offline Safe</span>
                  </div>
                </div>

                <div className="lg:col-span-8 p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2.5">
                      <RogueDroneSprite size={26} />
                      <h3 className="text-[16px] font-bold text-[#381932]">Red Team Attack Surface</h3>
                    </div>
                    <ul className="space-y-2.5 text-[14px] text-[#0B2620]">
                      {eng.attacks.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <span className="w-1.5 h-1.5 bg-[#381932] mt-2 shrink-0" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <Link
                      to={redHref}
                      className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#381932] hover:underline underline-offset-4 pt-1"
                    >
                      <span>Launch Red Course</span>
                      <ArrowRight className="w-4 h-4" weight="bold" />
                    </Link>
                  </div>

                  <div className="space-y-4 flex flex-col justify-between">
                    <div className="space-y-4">
                      <div className="flex items-center gap-2.5">
                        <ShieldWardSprite size={26} />
                        <h3 className="text-[16px] font-bold text-[#004437]">
                          Blue Team Verification
                        </h3>
                      </div>
                      <p className="text-[14px] leading-relaxed text-[#2D5148]">
                        {eng.defenseProof}
                      </p>
                      <div className="p-3.5 border border-[#004437]/25 bg-[#F5E5D4] cf-mono text-[12px] text-[#004437] flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 shrink-0" weight="bold" />
                        <span>Normal Traffic OK gate enforced on every patch</span>
                      </div>
                    </div>
                    <Link
                      to={blueHref}
                      className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#004437] hover:underline underline-offset-4 pt-1"
                    >
                      <span>Launch Blue Course</span>
                      <ArrowRight className="w-4 h-4" weight="bold" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </section>

        {/* 4-Tier Escalation Comparison */}
        <section className="cf-plum-blueprint border-y-2 border-[#004437] py-16 sm:py-20">
          <div className="mx-auto max-w-[1360px] px-5 sm:px-8 space-y-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2">
                <p className="cf-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[#B7F2E0]">
                  96 Total Code States
                </p>
                <h2 className="cf-display text-[34px] sm:text-[42px] leading-[1.08] text-[#FFF3E6]">
                  Four escalating tiers per lab.
                </h2>
              </div>
              <PacketInterceptorSprite size={34} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {ESCALATION_TIERS.map((item, idx) => (
                <div
                  key={item.tier}
                  className="border border-[#B7F2E0]/30 bg-[#250F21] p-6 space-y-3"
                >
                  <div className="flex items-center justify-between cf-mono text-[12px] text-[#B7F2E0]">
                    <span>TIER 0{idx + 1}</span>
                    <span>{item.tier.toUpperCase()}</span>
                  </div>
                  <h3 className="text-[18px] font-bold text-[#FFF3E6]">{item.tag}</h3>
                  <p className="text-[14px] leading-relaxed text-[#FFF3E6]/80">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How Target Isolation Works */}
        <section className="mx-auto max-w-[1360px] px-5 sm:px-8 py-16 sm:py-20">
          <div className="cf-poster-frame bg-[#FFF3E6] p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-3">
              <p className="cf-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[#381932]">
                How Target Isolation Works
              </p>
              <h2 className="cf-display text-[32px] sm:text-[38px] leading-[1.08] text-[#004437]">
                Offline safe. Zero external tracking.
              </h2>
              <p className="text-[15px] leading-relaxed text-[#2D5148]">
                Every practice lab runs in an isolated local environment with no external internet access. Neither learner payloads nor crafted AI documents can reach outside sites or real user data.
              </p>
            </div>
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { label: 'Isolation', value: 'Offline Safe', detail: '3 separate practice areas' },
                { label: 'AI Determinism', value: '< 15 ms replay', detail: 'No external model keys needed' },
                { label: 'Cohort Auditing', value: 'Built-In Ledger', detail: 'Tracks Weak-Fix Trap rates' },
              ].map((spec) => (
                <div key={spec.label} className="border border-[#004437]/25 bg-[#F5E5D4] p-4 space-y-1.5">
                  <p className="cf-mono text-[12px] text-[#381932]">{spec.label}</p>
                  <p className="text-[18px] font-bold text-[#004437]">{spec.value}</p>
                  <p className="text-[13px] text-[#2D5148]">{spec.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </PublicSiteLayout>
  );
}
