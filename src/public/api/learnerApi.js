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

export async function fetchCurriculumRoadmap() {
  return apiFetch('/api/curriculum/roadmap');
}

export async function fetchMasteryProfile(arg = null) {
  const params = new URLSearchParams();
  if (typeof arg === 'string' && arg.trim()) {
    params.set('module_key', arg.trim());
  } else if (arg && typeof arg === 'object') {
    if (arg.drillId) params.set('drill_id', String(arg.drillId));
    if (arg.moduleKey) params.set('module_key', String(arg.moduleKey));
  }
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiFetch(`/api/mastery${qs}`);
}

export async function checkRecallDrill(payloadOrMod, legacyAnswerVulnerable) {
  const isObj = typeof payloadOrMod === 'object' && payloadOrMod !== null;
  const drillId = isObj ? payloadOrMod.drillId : null;
  const moduleKey = isObj ? payloadOrMod.moduleKey : payloadOrMod;
  const answerVulnerable = isObj ? payloadOrMod.answerVulnerable : legacyAnswerVulnerable;
  const selectedCweId = isObj ? payloadOrMod.selectedCweId : null;

  return apiFetch('/api/mastery/recall-check', {
    method: 'POST',
    body: {
      ...(drillId
        ? { drill_id: String(drillId) }
        : { module_key: String(moduleKey || 'sqli') }),
      answer_vulnerable: Boolean(answerVulnerable),
      ...(selectedCweId ? { selected_cwe_id: String(selectedCweId) } : {}),
    },
  });
}
