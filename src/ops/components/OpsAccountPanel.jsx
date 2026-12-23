import React, { useEffect, useState } from 'react';
import { Check, Key, Sliders, Trash, User, Warning } from '@phosphor-icons/react';
import { getRoleMeta, deleteAccountWithPassword, rotateAccountPassword, validatePasswordRotation } from '../../shared/api/accountActions';
import { getUserPrefs, saveUserPrefs } from '../../shared/api/sessionSync';
import { formatUtcTimestamp, getInitials } from '../../shared/utils/formatters';
import { AlertBanner, Badge, Button, Field, Input, Modal, StatTile } from '../../components/ui/primitives';
import { ButtonToProgress, HoldToConfirmButton, TabPillGlide, ToggleSquash } from '../../components/ui/microSpells';

export default function OpsAccountPanel({
  user,
  section: controlledSection,
  onSectionChange,
  stats = [],
  onUserUpdated,
  onAccountDeleted,
}) {
  const [localSection, setLocalSection] = useState(
    controlledSection === 'settings' ? 'settings' : 'profile'
  );
  const section =
    controlledSection === 'profile' || controlledSection === 'settings'
      ? controlledSection
      : localSection;
  const setSection = (next) => {
    setLocalSection(next);
    onSectionChange?.(next);
  };
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pwSuccessState, setPwSuccessState] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwMessage, setPwMessage] = useState('');

  const userScopeKey = `${user?.role || 'ops'}_${user?.id || 'default'}`;
  const [prefsState, setPrefsState] = useState(() => ({
    key: userScopeKey,
    values: getUserPrefs(user),
  }));
  const prefs = prefsState.key === userScopeKey ? prefsState.values : getUserPrefs(user);
  const [savedNotice, setSavedNotice] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!savedNotice) return undefined;
    const timer = window.setTimeout(() => setSavedNotice(false), 1800);
    return () => window.clearTimeout(timer);
  }, [savedNotice]);

  useEffect(() => {
    if (!pwSuccessState) return undefined;
    const timer = window.setTimeout(() => setPwSuccessState(false), 2200);
    return () => window.clearTimeout(timer);
  }, [pwSuccessState]);

  const { roleVariant, roleLabel } = getRoleMeta(user);
  const isAdmin = user?.role === 'admin';
  const toggleAccent = isAdmin ? 'emerald' : 'amber';

  function updatePreference(patch) {
    const next = saveUserPrefs(user, patch);
    setPrefsState({ key: userScopeKey, values: next });
    setSavedNotice(true);
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    setPwError('');
    setPwMessage('');

    const validationError = validatePasswordRotation({
      user,
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (validationError) {
      setPwError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const result = await rotateAccountPassword({ user, currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccessState(true);
      setPwMessage(result?.message || 'Password updated and session CSRF binding rotated.');
      onUserUpdated?.(result?.user || user);
    } catch (err) {
      setPwError(err?.message || 'Failed to update password.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete(event) {
    event.preventDefault();
    setDeleteError('');
    if (!deletePassword) {
      setDeleteError('Enter your current password to confirm account removal.');
      return;
    }
    setDeleting(true);
    try {
      await deleteAccountWithPassword({ user, password: deletePassword, purgeAndBroadcast: true });
      setDeleteModalOpen(false);
      setDeletePassword('');
      onAccountDeleted?.({ skipServerLogout: true });
    } catch (err) {
      setDeleteError(err?.message || 'Unable to delete account.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#4B5260] font-semibold">
            Staff Account &amp; Preferences
          </p>
          <h1 className="font-editorial font-normal text-3xl sm:text-[34px] text-[#111317] leading-tight text-balance">
            Operator Profile &amp; Console Settings
          </h1>
          <p className="text-[14px] text-[#4B5260] mt-1 text-pretty">
            Review your staff clearance, rotate passwords, and configure console preferences.
          </p>
        </div>

        <TabPillGlide
          ariaLabel="Account sections"
          activeId={section}
          onChange={setSection}
          tone="ink"
          items={[
            { id: 'profile', label: 'Identity & Password', icon: User },
            { id: 'settings', label: 'Preferences & Danger Zone', icon: Sliders },
          ]}
        />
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
            />
          ))}
        </div>
      )}

      {section === 'profile' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-6 bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#111317]/15 flex items-center gap-4">
              <div className="w-12 h-12 rounded-md bg-[#EAE4D7] border border-[#111317]/20 flex items-center justify-center text-base font-bold font-mono text-[#111317] shrink-0">
                {getInitials(user)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold text-[#111317] truncate">
                    {user?.username || 'Staff Operator'}
                  </h2>
                  <Badge variant={roleVariant}>{roleLabel}</Badge>
                </div>
                <p className="text-[14px] text-[#4B5260] truncate mt-0.5">{user?.email || '—'}</p>
              </div>
            </div>

            <dl className="divide-y divide-[#111317]/10">
              <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                <dt className="text-[14px] font-medium text-[#4B5260]">Staff ID</dt>
                <dd className="font-mono tabular-nums text-[14px] font-semibold text-[#111317]">
                  #{user?.id ?? '—'}
                </dd>
              </div>
              <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                <dt className="text-[14px] font-medium text-[#4B5260]">Access Plane</dt>
                <dd className="font-mono text-xs font-semibold text-[#111317]">Ops Governance (:8443)</dd>
              </div>
              <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                <dt className="text-[14px] font-medium text-[#4B5260]">Session Lifetime</dt>
                <dd className="font-mono text-xs font-semibold text-[#047857]">12 Hours (Idle &amp; Tab Protected)</dd>
              </div>
              <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                <dt className="text-[14px] font-medium text-[#4B5260]">Provisioned On</dt>
                <dd className="font-mono tabular-nums text-[13px] text-[#1C1F26]">
                  {formatUtcTimestamp(user?.created_at)}
                </dd>
              </div>
            </dl>
          </section>

          <section className="lg:col-span-6 bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#111317]/15 flex items-center gap-2">
              <Key className="w-4 h-4 text-[#111317]" weight="bold" />
              <h2 className="text-lg font-bold text-[#111317]">Change Password</h2>
            </div>

            <form onSubmit={handlePasswordSubmit} className="p-5 space-y-4">
              {pwError && <AlertBanner variant="error" message={pwError} onDismiss={() => setPwError('')} />}
              {pwMessage && (
                <AlertBanner variant="success" message={pwMessage} onDismiss={() => setPwMessage('')} />
              )}

              <Field label="Current password" htmlFor="cf-ops-cur-pw" required>
                <Input
                  id="cf-ops-cur-pw"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter current password"
                  disabled={submitting}
                  required
                />
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="New password" htmlFor="cf-ops-new-pw" hint="10-72 bytes, letter + number/symbol" required>
                  <Input
                    id="cf-ops-new-pw"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Minimum 10 chars"
                    disabled={submitting}
                    required
                  />
                </Field>
                <Field label="Confirm new password" htmlFor="cf-ops-conf-pw" required>
                  <Input
                    id="cf-ops-conf-pw"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Re-enter password"
                    disabled={submitting}
                    required
                  />
                </Field>
              </div>

              <div className="pt-3 border-t border-[#111317]/10 flex items-center justify-between gap-3">
                <span className="text-xs text-[#4B5260]">Re-hashes with bcrypt &amp; rotates CSRF cookie.</span>
                <ButtonToProgress
                  type="submit"
                  variant="primary"
                  loading={submitting}
                  success={pwSuccessState}
                  idleLabel="Update Password"
                  loadingLabel="Rotating..."
                  successLabel="Updated"
                />
              </div>
            </form>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-6 bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#111317]/15 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#111317]" weight="bold" />
                <h2 className="text-lg font-bold text-[#111317]">Console Preferences</h2>
              </div>
              {savedNotice && (
                <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#047857]">
                  <Check className="w-3.5 h-3.5" weight="bold" />
                  Saved
                </span>
              )}
            </div>

            <div className="divide-y divide-[#111317]/10">
              <div className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-[#111317]">Compact Data Tables</div>
                  <div className="text-[13px] text-[#4B5260] mt-0.5 text-pretty">
                    Tighter row padding when reviewing large rosters or audit tables.
                  </div>
                </div>
                <ToggleSquash
                  id="cf-ops-pref-compact"
                  label="Compact Data Tables"
                  accent={toggleAccent}
                  checked={Boolean(prefs.compactTables)}
                  onChange={(next) => updatePreference({ compactTables: next })}
                />
              </div>

              <div className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-[#111317]">Auto-Poll Live Feeds (15s)</div>
                  <div className="text-[13px] text-[#4B5260] mt-0.5 text-pretty">
                    Automatically refresh live class activity and telemetry while the tab stays visible.
                  </div>
                </div>
                <ToggleSquash
                  id="cf-ops-pref-poll"
                  label="Auto-Poll Live Feeds"
                  accent={toggleAccent}
                  checked={Boolean(prefs.autoRefreshActivity)}
                  onChange={(next) => updatePreference({ autoRefreshActivity: next })}
                />
              </div>

              <div className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-[#111317]">Calm Motion Mode</div>
                  <div className="text-[13px] text-[#4B5260] mt-0.5 text-pretty">
                    Replace tactile springs and hover highlights with instant state switches.
                  </div>
                </div>
                <ToggleSquash
                  id="cf-ops-pref-calm"
                  label="Calm Motion Mode"
                  accent={toggleAccent}
                  checked={Boolean(prefs.calmMotion)}
                  onChange={(next) => updatePreference({ calmMotion: next })}
                />
              </div>
            </div>
          </section>

          <section className="lg:col-span-6 bg-[#FAF8F3] border border-[#D92D20]/35 rounded-lg flex flex-col justify-between overflow-hidden">
            <div>
              <div className="px-5 py-4 border-b border-[#D92D20]/20 bg-[#D92D20]/[0.05] flex items-center gap-2">
                <Warning className="w-4 h-4 text-[#D92D20]" weight="bold" />
                <h2 className="text-lg font-bold text-[#111317]">Account Removal (Danger Zone)</h2>
              </div>
              <div className="p-5 space-y-3">
                <h3 className="text-[15px] font-bold text-[#111317]">
                  Delete your {isAdmin ? 'Root Admin' : 'Instructor'} account
                </h3>
                <p className="text-[14px] text-[#1C1F26] leading-relaxed text-pretty">
                  {isAdmin
                    ? 'Any Moderators you oversee remain active (unlinked from this Admin). CyberForge always blocks removing the last remaining Root Admin.'
                    : 'Your students and custom labs are NOT erased — they stay safe and move cleanly to the Unassigned pool for another instructor.'}
                </p>
                <div className="p-3 rounded bg-[#EAE4D7]/60 border border-[#111317]/15 text-[13px] text-[#4B5260]">
                  Step 1: Hold confirmation button for 1.5s. Step 2: Verify your password before erasure.
                </div>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-[#111317]/15 bg-[#EAE4D7]/40 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-mono text-[#4B5260]">
                {user?.username} ({user?.role})
              </span>
              <HoldToConfirmButton
                holdMs={1500}
                variant="danger"
                label="Hold 1.5s to Delete Account"
                holdingLabel="Keep holding to unlock..."
                onConfirm={() => {
                  setDeleteError('');
                  setDeletePassword('');
                  setDeleteModalOpen(true);
                }}
              />
            </div>
          </section>
        </div>
      )}

      <Modal
        open={deleteModalOpen}
        onClose={() => {
          if (!deleting) setDeleteModalOpen(false);
        }}
        title="Final Password Check Before Deletion"
        description={`This permanently removes ${user?.username || 'this staff account'} and revokes your active cookies.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteModalOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button type="submit" form="cf-ops-delete-form" variant="danger" loading={deleting}>
              <Trash className="w-4 h-4" />
              <span>Confirm Delete</span>
            </Button>
          </>
        }
      >
        <form id="cf-ops-delete-form" onSubmit={handleConfirmDelete} className="space-y-4">
          {deleteError && (
            <AlertBanner variant="error" message={deleteError} onDismiss={() => setDeleteError('')} />
          )}
          <Field label="Enter your current password" htmlFor="cf-ops-del-pw" required>
            <Input
              id="cf-ops-del-pw"
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Password required"
              autoComplete="current-password"
              disabled={deleting}
              required
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
