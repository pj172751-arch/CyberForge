import React from 'react';
import { Link } from 'react-router';
import { ShieldCheck } from '@phosphor-icons/react';
import PublicSiteLayout from './PublicSiteLayout';
import { LEGAL_DOCS } from './siteData';
import { usePageSeo } from './usePageSeo';

const LEGAL_NAV = [
  { key: 'terms', to: '/terms', label: 'Terms of Service' },
  { key: 'privacy', to: '/privacy', label: 'Privacy Policy' },
  { key: 'acceptable-use', to: '/acceptable-use', label: 'Acceptable Use' },
];

export default function LegalPage({
  docType = 'terms',
  currentUser = null,
  defaultAuthLanding = '/dashboard',
  onPrefetchApp,
}) {
  const doc = LEGAL_DOCS[docType] || LEGAL_DOCS.terms;

  usePageSeo({
    title: `${doc.title} | CyberForge`,
    description: `${doc.title} for CyberForge cybersecurity training sandboxes.`,
    path: `/${docType}`,
  });

  return (
    <PublicSiteLayout
      currentUser={currentUser}
      defaultAuthLanding={defaultAuthLanding}
      onPrefetchApp={onPrefetchApp}
    >
      <div className="cf-riso-paper">
        <section className="border-b-2 border-[#004437] mx-auto max-w-[1160px] px-5 sm:px-8 pt-14 pb-10 sm:pt-20 sm:pb-12">
          <div className="flex flex-wrap gap-2 mb-6">
            {LEGAL_NAV.map((item) => {
              const active = item.key === docType;
              return (
                <Link
                  key={item.key}
                  to={item.to}
                  className={[
                    'px-3.5 py-1.5 cf-mono text-[12px] font-semibold border transition-colors',
                    active
                      ? 'bg-[#004437] text-[#FFF3E6] border-[#004437]'
                      : 'bg-[#FFF3E6] text-[#0B2620] border-[#004437]/25 hover:border-[#004437]',
                  ].join(' ')}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          <p className="cf-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[#381932]">
            {doc.eyebrow}
          </p>
          <h1 className="cf-display text-[40px] sm:text-[52px] leading-[1.05] text-[#004437] mt-2">
            {doc.title}
          </h1>
          <p className="cf-mono text-[12px] text-[#2D5148] mt-3">
            Last updated: {doc.updated}
          </p>
        </section>

        <section className="mx-auto max-w-[1160px] px-5 sm:px-8 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* TOC Rail */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="cf-poster-frame bg-[#F5E5D4] p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-[#004437] cf-mono text-[12px] font-semibold">
                <ShieldCheck className="w-4 h-4 shrink-0" weight="bold" />
                <span>Demonstration Notice</span>
              </div>
              <p className="text-[13px] leading-relaxed text-[#0B2620]">{doc.notice}</p>
            </div>
            <nav aria-label="Document sections" className="hidden lg:block space-y-1.5 pt-2">
              {doc.sections.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="block py-1.5 text-[14px] text-[#2D5148] hover:text-[#004437] hover:underline underline-offset-4"
                >
                  {sec.heading}
                </a>
              ))}
            </nav>
          </aside>

          {/* Editorial Legal Clauses */}
          <div className="lg:col-span-8 space-y-6">
            {doc.sections.map((sec) => (
              <article
                key={sec.id}
                id={sec.id}
                className="cf-poster-frame bg-[#FFF3E6] p-6 sm:p-8 space-y-3 scroll-mt-24"
              >
                <h2 className="cf-display text-[24px] sm:text-[26px] text-[#004437] leading-snug">
                  {sec.heading}
                </h2>
                <p className="text-[15px] leading-[1.7] text-[#0B2620]">{sec.body}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </PublicSiteLayout>
  );
}
