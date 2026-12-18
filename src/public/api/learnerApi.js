import { apiFetch } from '../../shared/api/client';

export async function locateChallengeSink(challengeId, lineNumber) {
  return apiFetch(`/api/challenges/${encodeURIComponent(challengeId)}/locate-sink`, {
    method: 'POST',
    body: { line_number: Number(lineNumber) },
  });
}

export async function probeChallenge(challengeId, payload, { mystery = false } = {}) {
  const qs = mystery ? '?mystery=true' : '';
  return apiFetch(`/api/challenges/${encodeURIComponent(challengeId)}/probe${qs}`, {
    method: 'POST',
    body: payload,
  });
}

export async function submitAttempt(payload, { mystery = false } = {}) {
  const qs = mystery ? '?mystery=true' : '';
  return apiFetch(`/api/attempts${qs}`, {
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

export async function fetchRoleCourses(options = {}) {
  return apiFetch('/api/curriculum/courses', options);
}

export async function fetchRoleCourse(courseId, options = {}) {
  return apiFetch(`/api/curriculum/courses/${encodeURIComponent(courseId)}`, options);
}

export async function submitRoleCourseExam(courseId, answers) {
  return apiFetch(`/api/curriculum/courses/${encodeURIComponent(courseId)}/exam`, {
    method: 'POST',
    body: { answers: answers && typeof answers === 'object' ? answers : {} },
  });
}
