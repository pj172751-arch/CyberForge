import { apiFetch, CSRF_COOKIE_NAME, setCsrfToken } from './client';
import { broadcastAuthEvent, purgeUserDrafts } from './sessionSync';
import { utf8ByteLength } from '../utils/formatters';
import { clearCurrentUser } from '../../utils/authStorage';

export const ROLE_BADGE_VARIANT = {
  admin: 'amber',
  moderator: 'amber',
  attacker: 'red',
  defender: 'blue',
};

export function getRoleMeta(user) {
  const roleKey = (user?.role || '').toLowerCase();
  return {
    roleKey,
    roleVariant: ROLE_BADGE_VARIANT[roleKey] || 'neutral',
    roleLabel: roleKey ? roleKey.charAt(0).toUpperCase() + roleKey.slice(1) : 'Operator',
  };
}

export function validatePasswordRotation({ user, currentPassword, newPassword, confirmPassword }) {
  if (!user?.id || !user?.role) {
    return 'Active session details are missing. Sign in again to update your password.';
  }
  if (!currentPassword) {
    return 'Current password is required.';
  }
  if (newPassword.length < 10) {
    return 'New password must be at least 10 characters.';
  }
  if (utf8ByteLength(newPassword) > 72) {
    return 'New password must be at most 72 UTF-8 bytes.';
  }
  if (newPassword !== confirmPassword) {
    return 'New password and confirmation do not match.';
  }
  if (newPassword === currentPassword) {
    return 'New password must differ from your current password.';
  }
  return '';
}

export async function rotateAccountPassword({ user, currentPassword, newPassword }) {
  const result = await apiFetch('/api/auth/password', {
    method: 'PUT',
    body: {
      role: user.role,
      user_id: user.id,
      current_password: currentPassword,
      new_password: newPassword,
    },
  });
  if (result?.csrf_token) {
    setCsrfToken(result.csrf_token);
  } else if (
    typeof document !== 'undefined' &&
    document.cookie.includes(`${CSRF_COOKIE_NAME}=`)
  ) {
    setCsrfToken('');
  }
  broadcastAuthEvent({
    type: 'REFRESHED',
    userId: user.id,
    role: user.role,
  });
  return result;
}

export async function deleteAccountWithPassword({ user, password, purgeAndBroadcast = false }) {
  await apiFetch('/api/auth/account', {
    method: 'DELETE',
    body: {
      role: user.role,
      user_id: user.id,
      password,
    },
  });
  if (purgeAndBroadcast) {
    purgeUserDrafts(user);
  }
  clearCurrentUser();
  if (purgeAndBroadcast) {
    broadcastAuthEvent({ type: 'LOGOUT' });
  }
}
