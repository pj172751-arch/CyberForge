import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  ArrowRight,
  ArrowsClockwise,
  ArrowSquareOut,
  BookOpen,
  CheckCircle,
  ClockCounterClockwise,
  Code,
  Compass,
  Crosshair,
  Cube,
  Detective,
  Gear,
  Globe,
  Lightbulb,
  Lightning,
  Target,
  TerminalWindow,
  Trophy,
  User,
} from '@phosphor-icons/react';
import { apiFetch } from '../../shared/api/client';
import {
  clearWorkbenchDraft,
  getLastCourse,
  getUserPrefs,
  getUserScopedKey,
  getWorkbenchDraft,
  PREFS_UPDATED_EVENT,
  saveWorkbenchDraft,
  setLastLab,
} from '../../shared/api/sessionSync';
import {
  classifyMysteryChallenge,
  fetchCurriculumRoadmap,
  fetchMasteryProfile,
  locateChallengeSink,
  probeChallenge,
} from '../../public/api/learnerApi';
import {
  formatDvwaUrl,
  formatTargetMeta,
  formatUtcTimestamp,
  getDifficultyVariant,
} from '../../shared/utils/formatters';
import {
  attackerPathForTab,
  classifyPublicPath,
  getPublicDocumentTitle,
  resolveCrossRoleBridgePath,
} from '../../utils/publicRoutes';
import { RouteFeedback } from '../ui/RouteFeedback';
import {
  AlertBanner,
  Badge,
  Button,
  EmptyState,
  Input,
  Select,
  SkeletonRows,
} from '../ui/primitives';
import {
  CopyChip,
  PacketBeam,
  PaginationBar,
  SlideOverInspector,
  TactileToast,
  VerdictStamp,
} from '../ui/spells';
import { KineticTitleRoll } from '../ui/kinetic';
import CommandDeckShell from './CommandDeckShell';
import CrossStackTransferCard from './CrossStackTransferCard';
import { ProfileView, SettingsView } from './AccountViews';
import HttpWorkbench from './HttpWorkbench';
import {
  HttpWireInspector,
  LiveSinkVisualizer,
  MissionRibbon,
  SinkCodeViewer,
} from './LabVisualizer';
import LearningPathMap from './LearningPathMap';
import OnboardingDojoModal from './OnboardingDojoModal';
import RecallDrillModal from './RecallDrillModal';
import StudioBriefPanel from './StudioBriefPanel';

const DIFFICULTY_POINTS = { easy: 50, medium: 100, hard: 250 };
const TARGET_STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'unsolved', label: 'Unsolved' },
  { id: 'attempted', label: 'Attempted' },
  { id: 'solved', label: 'Solved' },
];
const ATTEMPT_STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'success', label: 'Verified' },
  { id: 'failed', label: 'Rejected' },
];
const ATTACKER_STAGES = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
];
const SOURCE_TIERS = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'impossible', label: 'Impossible' },
];
const PAGE_SIZE = 8;

function getPointsForDifficulty(difficulty) {
  return DIFFICULTY_POINTS[(difficulty || '').trim().toLowerCase()] ?? 100;
}

function normalizeProgressiveHints(sourceHints, challenge) {
  const byTier = new Map();
  for (const item of Array.isArray(sourceHints) ? sourceHints : []) {
    if (item && Number.isFinite(Number(item.tier))) byTier.set(Number(item.tier), item);
  }
  const vuln = challenge?.vulnerability_type || 'target';
  const ref = challenge?.dvwa_page_ref || 'endpoint';
  return [
    { tier: 1, label: byTier.get(1)?.label || 'Concept', unlocked: true, text: byTier.get(1)?.text || `Trace how user-supplied input flows into the ${vuln} handler at ${ref} without sufficient sanitization.` },
    { tier: 2, label: byTier.get(2)?.label || 'Syntax / Filter Clue', unlocked: Boolean(byTier.get(2)?.text), text: byTier.get(2)?.text || '' },
    { tier: 3, label: byTier.get(3)?.label || 'Escalation Strategy', unlocked: Boolean(byTier.get(3)?.text), text: byTier.get(3)?.text || '' },
  ];
}

const ATTACKER_TIER_SET = new Set(['low', 'medium', 'high']);

function readInitialAttackerTier(search) {
  const raw = String(new URLSearchParams(search || '').get('tier') || '').trim().toLowerCase();
  return ATTACKER_TIER_SET.has(raw) ? raw : 'low';
}

function readInitialMystery(search) {
  const raw = new URLSearchParams(search || '').get('mystery');
  return raw === '1' || raw === 'true';
}

function buildAttackerLabSearch(tier, mystery) {
  const params = new URLSearchParams();
  if (tier && ATTACKER_TIER_SET.has(tier)) params.set('tier', tier);
  if (mystery) params.set('mystery', '1');
  const str = params.toString();
  return str ? `?${str}` : '';
}

const ANATOMY_RULES = [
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

function buildRequestAnatomy(challenge) {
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

let nextAttackerToastId = 0;

function findInitialTargetId(challengeList, attemptList) {
  if (!Array.isArray(challengeList) || challengeList.length === 0) return null;
  const solvedIds = new Set(
    (attemptList || []).filter((a) => a.status === 'success').map((a) => a.challenge_id)
  );
  const firstUnsolved = challengeList.find((ch) => !solvedIds.has(ch.challenge_id));
  return (firstUnsolved || challengeList[0]).challenge_id;
}

export default function AttackerConsole({
  user,
  onSignOut,
  onOpenOverview,
}) {
  const attackerId = user?.id;
  const location = useLocation();
  const navigate = useNavigate();

  const routeInfo = useMemo(
    () => classifyPublicPath(location.pathname, 'attacker'),
    [location.pathname]
  );
  const activeTab = routeInfo.tab;
  const urlChallengeId = routeInfo.challengeId;
  const initialUrlChallengeIdRef = useRef(urlChallengeId);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [attemptStatusFilter, setAttemptStatusFilter] = useState('all');
  const [attemptChallengeFilter, setAttemptChallengeFilter] = useState('all');
  const [attemptsPage, setAttemptsPage] = useState(1);

  const [tracks, setTracks] = useState([]);
  const [roadmap, setRoadmap] = useState(null);
  const [challenges, setChallenges] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(() => Boolean(attackerId));
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [selectedChallengeId, setSelectedChallengeId] = useState(null);
  const [targetStage, setTargetStage] = useState(() => readInitialAttackerTier(location.search));
  const [leftSubTab, setLeftSubTab] = useState('brief');
  const [rightSubTab, setRightSubTab] = useState('source');
  const [sourceTier, setSourceTier] = useState(() => readInitialAttackerTier(location.search));
  const [auditedLine, setAuditedLine] = useState(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [sourceState, setSourceState] = useState({ challengeId: null, data: null });
  const [payloadText, setPayloadText] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);
  const [compactTables, setCompactTables] = useState(() => getUserPrefs(user).compactTables);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitErrorVariant, setSubmitErrorVariant] = useState('error');
  const [lastResult, setLastResult] = useState(null);
  const [lastLatencyMs, setLastLatencyMs] = useState(null);
  const [unlockedHintTier, setUnlockedHintTier] = useState(0);
  const [inspectedAttempt, setInspectedAttempt] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [masteryProfile, setMasteryProfile] = useState(null);
  const lensStorageKey = getUserScopedKey('cf_experience_lens', user) || 'cf_experience_lens';
  const [experienceLens, setExperienceLens] = useState(() => {
    try {
      return window.localStorage.getItem(lensStorageKey) || 'scratch';
    } catch {
      return 'scratch';
    }
  });
  const [dojoOpen, setDojoOpen] = useState(false);
  const [dojoMode, setDojoMode] = useState('labs');
  const [dojoLabId, setDojoLabId] = useState(null);
  const [recallOpen, setRecallOpen] = useState(false);
  const [recallScopeModules, setRecallScopeModules] = useState(null);
  const [assessmentMode, setAssessmentMode] = useState(false);
  const [mysteryMode, setMysteryMode] = useState(() => readInitialMystery(location.search));
  const [classifyingCwe, setClassifyingCwe] = useState('');
  const [sourceFetchNonce, setSourceFetchNonce] = useState(0);
  const [locatingLine, setLocatingLine] = useState(false);
  const [locateFeedback, setLocateFeedback] = useState(null);

  const [httpMethod, setHttpMethod] = useState('');
  const [authorizationHeader, setAuthorizationHeader] = useState('');
  const [refererHeader, setRefererHeader] = useState('');
  const [userAgentHeader, setUserAgentHeader] = useState('');
  const [cookieId, setCookieId] = useState('');
  const [uploadFilename, setUploadFilename] = useState('');
  const [uploadMime, setUploadMime] = useState('');
  const [uploadHeaderBytes, setUploadHeaderBytes] = useState('');
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState(null);
  const [repeaterHistory, setRepeaterHistory] = useState([]);

  const payloadInputRef = useRef(null);
  const payloadTextRef = useRef('');
  const hydratedStarterIdRef = useRef(null);
  const [focusEditorNonce, setFocusEditorNonce] = useState(0);

  useEffect(() => {
    payloadTextRef.current = payloadText;
  }, [payloadText]);

  useEffect(() => {
    if (!focusEditorNonce) return undefined;
    const timer = window.setTimeout(() => {
      payloadInputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [focusEditorNonce]);

  useEffect(() => {
    const syncPrefs = () => setCompactTables(getUserPrefs(user).compactTables);
    syncPrefs();
    window.addEventListener(PREFS_UPDATED_EVENT, syncPrefs);
    return () => window.removeEventListener(PREFS_UPDATED_EVENT, syncPrefs);
  }, [user]);

  useEffect(() => {
    if (!selectedChallengeId) return undefined;

    const controller = new AbortController();

    apiFetch(
      `/api/challenges/${selectedChallengeId}/source?mystery=${mysteryMode ? 'true' : 'false'}`,
      { signal: controller.signal }
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setSourceState({ challengeId: selectedChallengeId, data: data || null });
          if (hydratedStarterIdRef.current !== selectedChallengeId) {
            const draft = getWorkbenchDraft(user, selectedChallengeId);
            if (draft && (draft.payload || draft.method)) {
              hydratedStarterIdRef.current = selectedChallengeId;
              setPayloadText(draft.payload || '');
              setHttpMethod(draft.method || '');
              setDraftRestored(true);
            } else if (data?.starter_request && !payloadTextRef.current.trim()) {
              hydratedStarterIdRef.current = selectedChallengeId;
              setPayloadText(data.starter_request.body || '');
              setHttpMethod(data.starter_request.method || '');
              setDraftRestored(false);
            }
            if (data?.starter_request) {
              setAuthorizationHeader(
                data.starter_request.headers?.Authorization ||
                  data.starter_request.headers?.authorization ||
                  ''
              );
            }
          }
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setSourceState({ challengeId: selectedChallengeId, data: null });
      });

    return () => controller.abort();
  }, [selectedChallengeId, mysteryMode, sourceFetchNonce, user]);

  useEffect(() => {
    if (!user?.id || !selectedChallengeId) return undefined;
    if (hydratedStarterIdRef.current !== selectedChallengeId && !payloadText && !httpMethod) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      const starter =
        sourceState.challengeId === selectedChallengeId ? sourceState.data?.starter_request : null;
      const matchesStarter =
        starter &&
        payloadText === (starter.body || '') &&
        (httpMethod || '') === (starter.method || '');
      if ((!payloadText && !httpMethod) || matchesStarter) {
        clearWorkbenchDraft(user, selectedChallengeId);
      } else {
        saveWorkbenchDraft(user, selectedChallengeId, {
          payload: payloadText,
          method: httpMethod || starter?.method || 'GET',
        });
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [user, selectedChallengeId, payloadText, httpMethod, sourceState]);

  const sourceLoading =
    Boolean(selectedChallengeId) && sourceState.challengeId !== selectedChallengeId;
  const challengeSource =
    selectedChallengeId && sourceState.challengeId === selectedChallengeId ? sourceState.data : null;
  const isBlindMystery = Boolean(
    mysteryMode && selectedChallengeId && !challengeSource?.mystery_classified
  );

  const pushToast = useCallback((variant, title, message) => {
    nextAttackerToastId += 1;
    const id = `att-toast-${nextAttackerToastId}`;
    setToasts((prev) => [...prev, { id, variant, title, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    if (!attackerId) return undefined;
    let cancelled = false;

    async function fetchInitial() {
      try {
        const [challengeList, attemptList, trackList, roadmapData, masteryData] = await Promise.all([
          apiFetch('/api/challenges'),
          apiFetch(`/api/attempts?attacker_id=${encodeURIComponent(attackerId)}`),
          apiFetch('/api/tracks').catch(() => []),
          fetchCurriculumRoadmap().catch(() => null),
          fetchMasteryProfile().catch(() => null),
        ]);
        if (!cancelled) {
          const nextChallenges = Array.isArray(challengeList) ? challengeList : [];
          const nextAttempts = Array.isArray(attemptList) ? attemptList : [];
          setTracks(Array.isArray(trackList) ? trackList : []);
          if (roadmapData) setRoadmap(roadmapData);
          if (masteryData) setMasteryProfile(masteryData);
          setChallenges(nextChallenges);
          setAttempts(nextAttempts);
          const deepLinkId = initialUrlChallengeIdRef.current;
          const deepLinkMatch = deepLinkId
            ? nextChallenges.find((ch) => String(ch.challenge_id) === String(deepLinkId))
            : null;
          const targetId = deepLinkMatch
            ? deepLinkMatch.challenge_id
            : !deepLinkId
              ? findInitialTargetId(nextChallenges, nextAttempts)
              : null;
          if (targetId) {
            const draft = getWorkbenchDraft({ id: attackerId, role: 'attacker' }, targetId);
            if (draft && (draft.payload || draft.method)) {
              hydratedStarterIdRef.current = targetId;
              setLeftSubTab('execute');
              setPayloadText(draft.payload || '');
              setHttpMethod(draft.method || '');
              setDraftRestored(true);
            }
            setSelectedChallengeId((prev) => (deepLinkMatch ? targetId : prev ?? targetId));
          }
          setLoadError('');
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err.message || 'Unable to load challenges and attempt telemetry.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchInitial();
    return () => {
      cancelled = true;
    };
  }, [attackerId]);

  const loadData = useCallback(
    async ({ silent = false } = {}) => {
      if (!attackerId) return;
      setRefreshing(true);
      setLoadError('');
      try {
        const [challengeList, attemptList, trackList, roadmapData, masteryData] = await Promise.all([
          apiFetch('/api/challenges'),
          apiFetch(`/api/attempts?attacker_id=${encodeURIComponent(attackerId)}`),
          apiFetch('/api/tracks').catch(() => []),
          fetchCurriculumRoadmap().catch(() => null),
          fetchMasteryProfile().catch(() => null),
        ]);
        const nextChallenges = Array.isArray(challengeList) ? challengeList : [];
        const nextAttempts = Array.isArray(attemptList) ? attemptList : [];
        setTracks(Array.isArray(trackList) ? trackList : []);
        if (roadmapData) setRoadmap(roadmapData);
        if (masteryData) setMasteryProfile(masteryData);
        setChallenges(nextChallenges);
        setAttempts(nextAttempts);
        setSelectedChallengeId((prev) => {
          if (prev && nextChallenges.some((ch) => ch.challenge_id === prev)) return prev;
          return findInitialTargetId(nextChallenges, nextAttempts);
        });
        if (!silent) {
          pushToast('info', 'Telemetry synced', 'Loaded latest range challenges and attempt log.');
        }
      } catch (err) {
        setLoadError(err.message || 'Unable to load challenges and attempt telemetry.');
      } finally {
        setRefreshing(false);
      }
    },
    [attackerId, pushToast]
  );

  const setActiveTab = useCallback(
    (nextTab) => {
      const targetPath = attackerPathForTab(
        nextTab,
        nextTab === 'labs' ? selectedChallengeId : null
      );
      const search =
        nextTab === 'labs'
          ? buildAttackerLabSearch(targetStage, mysteryMode)
          : nextTab === 'paths' && mysteryMode
            ? '?mystery=1'
            : '';
      const nextFull = `${targetPath}${search}`;
      if (`${location.pathname}${location.search}` !== nextFull) {
        navigate(nextFull);
      }
    },
    [navigate, location.pathname, location.search, selectedChallengeId, targetStage, mysteryMode]
  );

  const handleSelectLens = useCallback(
    (nextLens) => {
      const normalized = String(nextLens || 'scratch');
      setExperienceLens(normalized);
      try {
        window.localStorage.setItem(lensStorageKey, normalized);
      } catch {
        // Ignore storage failures
      }
      pushToast('info', 'Experience Lens Updated', `Curriculum spotlight switched to ${normalized}.`);
    },
    [pushToast, lensStorageKey]
  );

  const resetWorkbenchFields = useCallback((nextPayload = '', nextMethod = '', restored = false) => {
    setHttpMethod(nextMethod);
    setAuthorizationHeader('');
    setRefererHeader('');
    setUserAgentHeader('');
    setCookieId('');
    setUploadFilename('');
    setUploadMime('');
    setUploadHeaderBytes('');
    setPayloadText(nextPayload);
    setDraftRestored(restored);
    setSubmitError('');
  }, []);

  const selectChallenge = useCallback(
    (challenge, { initialPayload = '', focusEditor = false, forceMystery = false } = {}) => {
      if (!challenge) return;
      const nextMystery = forceMystery ? true : mysteryMode;
      if (forceMystery && !mysteryMode) {
        setMysteryMode(true);
      }
      const draft = !initialPayload ? getWorkbenchDraft(user, challenge.challenge_id) : null;
      const hasDraft = Boolean(draft && (draft.payload || draft.method));
      setLeftSubTab(initialPayload || hasDraft || focusEditor || assessmentMode ? 'execute' : 'brief');
      setRightSubTab('source');
      setSelectedChallengeId(challenge.challenge_id);
      setTargetStage('low');
      setSourceTier('low');
      setAuditedLine(null);
      setLocateFeedback(null);
      hydratedStarterIdRef.current = initialPayload || hasDraft ? challenge.challenge_id : null;
      setProbeResult(null);
      setLastResult(null);
      setLastLatencyMs(null);
      setUnlockedHintTier(0);
      resetWorkbenchFields(initialPayload || (hasDraft ? draft.payload || '' : ''), hasDraft ? draft.method || '' : '', hasDraft);
      if (focusEditor) setFocusEditorNonce((n) => n + 1);
      const targetPath = `/studio/${challenge.challenge_id}${buildAttackerLabSearch('low', nextMystery)}`;
      if (`${location.pathname}${location.search}` !== targetPath) navigate(targetPath);
    },
    [navigate, location.pathname, location.search, assessmentMode, mysteryMode, user, resetWorkbenchFields]
  );

  const isInvalidChallengeRoute = useMemo(
    () =>
      !loading &&
      challenges.length > 0 &&
      routeInfo.status === 'ok' &&
      activeTab === 'labs' &&
      Boolean(urlChallengeId) &&
      !challenges.some((ch) => String(ch.challenge_id) === String(urlChallengeId)),
    [loading, challenges, routeInfo.status, activeTab, urlChallengeId]
  );

  useEffect(() => {
    if (loading || routeInfo.status !== 'ok' || activeTab !== 'labs' || challenges.length === 0) {
      return undefined;
    }
    if (!urlChallengeId) {
      if (selectedChallengeId) {
        navigate(
          `${attackerPathForTab('labs', selectedChallengeId)}${buildAttackerLabSearch(targetStage, mysteryMode)}`,
          { replace: true }
        );
        return undefined;
      }
      const fallbackId = findInitialTargetId(challenges, attempts);
      if (fallbackId) {
        let cancelled = false;
        Promise.resolve().then(() => {
          if (cancelled) return;
          setSelectedChallengeId(fallbackId);
        });
        navigate(
          `${attackerPathForTab('labs', fallbackId)}${buildAttackerLabSearch(targetStage, mysteryMode)}`,
          { replace: true }
        );
        return () => {
          cancelled = true;
        };
      }
      return undefined;
    }
    if (String(selectedChallengeId) === String(urlChallengeId)) {
      return undefined;
    }
    const matched = challenges.find((ch) => String(ch.challenge_id) === String(urlChallengeId));
    if (!matched) {
      return undefined;
    }
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      const urlTier = readInitialAttackerTier(location.search);
      const urlMystery = readInitialMystery(location.search);
      const draft = getWorkbenchDraft(user, matched.challenge_id);
      const hasDraft = Boolean(draft && (draft.payload || draft.method));
      setLeftSubTab(hasDraft || assessmentMode ? 'execute' : 'brief');
      setRightSubTab('source');
      setSelectedChallengeId(matched.challenge_id);
      setTargetStage(urlTier);
      setSourceTier(urlTier);
      setMysteryMode(urlMystery);
      setAuditedLine(null);
      setLocateFeedback(null);
      hydratedStarterIdRef.current = hasDraft ? matched.challenge_id : null;
      setProbeResult(null);
      setLastResult(null);
      setLastLatencyMs(null);
      setUnlockedHintTier(0);
      resetWorkbenchFields(hasDraft ? draft.payload || '' : '', hasDraft ? draft.method || '' : '', hasDraft);
    });
    return () => {
      cancelled = true;
    };
  }, [loading, routeInfo.status, activeTab, urlChallengeId, selectedChallengeId, challenges, attempts, navigate, assessmentMode, location.search, targetStage, mysteryMode, user, resetWorkbenchFields]);

  const attemptSummaryByChallenge = useMemo(() => {
    const map = new Map();
    for (const attempt of attempts) {
      const prev = map.get(attempt.challenge_id) || {
        count: 0,
        solved: false,
        solvedTiers: new Set(),
        bestScore: 0,
        latest: null,
      };
      const isSuccess = attempt.status === 'success';
      const nextTiers = new Set(prev.solvedTiers);
      if (isSuccess) {
        nextTiers.add(
          (attempt.target_security_level || attempt.dvwa_security_level || 'low').toLowerCase()
        );
      }
      map.set(attempt.challenge_id, {
        count: prev.count + 1,
        solved: prev.solved || isSuccess,
        solvedTiers: nextTiers,
        bestScore: Math.max(prev.bestScore, Number(attempt.score_earned) || 0),
        latest: prev.latest || attempt,
      });
    }
    return map;
  }, [attempts]);

  const stats = useMemo(() => {
    let attemptedCount = 0;
    let solvedCount = 0;
    for (const ch of challenges) {
      const summary = attemptSummaryByChallenge.get(ch.challenge_id);
      if (summary && summary.count > 0) {
        attemptedCount += 1;
        if (summary.solved) solvedCount += 1;
      }
    }
    const successSubmissions = attempts.filter((item) => item.status === 'success').length;
    const totalScore = attempts.reduce((sum, item) => sum + (Number(item.score_earned) || 0), 0);
    const successRate = attempts.length > 0 ? Math.round((successSubmissions / attempts.length) * 100) : 0;
    const pctSolved = challenges.length > 0 ? Math.round((solvedCount / challenges.length) * 100) : 0;
    return {
      available: challenges.length,
      attempted: attemptedCount,
      solved: solvedCount,
      totalScore,
      successSubmissions,
      rejectedSubmissions: Math.max(0, attempts.length - successSubmissions),
      successRate,
      pctSolved,
    };
  }, [challenges, attempts, attemptSummaryByChallenge]);

  const categories = useMemo(() => {
    const set = new Set();
    for (const ch of challenges) {
      set.add((ch.vulnerability_type || 'Uncategorized').trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [challenges]);

  const filteredChallenges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return challenges.filter((ch) => {
      const summary = attemptSummaryByChallenge.get(ch.challenge_id);
      if (categoryFilter !== 'all' && (ch.vulnerability_type || '').trim() !== categoryFilter) {
        return false;
      }
      if (
        difficultyFilter !== 'all' &&
        (ch.difficulty || '').trim().toLowerCase() !== difficultyFilter
      ) {
        return false;
      }
      if (statusFilter === 'solved' && !summary?.solved) return false;
      if (statusFilter === 'attempted' && (!summary || summary.count === 0)) return false;
      if (statusFilter === 'unsolved' && summary?.solved) return false;
      if (!q) return true;
      return (
        (ch.title || '').toLowerCase().includes(q) ||
        (ch.vulnerability_type || '').toLowerCase().includes(q) ||
        (ch.difficulty || '').toLowerCase().includes(q) ||
        (ch.dvwa_page_ref || '').toLowerCase().includes(q)
      );
    });
  }, [challenges, categoryFilter, difficultyFilter, statusFilter, searchQuery, attemptSummaryByChallenge]);

  const filteredAttempts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attempts.filter((item) => {
      if (attemptStatusFilter !== 'all' && item.status !== attemptStatusFilter) {
        return false;
      }
      if (
        attemptChallengeFilter !== 'all' &&
        String(item.challenge_id) !== String(attemptChallengeFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (item.challenge_title || '').toLowerCase().includes(q) ||
        (item.payload_used || '').toLowerCase().includes(q) ||
        (item.status || '').toLowerCase().includes(q) ||
        String(item.attempt_id).includes(q)
      );
    });
  }, [attempts, attemptStatusFilter, attemptChallengeFilter, searchQuery]);

  const totalAttemptPages = Math.max(1, Math.ceil(filteredAttempts.length / PAGE_SIZE));
  const safeAttemptPage = Math.min(Math.max(1, attemptsPage), totalAttemptPages);
  const pagedAttempts = useMemo(() => {
    const start = (safeAttemptPage - 1) * PAGE_SIZE;
    return filteredAttempts.slice(start, start + PAGE_SIZE);
  }, [filteredAttempts, safeAttemptPage]);

  const selectedChallenge = useMemo(
    () => challenges.find((ch) => ch.challenge_id === selectedChallengeId) || null,
    [challenges, selectedChallengeId]
  );

  useEffect(() => {
    if (isInvalidChallengeRoute) {
      document.title = 'Target Not Found — CyberForge';
      return;
    }
    const visibleTitle = isBlindMystery
      ? `Mystery Target #${selectedChallenge?.challenge_id || ''}`
      : selectedChallenge?.title || '';
    document.title = getPublicDocumentTitle(
      location.pathname,
      'attacker',
      visibleTitle
    );
  }, [location.pathname, selectedChallenge?.title, selectedChallenge?.challenge_id, isBlindMystery, isInvalidChallengeRoute]);

  useEffect(() => {
    if (
      !user?.id ||
      routeInfo.status !== 'ok' ||
      activeTab !== 'labs' ||
      !selectedChallenge ||
      isInvalidChallengeRoute
    ) {
      return;
    }
    const rawRef = String(selectedChallenge.dvwa_page_ref || '').toLowerCase();
    const modKey =
      challengeSource?.module_key || rawRef.split(/[/?]+/).filter(Boolean).pop() || '';
    setLastLab(user, {
      challengeId: selectedChallenge.challenge_id,
      title: isBlindMystery
        ? `Mystery Target #${selectedChallenge.challenge_id}`
        : selectedChallenge.title,
      moduleKey: isBlindMystery ? '' : modKey,
      path: `${attackerPathForTab('labs', selectedChallenge.challenge_id)}${buildAttackerLabSearch(targetStage, mysteryMode)}`,
    });
  }, [
    user,
    routeInfo.status,
    activeTab,
    selectedChallenge,
    challengeSource?.module_key,
    isBlindMystery,
    isInvalidChallengeRoute,
    targetStage,
    mysteryMode,
  ]);

  const selectedChallengeAttempts = useMemo(() => {
    if (!selectedChallenge) return [];
    return attempts.filter((item) => item.challenge_id === selectedChallenge.challenge_id);
  }, [attempts, selectedChallenge]);

  const handleSelectNextUnsolved = useCallback(() => {
    if (challenges.length === 0) return;
    const liveCourses = [
      ...(Array.isArray(roadmap?.courses)
        ? roadmap.courses.filter(
            (c) =>
              c.status === 'live' &&
              c.target_engine !== 'client' &&
              c.path_id !== 'path_4_capstones'
          )
        : []),
      ...(tracks || []),
    ];
    const lastCourseId = getLastCourse(user);
    const orderedCourses = lastCourseId
      ? [
          ...liveCourses.filter((c) => c.track_id === lastCourseId),
          ...liveCourses.filter((c) => c.track_id !== lastCourseId),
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
        if (
          match &&
          match.challenge_id !== selectedChallengeId &&
          !attemptSummaryByChallenge.get(match.challenge_id)?.solved
        ) {
          selectChallenge(match, { focusEditor: true });
          return;
        }
      }
    }
    const unsolved = challenges.find((ch) => !attemptSummaryByChallenge.get(ch.challenge_id)?.solved);
    if (unsolved) {
      selectChallenge(unsolved, { focusEditor: true });
      return;
    }
    const hardTarget =
      challenges.find((ch) => (ch.difficulty || '').toLowerCase() === 'hard') || challenges[0];
    selectChallenge(hardTarget, { focusEditor: true });
  }, [challenges, roadmap, tracks, user, selectedChallengeId, attemptSummaryByChallenge, selectChallenge]);

  function resetTargetFilters() {
    setCategoryFilter('all');
    setDifficultyFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  }

  function buildWorkbenchOverrides() {
    const overrides = {};
    if (httpMethod) overrides.method = httpMethod;
    const headers = {};
    if (authorizationHeader.trim()) headers.Authorization = authorizationHeader.trim();
    if (refererHeader.trim()) headers.Referer = refererHeader.trim();
    if (userAgentHeader.trim()) headers['User-Agent'] = userAgentHeader.trim();
    if (Object.keys(headers).length > 0) overrides.headers = headers;
    if (cookieId.trim()) overrides.cookies = { id: cookieId.trim() };
    if (uploadFilename.trim()) overrides.filename = uploadFilename.trim();
    if (uploadMime.trim()) overrides.mime_type = uploadMime.trim();
    if (uploadHeaderBytes.trim()) overrides.file_header = uploadHeaderBytes.trim();
    return overrides;
  }

  function handleResetStarter() {
    clearWorkbenchDraft(user, selectedChallengeId);
    setDraftRestored(false);
    const starter = challengeSource?.starter_request;
    if (!starter) return;
    hydratedStarterIdRef.current = selectedChallengeId;
    setPayloadText(starter.body || '');
    setHttpMethod(starter.method || '');
    setAuthorizationHeader(
      starter.headers?.Authorization || starter.headers?.authorization || ''
    );
    setSubmitError('');
    setFocusEditorNonce((n) => n + 1);
  }

  async function handleLocateSink(lineNum) {
    if (!selectedChallenge) return;
    setAuditedLine(lineNum);
    if (sourceTier !== 'low' || locatingLine) return;
    setLocatingLine(true);
    try {
      const res = await locateChallengeSink(selectedChallenge.challenge_id, lineNum);
      setLocateFeedback(res);
      if (res?.correct || res?.sink_located) {
        setSourceFetchNonce((n) => n + 1);
        pushToast('success', 'Sink Verified', res.feedback || `Line ${lineNum} telemetry unlocked.`);
      }
    } catch (err) {
      pushToast('error', 'Line Audit Error', err.message || 'Could not verify source line.');
    } finally {
      setLocatingLine(false);
    }
  }

  async function handleClassifyMystery(cweId) {
    if (!selectedChallenge || classifyingCwe) return;
    setClassifyingCwe(cweId);
    try {
      const res = await classifyMysteryChallenge(selectedChallenge.challenge_id, cweId);
      if (res?.correct || res?.mystery_classified) {
        setSourceFetchNonce((n) => n + 1);
        pushToast('success', 'Mystery Identified', res.feedback || `Confirmed ${cweId}.`);
      } else {
        pushToast('info', 'Not Quite', res?.feedback || 'Compare source sinks and try another CWE.');
      }
    } catch (err) {
      pushToast('error', 'Classification Error', err.message || 'Unable to classify target.');
    } finally {
      setClassifyingCwe('');
    }
  }

  async function handleProbePayload() {
    if (!selectedChallenge || !attackerId || probing || submitting) return;
    if (!payloadText.trim()) {
      setSubmitError('Enter a probe or test string before sending.');
      return;
    }

    setProbing(true);
    setSubmitError('');
    setSubmitErrorVariant('error');
    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const res = await probeChallenge(selectedChallenge.challenge_id, {
        payload_used: payloadText,
        target_security_level: targetStage,
        ...buildWorkbenchOverrides(),
      });
      const elapsedMs = Math.max(
        1,
        Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
      );
      setLastLatencyMs(elapsedMs);
      setProbeResult(res);
      setSourceFetchNonce((n) => n + 1);
      const wireBytes = res?.wire_trace?.body_bytes ?? res?.wire_trace?.response_snippet?.length ?? null;
      setRepeaterHistory((prev) => [
        {
          id: `probe-${Date.now()}`,
          kind: 'probe',
          payload: payloadText,
          status: res?.dvwa_http_status ?? 200,
          bytes: wireBytes,
          method: httpMethod,
          auth: authorizationHeader,
          referer: refererHeader,
          ua: userAgentHeader,
          cookieId,
        },
        ...prev.slice(0, 5),
      ]);
      pushToast(
        'info',
        'Probe Complete (Unscored)',
        res?.diagnostic?.headline || 'Probe logged to Wire Inspector.'
      );
    } catch (err) {
      const isBusy = err?.status === 429;
      setSubmitErrorVariant(isBusy ? 'warning' : 'error');
      setSubmitError(err.message || 'Probe request failed.');
    } finally {
      setProbing(false);
    }
  }

  async function handleSubmitPayload(event) {
    if (event) event.preventDefault();
    if (!selectedChallenge || !attackerId || submitting || probing) return;

    if (!payloadText.trim()) {
      setSubmitError('Enter an exploit payload before submitting.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    setSubmitErrorVariant('error');
    setProbeResult(null);
    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const response = await apiFetch('/api/attempts', {
        method: 'POST',
        body: {
          attacker_id: attackerId,
          challenge_id: selectedChallenge.challenge_id,
          payload_used: payloadText,
          target_security_level: targetStage,
          ...buildWorkbenchOverrides(),
        },
      });
      const elapsedMs = Math.max(
        1,
        Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
      );
      setLastLatencyMs(elapsedMs);
      setLastResult(response);
      setAttempts((prev) => [response, ...prev]);
      setSourceFetchNonce((n) => n + 1);
      fetchMasteryProfile()
        .then((m) => {
          if (m) setMasteryProfile(m);
        })
        .catch(() => {});
      const wireBytes =
        response?.wire_trace?.body_bytes ?? response?.wire_trace?.response_snippet?.length ?? null;
      setRepeaterHistory((prev) => [
        {
          id: `att-${response.attempt_id}`,
          kind: 'submit',
          payload: payloadText,
          status: response?.dvwa_http_status ?? 200,
          bytes: wireBytes,
          method: httpMethod,
          auth: authorizationHeader,
          referer: refererHeader,
          ua: userAgentHeader,
          cookieId,
        },
        ...prev.slice(0, 5),
      ]);
      const safeLabel = isBlindMystery
        ? `Mystery Target #${selectedChallenge.challenge_id}`
        : selectedChallenge.title;
      if (response.status === 'success') {
        clearWorkbenchDraft(user, selectedChallenge.challenge_id);
        setDraftRestored(false);
        pushToast(
          'success',
          `Exploit verified (+${response.score_earned} pts)`,
          `${safeLabel} cleared at ${targetStage.toUpperCase()} tier.`
        );
      } else {
        pushToast(
          'error',
          'Payload rejected',
          `Vector did not compromise ${safeLabel} at ${targetStage.toUpperCase()}.`
        );
      }
    } catch (err) {
      const isBusy = err?.status === 429;
      setSubmitErrorVariant(isBusy ? 'warning' : 'error');
      setSubmitError(err.message || 'Payload evaluation failed.');
      pushToast(
        isBusy ? 'info' : 'error',
        isBusy ? 'Range Busy — Retry Shortly' : 'Evaluation failed',
        err.message || 'Could not submit payload.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  const navItems = useMemo(
    () => [
      { id: 'paths', label: 'Tracks', icon: Compass, badge: `${stats.solved}/${stats.available}` },
      { id: 'labs', label: 'Lab Studio', icon: Crosshair, badge: `${stats.solved}/${stats.available}` },
      { id: 'attempts', label: 'Attempts', icon: ClockCounterClockwise, badge: attempts.length },
      { id: 'settings', label: 'Settings', icon: Gear },
    ],
    [stats.solved, stats.available, attempts.length]
  );

  const commandGroups = useMemo(() => {
    const viewItems = [
      ...navItems.map((item, idx) => ({
        id: `nav-${item.id}`,
        label: item.label,
        hint: `Switch to ${item.label}`,
        shortcut: String(idx + 1),
        icon: item.icon,
        onSelect: () => setActiveTab(item.id),
      })),
      {
        id: 'nav-profile',
        label: 'Profile',
        hint: 'Inspect operator identity and rotate password',
        icon: User,
        onSelect: () => setActiveTab('profile'),
      },
    ];

    const actionItems = [
      {
        id: 'action-next-unsolved',
        label: 'Engage Next Unsolved Target',
        hint: 'Open payload studio on next uncompromised module',
        icon: Target,
        onSelect: handleSelectNextUnsolved,
      },
      {
        id: 'action-refresh',
        label: 'Refresh Range Telemetry',
        hint: 'Reload challenges and attempt history from PostgreSQL',
        icon: ArrowsClockwise,
        onSelect: () => loadData(),
      },
      ...(typeof onOpenOverview === 'function'
        ? [
            {
              id: 'action-overview',
              label: 'Open 3D Range Hub',
              hint: 'Launch visual 3D curriculum hub',
              icon: Cube,
              onSelect: onOpenOverview,
            },
          ]
        : []),
    ];

    const targetItems = challenges.map((ch) => ({
      id: `target-${ch.challenge_id}`,
      label: ch.title,
      hint: `${ch.vulnerability_type} · ${ch.difficulty} · ${getPointsForDifficulty(ch.difficulty)} pts`,
      icon: TerminalWindow,
      onSelect: () => selectChallenge(ch, { focusEditor: true }),
    }));

    return [
      { heading: 'Console Views', items: viewItems },
      { heading: 'Quick Actions', items: actionItems },
      { heading: 'DVWA Targets', items: targetItems },
    ];
  }, [
    navItems,
    challenges,
    handleSelectNextUnsolved,
    loadData,
    onOpenOverview,
    selectChallenge,
    setActiveTab,
  ]);

  const profileStats = [
    { label: 'Available', value: stats.available, detail: `${categories.length} attack categories`, icon: Target },
    { label: 'Attempted', value: stats.attempted, detail: `${attempts.length} total submissions`, icon: TerminalWindow, accent: 'amber' },
    { label: 'Solved', value: stats.solved, detail: `${stats.successRate}% hit rate`, icon: CheckCircle, accent: 'green' },
    { label: 'Total Score', value: stats.totalScore, detail: 'Cumulative XP earned', icon: Trophy, accent: 'red' },
  ];

  const hasActiveTargetFilters =
    categoryFilter !== 'all' ||
    difficultyFilter !== 'all' ||
    statusFilter !== 'all' ||
    Boolean(searchQuery);

  const searchPlaceholder =
    activeTab === 'attempts'
      ? 'Filter attempts by challenge, payload, or status...'
      : 'Search targets by title, class, or endpoint...';

  function handleTierChange(nextTier) {
    setTargetStage(nextTier);
    if (challengeSource?.sources_by_tier?.[nextTier] || nextTier === 'low') {
      setSourceTier(nextTier);
      setAuditedLine(null);
    }
    if (activeTab === 'labs' && selectedChallengeId) {
      navigate(
        `${attackerPathForTab('labs', selectedChallengeId)}${buildAttackerLabSearch(nextTier, mysteryMode)}`,
        { replace: true }
      );
    }
  }

  function handleToggleMystery() {
    const nextMystery = !mysteryMode;
    setMysteryMode(nextMystery);
    if (activeTab === 'labs' && selectedChallengeId) {
      navigate(
        `${attackerPathForTab('labs', selectedChallengeId)}${buildAttackerLabSearch(targetStage, nextMystery)}`,
        { replace: true }
      );
    } else if (activeTab === 'paths') {
      navigate(`/tracks${nextMystery ? '?mystery=1' : ''}`, { replace: true });
    }
  }

  function renderLabStudioTab() {
    const activeSummary = selectedChallenge
      ? attemptSummaryByChallenge.get(selectedChallenge.challenge_id)
      : null;
    const activePoints = selectedChallenge
      ? getPointsForDifficulty(selectedChallenge.difficulty)
      : 0;
    const activeUrl = selectedChallenge ? formatDvwaUrl(selectedChallenge.dvwa_page_ref) : '';
    const displayedResult =
      lastResult && selectedChallenge && lastResult.challenge_id === selectedChallenge.challenge_id
        ? lastResult
        : null;
    const progressiveHints = normalizeProgressiveHints(
      challengeSource?.hints,
      selectedChallenge
    );
    const showDebrief =
      displayedResult?.status === 'success' || Boolean(activeSummary?.solved);
    const debrief = challengeSource?.debrief;
    const vulnerableLines = Array.isArray(challengeSource?.vulnerable_lines)
      ? challengeSource.vulnerable_lines
      : [];

    const nextEscalationStage =
      targetStage === 'low' ? 'medium' : targetStage === 'medium' ? 'high' : null;
    const targetMeta = formatTargetMeta(selectedChallenge, challengeSource, isBlindMystery);

    const activeSourceCode = challengeSource?.source_available
      ? challengeSource?.sources_by_tier?.[sourceTier] ||
        (sourceTier === 'low' ? challengeSource?.vulnerable_code : '') ||
        (sourceTier === 'impossible' ? challengeSource?.hardened_code : '')
      : '';

    return (
      <div className="lg:h-full lg:min-h-0 flex flex-col gap-3">
        {loadError && (
          <AlertBanner
            variant="error"
            message={loadError}
            onDismiss={() => setLoadError('')}
            className="shrink-0"
          />
        )}

        <MissionRibbon
          role="attacker"
          challenges={challenges}
          selectedId={selectedChallengeId}
          onSelect={(ch) => selectChallenge(ch, { focusEditor: false })}
          summaryMap={attemptSummaryByChallenge}
          stats={stats}
          onOpenCatalog={() => setCatalogOpen(true)}
          onOpenTour={onOpenOverview}
          onNextTarget={handleSelectNextUnsolved}
          onRefresh={() => loadData()}
          refreshing={refreshing}
          mysteryMode={isBlindMystery}
        />

        {loading ? (
          <SkeletonRows rows={6} columns={4} />
        ) : !selectedChallenge ? (
          <EmptyState
            icon={Crosshair}
            title="Select a target module"
            description="Pick an offensive module from the target ribbon or All Labs drawer to inspect handler source and craft an exploit."
          />
        ) : (
          <div className="flex-1 lg:min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0">
            {/* Left 50%: Warm Archival Drafting Deck */}
            <section className="lg:col-span-6 min-w-0 max-w-full bg-[#FAF8F3] border border-[#111317]/15 rounded-lg flex flex-col lg:min-h-0 overflow-hidden">
              {/* Target Header + Tier Switcher */}
              <div className="px-5 py-2.5 border-b border-[#111317]/15 shrink-0 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111317] leading-tight">
                        <KineticTitleRoll
                          text={
                            mysteryMode && !challengeSource?.mystery_classified
                              ? `Mystery Target #${selectedChallenge.challenge_id}`
                              : selectedChallenge.title
                          }
                          triggerKey={`${selectedChallenge.challenge_id}-${targetStage}-${Boolean(mysteryMode)}`}
                          role="attacker"
                        />
                      </h1>
                      <Badge variant={getDifficultyVariant(selectedChallenge.difficulty)}>
                        {selectedChallenge.difficulty}
                      </Badge>
                      {mysteryMode && !challengeSource?.mystery_classified && (
                        <Badge variant="amber">Blind CWE Lab</Badge>
                      )}
                      {activeSummary?.solved && (
                        <Badge variant="green">
                          <CheckCircle className="w-3.5 h-3.5" weight="bold" />
                          SOLVED
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap text-[13.5px] text-[#4B5260]">
                      <span className="font-editorial italic text-[16px] text-[#111317] leading-none">
                        {mysteryMode && !challengeSource?.mystery_classified
                          ? 'Unknown Vulnerability Class'
                          : selectedChallenge.vulnerability_type}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-[#D92D20]">
                        +{activePoints} XP
                      </span>
                      {!(mysteryMode && !challengeSource?.mystery_classified) &&
                        challengeSource?.owasp_category && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-xs text-[#111317]">
                              {challengeSource.owasp_category}
                            </span>
                          </>
                        )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <Button
                      type="button"
                      variant={mysteryMode ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={handleToggleMystery}
                      title="Toggle blind CWE classification challenge"
                    >
                      <Detective className="w-3.5 h-3.5" weight={mysteryMode ? 'fill' : 'regular'} />
                      <span>{mysteryMode ? 'Mystery ON' : 'Mystery'}</span>
                    </Button>
                    {isBlindMystery ? (
                      <Badge variant="amber">/target/handler/ · Redacted</Badge>
                    ) : (
                      <>
                        <CopyChip
                          value={targetMeta.isModern ? selectedChallenge.dvwa_page_ref : activeUrl}
                          label={selectedChallenge.dvwa_page_ref}
                        />
                        {targetMeta.showDvwaLinks && (
                          <a
                            href={activeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded bg-[#EAE4D7]/80 hover:bg-[#EAE4D7] border border-[#111317]/20 text-xs font-semibold text-[#111317] transition-colors"
                          >
                            <span>DVWA</span>
                            <ArrowSquareOut className="w-3.5 h-3.5 text-[#D92D20]" weight="bold" />
                          </a>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Tier Switcher + Guided/Assessment Focus Pill */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      role="group"
                      aria-label={targetMeta.isModern ? 'Target handler tier' : 'Target DVWA security tier'}
                      className="inline-flex items-center p-0.5 rounded-md bg-[#EAE4D7] border border-[#111317]/15"
                    >
                      {ATTACKER_STAGES.map((st) => {
                        const active = targetStage === st.id;
                        const tierDone = activeSummary?.solvedTiers?.has(st.id);
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => handleTierChange(st.id)}
                            className={[
                              'px-3 py-1 rounded text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors',
                              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]',
                              active
                                ? 'bg-[#D92D20] text-[#FAF8F3]'
                                : 'text-[#1C1F26] hover:bg-[#FAF8F3]/70',
                            ].join(' ')}
                          >
                            {tierDone && (
                              <CheckCircle
                                className={[
                                  'w-3.5 h-3.5',
                                  active ? 'text-[#FAF8F3]' : 'text-[#047857]',
                                ].join(' ')}
                                weight="fill"
                              />
                            )}
                            <span>{st.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div
                      role="radiogroup"
                      aria-label="Studio guidance mode"
                      className="inline-flex items-center p-0.5 rounded-md bg-[#EAE4D7] border border-[#111317]/15"
                    >
                      {[
                        { id: false, label: 'Guided' },
                        { id: true, label: 'Assessment' },
                      ].map((opt) => {
                        const active = assessmentMode === opt.id;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setAssessmentMode(opt.id)}
                            className={[
                              'px-2.5 py-1 rounded text-xs font-semibold transition-colors',
                              active
                                ? 'bg-[#111317] text-[#FAF8F3]'
                                : 'text-[#4B5260] hover:text-[#111317]',
                            ].join(' ')}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <span className="text-xs font-mono text-[#4B5260] tabular-nums">
                    {activeSummary?.count || 0} attempts · {stats.successRate}% hit rate
                  </span>
                </div>
              </div>

              {/* 4-Beat Progressive Sub-Tabs: Brief | Execute | Hints | Transfer */}
              <div
                role="tablist"
                aria-label="Exploit studio sections"
                className="px-2 sm:px-5 border-b border-[#111317]/15 bg-[#EAE4D7]/35 flex items-center justify-between sm:justify-start gap-0.5 sm:gap-2 shrink-0 overflow-x-auto cf-no-scrollbar"
              >
                {[
                  { id: 'brief', label: 'Brief', icon: BookOpen },
                  { id: 'execute', label: 'Execute', icon: TerminalWindow },
                  { id: 'hints', label: 'Hints', icon: Lightbulb },
                  {
                    id: 'debrief',
                    label: 'Transfer',
                    icon: CheckCircle,
                    badge: showDebrief ? 'Unlocked' : null,
                  },
                ].map((tab) => {
                  const TabIcon = tab.icon;
                  const active = leftSubTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setLeftSubTab(tab.id)}
                      className={[
                        'py-2 px-1.5 sm:px-2.5 inline-flex items-center gap-1 sm:gap-1.5 text-[13px] sm:text-[14px] font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#111317]',
                        active
                          ? 'border-[#D92D20] text-[#111317]'
                          : 'border-transparent text-[#4B5260] hover:text-[#111317]',
                      ].join(' ')}
                    >
                      <TabIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" weight={active ? 'fill' : 'regular'} />
                      <span>{tab.label}</span>
                      {tab.badge && (
                        <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-[#047857]/12 border border-[#047857]/35 text-xs font-mono font-semibold text-[#047857] leading-none">
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Sub-Tab Content */}
              <div className="flex-1 lg:min-h-0 overflow-y-auto p-4 sm:p-5">
                {leftSubTab === 'brief' && (
                  <StudioBriefPanel
                    key={selectedChallenge.challenge_id}
                    role="attacker"
                    challenge={selectedChallenge}
                    challengeSource={challengeSource}
                    isBlindMystery={isBlindMystery}
                    assessmentMode={assessmentMode}
                    classifyingCwe={classifyingCwe}
                    onClassifyMystery={handleClassifyMystery}
                    onProceed={() => {
                      setLeftSubTab('execute');
                      setFocusEditorNonce((n) => n + 1);
                    }}
                  />
                )}

                {leftSubTab === 'execute' && (() => {
                  const anatomy = buildRequestAnatomy(selectedChallenge);
                  const cweOptions = Array.isArray(challengeSource?.cwe_options) ? challengeSource.cwe_options : [];
                  const activeDiagnostic = probeResult?.diagnostic || displayedResult?.diagnostic;
                  return (
                  <div className="flex flex-col gap-3">
                    {isBlindMystery && cweOptions.length > 0 && (
                      <div className="p-3 rounded-lg bg-[#B45309]/10 border border-[#B45309]/35 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-bold text-[#111317]">
                            Mystery Triage: Inspect {targetMeta.languageLabel} source &amp; classify this CWE first
                          </span>
                          <span className="text-xs font-mono text-[#B45309]">Unguided</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {cweOptions.map((opt) => (
                            <Button
                              key={opt.id}
                              type="button"
                              variant="secondary"
                              size="sm"
                              loading={classifyingCwe === opt.id}
                              disabled={Boolean(classifyingCwe)}
                              onClick={() => handleClassifyMystery(opt.id)}
                            >
                              <span className="font-mono text-xs">{opt.id}</span>
                              <span>{opt.label.replace(/^CWE-\d+\s*·?\s*/, '')}</span>
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}

                    {draftRestored && (
                      <div className="px-3 py-1.5 rounded-md bg-[#EAE4D7]/70 border border-[#111317]/15 flex items-center justify-between gap-2 text-xs font-mono text-[#111317]">
                        <span>Draft restored from session storage</span>
                        <button
                          type="button"
                          onClick={handleResetStarter}
                          className="font-semibold text-[#1E40AF] hover:underline"
                        >
                          Restore Starter
                        </button>
                      </div>
                    )}

                    <HttpWorkbench
                      key={selectedChallenge.challenge_id}
                      challenge={selectedChallenge}
                      moduleKey={challengeSource?.module_key}
                      targetStage={targetStage}
                      tierFileLabel={targetMeta.tierFilename(targetStage)}
                      requestMode={challengeSource?.request_mode || 'form_param'}
                      starterRequest={challengeSource?.starter_request || null}
                      anatomy={anatomy}
                      payloadText={payloadText}
                      onPayloadChange={setPayloadText}
                      payloadInputRef={payloadInputRef}
                      httpMethod={httpMethod}
                      onHttpMethodChange={setHttpMethod}
                      authorizationHeader={authorizationHeader}
                      onAuthorizationChange={setAuthorizationHeader}
                      refererHeader={refererHeader}
                      onRefererChange={setRefererHeader}
                      userAgentHeader={userAgentHeader}
                      onUserAgentChange={setUserAgentHeader}
                      cookieId={cookieId}
                      onCookieIdChange={setCookieId}
                      uploadFilename={uploadFilename}
                      onUploadFilenameChange={setUploadFilename}
                      uploadMime={uploadMime}
                      onUploadMimeChange={setUploadMime}
                      uploadHeaderBytes={uploadHeaderBytes}
                      onUploadHeaderBytesChange={setUploadHeaderBytes}
                      probing={probing}
                      submitting={submitting}
                      submitError={submitError}
                      submitErrorVariant={submitErrorVariant}
                      onDismissError={() => {
                        setSubmitError('');
                        setSubmitErrorVariant('error');
                      }}
                      onProbe={handleProbePayload}
                      onSubmit={handleSubmitPayload}
                      onClear={() => {
                        clearWorkbenchDraft(user, selectedChallenge.challenge_id);
                        resetWorkbenchFields('', '', false);
                        setFocusEditorNonce((n) => n + 1);
                      }}
                      onResetStarter={handleResetStarter}
                      onOpenHints={() => setLeftSubTab('hints')}
                      repeaterHistory={repeaterHistory}
                      onLoadRepeaterEntry={(entry) => {
                        setPayloadText(entry.payload || '');
                        setHttpMethod(entry.method || '');
                        setAuthorizationHeader(entry.auth || '');
                        setRefererHeader(entry.referer || '');
                        setUserAgentHeader(entry.ua || '');
                        setCookieId(entry.cookieId || '');
                        setFocusEditorNonce((n) => n + 1);
                      }}
                      mysteryMode={isBlindMystery}
                    />

                    <PacketBeam
                      active={submitting || probing}
                      accent="crimson"
                      fromLabel={`Vector (${targetStage})`}
                      toLabel={
                        isBlindMystery
                          ? '/target/handler/'
                          : selectedChallenge.dvwa_page_ref || targetMeta.rangeBadge
                      }
                      statusText={
                        submitting
                          ? 'DISPATCHING...'
                          : probing
                            ? 'PROBING...'
                            : probeResult
                              ? `PROBE HTTP ${probeResult.dvwa_http_status ?? 200} · ${lastLatencyMs ?? '--'}ms`
                              : displayedResult
                                ? `HTTP ${displayedResult.dvwa_http_status ?? 200} · ${lastLatencyMs ?? '--'}ms`
                                : 'READY'
                      }
                    />

                    {probeResult && (
                      <div className="p-3 rounded-lg bg-[#EAE4D7]/55 border border-[#1E40AF]/30 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <Badge variant="cobalt">
                            Non-Scoring Probe · HTTP {probeResult.dvwa_http_status ?? 200}
                          </Badge>
                          <span className="text-xs font-mono text-[#4B5260]">
                            {probeResult.verification_mode}
                          </span>
                        </div>
                        {probeResult.evidence && (
                          <div className="cf-darkroom rounded-md bg-[#0E1014] border border-[#111317] p-2 font-mono text-xs text-[#ECEFF4] max-h-20 overflow-y-auto whitespace-pre-wrap break-words">
                            {String(probeResult.evidence)}
                          </div>
                        )}
                        {activeDiagnostic && (
                          <div className="p-2 rounded bg-[#FAF8F3] border border-[#111317]/15 text-xs space-y-1">
                            <div className="font-bold text-[#111317]">
                              Diagnostic Tutor · {activeDiagnostic.headline}
                            </div>
                            <p className="text-[#1C1F26]">{activeDiagnostic.observation}</p>
                            {activeDiagnostic.next_question && (
                              <p className="font-mono text-[#1E40AF]">
                                Question: {activeDiagnostic.next_question}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Verdict Stamp + Momentum CTA + Live Evidence */}
                    {!probeResult && displayedResult ? (
                      <div className="p-3 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <VerdictStamp
                            status={displayedResult.status === 'success' ? 'exploit' : 'failed'}
                            label={
                              displayedResult.status === 'success'
                                ? 'EXPLOIT VERIFIED'
                                : 'PAYLOAD REJECTED'
                            }
                            sublabel={
                              displayedResult.status === 'success'
                                ? `+${displayedResult.score_earned} PTS · #${displayedResult.attempt_id}`
                                : `STAGE ${targetStage.toUpperCase()} · #${displayedResult.attempt_id}`
                            }
                          />

                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge
                              variant={
                                displayedResult.verification_mode === 'dvwa_live' ||
                                displayedResult.verification_mode === 'modern_live'
                                  ? 'cobalt'
                                  : 'amber'
                              }
                            >
                              {displayedResult.verification_mode === 'dvwa_live'
                                ? `Live DVWA · HTTP ${displayedResult.dvwa_http_status ?? 200}`
                                : displayedResult.verification_mode === 'modern_live'
                                  ? `Live Modern · HTTP ${displayedResult.dvwa_http_status ?? 200}`
                                  : displayedResult.verification_mode}
                            </Badge>

                            {displayedResult.status === 'success' && nextEscalationStage ? (
                              <Button
                                type="button"
                                variant="attacker"
                                size="sm"
                                onClick={() => {
                                  handleTierChange(nextEscalationStage);
                                  setFocusEditorNonce((n) => n + 1);
                                }}
                              >
                                <span>
                                  Escalate to{' '}
                                  {nextEscalationStage.charAt(0).toUpperCase() +
                                    nextEscalationStage.slice(1)}
                                </span>
                                <ArrowRight className="w-4 h-4" weight="bold" />
                              </Button>
                            ) : displayedResult.status === 'success' ? (
                              <Button
                                type="button"
                                variant="attacker"
                                size="sm"
                                onClick={handleSelectNextUnsolved}
                              >
                                <span>Next Target</span>
                                <ArrowRight className="w-4 h-4" weight="bold" />
                              </Button>
                            ) : (
                              <>
                                <Button
                                  type="button"
                                  variant="attacker"
                                  size="sm"
                                  onClick={() => {
                                    setUnlockedHintTier((prev) => Math.max(prev, 1));
                                    setLeftSubTab('hints');
                                  }}
                                >
                                  <Lightbulb className="w-4 h-4" weight="bold" />
                                  <span>Open Hints</span>
                                </Button>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => {
                                    setRightSubTab('source');
                                    setSourceTier(targetStage);
                                  }}
                                >
                                  <Code className="w-4 h-4" weight="regular" />
                                  <span>Inspect Source</span>
                                </Button>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setRightSubTab('wire')}
                                >
                                  <Globe className="w-4 h-4" weight="regular" />
                                  <span>Inspect Wire</span>
                                </Button>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="cf-darkroom rounded-md bg-[#0E1014] border border-[#111317] p-2.5 font-mono text-[13.5px] text-[#ECEFF4] max-h-24 overflow-y-auto space-y-1.5">
                          <div className="whitespace-pre-wrap break-words">
                            {displayedResult.evidence
                              ? String(displayedResult.evidence)
                              : displayedResult.status === 'success'
                                ? `Exploitation confirmed on ${selectedChallenge.title} at ${targetStage.toUpperCase()} tier.`
                                : `Payload blocked at ${targetStage.toUpperCase()} tier. Inspect ${targetMeta.tierFilename(targetStage)} and probe the filter.`}
                          </div>
                        </div>

                        {activeDiagnostic && (
                          <div className="p-2.5 rounded-md bg-[#FAF8F3] border border-[#111317]/15 text-xs space-y-1">
                            <div className="font-bold text-[#111317]">
                              Diagnostic Tutor · {activeDiagnostic.headline}
                            </div>
                            <p className="text-[#1C1F26] leading-relaxed">
                              {activeDiagnostic.observation}
                            </p>
                            {activeDiagnostic.next_question && (
                              <p className="font-mono text-[#1E40AF]">
                                Question: {activeDiagnostic.next_question}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    ) : !probeResult ? (
                      <div className="p-3.5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-1.5">
                        <div className="text-[14px] font-bold text-[#111317]">
                          {isBlindMystery
                            ? `Blind Lab #${selectedChallenge.challenge_id}: Click Sink & Probe Target`
                            : `Target Ready: ${selectedChallenge.title}`}
                        </div>
                        <p className="text-[13.5px] text-[#4B5260] leading-relaxed">
                          <strong className="text-[#111317]">Step 1: Locate Sink</strong> — Click the tainted {targetMeta.languageLabel} line in <span className="font-mono text-[#111317]">{targetMeta.tierFilename('low')}</span> on the right.{' '}
                          <strong className="text-[#111317]">Step 2: Non-Scoring Probe (unlocks Tier 2 Hint)</strong> — Send a Probe above, then execute your exploit.
                        </p>
                      </div>
                    ) : null}
                  </div>
                  );
                })()}

                {leftSubTab === 'hints' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-lg font-bold text-[#111317]">
                          Progressive Hints &amp; Stage Intel
                        </h2>
                        <p className="text-[14px] text-[#4B5260]">
                          Unlock conceptual clues step by step without spoiling your exploit flow.
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setLeftSubTab('execute');
                          setFocusEditorNonce((n) => n + 1);
                        }}
                      >
                        <span>Back to Execute</span>
                      </Button>
                    </div>

                    {assessmentMode ? (
                      <div className="p-5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h3 className="text-[15px] font-bold text-[#111317]">
                            Hints Paused in Assessment Focus
                          </h3>
                          <Badge variant="amber">Assessment Mode</Badge>
                        </div>
                        <p className="text-[14px] text-[#4B5260] leading-relaxed">
                          Progressive hints and stage primers are paused while Assessment focus is
                          active so you can test unassisted source and wire analysis.
                        </p>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setAssessmentMode(false)}
                        >
                          Switch to Guided
                        </Button>
                      </div>
                    ) : (
                      <>
                        {challengeSource?.stage_guides?.[targetStage] && (
                          <div className="p-4 rounded-lg bg-[#EAE4D7]/60 border border-[#111317]/15 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[14px] font-bold text-[#111317]">
                                Active Stage: {targetStage.toUpperCase()}
                              </span>
                              <Badge variant="amber">
                                {challengeSource.stage_guides[targetStage].label}
                              </Badge>
                            </div>
                            <p className="text-[14px] text-[#1C1F26] leading-relaxed">
                              {challengeSource.stage_guides[targetStage].objective}
                            </p>
                          </div>
                        )}

                        <div className="space-y-3">
                          {progressiveHints.map((hint) => {
                            const serverAllowed = hint.unlocked !== false && Boolean(hint.text);
                            const isUnlocked = serverAllowed && unlockedHintTier >= hint.tier;
                            const isNext = serverAllowed && unlockedHintTier + 1 === hint.tier;
                            const canReveal = isUnlocked || isNext;

                            return (
                              <div
                                key={hint.tier}
                                className="p-4 rounded-lg bg-[#EAE4D7]/45 border border-[#111317]/15 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[15px] font-bold text-[#111317]">
                                    Hint {hint.tier} · {hint.label}
                                  </span>
                                  {!serverAllowed ? (
                                    <Badge variant="amber">
                                      Probe + Sink or Attempt to Unlock Tier {hint.tier}
                                    </Badge>
                                  ) : !isUnlocked ? (
                                    <Button
                                      type="button"
                                      variant={canReveal ? 'secondary' : 'ghost'}
                                      size="sm"
                                      disabled={!canReveal}
                                      onClick={() =>
                                        setUnlockedHintTier((prev) => Math.max(prev, hint.tier))
                                      }
                                    >
                                      <span>{canReveal ? 'Reveal Hint' : 'Unlock Previous First'}</span>
                                    </Button>
                                  ) : (
                                    <Badge variant="green">Unlocked</Badge>
                                  )}
                                </div>

                                {!serverAllowed && (
                                  <p className="text-xs font-mono text-[#4B5260]">
                                    {hint.tier === 2
                                      ? 'Locate the sink line + send 1 Probe (or 1 failed attempt) to unlock Tier 2.'
                                      : 'Send 2 failed attempts (or Probe + Sink + 1 failed attempt) to unlock Tier 3.'}
                                  </p>
                                )}

                                {isUnlocked && (
                                  <p className="text-[15px] text-[#1C1F26] leading-relaxed">
                                    {hint.text}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {leftSubTab === 'debrief' && (
                  <div className="space-y-4">
                    {showDebrief ? (
                      <div className="p-4 rounded-lg bg-[#047857]/[0.07] border border-[#047857]/30 space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <VerdictStamp
                            status="exploit"
                            label="BREACH CONFIRMED"
                            sublabel={challengeSource?.owasp_category || 'OWASP DEBRIEF'}
                          />
                          <Button
                            type="button"
                            variant="attacker"
                            size="sm"
                            onClick={handleSelectNextUnsolved}
                          >
                            <span>Next Target</span>
                            <ArrowRight className="w-4 h-4" weight="bold" />
                          </Button>
                        </div>

                        <div className="space-y-2.5 text-[14px]">
                          <div className="p-3 rounded bg-[#FAF8F3] border border-[#111317]/15">
                            <div className="font-bold text-[#111317] mb-0.5">Root Cause</div>
                            <p className="text-[#1C1F26] leading-relaxed">
                              {debrief?.root_cause ||
                                `Untrusted input reaches a sensitive ${selectedChallenge.vulnerability_type} sink without validation or encoding.`}
                            </p>
                          </div>
                          <div className="p-3 rounded bg-[#FAF8F3] border border-[#111317]/15">
                            <div className="font-bold text-[#111317] mb-0.5">Impact</div>
                            <p className="text-[#1C1F26] leading-relaxed">
                              {debrief?.impact ||
                                `Attackers can exploit ${selectedChallenge.title} to compromise confidentiality, integrity, or session security.`}
                            </p>
                          </div>
                          <div className="p-3 rounded bg-[#FAF8F3] border border-[#111317]/15">
                            <div className="font-bold text-[#111317] mb-0.5">Prevention</div>
                            <p className="text-[#1C1F26] leading-relaxed">
                              {debrief?.prevention ||
                                'Enforce strict server-side input validation, parameterized APIs, and context-aware output encoding.'}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-2">
                        <h2 className="text-base font-bold text-[#111317]">
                          OWASP Mastery Debrief Locked
                        </h2>
                        <p className="text-[14px] text-[#4B5260] leading-relaxed">
                          Verify a successful exploit in the Execute tab to unlock the complete Root
                          Cause, Impact, and Prevention breakdown for{' '}
                          {isBlindMystery
                            ? `Mystery Target #${selectedChallenge.challenge_id}`
                            : selectedChallenge.title}
                          .
                        </p>
                      </div>
                    )}

                    {showDebrief && (challengeSource?.cross_stack_fixes || challengeSource?.cross_role_debrief) && (
                      <CrossStackTransferCard
                        crossStackFixes={challengeSource?.cross_stack_fixes}
                        crossRoleDebrief={challengeSource?.cross_role_debrief}
                        role="attacker"
                        language={challengeSource?.language || 'php'}
                      />
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[15px] font-bold text-[#111317]">
                          Recent Target Attempts
                        </h3>
                        <span className="text-xs font-mono text-[#4B5260] tabular-nums">
                          {selectedChallengeAttempts.length} recorded
                        </span>
                      </div>
                      {selectedChallengeAttempts.length === 0 ? (
                        <div className="p-4 rounded-lg bg-[#EAE4D7]/40 border border-[#111317]/15 text-[14px] text-[#4B5260]">
                          No attempts submitted for this module yet.
                        </div>
                      ) : (
                        <div className="divide-y divide-[#111317]/12 rounded-lg border border-[#111317]/15 bg-[#FAF8F3]">
                          {selectedChallengeAttempts.slice(0, 4).map((item) => (
                            <div
                              key={item.attempt_id}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Badge variant={item.status === 'success' ? 'green' : 'red'}>
                                    {item.status}
                                  </Badge>
                                  <span className="font-mono text-xs font-semibold text-[#111317]">
                                    +{item.score_earned} pts
                                  </span>
                                  <span className="font-mono text-xs text-[#4B5260]">
                                    {formatUtcTimestamp(item.timestamp)}
                                  </span>
                                </div>
                                <div className="font-mono text-[13px] text-[#1C1F26] truncate">
                                  {item.payload_used}
                                </div>
                              </div>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setPayloadText(item.payload_used);
                                  setLeftSubTab('execute');
                                  setFocusEditorNonce((n) => n + 1);
                                }}
                              >
                                Load
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Right 50%: Recessed Darkroom Terminal */}
            <section className="lg:col-span-6 min-w-0 max-w-full cf-darkroom rounded-lg bg-[#0E1014] text-[#ECEFF4] border border-[#111317] flex flex-col lg:min-h-0 overflow-hidden">
              <div className="px-4 py-2 border-b border-white/[0.1] bg-[#14171D] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div
                  role="tablist"
                  aria-label="Darkroom telemetry tabs"
                  className="inline-flex items-center gap-1"
                >
                  {[
                    { id: 'source', label: targetMeta.tabLabel, icon: Code },
                    { id: 'wire', label: 'Live HTTP Wire', icon: Globe },
                    { id: 'sink', label: 'Sink Dataflow', icon: Lightning },
                  ].map((tab) => {
                    const TabIcon = tab.icon;
                    const active = rightSubTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setRightSubTab(tab.id)}
                        className={[
                          'px-3 py-1.5 rounded text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ECEFF4]',
                          active
                            ? 'bg-[#D92D20] text-[#FAF8F3]'
                            : 'text-[#C8CFD8] hover:text-[#FAF8F3] hover:bg-white/[0.06]',
                        ].join(' ')}
                      >
                        <TabIcon className="w-4 h-4" weight={active ? 'fill' : 'regular'} />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {rightSubTab === 'source' && challengeSource?.source_available && (
                  <div className="flex items-center gap-2 flex-wrap">
                    {sourceTier !== targetStage && sourceTier !== 'impossible' && (
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#B45309]/25 border border-[#FBBF24]/40 text-xs font-mono text-[#FDE68A]">
                        <span>
                          Viewing {targetMeta.tierFilename(sourceTier)} · Target {targetStage}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSourceTier(targetStage);
                            setAuditedLine(null);
                          }}
                          className="underline font-bold text-[#FAF8F3] hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white rounded-sm"
                        >
                          Sync
                        </button>
                      </div>
                    )}
                    <div
                      role="group"
                      aria-label={`${targetMeta.languageLabel} handler tier`}
                      className="inline-flex items-center p-0.5 rounded bg-[#0E1014] border border-white/[0.12]"
                    >
                    {SOURCE_TIERS.filter(
                      (tier) =>
                        tier.id === 'low' ||
                        tier.id === 'impossible' ||
                        Boolean(challengeSource?.sources_by_tier?.[tier.id])
                    ).map((tier) => {
                      const active = sourceTier === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => {
                            setSourceTier(tier.id);
                            setAuditedLine(null);
                          }}
                          className={[
                            'px-2 py-1 rounded text-xs font-mono font-semibold transition-colors',
                            active
                              ? 'bg-white/[0.16] text-[#FAF8F3]'
                              : 'text-[#9CA3AF] hover:text-[#ECEFF4]',
                          ].join(' ')}
                        >
                          {tier.label}
                        </button>
                      );
                    })}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex-1 lg:min-h-0 overflow-hidden flex flex-col">
                {rightSubTab === 'source' && (
                  sourceLoading ? (
                    <div className="p-5 text-[14px] text-[#C8CFD8]">
                      Loading live {targetMeta.rangeBadge} handler source...
                    </div>
                  ) : (
                    <div className="flex-1 min-h-0 flex flex-col">
                      <SinkCodeViewer
                        code={activeSourceCode}
                        copyLabel={targetMeta.copyLabel}
                        sinkPattern={
                          sourceTier === 'impossible' || !challengeSource?.sink_located
                            ? null
                            : challengeSource?.sink_pattern
                        }
                        title={
                          challengeSource?.module_key && !(mysteryMode && !challengeSource?.mystery_classified)
                            ? `${targetMeta.rangeBadge} (${targetMeta.tierFilename(sourceTier)} · ${challengeSource.module_key})`
                            : `${targetMeta.rangeBadge} (${targetMeta.tierFilename(sourceTier)})`
                        }
                        emptyMessage={`No ${targetMeta.rangeBadge} ${targetMeta.tierFilename(sourceTier)} source mapped for this target.`}
                        highlightTone={sourceTier === 'impossible' ? 'amber' : 'crimson'}
                        selectedLine={auditedLine}
                        onSelectLine={handleLocateSink}
                        vulnerableLines={
                          sourceTier === 'low' && challengeSource?.sink_located
                            ? vulnerableLines
                            : []
                        }
                        diffLines={
                          sourceTier === 'medium' || sourceTier === 'high'
                            ? challengeSource?.tier_diffs?.[sourceTier] || []
                            : []
                        }
                        blindMode={sourceTier === 'low' && !challengeSource?.sink_located}
                        className="flex-1 min-h-0 border-0 rounded-none"
                      />
                      {sourceTier === 'low' && (auditedLine !== null || locateFeedback) && (
                        <div className="px-4 py-2 border-t border-white/[0.1] bg-[#14171D] flex items-center justify-between gap-2 text-xs font-mono shrink-0">
                          <span
                            className={
                              challengeSource?.sink_located || locateFeedback?.correct || locateFeedback?.sink_located
                                ? 'text-[#34D399]'
                                : 'text-[#FCD34D]'
                            }
                          >
                            {locateFeedback?.feedback ||
                              (challengeSource?.sink_located && vulnerableLines.includes(auditedLine)
                                ? `Line ${auditedLine}: Active vulnerable sink handling untrusted input.`
                                : `Line ${auditedLine}: Tracing tainted variable toward sink...`)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setAuditedLine(null);
                              setLocateFeedback(null);
                            }}
                            className="text-[#9CA3AF] hover:text-[#ECEFF4]"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </div>
                  )
                )}

                {rightSubTab === 'wire' && (
                  <HttpWireInspector
                    wireTrace={probeResult?.wire_trace || displayedResult?.wire_trace}
                    role="attacker"
                  />
                )}

                {rightSubTab === 'sink' && (
                  <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
                    <LiveSinkVisualizer
                      mode="attack"
                      moduleKey={isBlindMystery ? null : challengeSource?.module_key}
                      pageRef={isBlindMystery ? '/target/handler/' : selectedChallenge.dvwa_page_ref}
                      vulnerabilityType={
                        isBlindMystery ? 'Unknown Class' : selectedChallenge.vulnerability_type
                      }
                      payload={payloadText}
                      stageGuide={isBlindMystery ? null : challengeSource?.stage_guides?.[targetStage] || null}
                    />
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* All Labs Catalog Drawer */}
        <SlideOverInspector
          open={catalogOpen}
          onClose={() => setCatalogOpen(false)}
          title="All Offensive Labs"
          subtitle={`${stats.solved} of ${stats.available} targets compromised · ${stats.totalScore} XP`}
          badge={<Badge variant="red">{filteredChallenges.length} shown</Badge>}
          footer={
            <div className="flex items-center justify-between w-full gap-2">
              {hasActiveTargetFilters ? (
                <Button variant="ghost" size="sm" onClick={resetTargetFilters}>
                  Reset Filters
                </Button>
              ) : (
                <span className="text-xs text-[#4B5260] font-mono">
                  {categories.length} categories
                </span>
              )}
              <Button variant="secondary" size="sm" onClick={() => setCatalogOpen(false)}>
                Close
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <Select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  <option value="all">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Filter by difficulty"
                  value={difficultyFilter}
                  onChange={(e) => setDifficultyFilter(e.target.value)}
                >
                  <option value="all">All Difficulties</option>
                  <option value="easy">Easy (50 pts)</option>
                  <option value="medium">Medium (100 pts)</option>
                  <option value="hard">Hard (250 pts)</option>
                </Select>
              </div>

              <div
                role="group"
                aria-label="Filter by solve status"
                className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-[#EAE4D7] border border-[#111317]/15"
              >
                {TARGET_STATUS_FILTERS.map((opt) => {
                  const active = statusFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatusFilter(opt.id)}
                      className={[
                        'flex-1 px-2.5 py-1 rounded text-xs font-semibold transition-colors',
                        active
                          ? 'bg-[#D92D20] text-[#FAF8F3]'
                          : 'text-[#4B5260] hover:text-[#111317]',
                      ].join(' ')}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredChallenges.length === 0 ? (
              <div className="p-6 rounded-lg bg-[#EAE4D7]/50 border border-[#111317]/15 text-center space-y-2">
                <p className="text-[14px] text-[#4B5260]">
                  No target modules match your active filter criteria.
                </p>
                {hasActiveTargetFilters && (
                  <Button variant="secondary" size="sm" onClick={resetTargetFilters}>
                    Clear Filters
                  </Button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#111317]/12 rounded-lg border border-[#111317]/15 bg-[#FAF8F3]">
                {filteredChallenges.map((ch) => {
                  const summary = attemptSummaryByChallenge.get(ch.challenge_id);
                  const points = getPointsForDifficulty(ch.difficulty);
                  const isSelected = selectedChallengeId === ch.challenge_id;
                  return (
                    <button
                      key={ch.challenge_id}
                      type="button"
                      onClick={() => {
                        selectChallenge(ch, { focusEditor: false });
                        setCatalogOpen(false);
                      }}
                      className={[
                        'w-full text-left px-3.5 py-3 flex items-start justify-between gap-3 transition-colors',
                        isSelected ? 'bg-[#D92D20]/10' : 'hover:bg-[#EAE4D7]/50',
                      ].join(' ')}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[14px] font-bold text-[#111317]">{ch.title}</span>
                          <Badge variant={getDifficultyVariant(ch.difficulty)}>
                            {ch.difficulty}
                          </Badge>
                        </div>
                        <div className="text-xs text-[#4B5260] truncate">
                          {ch.vulnerability_type} ·{' '}
                          <span className="font-mono text-[#111317]">{ch.dvwa_page_ref}</span>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="text-xs font-mono font-semibold tabular-nums text-[#111317]">
                          {points} pts
                        </span>
                        {summary?.solved ? (
                          <Badge variant="green">Solved</Badge>
                        ) : summary?.count > 0 ? (
                          <Badge variant="amber">{summary.count} tries</Badge>
                        ) : (
                          <Badge variant="neutral">Ready</Badge>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </SlideOverInspector>
      </div>
    );
  }

  function renderAttemptsTab() {
    const inspectedTarget = inspectedAttempt
      ? challenges.find((ch) => ch.challenge_id === inspectedAttempt.challenge_id)
      : null;
    const cellPad = compactTables ? 'py-1.5 px-3 text-[13px]' : 'py-3 px-4';

    return (
      <div className="lg:h-full lg:min-h-0 flex flex-col gap-3">
        <div className="shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#111317] tracking-tight">Attempt Telemetry</h1>
            <p className="text-[14px] text-[#4B5260] mt-0.5">
              {attempts.length} submissions · {stats.successSubmissions} verified ·{' '}
              {stats.rejectedSubmissions} rejected · {stats.totalScore} XP
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-52">
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setAttemptsPage(1);
                }}
                placeholder="Filter payload or challenge..."
                aria-label="Filter attempt history"
              />
            </div>

            <div
              role="group"
              aria-label="Filter attempts by status"
              className="inline-flex items-center p-1 rounded-md bg-[#EAE4D7] border border-[#111317]/15"
            >
              {ATTEMPT_STATUS_FILTERS.map((opt) => {
                const active = attemptStatusFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAttemptStatusFilter(opt.id);
                      setAttemptsPage(1);
                    }}
                    className={[
                      'px-2.5 py-1 rounded text-xs font-semibold transition-colors',
                      active
                        ? 'bg-[#D92D20] text-[#FAF8F3]'
                        : 'text-[#4B5260] hover:text-[#111317]',
                    ].join(' ')}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="w-44">
              <Select
                aria-label="Filter attempts by challenge"
                value={attemptChallengeFilter}
                onChange={(e) => {
                  setAttemptChallengeFilter(e.target.value);
                  setAttemptsPage(1);
                }}
              >
                <option value="all">All Challenges</option>
                {challenges.map((ch) => (
                  <option key={ch.challenge_id} value={String(ch.challenge_id)}>
                    {ch.title}
                  </option>
                ))}
              </Select>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => loadData({ silent: true })}
              loading={refreshing}
            >
              <ArrowsClockwise className="w-3.5 h-3.5" weight="regular" />
              <span>Refresh</span>
            </Button>
          </div>
        </div>

        {loading ? (
          <SkeletonRows rows={6} columns={5} />
        ) : filteredAttempts.length === 0 ? (
          <EmptyState
            icon={ClockCounterClockwise}
            title="No exploit attempts recorded"
            description="Launch a payload from the Lab Studio to log your offensive verification history."
            action={
              <Button variant="attacker" size="sm" onClick={() => setActiveTab('labs')}>
                Open Lab Studio
              </Button>
            }
          />
        ) : (
          <div className="flex-1 lg:min-h-0 flex flex-col gap-3">
            <div className="flex-1 lg:min-h-0 bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden flex flex-col">
              <div className="flex-1 overflow-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#EAE4D7]/90 border-b border-[#111317]/15">
                    <tr className="text-xs font-bold uppercase tracking-wider text-[#4B5260]">
                      <th className={cellPad}>ID</th>
                      <th className={cellPad}>Challenge</th>
                      <th className={cellPad}>Payload Used</th>
                      <th className={cellPad}>Status</th>
                      <th className={`${cellPad} text-right`}>Score</th>
                      <th className={cellPad}>Timestamp</th>
                      <th className={`${cellPad} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#111317]/10 text-[14px]">
                    {pagedAttempts.map((item) => {
                      const targetChallenge = challenges.find(
                        (ch) => ch.challenge_id === item.challenge_id
                      );
                      return (
                        <tr
                          key={item.attempt_id}
                          onClick={() => setInspectedAttempt(item)}
                          className="cursor-pointer hover:bg-[#EAE4D7]/45 transition-colors"
                        >
                          <td className={`${cellPad} font-mono tabular-nums text-[#4B5260] whitespace-nowrap`}>
                            #{item.attempt_id}
                          </td>
                          <td className={`${cellPad} font-semibold text-[#111317] whitespace-nowrap`}>
                            {item.challenge_title || `Challenge #${item.challenge_id}`}
                          </td>
                          <td className={cellPad}>
                            <div className="max-w-[220px] xl:max-w-[280px]">
                              <CopyChip value={item.payload_used} label={item.payload_used} />
                            </div>
                          </td>
                          <td className={`${cellPad} whitespace-nowrap`}>
                            <Badge variant={item.status === 'success' ? 'green' : 'red'}>
                              {item.status}
                            </Badge>
                          </td>
                          <td className={`${cellPad} font-mono font-semibold tabular-nums text-right text-[#111317] whitespace-nowrap`}>
                            +{item.score_earned}
                          </td>
                          <td className={`${cellPad} font-mono text-[13px] tabular-nums text-[#4B5260] whitespace-nowrap`}>
                            {formatUtcTimestamp(item.timestamp)}
                          </td>
                          <td className={`${cellPad} text-right whitespace-nowrap`}>
                            <div className="inline-flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setInspectedAttempt(item);
                                }}
                              >
                                Inspect
                              </Button>
                              {targetChallenge && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    selectChallenge(targetChallenge, {
                                      initialPayload: item.payload_used,
                                      focusEditor: true,
                                    });
                                  }}
                                >
                                  <span>Load</span>
                                  <ArrowRight className="w-3.5 h-3.5" weight="bold" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <PaginationBar
              page={safeAttemptPage}
              totalPages={totalAttemptPages}
              totalItems={filteredAttempts.length}
              pageSize={PAGE_SIZE}
              onPageChange={setAttemptsPage}
              itemLabel="attempts"
            />
          </div>
        )}

        <SlideOverInspector
          open={Boolean(inspectedAttempt)}
          onClose={() => setInspectedAttempt(null)}
          title={
            inspectedAttempt
              ? `Attempt #${inspectedAttempt.attempt_id} · ${
                  inspectedAttempt.challenge_title || `Challenge #${inspectedAttempt.challenge_id}`
                }`
              : ''
          }
          subtitle={inspectedTarget ? formatDvwaUrl(inspectedTarget.dvwa_page_ref) : undefined}
          badge={
            inspectedAttempt && (
              <Badge variant={inspectedAttempt.status === 'success' ? 'green' : 'red'}>
                {inspectedAttempt.status}
              </Badge>
            )
          }
          footer={
            inspectedAttempt && (
              <>
                <Button variant="secondary" size="sm" onClick={() => setInspectedAttempt(null)}>
                  Close
                </Button>
                {inspectedTarget && (
                  <Button
                    type="button"
                    variant="attacker"
                    size="sm"
                    onClick={() => {
                      const payload = inspectedAttempt.payload_used;
                      setInspectedAttempt(null);
                      selectChallenge(inspectedTarget, {
                        initialPayload: payload,
                        focusEditor: true,
                      });
                    }}
                  >
                    <span>Open &amp; Load in Studio</span>
                    <ArrowRight className="w-3.5 h-3.5" weight="bold" />
                  </Button>
                )}
              </>
            )
          }
        >
          {inspectedAttempt && (
            <div className="space-y-4 text-[14px]">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15">
                  <div className="text-xs font-semibold text-[#4B5260]">Score Earned</div>
                  <div className="font-display text-2xl font-extrabold text-[#B42318] mt-1">
                    +{inspectedAttempt.score_earned} pts
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15">
                  <div className="text-xs font-semibold text-[#4B5260]">Submitted</div>
                  <div className="text-xs font-mono text-[#111317] mt-1.5">
                    {formatUtcTimestamp(inspectedAttempt.timestamp)}
                  </div>
                </div>
              </div>

              {inspectedTarget && (
                <div className="p-3.5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#4B5260]">Vulnerability Class</span>
                    <span className="font-semibold text-[#111317]">
                      {inspectedTarget.vulnerability_type}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#4B5260]">Difficulty</span>
                    <Badge variant={getDifficultyVariant(inspectedTarget.difficulty)}>
                      {inspectedTarget.difficulty}
                    </Badge>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#111317]">Payload Submitted</span>
                  <CopyChip value={inspectedAttempt.payload_used} label="Copy payload" />
                </div>
                <pre className="cf-darkroom p-3.5 rounded-lg bg-[#0E1014] border border-[#111317] font-mono text-[13.5px] text-[#ECEFF4] whitespace-pre-wrap break-all">
                  {inspectedAttempt.payload_used}
                </pre>
              </div>
            </div>
          )}
        </SlideOverInspector>
      </div>
    );
  }

  const hasRouteIssue = routeInfo.status !== 'ok' || isInvalidChallengeRoute;

  return (
    <CommandDeckShell
      user={user}
      roleTheme="attacker"
      roleLabel="RED TEAM OPS"
      navItems={navItems}
      activeTab={hasRouteIssue ? '' : activeTab}
      onTabChange={setActiveTab}
      searchQuery={searchQuery}
      onSearchChange={
        !hasRouteIssue && activeTab === 'attempts'
          ? (val) => {
              setSearchQuery(val);
              setAttemptsPage(1);
            }
          : undefined
      }
      searchPlaceholder={searchPlaceholder}
      commandGroups={commandGroups}
      headerActions={
        <div className="hidden sm:flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setDojoMode('labs');
              setDojoLabId(null);
              setDojoOpen(true);
            }}
          >
            <BookOpen className="w-4 h-4 text-[#4B5260]" weight="regular" />
            <span className="hidden lg:inline">Dojo</span>
          </Button>
          {typeof onOpenOverview === 'function' && (
            <Button variant="secondary" size="sm" onClick={onOpenOverview}>
              <Cube className="w-4 h-4 text-[#D92D20]" weight="regular" />
              <span className="hidden lg:inline">3D Hub</span>
            </Button>
          )}
        </div>
      }
      onSignOut={onSignOut}
    >
      {routeInfo.status === 'forbidden' ? (() => {
        const bridge = resolveCrossRoleBridgePath(location.pathname, user?.role);
        return (
          <RouteFeedback
            code={403}
            requestedPath={location.pathname}
            primaryLabel={bridge ? bridge.label : 'Back to Tracks'}
            onPrimary={() => navigate(bridge ? bridge.path : '/tracks', { replace: true })}
            secondaryLabel={bridge ? 'Back to Tracks' : undefined}
            onSecondary={bridge ? () => navigate('/tracks', { replace: true }) : undefined}
          />
        );
      })() : routeInfo.status === 'not_found' ? (
        <RouteFeedback
          code={404}
          requestedPath={location.pathname}
          primaryLabel="Back to Tracks"
          onPrimary={() => navigate('/tracks', { replace: true })}
        />
      ) : isInvalidChallengeRoute ? (
        <RouteFeedback
          code={404}
          title="Target Not Found"
          description={`No target module matches challenge #${urlChallengeId}. Select a valid target from the curriculum tracks.`}
          requestedPath={location.pathname}
          primaryLabel="Back to Tracks"
          onPrimary={() => navigate('/tracks', { replace: true })}
        />
      ) : (
        <>
          {activeTab === 'paths' && (
            <LearningPathMap
              user={user}
              role="attacker"
              roadmap={roadmap}
              tracks={tracks}
              challenges={challenges}
              summaryMap={attemptSummaryByChallenge}
              stats={stats}
              masteryProfile={masteryProfile}
              experienceLens={experienceLens}
              onSelectLens={handleSelectLens}
              onSelectChallenge={(ch, opts) => selectChallenge(ch, { focusEditor: false, ...(opts || {}) })}
              onContinueMission={handleSelectNextUnsolved}
              onOpenTour={onOpenOverview}
              onOpenDojo={(mode, labId) => {
                setDojoMode(mode || 'labs');
                setDojoLabId(labId || null);
                setDojoOpen(true);
              }}
              onOpenRecall={(scopeMods) => {
                setRecallScopeModules(
                  Array.isArray(scopeMods) && scopeMods.length > 0 ? scopeMods : null
                );
                setRecallOpen(true);
              }}
              mysteryMode={mysteryMode}
              onToggleMystery={handleToggleMystery}
            />
          )}
          {activeTab === 'labs' && renderLabStudioTab()}
          {activeTab === 'attempts' && renderAttemptsTab()}
          {activeTab === 'profile' && <ProfileView user={user} stats={profileStats} />}
          {activeTab === 'settings' && <SettingsView user={user} onAccountDeleted={onSignOut} />}
        </>
      )}
      <OnboardingDojoModal
        key={`att-dojo-${dojoOpen ? 'open' : 'closed'}-${dojoMode}-${dojoLabId || ''}`}
        open={dojoOpen}
        onClose={() => setDojoOpen(false)}
        onLaunchFirstLab={handleSelectNextUnsolved}
        roadmap={roadmap}
        initialMode={dojoMode}
        initialLabId={dojoLabId}
        onSelectLens={handleSelectLens}
        role="attacker"
        user={user}
      />
      <RecallDrillModal
        key={`att-recall-${recallOpen ? 'open' : 'closed'}-${(recallScopeModules || []).join(',')}`}
        open={recallOpen}
        onClose={() => {
          setRecallOpen(false);
          setRecallScopeModules(null);
          fetchMasteryProfile()
            .then((m) => {
              if (m) setMasteryProfile(m);
            })
            .catch(() => {});
        }}
        initialDrill={masteryProfile?.recall_drill}
        recallQueue={masteryProfile?.recall_queue || []}
        initialModulesScope={recallScopeModules}
      />
      <TactileToast toasts={toasts} onDismiss={dismissToast} />
    </CommandDeckShell>
  );
}
