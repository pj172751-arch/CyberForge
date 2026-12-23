import React, { useEffect, useRef } from 'react';
import {
  CheckCircle,
  Clock,
  Eye,
  EyeSlash,
  LockKey,
  ShieldCheck,
  WarningCircle,
} from '@phosphor-icons/react';
import BrandMark from '../../components/ui/BrandMark';
import { ArchivalArtBackdrop } from '../../components/ui/microSpells';

export default function OpsLoginView({
  email,
  onEmailChange,
  password,
  onPasswordChange,
  showPassword,
  onToggleShowPassword,
  onSubmit,
  isSubmitting,
  authError,
  signedOutNotice,
  sessionExpiredNotice,
  logoutUnconfirmedNotice,
}) {
  const emailInputRef = useRef(null);

  useEffect(() => {
    emailInputRef.current?.focus();
  }, []);

  const canSubmit = !isSubmitting && email.trim().length > 0 && password.length > 0;

  return (
    <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] grid grid-cols-1 lg:grid-cols-12 font-sans">
      {/* Left 7 cols: Warm Archival Vellum Sign-In Desk */}
      <div className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-10 lg:p-12">
        <header className="w-full max-w-md mx-auto flex items-center justify-between gap-3 pb-4 border-b border-[#111317]/15">
          <div className="inline-flex items-center gap-2.5">
            <BrandMark size={26} accent="#B45309" />
            <span className="text-sm font-bold tracking-[0.12em] uppercase text-[#111317]">
              CyberForge
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#111317] text-[#FAF8F3] text-xs font-mono font-semibold">
            RESTRICTED OPS · :8443
          </span>
        </header>

        <main className="my-auto py-8 w-full max-w-md mx-auto space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#B45309] font-semibold">
                Staff &amp; Governance Origin
              </p>
              <h1 className="font-editorial font-normal text-3xl sm:text-[38px] tracking-tight text-[#111317] leading-tight text-balance">
                Staff &amp; Instructor Sign In
              </h1>
              <p className="text-[14px] text-[#4B5260] leading-relaxed text-pretty">
                Dedicated console for Root Administrators and Range Instructors.
              </p>
            </div>
            <div className="w-10 h-10 rounded-md bg-[#B45309]/10 border border-[#B45309]/35 flex items-center justify-center text-[#B45309] shrink-0">
              <LockKey className="w-5 h-5" weight="bold" />
            </div>
          </div>

          <section className="bg-[#FAF8F3] border border-[#111317]/20 rounded-lg p-6 space-y-4">
            {signedOutNotice && !authError && (
              <div
                role="status"
                className="p-3 rounded-md bg-[#047857]/10 border border-[#047857]/35 text-[#047857] text-[13px] font-medium flex items-start gap-2.5"
              >
                <CheckCircle className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" weight="bold" />
                <span>Signed out cleanly — all staff session cookies were cleared.</span>
              </div>
            )}

            {sessionExpiredNotice && !authError && (
              <div
                role="status"
                className="p-3 rounded-md bg-[#B45309]/10 border border-[#B45309]/35 text-[#92400E] text-[13px] font-medium flex items-start gap-2.5"
              >
                <Clock className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" weight="bold" />
                <span>Your 12-hour staff session expired. Sign in again to continue.</span>
              </div>
            )}

            {logoutUnconfirmedNotice && !authError && (
              <div
                role="status"
                className="p-3 rounded-md bg-[#B45309]/10 border border-[#B45309]/35 text-[#92400E] text-[13px] font-medium flex items-start gap-2.5"
              >
                <WarningCircle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" weight="bold" />
                <span>Server sign-out could not be confirmed — close this browser tab on shared computers.</span>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="p-3 rounded-md bg-[#D92D20]/10 border border-[#D92D20]/35 text-[#B42318] text-[13px] font-medium flex items-start gap-2.5"
              >
                <WarningCircle className="w-4 h-4 text-[#D92D20] shrink-0 mt-0.5" weight="bold" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={onSubmit} autoComplete="off" className="space-y-4">
              <div>
                <label
                  htmlFor="cf-ops-email"
                  className="block text-[14px] font-semibold text-[#111317] mb-1.5"
                >
                  Staff Username or Email
                </label>
                <input
                  ref={emailInputRef}
                  id="cf-ops-email"
                  type="text"
                  value={email}
                  onChange={(e) => onEmailChange(e.target.value)}
                  required
                  placeholder="admin@cyberforge.dev"
                  autoComplete="username"
                  className="w-full h-11 px-3.5 text-[15px] text-[#111317] bg-[#FAF8F3] border border-[#111317]/25 rounded-md focus:outline-none focus:border-[#111317] focus:ring-1 focus:ring-[#111317] transition-colors placeholder:text-[#4B5260]"
                />
              </div>

              <div>
                <label
                  htmlFor="cf-ops-password"
                  className="block text-[14px] font-semibold text-[#111317] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="cf-ops-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => onPasswordChange(e.target.value)}
                    required
                    maxLength={256}
                    placeholder="Enter staff passphrase"
                    autoComplete="current-password"
                    className="w-full h-11 px-3.5 pr-11 text-[15px] text-[#111317] bg-[#FAF8F3] border border-[#111317]/25 rounded-md focus:outline-none focus:border-[#111317] focus:ring-1 focus:ring-[#111317] transition-colors placeholder:text-[#4B5260]"
                  />
                  <button
                    type="button"
                    onClick={onToggleShowPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="cf-tactile-press absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded text-[#4B5260] hover:text-[#111317] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]"
                  >
                    {showPassword ? <EyeSlash className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={!canSubmit}
                className="cf-tactile-press w-full h-11 rounded-md bg-[#111317] hover:bg-[#1C1F26] text-[#FAF8F3] font-semibold text-[15px] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F3]"
              >
                {isSubmitting ? 'Checking staff clearance...' : 'Sign In to Ops Console'}
              </button>
            </form>

            <div className="pt-3 border-t border-[#111317]/15 flex items-start gap-2.5 text-xs text-[#4B5260] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" weight="bold" />
              <span>
                Strict 12-hour session expiry &amp; audit logging active. Self-registration is disabled on this port.
              </span>
            </div>
          </section>
        </main>

        <footer className="w-full max-w-md mx-auto pt-4 border-t border-[#111317]/15 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#4B5260]">
          <span>CyberForge Governance Plane</span>
          <span>Cookies scoped strictly to :8443</span>
        </footer>
      </div>

      {/* Right 5 cols: Darkroom Architectural Plate */}
      <aside className="lg:col-span-5 cf-darkroom relative flex flex-col justify-between p-8 lg:p-10 min-h-[260px] lg:min-h-[100dvh] border-t lg:border-t-0 lg:border-l border-[#111317]/20 overflow-hidden">
        <ArchivalArtBackdrop
          src="/assets/art/ops-login-darkroom-plate.jpg"
          alt="Archival schematic of isolated CyberForge lab rings and governance telemetry"
          tone="dark"
          className="absolute inset-0 w-full h-full opacity-85"
        />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <span className="px-2.5 py-1 rounded bg-[#0E1014]/85 border border-[#FAF8F3]/20 text-xs font-mono font-semibold text-[#FAF8F3]">
            TWO SEPARATE PORTALS
          </span>
        </div>

        <div className="relative z-10 mt-auto pt-8">
          <div className="rounded-lg bg-[#0E1014]/90 border border-[#FAF8F3]/20 p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.1em] text-[#F59E0B]">
              <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
              <span>Are you a student or trainee?</span>
            </div>
            <p className="text-[14px] text-[#ECEFF4] leading-relaxed text-pretty">
              Attacker and Defender student accounts cannot open the staff portal. Sign in on the main academy at{' '}
              <span className="font-mono font-semibold text-[#FAF8F3]">http://localhost:8080</span> instead.
            </p>
            <div className="pt-2 border-t border-[#FAF8F3]/15 grid grid-cols-2 gap-3 text-xs font-mono text-[#CBD5E1]">
              <div>
                <div className="text-[#94A3B8]">ROOT ADMIN</div>
                <div className="text-[#FAF8F3] font-semibold mt-0.5">Staff, Logs &amp; Servers</div>
              </div>
              <div>
                <div className="text-[#94A3B8]">INSTRUCTOR</div>
                <div className="text-[#FAF8F3] font-semibold mt-0.5">Classes, Labs &amp; Grades</div>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
