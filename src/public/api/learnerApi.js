import { apiFetch } from '../../shared/api/client';

export async function locateChallengeSink(challengeId, lineNumber) {
  return apiFetch(`/api/challenges/${encodeURIComponent(challengeId)}/locate-sink`, {
    method: 'POST',
    body: { line_number: Number(lineNumber) },
  });
}

export async function probeChallenge(challengeId, payload) {
  return apiFetch(`/api/challenges/${encodeURIComponent(challengeId)}/probe`, {
    method: 'POST',
    body: payload,
  });
}

export async function classifyMysteryChallenge(challengeId, cweId) {
  return apiFetch(`/api/challenges/${encodeURIComponent(challengeId)}/classify-mystery`, {
    method: 'POST',
    body: { cwe_id: String(cweId || '').trim() },
  });
}

export async function fetchMasteryProfile(moduleKey = null) {
  const qs = moduleKey ? `?module_key=${encodeURIComponent(moduleKey)}` : '';
  return apiFetch(`/api/mastery${qs}`);
}

export async function checkRecallDrill(moduleKey, answerVulnerable) {
  return apiFetch('/api/mastery/recall-check', {
    method: 'POST',
    body: {
      module_key: String(moduleKey || 'sqli'),
      answer_vulnerable: Boolean(answerVulnerable),
    },
  });
}
