import React, { Suspense, lazy } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, CheckCircle, Clock, Eye, EyeSlash, WarningCircle, X } from '@phosphor-icons/react';
import CyberForgeWordmark from './CyberForgeWordmark';
import { RogueDroneSprite, ShieldWardSprite } from './CyberSprites';
import { usePageSeo } from './usePageSeo';
import './site.css';

const FallingPhysics = lazy(() => import('../../components/FallingPhysics'));

export default function PublicAuthView({
  isSignUp,
  fullName,
  setFullName,
  age,
  setAge,
  email,
  setEmail,
  password,
  setPassword,
  showPassword,
  setShowPassword,
  role,
  setRole,
  rememberMe,
  setRememberMe,
  acceptedTerms,
  setAcceptedTerms,
  authError,
  setAuthError,
  isSubmitting,
  activeNextLabel,
  signedOutNotice,
  sessionExpiredNotice,
  logoutUnconfirmedNotice,
  onClearNextParam,
  onSubmit,
  onSelectMode,
}) {
  const isAttackerRole = role === 'attacker';

  usePageSeo({
    title: isSignUp ? 'Create Account | CyberForge' : 'Sign In | CyberForge',
    description: 'Sign in or create a learner account to access CyberForge cybersecurity labs.',
    path: isSignUp ? '/signup' : '/login',
    noIndex: true,
  });

  return (
    <div className="cf-site-surface min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden w-full flex flex-col lg:flex-row">
      {/* LEFT 46%: Warm cream topographic operator desk (fits 6 signup fields at 1440x900) */}
      <section className="w-full lg:w-[46%] lg:h-full cf-riso-paper flex flex-col justify-between px-5 sm:px-9 lg:px-10 py-4 lg:py-5 lg:overflow-y-auto">
        <header className="flex items-center justify-between gap-3 pb-3.5 border-b border-[#004437]/20 shrink-0">
          <Link
            to="/"
            className="inline-flex items-center gap-3 group rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]"
          >
            <CyberForgeWordmark size={30} surface="light" />
            <span className="inline-flex items-center gap-1 cf-mono text-[12px] text-[#2D5148] group-hover:text-[#004437] transition-colors">
              <ArrowLeft className="w-3.5 h-3.5" weight="bold" />
              <span>Site</span>
            </span>
          </Link>
          <span className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1 border border-[#004437]/25 bg-[#FFF3E6] cf-mono text-[12px] font-medium text-[#004437]">
            <span className="w-2 h-2 rounded-full bg-[#004437]" aria-hidden="true" />
            <span>24 Live Labs · Safe Sandbox</span>
          </span>
        </header>

        <main className="my-auto py-3.5 space-y-3.5">
          {/* Unified Sign In | Create Account segmented toggle */}
          <div className="grid grid-cols-2 p-1 bg-[#F5E5D4] border border-[#004437]/25 rounded-sm" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={!isSignUp}
              onClick={() => isSignUp && onSelectMode('login')}
              className={[
                'h-9 rounded-sm cf-mono text-[12px] font-semibold cursor-pointer transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]',
                !isSignUp ? 'bg-[#004437] text-[#FFF3E6]' : 'text-[#0B2620] hover:bg-[#004437]/10',
              ].join(' ')}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSignUp}
              onClick={() => !isSignUp && onSelectMode('signup')}
              className={[
                'h-9 rounded-sm cf-mono text-[12px] font-semibold cursor-pointer transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]',
                isSignUp ? 'bg-[#004437] text-[#FFF3E6]' : 'text-[#0B2620] hover:bg-[#004437]/10',
              ].join(' ')}
            >
              Create Account
            </button>
          </div>

          <div className="space-y-1">
            <h1 className="cf-display text-[30px] sm:text-[36px] text-[#004437] leading-[1.06] text-balance">
              {isSignUp ? 'Enter the Cyber Range' : 'Resume Range Session'}
            </h1>
            <p className="text-[14px] text-[#2D5148] leading-snug text-pretty">
              Break live PHP, API, and AI apps from the source. Patch bugs and prove normal traffic works.
            </p>
          </div>

          {activeNextLabel && (
            <div
              role="status"
              className="px-3 py-2 bg-[#FFF3E6] border-2 border-[#004437] cf-mono text-[12px] text-[#004437] flex items-center justify-between gap-2"
            >
              <span className="truncate">
                Next destination: <strong>{activeNextLabel}</strong>
              </span>
              <button
                type="button"
                onClick={onClearNextParam}
                aria-label="Clear destination redirect"
                className="p-0.5 rounded hover:bg-[#004437]/10 text-[#004437] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]"
              >
                <X className="w-3.5 h-3.5" weight="bold" />
              </button>
            </div>
          )}

          {signedOutNotice && !authError && (
            <div
              role="status"
              className="p-2.5 bg-[#004437]/10 border border-[#004437]/40 text-[#004437] text-[13px] font-medium flex items-start gap-2"
            >
              <CheckCircle className="w-4 h-4 text-[#004437] shrink-0 mt-0.5" weight="bold" />
              <span>Signed out cleanly. Session cookies cleared.</span>
            </div>
          )}

          {sessionExpiredNotice && !authError && (
            <div
              role="status"
              className="p-2.5 bg-[#381932]/10 border border-[#381932]/40 text-[#381932] text-[13px] font-medium flex items-start gap-2"
            >
              <Clock className="w-4 h-4 text-[#381932] shrink-0 mt-0.5" weight="bold" />
              <span>Your session expired. Sign in again to return to your workspace.</span>
            </div>
          )}

          {logoutUnconfirmedNotice && !authError && (
            <div
              role="status"
              className="p-2.5 bg-[#381932]/10 border border-[#381932]/40 text-[#381932] text-[13px] font-medium flex items-start gap-2"
            >
              <WarningCircle className="w-4 h-4 text-[#381932] shrink-0 mt-0.5" weight="bold" />
              <span>Server sign-out could not be confirmed. Close this browser window on shared machines.</span>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="p-2.5 bg-[#381932] border-2 border-[#381932] text-[#FFF3E6] text-[13px] font-medium flex items-start gap-2"
            >
              <WarningCircle className="w-4 h-4 text-[#B7F2E0] shrink-0 mt-0.5" weight="bold" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={onSubmit} autoComplete="off" className="space-y-3">
            <input
              type="text"
              name="fakeusernameremembered"
              style={{ display: 'none' }}
              tabIndex={-1}
              autoComplete="off"
            />
            <input
              type="password"
              name="fakepasswordremembered"
              style={{ display: 'none' }}
              tabIndex={-1}
              autoComplete="off"
            />

            {isSignUp ? (
              <>
                <div className="grid grid-cols-12 gap-3">
                  <div className="col-span-8">
                    <label
                      htmlFor="cf-full-name"
                      className="block text-[13px] font-semibold text-[#0B2620] mb-1"
                    >
                      Operator Name
                    </label>
                    <input
                      id="cf-full-name"
                      type="text"
                      name="cf_full_name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      minLength={2}
                      maxLength={50}
                      placeholder="Alex Rivera"
                      autoComplete="off"
                      className="w-full h-10 px-3 text-[14px] text-[#0B2620] bg-[#FFF3E6] border-2 border-[#004437]/30 rounded-sm focus:outline-none focus:border-[#004437] transition-colors placeholder:text-[#2D5148]/60"
                    />
                  </div>
                  <div className="col-span-4">
                    <label
                      htmlFor="cf-user-age"
                      className="block text-[13px] font-semibold text-[#0B2620] mb-1"
                    >
                      Age
                    </label>
                    <input
                      id="cf-user-age"
                      type="number"
                      name="cf_user_age"
                      inputMode="numeric"
                      min={13}
                      max={120}
                      step={1}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      required
                      placeholder="21"
                      className="w-full h-10 px-3 text-[14px] text-[#0B2620] bg-[#FFF3E6] border-2 border-[#004437]/30 rounded-sm focus:outline-none focus:border-[#004437] transition-colors tabular-nums placeholder:text-[#2D5148]/60"
                    />
                  </div>
                  <p className="col-span-12 -mt-1.5 text-[12px] text-[#2D5148]">
                    13+ required. Saved as an anonymous age bracket for cohort stats.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="cf-user-email"
                    className="block text-[13px] font-semibold text-[#0B2620] mb-1"
                  >
                    Email
                  </label>
                  <input
                    id="cf-user-email"
                    type="email"
                    name="cf_user_email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="operator@cyberforge.dev"
                    autoComplete="new-password"
                    className="w-full h-10 px-3 text-[14px] text-[#0B2620] bg-[#FFF3E6] border-2 border-[#004437]/30 rounded-sm focus:outline-none focus:border-[#004437] transition-colors placeholder:text-[#2D5148]/60"
                  />
                </div>
              </>
            ) : (
              <div>
                <label
                  htmlFor="cf-user-email"
                  className="block text-[13px] font-semibold text-[#0B2620] mb-1"
                >
                  Username or Email
                </label>
                <input
                  id="cf-user-email"
                  type="text"
                  name="cf_user_email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="username or operator@cyberforge.dev"
                  autoComplete="new-password"
                  className="w-full h-10 px-3 text-[14px] text-[#0B2620] bg-[#FFF3E6] border-2 border-[#004437]/30 rounded-sm focus:outline-none focus:border-[#004437] transition-colors placeholder:text-[#2D5148]/60"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="cf-user-password"
                className="block text-[13px] font-semibold text-[#0B2620] mb-1"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="cf-user-password"
                  type={showPassword ? 'text' : 'password'}
                  name="cf_user_password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={isSignUp ? 10 : undefined}
                  maxLength={isSignUp ? 72 : 256}
                  placeholder={isSignUp ? '10+ chars, letter + number/symbol' : 'Enter passphrase'}
                  autoComplete="new-password"
                  className="w-full h-10 px-3 pr-10 text-[14px] text-[#0B2620] bg-[#FFF3E6] border-2 border-[#004437]/30 rounded-sm focus:outline-none focus:border-[#004437] transition-colors placeholder:text-[#2D5148]/60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded text-[#2D5148] hover:text-[#004437] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437] transition-colors"
                >
                  {showPassword ? <EyeSlash className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isSignUp && (
              <div>
                <span
                  id="cf-role-label"
                  className="block text-[13px] font-semibold text-[#0B2620] mb-1"
                >
                  Select Training Role
                </span>
                <div
                  role="radiogroup"
                  aria-labelledby="cf-role-label"
                  className="grid grid-cols-2 gap-2.5"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isAttackerRole}
                    onClick={() => setRole('attacker')}
                    className={[
                      'group p-2.5 border-2 text-left transition-colors rounded-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#381932]',
                      isAttackerRole
                        ? 'bg-[#381932] text-[#FFF3E6] border-[#381932] shadow-[3px_3px_0_#004437]'
                        : 'bg-[#FFF3E6] text-[#0B2620] border-[#004437]/25 hover:border-[#381932]',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-bold">
                        <RogueDroneSprite size={20} />
                        Attacker
                      </span>
                      <span
                        className={[
                          'w-2.5 h-2.5 rounded-full border shrink-0',
                          isAttackerRole
                            ? 'bg-[#B7F2E0] border-[#B7F2E0]'
                            : 'border-[#004437]/40 bg-transparent',
                        ].join(' ')}
                      />
                    </div>
                    <p
                      className={[
                        'text-[12px] leading-snug mt-0.5',
                        isAttackerRole ? 'text-[#B7F2E0]' : 'text-[#2D5148]',
                      ].join(' ')}
                    >
                      Exploit sinks, capture proofs.
                    </p>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={!isAttackerRole}
                    onClick={() => setRole('defender')}
                    className={[
                      'group p-2.5 border-2 text-left transition-colors rounded-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]',
                      !isAttackerRole
                        ? 'bg-[#004437] text-[#FFF3E6] border-[#004437] shadow-[3px_3px_0_#381932]'
                        : 'bg-[#FFF3E6] text-[#0B2620] border-[#004437]/25 hover:border-[#004437]',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-bold">
                        <ShieldWardSprite size={20} />
                        Defender
                      </span>
                      <span
                        className={[
                          'w-2.5 h-2.5 rounded-full border shrink-0',
                          !isAttackerRole
                            ? 'bg-[#B7F2E0] border-[#B7F2E0]'
                            : 'border-[#004437]/40 bg-transparent',
                        ].join(' ')}
                      />
                    </div>
                    <p
                      className={[
                        'text-[12px] leading-snug mt-0.5',
                        !isAttackerRole ? 'text-[#B7F2E0]' : 'text-[#2D5148]',
                      ].join(' ')}
                    >
                      Patch code, block replays.
                    </p>
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label
                htmlFor="cf-remember-me"
                className="flex items-center gap-2 cursor-pointer select-none"
              >
                <input
                  id="cf-remember-me"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-[#004437]/40 accent-[#004437] cursor-pointer"
                />
                <span className="text-[13px] font-semibold text-[#0B2620]">
                  Keep me signed in (7 days)
                </span>
              </label>

              {isSignUp && (
                <label
                  htmlFor="cf-accept-terms"
                  className="flex items-start gap-2 cursor-pointer select-none p-2 border border-[#004437]/25 bg-[#F5E5D4] rounded-sm"
                >
                  <input
                    id="cf-accept-terms"
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => {
                      setAcceptedTerms(e.target.checked);
                      if (e.target.checked && authError) setAuthError('');
                    }}
                    className="mt-0.5 w-4 h-4 rounded border-[#004437]/50 accent-[#004437] cursor-pointer shrink-0"
                  />
                  <span className="text-[12px] leading-snug text-[#0B2620]">
                    I agree to the{' '}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#004437] underline underline-offset-2"
                    >
                      Terms
                    </a>
                    ,{' '}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#004437] underline underline-offset-2"
                    >
                      Privacy Policy
                    </a>
                    , and{' '}
                    <a
                      href="/acceptable-use"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#004437] underline underline-offset-2"
                    >
                      Acceptable Use
                    </a>{' '}
                    (local sandbox only).
                  </span>
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || (isSignUp && !acceptedTerms)}
              className={[
                'w-full h-11 rounded-sm font-semibold text-[15px] cursor-pointer',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFF3E6]',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                isSignUp && isAttackerRole
                  ? 'cf-btn-secondary !bg-[#381932] !text-[#FFF3E6] !border-[#381932]'
                  : 'cf-btn-primary',
              ].join(' ')}
            >
              {isSubmitting
                ? isSignUp
                  ? 'Provisioning operator...'
                  : 'Verifying credentials...'
                : isSignUp
                  ? isAttackerRole
                    ? 'Enter Range as Attacker'
                    : 'Enter Range as Defender'
                  : 'Sign In to CyberForge'}
            </button>
          </form>
        </main>

        <footer className="pt-3 border-t border-[#004437]/20 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#2D5148] shrink-0">
          <span>24 Live Labs · 96 Code States · 25 Courses</span>
          <Link
            to="/acceptable-use"
            className="text-[12px] font-medium text-[#2D5148] hover:text-[#004437] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437] rounded"
          >
            Training Scope &amp; Ethics
          </Link>
        </footer>
      </section>

      {/* RIGHT 54%: Light-Mode Retro-Futuristic Matter.js Physics Stage */}
      <section
        aria-label="Interactive security primitives playground"
        className="w-full lg:w-[54%] h-[320px] sm:h-[380px] lg:h-full relative overflow-hidden bg-[#FFF3E6] border-t-2 lg:border-t-0 lg:border-l-2 border-[#004437]"
      >
        <Suspense fallback={<div className="w-full h-full bg-[#FFF3E6]" />}>
          <FallingPhysics mode="both" />
        </Suspense>
        <div className="pointer-events-none absolute top-4 right-4 z-20 px-3 py-1.5 bg-[#004437] border border-[#381932] cf-mono text-[12px] text-[#B7F2E0]">
          Interactive Physics Stage · Drag cards
        </div>
      </section>
    </div>
  );
}
