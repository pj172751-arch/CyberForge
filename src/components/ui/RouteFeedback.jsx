import React from 'react';
import { ArrowLeft, Compass, ShieldWarning } from '@phosphor-icons/react';
import { Button } from './primitives';

export function RouteFeedback({
  code = 404,
  title,
  description,
  requestedPath,
  primaryLabel = 'Return to Console',
  onPrimary,
  secondaryLabel,
  onSecondary,
  className = '',
}) {
  const isForbidden = Number(code) === 403;
  const Icon = isForbidden ? ShieldWarning : Compass;
  const resolvedTitle =
    title || (isForbidden ? '403 // Clearance Required' : '404 // Route Not Found');
  const resolvedDescription =
    description ||
    (isForbidden
      ? 'Your active session role does not hold clearance for this workspace boundary.'
      : 'The requested dossier or console route does not exist on this plane.');

  return (
    <div
      className={[
        'flex-1 min-h-[360px] flex items-center justify-center p-4 sm:p-6 bg-[#F3EFE6] text-[#111317]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <section className="w-full max-w-xl bg-[#FAF8F3] border border-[#111317]/20 rounded-lg overflow-hidden">
        <div className="px-6 py-5 border-b border-[#111317]/15 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={[
                'w-11 h-11 rounded-md border flex items-center justify-center shrink-0',
                isForbidden
                  ? 'bg-[#C81E1E]/10 border-[#C81E1E]/35 text-[#B91C1C]'
                  : 'bg-[#B45309]/10 border-[#B45309]/35 text-[#92400E]',
              ].join(' ')}
            >
              <Icon className="w-5 h-5" weight="bold" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#111317] leading-tight text-balance truncate">
              {resolvedTitle}
            </h1>
          </div>
          <span
            className={[
              'font-display text-3xl font-extrabold tabular-nums leading-none shrink-0',
              isForbidden ? 'text-[#C81E1E]' : 'text-[#B45309]',
            ].join(' ')}
          >
            {isForbidden ? '403' : '404'}
          </span>
        </div>

        <div className="px-6 py-5 space-y-4">
          <p className="text-[15px] text-[#1C1F26] leading-relaxed text-pretty">
            {resolvedDescription}
          </p>

          {requestedPath && (
            <div className="px-3.5 py-2.5 rounded-md bg-[#EAE4D7]/70 border border-[#111317]/15 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-[#4B5260] shrink-0">Requested path</span>
              <code className="text-xs font-mono text-[#111317] truncate">{requestedPath}</code>
            </div>
          )}

          {(onPrimary || onSecondary) && (
            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              {onPrimary && (
                <Button variant="primary" onClick={onPrimary}>
                  <ArrowLeft className="w-4 h-4" weight="bold" />
                  <span>{primaryLabel}</span>
                </Button>
              )}
              {onSecondary && secondaryLabel && (
                <Button variant="secondary" onClick={onSecondary}>
                  <span>{secondaryLabel}</span>
                </Button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default RouteFeedback;
