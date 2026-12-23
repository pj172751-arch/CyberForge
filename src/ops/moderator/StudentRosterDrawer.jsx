import React, { useState } from 'react';
import { Eye, EyeSlash, Key, Lock } from '@phosphor-icons/react';
import { formatUtcTimestamp, utf8ByteLength } from '../../shared/utils/formatters';
import { AlertBanner, Badge, Button, Field, Input } from '../../components/ui/primitives';
import { SlideOverInspector } from '../../components/ui/spells';
import { HoldToConfirmButton } from '../../components/ui/microSpells';
import { generateSecurePassphrase } from '../opsUtils';

export default function StudentRosterDrawer({
  open,
  onClose,
  mode, // 'create' | 'dossier'
  role, // 'attacker' | 'defender'
  user,
  student,
  formState,
  onFormChange,
  onSave,
  onDelete,
  saving,
  error,
  onClearError,
  dossierLoading,
  dossierError,
  dossierRows = [],
  renderDossierRow,
}) {
  const [showPw, setShowPw] = useState(false);

  const isRed = role === 'attacker';
  const roleTitle = isRed ? 'Red Team Student' : 'Blue Team Student';
  const isSharedStudent = mode === 'dossier' && user?.role === 'moderator' && student?.moderator_id == null;

  function validateBeforeSave(e) {
    e.preventDefault();
    const u = formState.username.trim();
    const em = formState.email.trim().toLowerCase();
    const pw = formState.password;
    if (u.length < 2) return onSave('Username must be at least 2 characters.');
    if (!em || !em.includes('@')) return onSave('Enter a valid email address.');
    if (mode === 'create' || pw) {
      if (pw.length < 10) return onSave('Password must be 10+ characters with letter & number/symbol.');
      if (utf8ByteLength(pw) > 72) return onSave('Password must be at most 72 UTF-8 bytes.');
    }
    return onSave(null);
  }

  return (
    <SlideOverInspector
      open={open}
      onClose={() => !saving && onClose?.()}
      title={mode === 'create' ? `Add ${roleTitle}` : `Student Dossier · ${student?.username || ''}`}
      subtitle={
        mode === 'create'
          ? 'Provision a student seat on the Learner origin (:8080).'
          : `${isRed ? 'Red Team' : 'Blue Team'} · Joined ${formatUtcTimestamp(student?.created_at)}`
      }
      badge={<Badge variant={isRed ? 'red' : 'blue'}>{isRed ? 'ATTACKER' : 'DEFENDER'}</Badge>}
    >
      <div className="space-y-5">
        {error && <AlertBanner variant="error" message={error} onDismiss={onClearError} />}

        {isSharedStudent && (
          <AlertBanner
            variant="info"
            title="Self-Registered Unassigned Learner"
            message="Unassigned learners can be coached and inspected, while edits/removal require an Admin to assign them to your cohort."
          />
        )}

        <form onSubmit={validateBeforeSave} className="space-y-3.5 pb-5 border-b border-[#111317]/15">
          <Field label="Username" htmlFor={`cf-${role}-user`} required>
            <Input
              id={`cf-${role}-user`}
              value={formState.username}
              onChange={(e) => onFormChange({ ...formState, username: e.target.value })}
              disabled={isSharedStudent}
              required
            />
          </Field>

          <Field label="Student Email" htmlFor={`cf-${role}-email`} required>
            <Input
              id={`cf-${role}-email`}
              type="email"
              value={formState.email}
              onChange={(e) => onFormChange({ ...formState, email: e.target.value })}
              disabled={isSharedStudent}
              required
            />
          </Field>

          {!isSharedStudent && (
            <Field
              label={mode === 'create' ? 'Initial Password' : 'Reset Password (optional)'}
              htmlFor={`cf-${role}-pw`}
              hint="10+ chars, mixed case + number/symbol."
              required={mode === 'create'}
            >
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Input
                    id={`cf-${role}-pw`}
                    type={showPw ? 'text' : 'password'}
                    value={formState.password}
                    onChange={(e) => onFormChange({ ...formState, password: e.target.value })}
                    placeholder={mode === 'create' ? 'Generate or type passphrase' : 'Leave blank to keep current'}
                    className="pr-10"
                    required={mode === 'create'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((p) => !p)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4B5260] hover:text-[#111317]"
                  >
                    {showPw ? <EyeSlash className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onFormChange({ ...formState, password: generateSecurePassphrase(16) });
                    setShowPw(true);
                  }}
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Generate</span>
                </Button>
              </div>
            </Field>
          )}

          {!isSharedStudent ? (
            <div className="pt-1 flex justify-end">
              <Button type="submit" variant={isRed ? 'attacker' : 'defender'} size="sm" loading={saving}>
                <span>{mode === 'create' ? `Provision ${roleTitle}` : 'Save Account'}</span>
              </Button>
            </div>
          ) : (
            <div className="text-xs font-mono text-[#4B5260] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>Managed by Root Admin assignment.</span>
            </div>
          )}
        </form>

        {/* Live Student Dossier Telemetry */}
        {mode === 'dossier' && (
          <div className="space-y-3 pb-4 border-b border-[#111317]/15">
            <div className="text-xs font-mono uppercase tracking-wider font-bold text-[#4B5260]">
              {isRed ? 'Recent Exploit Submissions' : 'Recent Defense Verifications'}
            </div>
            {dossierError && <AlertBanner variant="error" message={dossierError} />}
            {dossierLoading ? (
              <p className="text-xs font-mono text-[#4B5260]">Loading student history...</p>
            ) : dossierRows.length === 0 ? (
              <p className="text-xs text-[#4B5260]">No submissions recorded for your labs yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {dossierRows.slice(0, 12).map((row, idx) => renderDossierRow(row, idx))}
              </div>
            )}
          </div>
        )}

        {mode === 'dossier' && !isSharedStudent && (
          <div className="rounded-lg border border-[#D92D20]/35 bg-[#D92D20]/[0.05] p-4 space-y-2.5">
            <div className="text-xs font-bold text-[#B42318]">Remove Student From Cohort</div>
            <p className="text-xs text-[#4B5260] leading-relaxed">
              Removing <strong>{student?.username}</strong> permanently deletes all of their recorded submissions and progress.
            </p>
            <HoldToConfirmButton
              holdMs={1500}
              variant="danger"
              disabled={saving}
              label={`Hold 1.5s to Delete ${student?.username || 'Student'}`}
              holdingLabel="Keep holding..."
              onConfirm={onDelete}
            />
          </div>
        )}
      </div>
    </SlideOverInspector>
  );
}
