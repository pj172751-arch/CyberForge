import {
  API_BASE,
  buildApiUrl,
  clearCsrfCookie,
  formatFastApiError,
  notifyUnauthorized,
  parseRetryAfterHeader,
  tryRefreshSession,
} from '../../shared/api/client';

export async function downloadAuthenticatedCsv(path, filename = 'cyberforge-activity.csv') {
  const url = buildApiUrl(path);
  let response;
  try {
    response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
    });
    if (response.status === 401) {
      const refreshed = await tryRefreshSession();
      if (refreshed.ok) {
        response = await fetch(url, {
          method: 'GET',
          credentials: 'include',
        });
      }
      if (response.status === 401) {
        clearCsrfCookie();
        notifyUnauthorized('session_expired');
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new Error('Unable to reach CyberForge API. Ensure the backend is running.');
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const error = new Error(formatFastApiError(data, response.status));
    error.status = response.status;
    error.data = data;
    error.retryAfter = parseRetryAfterHeader(response);
    throw error;
  }

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 1000);
  }
}

export function exportActivityCsvUrl(params = {}) {
  const query = new URLSearchParams();
  if (params.event_type && params.event_type !== 'all') {
    query.set('event_type', params.event_type);
  }
  if (params.challenge_id !== undefined && params.challenge_id !== null && params.challenge_id !== '') {
    query.set('challenge_id', String(params.challenge_id));
  }
  if (params.search && String(params.search).trim()) {
    query.set('search', String(params.search).trim());
  }
  const qs = query.toString();
  return `${API_BASE}/api/reports/export${qs ? `?${qs}` : ''}`;
}
