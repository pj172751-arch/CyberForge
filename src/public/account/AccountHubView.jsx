import React, { useEffect, useState } from 'react';
import {
  Check,
  Key,
  ShieldCheck,
  SignOut,
  Sliders,
  User,
  Warning,
} from '@phosphor-icons/react';
import {
  deleteAccountWithPassword,
  getRoleMeta,
  rotateAccountPassword,
  validatePasswordRotation,
} from '../../shared/api/accountActions';
import {
  applyCalmMotionPreference,
  getUserPrefs,
  PREFS_UPDATED_EVENT,
  saveUserPrefs,
} from '../../shared/api/sessionSync';
import { formatUtcTimestamp, getInitials } from '../../shared/utils/formatters';
import {
  ArchivalArtBackdrop,
  ButtonToProgress,
  HoldToConfirmButton,
  TabPillGlide,
  ToggleSquash,
} from '../../components/ui/microSpells';
import {
  AlertBanner,
  Badge,
  Button,
  Field,
  Input,
  Modal,
  StatTile,
} from '../../components/ui/primitives';

const LANDING_OPTIONS = [
  { id: 'dashboard', label: 'Role Dashboard (/dashboard)' },
  { id: 'home', label: '3D Range Hub (/home)' },
];

const FONT_SIZE_OPTIONS = [
  { id: '13', label: '13px' },
  { id: '14', label: '14px' },
  { id: '15', label: '15px' },
];

const LAB_SPLIT_OPTIONS = [
  { id: '45', label: '45 / 55' },
  { id: '50', label: '50 / 50' },
  { id: '55', label: '55 / 45' },
];

const ACCOUNT_HUB_TABS = [
  { id: 'profile', label: 'Profile & Security', icon: User },
  { id: 'settings', label: 'Workspace Settings', icon: Sliders },
  { id: 'lifecycle', label: 'Account Lifecycle', icon: Warning },
];

const VALID_HUB_SUB_TABS = new Set(['profile', 'settings', 'lifecycle']);

function normalizeHubSubTab(value) {
  return VALID_HUB_SUB_TABS.has(value) ? value : 'profile';
}

function HubProfileSecurityPanel({ user, stats, onUserUpdated, onSignOut }) {
  const { roleVariant, roleLabel } = getRoleMeta(user);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!confirmingSignOut) return undefined;
    const timer = window.setTimeout(() => setConfirmingSignOut(false), 6000);
    return () => window.clearTimeout(timer);
  }, [confirmingSignOut]);

  function clearPasswordStatus() {
    if (error) setError('');
    if (success) setSuccess('');
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');

    const validationError = validatePasswordRotation({
      user,
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const result = await rotateAccountPassword({ user, currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess(result?.message || 'Password updated successfully.');
      onUserUpdated?.(result?.user || user);
    } catch (err) {
      setError(err.message || 'Failed to update password.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOutClick() {
    if (!confirmingSignOut) {
      setConfirmingSignOut(true);
      return;
    }
    setSigningOut(true);
    try {
      await onSignOut?.();
    } finally {
      setSigningOut(false);
      setConfirmingSignOut(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Identity Banner with gentle right-side archival plate */}
      <section className="relative overflow-hidden bg-[#FAF8F3] border border-[#111317]/15 rounded-lg">
        <div
          aria-hidden="true"
          className="hidden sm:block absolute inset-y-0 right-0 w-3/5 pointer-events-none"
        >
          <ArchivalArtBackdrop
            src="/assets/art/archival-header-plate.jpg"
            alt=""
            tone="light"
            className="absolute inset-0 opacity-60"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, #FAF8F3 0%, rgba(250, 248, 243, 0.9) 34%, rgba(250, 248, 243, 0.2) 100%)',
            }}
          />
        </div>

        <div className="relative z-10 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 max-w-2xl">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-md bg-[#EAE4D7] border border-[#111317]/20 flex items-center justify-center text-lg font-bold font-mono text-[#111317] shrink-0">
                {getInitials(user)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-bold text-[#111317] truncate">
                    {user?.username || 'Unknown Operator'}
                  </h2>
                  <Badge variant={roleVariant}>{roleLabel} Clearance</Badge>
                </div>
                <p className="text-[14px] text-[#4B5260] truncate mt-0.5">
                  {user?.email || 'No email on record'}
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs font-mono text-[#4B5260] tabular-nums">
                  <span>Account #{user?.id ?? '—'}</span>
                  {user?.age != null && <span>Age {user.age}</span>}
                  <span>Member since {formatUtcTimestamp(user?.created_at)}</span>
                </div>
              </div>
            </div>
          </div>

          {Array.isArray(stats) && stats.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {stats.slice(0, 4).map((stat, idx) => (
                <StatTile
                  key={stat.label || idx}
                  label={stat.label}
                  value={stat.value}
                  detail={stat.detail}
                  icon={stat.icon}
                  accent={stat.accent}
                  className="bg-[#FAF8F3]/95"
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Update Password Form */}
        <section className="lg:col-span-7 bg-[#FAF8F3] border border-[#111317]/15 rounded-lg flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-[#111317]/15 flex items-center gap-2 shrink-0">
            <Key className="w-4 h-4 text-[#111317]" weight="bold" />
            <h3 className="text-lg font-bold text-[#111317]">Update Password</h3>
          </div>

          <form onSubmit={handlePasswordSubmit} className="p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {error && (
                <AlertBanner variant="error" message={error} onDismiss={() => setError('')} />
              )}
              {success && (
                <AlertBanner variant="success" message={success} onDismiss={() => setSuccess('')} />
              )}

              <Field label="Current password" htmlFor="cf-hub-current-password" required>
                <Input
                  id="cf-hub-current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    clearPasswordStatus();
                  }}
                  autoComplete="current-password"
                  placeholder="Enter current password"
                  disabled={submitting}
                  required
                />
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field
                  label="New password"
                  htmlFor="cf-hub-new-password"
                  hint="10 to 72 UTF-8 bytes, letter + number/symbol"
                  required
                >
                  <Input
                    id="cf-hub-new-password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      clearPasswordStatus();
                    }}
                    autoComplete="new-password"
                    placeholder="Minimum 10 characters"
                    disabled={submitting}
                    required
                  />
                </Field>

                <Field label="Confirm new password" htmlFor="cf-hub-confirm-password" required>
                  <Input
                    id="cf-hub-confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearPasswordStatus();
                    }}
                    autoComplete="new-password"
                    placeholder="Re-enter new password"
                    disabled={submitting}
                    required
                  />
                </Field>
              </div>
            </div>

            <div className="pt-3 border-t border-[#111317]/10 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[13px] text-[#4B5260]">
                Updates bcrypt hash and rotates active CSRF binding.
              </span>
              <ButtonToProgress
                type="submit"
                variant="primary"
                loading={submitting}
                success={Boolean(success)}
                idleLabel="Update Password"
                loadingLabel="Rotating Credentials..."
                successLabel="Password Updated"
              />
            </div>
          </form>
        </section>

        {/* Session Controls Card */}
        <section className="lg:col-span-5 bg-[#FAF8F3] border border-[#111317]/15 rounded-lg flex flex-col justify-between overflow-hidden">
          <div>
            <div className="px-5 py-4 border-b border-[#111317]/15 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#111317]" weight="bold" />
              <h3 className="text-lg font-bold text-[#111317]">Session Controls</h3>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3.5 rounded-md bg-[#EAE4D7]/60 border border-[#111317]/15 space-y-1.5">
                <div className="text-xs font-mono font-bold uppercase text-[#4B5260]">
                  Active Operator Session
                </div>
                <div className="text-[15px] font-semibold text-[#111317]">
                  {user?.username || 'Operator'} · {roleLabel} Clearance
                </div>
                <p className="text-[13px] text-[#4B5260] leading-relaxed text-pretty">
                  Authenticated with HTTP-only refresh cookies and cross-tab session synchronization.
                </p>
              </div>

              <p className="text-[14px] text-[#4B5260] leading-relaxed text-pretty">
                Signing out revokes your active refresh cookie across open tabs and clears unsubmitted session drafts.
              </p>
            </div>
          </div>

          <div className="px-5 py-4 border-t border-[#111317]/15 bg-[#EAE4D7]/40 flex flex-wrap items-center justify-between gap-3">
            {confirmingSignOut ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={signingOut}
                  onClick={() => setConfirmingSignOut(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  loading={signingOut}
                  onClick={handleSignOutClick}
                >
                  <SignOut className="w-4 h-4" weight="bold" />
                  <span>Confirm Sign Out?</span>
                </Button>
              </>
            ) : (
              <>
                <span className="text-[13px] text-[#4B5260]">End current session</span>
                <Button
                  type="button"
                  variant="danger"
                  disabled={typeof onSignOut !== 'function'}
                  onClick={handleSignOutClick}
                >
                  <SignOut className="w-4 h-4" weight="bold" />
                  <span>Sign Out</span>
                </Button>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function HubWorkspaceSettingsPanel({ user }) {
  const roleKey = (user?.role || '').toLowerCase();
  const accentTone = roleKey === 'defender' ? 'defender' : 'attacker';
  const userScopeKey = `${roleKey || 'operator'}_${user?.id || 'default'}`;

  const [prefsState, setPrefsState] = useState(() => ({
    key: userScopeKey,
    values: getUserPrefs(user),
  }));
  const prefs = prefsState.key === userScopeKey ? prefsState.values : getUserPrefs(user);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const syncPrefs = () => {
      setPrefsState({ key: userScopeKey, values: getUserPrefs(user) });
    };
    window.addEventListener(PREFS_UPDATED_EVENT, syncPrefs);
    return () => window.removeEventListener(PREFS_UPDATED_EVENT, syncPrefs);
  }, [user, userScopeKey]);

  useEffect(() => {
    if (!savedNotice) return undefined;
    const timer = window.setTimeout(() => setSavedNotice(false), 1800);
    return () => window.clearTimeout(timer);
  }, [savedNotice]);

  function updatePreference(patch) {
    if (Object.prototype.hasOwnProperty.call(patch, 'calmMotion')) {
      applyCalmMotionPreference(Boolean(patch.calmMotion));
    }
    const next = saveUserPrefs(user, patch);
    setPrefsState({ key: userScopeKey, values: next });
    setSavedNotice(true);
  }

  const roundedSplit = Math.round(Number(prefs.splitRatio) || 50);
  const splitMatchesPreset = roundedSplit === 45 || roundedSplit === 50 || roundedSplit === 55;

  const toggleRows = [
    {
      id: 'cf-pref-compact-tables',
      key: 'compactTables',
      label: 'Compact Data Rows',
      description: 'Use tighter vertical cell padding across tables and telemetry logs.',
      checked: Boolean(prefs.compactTables),
      onChange: (nextVal) => updatePreference({ compactTables: nextVal }),
    },
    {
      id: 'cf-pref-code-wrap',
      key: 'codeLineWrap',
      label: 'Wrap Long Lines in Darkroom',
      description: 'Wrap long source and HTTP wire lines inside code panes without drifting line numbers.',
      checked: Boolean(prefs.codeLineWrap),
      onChange: (nextVal) => updatePreference({ codeLineWrap: nextVal }),
    },
    {
      id: 'cf-pref-calm-motion',
      key: 'calmMotion',
      label: 'Calm Motion Mode',
      description: 'Reduce interface transitions and kinetic motion across navigation and buttons.',
      checked: Boolean(prefs.calmMotion),
      onChange: (nextVal) => {
        applyCalmMotionPreference(nextVal);
        updatePreference({ calmMotion: nextVal });
      },
    },
    {
      id: 'cf-pref-keyboard-shortcuts',
      key: 'keyboardShortcuts',
      label: 'Enable Keyboard Shortcuts (Ctrl+K, [)',
      description: 'Allow quick-jump command palette and rail collapse keyboard bindings.',
      checked: Boolean(prefs.keyboardShortcuts),
      onChange: (nextVal) => updatePreference({ keyboardShortcuts: nextVal }),
    },
    {
      id: 'cf-pref-remember-drafts',
      key: 'rememberDrafts',
      label: 'Remember Unsubmitted Lab Drafts',
      description: 'Preserve unsubmitted Focus Lab payloads in session storage; turning off purges existing drafts.',
      checked: Boolean(prefs.rememberDrafts),
      onChange: (nextVal) => updatePreference({ rememberDrafts: nextVal }),
    },
  ];

  return (
    <section className="bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-[#111317]/15 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#111317]" weight="bold" />
          <h2 className="text-lg font-bold text-[#111317]">Workspace Settings</h2>
        </div>
        {savedNotice && (
          <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#047857]">
            <Check className="w-3.5 h-3.5" weight="bold" />
            Saved locally
          </span>
        )}
      </div>

      <div className="divide-y divide-[#111317]/10">
        {/* Segmented Controls */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <div>
              <div className="text-[15px] font-semibold text-[#111317]">
                Default Post-Login Landing
              </div>
              <p className="text-[14px] text-[#4B5260] mt-0.5 text-pretty">
                Choose whether signing in opens your Role Dashboard or the 3D Range Hub.
              </p>
            </div>
            <TabPillGlide
              items={LANDING_OPTIONS}
              activeId={prefs.defaultLanding}
              onChange={(nextId) => updatePreference({ defaultLanding: nextId })}
              ariaLabel="Default Post-Login Landing"
              size="sm"
              tone={accentTone}
            />
          </div>

          <div className="space-y-2.5">
            <div>
              <div className="text-[15px] font-semibold text-[#111317]">
                Darkroom Code Font Size
              </div>
              <p className="text-[14px] text-[#4B5260] mt-0.5 text-pretty">
                Set the monospace font size used in walkthroughs and Focus Lab code panes.
              </p>
            </div>
            <TabPillGlide
              items={FONT_SIZE_OPTIONS}
              activeId={String(prefs.codeFontSize)}
              onChange={(nextId) => updatePreference({ codeFontSize: Number(nextId) })}
              ariaLabel="Darkroom Code Font Size"
              size="sm"
              tone={accentTone}
            />
          </div>

          <div className="space-y-2.5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[15px] font-semibold text-[#111317]">
                  Default Focus Lab Split
                </div>
                <p className="text-[14px] text-[#4B5260] mt-0.5 text-pretty">
                  Set the default left/right column ratio for the dual-pane Focus Lab workbench.
                </p>
              </div>
              <div className="flex items-center gap-3">
                {!splitMatchesPreset && (
                  <span className="text-xs font-mono tabular-nums text-[#4B5260]">
                    Custom: {roundedSplit} / {100 - roundedSplit}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => updatePreference({ splitRatio: 50 })}
                  className="text-xs font-semibold text-[#4B5260] hover:text-[#111317] underline underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317] rounded px-1 py-0.5"
                >
                  Reset to 50/50
                </button>
              </div>
            </div>
            <TabPillGlide
              items={LAB_SPLIT_OPTIONS}
              activeId={splitMatchesPreset ? String(roundedSplit) : ''}
              onChange={(nextId) => updatePreference({ splitRatio: Number(nextId) })}
              ariaLabel="Default Focus Lab Split"
              size="sm"
              tone={accentTone}
            />
          </div>
        </div>

        {/* 5 ToggleSquash Switches */}
        {toggleRows.map((row) => (
          <div key={row.key} className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <label htmlFor={row.id} className="text-[15px] font-semibold text-[#111317] cursor-pointer">
                {row.label}
              </label>
              <p className="text-[14px] text-[#4B5260] mt-0.5 text-pretty">{row.description}</p>
            </div>
            <ToggleSquash
              id={row.id}
              label={row.label}
              checked={row.checked}
              accent={accentTone}
              onChange={row.onChange}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

function HubLifecyclePanel({ user, onAccountDeleted }) {
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  async function handleConfirmDelete(event) {
    event.preventDefault();
    setDeleteError('');

    if (!user?.id || !user?.role) {
      setDeleteError('Active session details are missing.');
      return;
    }
    if (!deletePassword) {
      setDeleteError('Enter your current password to confirm account deletion.');
      return;
    }

    setDeleting(true);
    try {
      await deleteAccountWithPassword({
        user,
        password: deletePassword,
        purgeAndBroadcast: true,
      });
      setDeleteModalOpen(false);
      setDeletePassword('');
      onAccountDeleted?.({ skipServerLogout: true });
    } catch (err) {
      setDeleteError(err.message || 'Unable to delete account.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="bg-[#FAF8F3] border border-[#D92D20]/35 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-[#D92D20]/20 bg-[#D92D20]/[0.05] flex items-center gap-2">
        <Warning className="w-4 h-4 text-[#D92D20]" weight="bold" />
        <h2 className="text-lg font-bold text-[#111317]">Account Lifecycle &amp; Danger Zone</h2>
      </div>

      <div className="p-5 space-y-4">
        <div>
          <h3 className="text-[16px] font-bold text-[#111317]">Permanently delete learner account</h3>
          <p className="text-[15px] text-[#1C1F26] mt-1.5 leading-relaxed text-pretty max-w-[65ch]">
            Erasing your account removes your operator profile, lab submissions, and active session
            records from CyberForge. This action cannot be undone.
          </p>
        </div>

        <div className="p-4 rounded-md bg-[#EAE4D7]/60 border border-[#111317]/15 space-y-2 text-[14px] text-[#1C1F26]">
          <div className="font-semibold text-[#111317]">Active deletion safeguards</div>
          <ul className="space-y-1.5 text-[#4B5260] list-disc pl-5">
            <li>Current password re-authentication is required in the final confirmation dialog.</li>
            <li>Active HTTP-only refresh cookies and CSRF bindings are revoked immediately across tabs.</li>
            <li>Local workspace drafts and learner records are permanently cleared upon confirmation.</li>
          </ul>
        </div>
      </div>

      <div className="px-5 py-4 border-t border-[#111317]/15 bg-[#EAE4D7]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-[13px] font-mono text-[#4B5260]">
          Account: {user?.username || 'learner'} ({user?.role || 'role'})
        </span>
        <HoldToConfirmButton
          holdMs={1500}
          label="Hold 1.5s to Delete Account"
          holdingLabel="Keep holding to unlock confirmation..."
          variant="danger"
          onConfirm={() => {
            setDeleteError('');
            setDeletePassword('');
            setDeleteModalOpen(true);
          }}
        />
      </div>

      <Modal
        open={deleteModalOpen}
        onClose={() => {
          if (!deleting) {
            setDeleteModalOpen(false);
          }
        }}
        title="Are you sure you want to permanently delete this account?"
        description={`This permanently removes ${user?.username || 'this account'} (${user?.role || 'learner'}) and ends your session immediately.`}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDeleteModalOpen(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="cf-hub-delete-account-form"
              variant="danger"
              loading={deleting}
            >
              Delete Permanently
            </Button>
          </>
        }
      >
        <form id="cf-hub-delete-account-form" onSubmit={handleConfirmDelete} className="space-y-4">
          {deleteError && (
            <AlertBanner
              variant="error"
              message={deleteError}
              onDismiss={() => setDeleteError('')}
            />
          )}
          <Field
            label="Verify current password"
            htmlFor="cf-hub-delete-account-password"
            required
          >
            <Input
              id="cf-hub-delete-account-password"
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              disabled={deleting}
              required
            />
          </Field>
        </form>
      </Modal>
    </section>
  );
}

export function AccountHubView({
  user,
  stats = [],
  initialSubTab = 'profile',
  onSubTabChange,
  onUserUpdated,
  onAccountDeleted,
  onSignOut,
}) {
  const { roleLabel, roleVariant } = getRoleMeta(user);
  const normalizedInitial = normalizeHubSubTab(initialSubTab);
  const [subTabState, setSubTabState] = useState({
    propSeed: normalizedInitial,
    selected: normalizedInitial,
  });

  const activeSubTab =
    subTabState.propSeed === normalizedInitial ? subTabState.selected : normalizedInitial;

  function handleTabChange(nextId) {
    const normalized = normalizeHubSubTab(nextId);
    setSubTabState({ propSeed: normalizedInitial, selected: normalized });
    onSubTabChange?.(normalized);
  }

  return (
    <div className="w-full max-w-[1160px] mx-auto px-4 sm:px-6 py-6 space-y-6 text-[#111317]">
      <header className="flex flex-col items-start gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#111317] leading-tight text-balance">
              Account &amp; Workspace Hub
            </h1>
            <Badge variant={roleVariant}>{roleLabel} Clearance</Badge>
          </div>
          <p className="text-[15px] text-[#4B5260] mt-1 text-pretty">
            Manage your operator credentials, darkroom workspace preferences, and account lifecycle.
          </p>
        </div>

        <div className="max-w-full overflow-x-auto">
          <TabPillGlide
            items={ACCOUNT_HUB_TABS}
            activeId={activeSubTab}
            onChange={handleTabChange}
            ariaLabel="Account sections"
            tone="ink"
          />
        </div>
      </header>

      {activeSubTab === 'profile' && (
        <HubProfileSecurityPanel
          user={user}
          stats={stats}
          onUserUpdated={onUserUpdated}
          onSignOut={onSignOut}
        />
      )}

      {activeSubTab === 'settings' && <HubWorkspaceSettingsPanel user={user} />}

      {activeSubTab === 'lifecycle' && (
        <HubLifecyclePanel user={user} onAccountDeleted={onAccountDeleted} />
      )}
    </div>
  );
}
