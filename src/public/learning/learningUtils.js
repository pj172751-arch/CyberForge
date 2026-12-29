export const LEVEL_ORDER = ['beginner', 'intermediate', 'advanced', 'specialist'];

export const LEVEL_LABELS = {
  all: 'All',
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  specialist: 'Specialist',
};

export function normalizeCourseLevel(course) {
  const raw = String(course?.level || course?.difficulty || '').trim().toLowerCase();
  if (raw === 'specialist' || course?.status === 'upcoming' || course?.status === 'upcoming_m3b') {
    return 'specialist';
  }
  if (raw === 'advanced') return 'advanced';
  if (raw === 'intermediate') return 'intermediate';
  if (raw === 'beginner' || raw === 'fundamental' || raw === 'foundations') return 'beginner';
  return 'beginner';
}

export function isUpcomingCourse(course) {
  return course?.status === 'upcoming' || course?.status === 'upcoming_m3b';
}

export const LEARNER_ENGINE_META = {
  client: 'Interactive Sandbox',
  dvwa: 'Web Security Lab',
  modern: 'API Security Lab',
  ai: 'AI & Agent Lab',
  planned: 'Coming Soon',
};

export function formatEngineLabel(course) {
  const engine = String(course?.target_engine || '').trim().toLowerCase();
  if (isUpcomingCourse(course)) {
    return LEARNER_ENGINE_META.planned;
  }
  if (engine === 'ai') {
    return LEARNER_ENGINE_META.ai;
  }
  if (course?.status === 'foundation' || engine === 'client' || engine === 'foundations') {
    return LEARNER_ENGINE_META.client;
  }
  if (engine === 'modern') {
    return LEARNER_ENGINE_META.modern;
  }
  return LEARNER_ENGINE_META.dvwa;
}

export function getCourseIndustryTag(course) {
  if (!course) return null;
  const direct = String(
    course?.owasp_category || course?.cwe_label || course?.industry_tag || ''
  ).trim();
  if (direct) return direct;
  const subtitle = String(course?.subtitle || '');
  const match = subtitle.match(/\(([^)]*(?:OWASP|CWE|LLM|ASI)[^)]*)\)/i);
  if (match?.[1]) {
    const clean = match[1].trim();
    return clean.split('·')[0].trim() || clean;
  }
  return null;
}

export function getCourseCode(course) {
  if (course?.course_code) return String(course.course_code).toUpperCase();
  const id = String(course?.course_id || course?.track_id || '').trim();
  const match = id.match(/^([ad]\d{2})/i);
  if (match) return match[1].toUpperCase();
  return 'COURSE';
}

export function getCourseLabs(course) {
  if (Array.isArray(course?.linked_labs)) return course.linked_labs;
  if (Array.isArray(course?.labs)) return course.labs;
  if (Array.isArray(course?.challenges)) return course.challenges;
  return [];
}

export function getCourseLabCounts(course) {
  const labs = getCourseLabs(course);
  const totalLabs = Number.isFinite(Number(course?.total_labs))
    ? Number(course.total_labs)
    : labs.length > 0
      ? labs.length
      : Array.isArray(course?.modules)
        ? course.modules.length
        : 0;
  const completedLabs = Number.isFinite(Number(course?.completed_labs))
    ? Number(course.completed_labs)
    : Number.isFinite(Number(course?.solved_labs))
      ? Number(course.solved_labs)
      : labs.filter((lab) => Boolean(lab?.completed || lab?.solved || lab?.verified)).length;
  return { completedLabs, totalLabs };
}

export function isCourseExamPassed(course) {
  return Boolean(course?.exam_passed || course?.mini_exam?.passed);
}

export function isCourseCompleted(course) {
  if (isUpcomingCourse(course)) return false;
  if (course?.completed) return true;
  const { completedLabs, totalLabs } = getCourseLabCounts(course);
  const examPassed = isCourseExamPassed(course);
  if (totalLabs > 0) return completedLabs >= totalLabs && examPassed;
  return examPassed;
}

export function isCourseFading(course) {
  return course?.decay_status === 'fading' || course?.decay_status === 'review_due';
}

export function getLabDisplayTitle(lab) {
  return String(lab?.title || lab?.module_key || `Target #${lab?.challenge_id ?? '?'}`);
}

export function getNextUnfinishedLab(course) {
  const labs = getCourseLabs(course);
  if (labs.length === 0) return null;
  return labs.find((lab) => !(lab?.completed || lab?.solved || lab?.verified)) || labs[0];
}

export function getRolePalette(role = 'attacker') {
  const isDefender = String(role || '').toLowerCase() === 'defender';
  return {
    isDefender,
    buttonVariant: isDefender ? 'defender' : 'attacker',
    accentText: isDefender ? 'text-[#1E3A8A]' : 'text-[#B42318]',
    accentBar: isDefender ? 'bg-[#1E40AF]' : 'bg-[#D92D20]',
    accentBorder: isDefender ? 'border-[#1E40AF]' : 'border-[#D92D20]',
    accentPill: isDefender
      ? 'bg-[#1E40AF]/10 text-[#1E3A8A] border-[#1E40AF]/30'
      : 'bg-[#D92D20]/10 text-[#B42318] border-[#D92D20]/30',
    ringClass: isDefender ? 'focus-visible:ring-[#1E40AF]' : 'focus-visible:ring-[#D92D20]',
  };
}

export const SECURITY_LEVELS = [
  { value: 'low', label: 'Low', badge: 'red', description: 'Baseline handler with minimal input checks or output escaping.' },
  { value: 'medium', label: 'Medium', badge: 'amber', description: 'Partial blocklist filtering and basic sanitization prior to execution.' },
  { value: 'high', label: 'High', badge: 'cobalt', description: 'Strict server-side validation, tighter type checks, and anti-CSRF controls.' },
  { value: 'impossible', label: 'Impossible', badge: 'green', description: 'Parameterized queries, explicit allowlists, and defense-in-depth hardening.' },
];

const ANATOMY_RULES = [
  { ref: 'prompt_inject', method: 'POST', path: '/ai/prompt_inject/', param: 'json', suffix: '' },
  { ref: 'rag_poison', method: 'POST', path: '/ai/rag_poison/', param: 'json', suffix: '' },
  { ref: 'mcp_tool_poison', method: 'POST', path: '/ai/mcp_tool_poison/', param: 'json', suffix: '' },
  { ref: 'agent_excessive_agency', method: 'POST', path: '/ai/agent_excessive_agency/', param: 'json', suffix: '' },
  { ref: 'ai_triage_evasion', method: 'POST', path: '/ai/ai_triage_evasion/', param: 'json', suffix: '' },
  { ref: 'idor_bola', method: 'POST', path: '/modern/idor_bola/', param: 'invoice_id', suffix: '' },
  { ref: 'jwt_auth', method: 'GET', path: '/modern/jwt_auth/', param: 'Authorization', suffix: ' (Bearer JWT)' },
  { ref: 'mass_assign', method: 'PATCH', path: '/modern/mass_assign/', param: 'json', suffix: '' },
  { ref: 'gql_introspect_idor', method: 'POST', path: '/modern/gql_introspect_idor/', param: 'query', suffix: '' },
  { ref: 'gql_batch_auth', method: 'POST', path: '/modern/gql_batch_auth/', param: 'query', suffix: '' },
  { ref: 'sqli_blind', vuln: 'blind', method: 'GET', path: '/vulnerabilities/sqli_blind/', param: 'id', suffix: '&Submit=Submit' },
  { ref: 'sqli', vuln: 'sql', method: 'GET', path: '/vulnerabilities/sqli/', param: 'id', suffix: '&Submit=Submit' },
  { ref: 'exec', vuln: 'command', altVuln: 'rce', method: 'POST', path: '/vulnerabilities/exec/', param: 'ip', suffix: '&Submit=Submit' },
  { ref: 'xss_r', vuln: 'reflected', method: 'GET', path: '/vulnerabilities/xss_r/', param: 'name', suffix: '' },
  { ref: 'xss_s', vuln: 'stored', method: 'POST', path: '/vulnerabilities/xss_s/', param: 'mtxMessage', suffix: '&txtName=probe' },
  { ref: 'xss_d', vuln: 'dom', method: 'GET', path: '/vulnerabilities/xss_d/', param: 'default', suffix: '' },
  { ref: 'vulnerabilities/fi', vuln: 'inclusion', altVuln: 'traversal', method: 'GET', path: '/vulnerabilities/fi/', param: 'page', suffix: '' },
  { ref: 'brute', vuln: 'brute', method: 'GET', path: '/vulnerabilities/brute/', param: 'password', suffix: '&username=admin&Login=Login' },
  { ref: 'csrf', vuln: 'csrf', method: 'GET', path: '/vulnerabilities/csrf/', param: 'password_new', suffix: '&Change=Change' },
  { ref: 'upload', vuln: 'upload', method: 'POST', path: '/vulnerabilities/upload/', param: 'uploaded', suffix: ' (multipart)' },
  { ref: 'weak_id', vuln: 'session', method: 'POST', path: '/vulnerabilities/weak_id/', param: 'dvwaSession', suffix: '' },
  { ref: 'csp', vuln: 'csp', method: 'POST', path: '/vulnerabilities/csp/', param: 'include', suffix: '' },
  { ref: 'captcha', vuln: 'workflow', method: 'POST', path: '/vulnerabilities/captcha/', param: 'step', suffix: '' },
  { ref: 'javascript', vuln: 'client-side', method: 'POST', path: '/vulnerabilities/javascript/', param: 'token', suffix: '' },
];

export function buildRequestAnatomy(challenge) {
  const ref = String(challenge?.dvwa_page_ref || '').toLowerCase();
  const vuln = String(challenge?.vulnerability_type || '').toLowerCase();
  for (const r of ANATOMY_RULES) {
    if (ref.includes(r.ref) || (r.vuln && vuln.includes(r.vuln)) || (r.altVuln && vuln.includes(r.altVuln))) {
      return { method: r.method, path: r.path, param: r.param, suffix: r.suffix };
    }
  }
  const cleanPath = ref.startsWith('/') ? ref : `/${ref || 'vulnerabilities/'}`;
  return { method: 'POST', path: cleanPath, param: 'input', suffix: '' };
}

export function formatLabRoute(rawRef) {
  const clean = String(rawRef || '').trim().replace(/^\/+|\/+$/g, '');
  if (!clean) return '/lab';
  if (clean.startsWith('vulnerabilities/')) {
    const slug = clean.slice('vulnerabilities/'.length).replace(/_/g, '-');
    return `/web/${slug || 'target'}`;
  }
  if (clean.startsWith('modern/')) {
    const slug = clean.slice('modern/'.length).replace(/_/g, '-');
    return `/api/${slug || 'target'}`;
  }
  if (clean.startsWith('ai/')) {
    const slug = clean.slice('ai/'.length).replace(/_/g, '-');
    return `/ai/${slug || 'target'}`;
  }
  return `/lab/${clean.replace(/_/g, '-')}`;
}

export function normalizeProgressiveHints(sourceHints, challenge) {
  const byTier = new Map();
  for (const item of Array.isArray(sourceHints) ? sourceHints : []) {
    if (item && Number.isFinite(Number(item.tier))) byTier.set(Number(item.tier), item);
  }
  const vuln = challenge?.vulnerability_type || 'target';
  const ref = challenge?.dvwa_page_ref ? formatLabRoute(challenge.dvwa_page_ref) : 'endpoint';
  return [
    { tier: 1, label: byTier.get(1)?.label || 'Concept', unlocked: true, text: byTier.get(1)?.text || `Trace how user-supplied input flows into the ${vuln} handler at ${ref} without sufficient sanitization.` },
    { tier: 2, label: byTier.get(2)?.label || 'Syntax / Filter Clue', unlocked: Boolean(byTier.get(2)?.text), text: byTier.get(2)?.text || '' },
    { tier: 3, label: byTier.get(3)?.label || 'Escalation Strategy', unlocked: Boolean(byTier.get(3)?.text), text: byTier.get(3)?.text || '' },
  ];
}

const REMEDIATION_PLAYBOOKS = [
  { match: ['prompt', 'chatbot'], bullets: ['Keep secrets and internal credentials out of LLM prompt context completely.', 'Separate system instructions from user/document channels using structured roles and tag escaping.'] },
  { match: ['rag', 'document'], bullets: ['Partition retrieval indices by authenticated tenant ID before scoring documents.', 'Quarantine user-uploaded notes as passive evidence and restrict citations to verified sources.'] },
  { match: ['mcp', 'plugin'], bullets: ['Pin every third-party MCP manifest with a canonical SHA-256 lockfile digest checked on every call.', 'Strip untrusted tool descriptions from privileged planner control and forbid extra schema fields.'] },
  { match: ['agency', 'admin actions', 'privilege'], bullets: ['Enforce caller role capability allowlists and strict numeric bounds on every chained tool step.', 'Require server-verified approval tokens before executing sensitive admin or refund actions.'] },
  { match: ['triage', 'alert evasion', 'security bot'], bullets: ['Enforce a monotonic severity floor so AI enrichment can never downgrade deterministic WAF findings.', 'Quote raw HTTP log fields and require human review to close high or critical security alerts.'] },
  { match: ['sql'], bullets: ['Bind user parameters with prepared statements (PDO / parameterized queries) instead of interpolating strings into SQL.', 'Enforce strict integer/allowlist casting and suppress raw database error output in production responses.'] },
  { match: ['xss', 'cross-site scripting'], bullets: ['Apply context-aware HTML/attribute/JS output encoding (e.g., htmlspecialchars with ENT_QUOTES) before rendering user input.', 'Deploy a restrictive Content-Security-Policy (CSP) and HttpOnly session cookies to block inline script execution.'] },
  { match: ['command', 'exec', 'rce'], bullets: ['Avoid invoking shell interpreters; pass validated arguments directly to native APIs or sanitize with escapeshellarg.', 'Enforce strict IP/hostname allowlist regex validation and drop shell metacharacters (;, &, |, backticks).'] },
  { match: ['csrf', 'forgery'], bullets: ['Require unpredictable per-session anti-CSRF synchronizer tokens on every state-changing form and validate server-side.', 'Set SameSite=Strict/Lax on session cookies and verify current credentials for sensitive account mutations.'] },
  { match: ['inclusion', 'traversal', 'lfi'], bullets: ['Replace dynamic file path parameters with an explicit server-side allowlist mapping IDs to fixed template files.', 'Canonicalize paths, block directory traversal sequences, and disable allow_url_include in PHP configuration.'] },
  { match: ['upload'], bullets: ['Validate file MIME magic bytes and image dimensions server-side instead of trusting Content-Type or extensions.', 'Rename uploaded files to random hashes and store them outside executable web roots.'] },
  { match: ['brute', 'auth', 'captcha'], bullets: ['Enforce per-account/IP rate limiting, progressive backoff, and anti-CSRF tokens on login handlers.', 'Protect authentication flows with CAPTCHA challenges and parameterized credential lookups.'] },
  { match: ['session'], bullets: ['Generate cryptographically random session identifiers instead of predictable sequential integers or hashes.', 'Bind cookies with HttpOnly, Secure, and SameSite flags and rotate session IDs on privilege boundaries.'] },
  { match: ['csp', 'bypass', 'javascript'], bullets: ['Eliminate unsafe-inline and overly broad script whitelist domains in Content-Security-Policy headers.', 'Enforce server-side integrity validation instead of relying on client-side tokens or predictable nonces.'] },
];

export function getRemediationGuidance(vulnerabilityType) {
  const normalized = (vulnerabilityType || '').toLowerCase();
  const matched = REMEDIATION_PLAYBOOKS.find((entry) =>
    entry.match.some((keyword) => normalized.includes(keyword))
  );
  if (matched) return matched.bullets;
  return [
    'Enforce strict server-side input validation with explicit type checks and allowlists.',
    'Raise target security to High or Impossible and verify that the reference attack vector is blocked.',
  ];
}

export function findNextTrackChallenge({
  challenges,
  roadmap,
  tracks,
  lastCourseId,
  selectedChallengeId,
  isDone,
}) {
  if (!Array.isArray(challenges) || challenges.length === 0) return null;
  const liveCourses = [
    ...(Array.isArray(roadmap?.courses)
      ? roadmap.courses.filter(
          (c) =>
            c.status === 'live' &&
            c.target_engine !== 'client'
        )
      : []),
    ...(Array.isArray(tracks) ? tracks : []),
  ];
  const orderedCourses = lastCourseId
    ? [
        ...liveCourses.filter((c) => c.track_id === lastCourseId || c.course_id === lastCourseId),
        ...liveCourses.filter((c) => c.track_id !== lastCourseId && c.course_id !== lastCourseId),
      ]
    : liveCourses;
  const moduleToChallenge = new Map();
  for (const ch of challenges) {
    for (const seg of String(ch.dvwa_page_ref || '').toLowerCase().split(/[/?]+/).filter(Boolean)) {
      if (!moduleToChallenge.has(seg)) moduleToChallenge.set(seg, ch);
    }
  }
  for (const course of orderedCourses) {
    for (const mod of course.modules || []) {
      const match = moduleToChallenge.get(String(mod).toLowerCase());
      if (match && match.challenge_id !== selectedChallengeId && !isDone(match.challenge_id)) {
        return match;
      }
    }
  }
  return challenges.find((ch) => !isDone(ch.challenge_id)) || null;
}

/** Find the topic course owning a challenge when `?course=` is absent from a lab URL. */
export function inferCourseIdForChallenge(courses, challenge) {
  if (!Array.isArray(courses) || !challenge) return null;
  const targetId = challenge.challenge_id !== undefined && challenge.challenge_id !== null
    ? String(challenge.challenge_id)
    : null;
  const refSegs = new Set(
    String(challenge.dvwa_page_ref || '').toLowerCase().split(/[/?]+/).filter(Boolean)
  );
  for (const c of courses) {
    const labs = Array.isArray(c?.linked_labs) ? c.linked_labs : [];
    if (targetId && labs.some((l) => String(l.challenge_id) === targetId)) {
      return c.course_id || c.track_id || null;
    }
    if (labs.some((l) => l.module_key && refSegs.has(String(l.module_key).toLowerCase()))) {
      return c.course_id || c.track_id || null;
    }
  }
  return null;
}

/** Deterministic closed-loop post-solve descriptor: Next Lab in Course -> Mini-Exam -> Next Course -> Fallback. */
export function computePostSolveNext({
  courses,
  courseId,
  challengeId,
  isLabDone,
  fallbackLabel = 'Next Target',
}) {
  const safeCourses = Array.isArray(courses) ? courses : [];
  const idx = courseId
    ? safeCourses.findIndex((c) => (c.course_id || c.track_id) === courseId)
    : -1;
  const course = idx >= 0 ? safeCourses[idx] : null;
  if (!course) {
    return { kind: 'fallback', label: fallbackLabel, courseId: null, lab: null };
  }
  const code = getCourseCode(course);
  const labs = Array.isArray(course.linked_labs) ? course.linked_labs : [];
  const curId = challengeId !== undefined && challengeId !== null ? String(challengeId) : null;
  const nextLab = labs.find((l) => {
    const lid = String(l.challenge_id);
    if (curId && lid === curId) return false;
    return !l.completed && !l.solved && !l.verified && !(isLabDone && isLabDone(l.challenge_id));
  });
  if (nextLab) {
    const shortTitle = nextLab.title || `Lab #${nextLab.challenge_id}`;
    return {
      kind: 'next_lab',
      label: `Next in ${code}: ${shortTitle}`,
      courseId,
      lab: nextLab,
    };
  }
  if (!isCourseExamPassed(course)) {
    return {
      kind: 'mini_exam',
      label: `Take ${code} Mini-Exam`,
      courseId,
      lab: null,
    };
  }
  const nextCourse = safeCourses
    .slice(idx + 1)
    .find((c) => !isUpcomingCourse(c));
  if (nextCourse) {
    return {
      kind: 'next_course',
      label: `Next Course: ${getCourseCode(nextCourse)}`,
      courseId: nextCourse.course_id || nextCourse.track_id,
      lab: null,
    };
  }
  return { kind: 'fallback', label: fallbackLabel, courseId: null, lab: null };
}
