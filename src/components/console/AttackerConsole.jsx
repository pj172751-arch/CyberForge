import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  BookOpen,
  BookOpenText,
  CheckCircle,
  ClockCounterClockwise,
  Code,
  Compass,
  Crosshair,
  Cube,
  Gear,
  Globe,
  Lightbulb,
  Target,
  TerminalWindow,
  Trophy,
  User,
  X,
} from '@phosphor-icons/react';
import { apiFetch } from '../../shared/api/client';
import {
  applyCalmMotionPreference,
  clearWorkbenchDraft,
  getLastCourse,
  getUserPrefs,
  getWorkbenchDraft,
  PREFS_UPDATED_EVENT,
  saveUserPrefs,
  saveWorkbenchDraft,
  setLastLab,
} from '../../shared/api/sessionSync';
import {
  fetchCurriculumRoadmap,
  locateChallengeSink,
  probeChallenge,
  submitAttempt,
} from '../../public/api/learnerApi';
import {
  formatTargetMeta,
  formatUtcTimestamp,
  getDifficultyVariant,
} from '../../shared/utils/formatters';
import {
  attackerPathForTab,
  buildLabSearch,
  classifyPublicPath,
  coursePath,
  getLabCourseQuery,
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
import { TabPillGlide } from '../ui/microSpells';
import { KineticTitleRoll } from '../ui/kinetic';
import LearnerSidebarShell from '../../public/layout/LearnerSidebarShell';
import CrossStackTransferCard from './CrossStackTransferCard';
import StudioBriefPanel from './StudioBriefPanel';
import CourseFocusSidebar from '../../public/learning/CourseFocusSidebar';
import CourseHub from '../../public/learning/CourseHub';
import FocusBreadcrumbBar from '../../public/learning/FocusBreadcrumbBar';
import LabStepRail from '../../public/learning/LabStepRail';
import ResizableSplitPane from '../../public/learning/ResizableSplitPane';

const AccountHubView = lazy(() =>
  import('../../public/account/AccountHubView').then((m) => ({ default: m.AccountHubView }))
);
const HttpWorkbench = lazy(() => import('./HttpWorkbench'));
const SocraticMentorDrawer = lazy(() => import('../../public/learning/SocraticMentorDrawer'));
import StudioDarkroomPane from '../../public/learning/StudioDarkroomPane';
import {
  buildRequestAnatomy,
  computePostSolveNext,
  findNextTrackChallenge,
  formatLabRoute,
  inferCourseIdForChallenge,
  normalizeProgressiveHints,
} from '../../public/learning/learningUtils';
import {
  useCourseCatalog,
  useCourseDetail,
  useFocusSidebarOpen,
} from '../../public/learning/useCourseData';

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
const VALID_REPLAY_TIERS = new Set(['low', 'medium', 'high']);
const VALID_ATTEMPT_STATUSES = new Set(['all', 'success', 'failed']);
const ALLOWED_ATTACKER_RETURNS = new Set(['/attempts']);
const formatTierWord = (t) => {
  const s = String(t || 'low').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const parsePositiveChallengeParam = (raw) => {
  const s = String(raw ?? '').trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
const resolveReplayTier = (attempt) => {
  const raw = String(attempt?.target_security_level || attempt?.dvwa_security_level || 'low').toLowerCase();
  return VALID_REPLAY_TIERS.has(raw) ? raw : 'low';
};
const PAGE_SIZE = 8;

function getPointsForDifficulty(difficulty) {
  return DIFFICULTY_POINTS[(difficulty || '').trim().toLowerCase()] ?? 100;
}

const ATTACKER_TIER_SET = new Set(['low', 'medium', 'high']);

function readInitialAttackerTier(search) {
  const raw = String(new URLSearchParams(search || '').get('tier') || '').trim().toLowerCase();
  return ATTACKER_TIER_SET.has(raw) ? raw : 'low';
}

function buildAttackerLabSearch(tier, courseId = null) {
  return buildLabSearch({
    tier,
    courseId,
    tiers: ATTACKER_TIER_SET,
  });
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
  onUserUpdated,
  onAccountDeleted,
}) {
  const attackerId = user?.id;
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const routeInfo = useMemo(
    () => classifyPublicPath(location.pathname, 'attacker'),
    [location.pathname]
  );
  const activeTab = routeInfo.tab;
  const urlChallengeId = routeInfo.challengeId;
  const urlCourseId = useMemo(() => getLabCourseQuery(location.search), [location.search]);
  const initialUrlChallengeIdRef = useRef(urlChallengeId);
  const skipNextUrlResetRef = useRef(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [attemptsPage, setAttemptsPage] = useState(1);

  const [tracks, setTracks] = useState([]);
  const [roadmap, setRoadmap] = useState(null);
  const [challenges, setChallenges] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(() => Boolean(attackerId));
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const rawAttemptStatus =
    activeTab === 'attempts' ? String(searchParams.get('status') || '').trim().toLowerCase() : '';
  const attemptStatusFilter = VALID_ATTEMPT_STATUSES.has(rawAttemptStatus)
    ? rawAttemptStatus
    : 'all';
  const isChallengeCatalogAuthoritative = !loading && !refreshing && !loadError;
  const rawAttemptChallenge =
    activeTab === 'attempts' ? parsePositiveChallengeParam(searchParams.get('challenge')) : null;
  const attemptChallengeFilter =
    rawAttemptChallenge &&
    (!isChallengeCatalogAuthoritative ||
      challenges.some((ch) => ch.challenge_id === rawAttemptChallenge))
      ? String(rawAttemptChallenge)
      : 'all';

  const setAttemptStatusFilter = useCallback(
    (nextStatus) => {
      const safe = VALID_ATTEMPT_STATUSES.has(nextStatus) ? nextStatus : 'all';
      const next = new URLSearchParams(searchParams);
      if (safe === 'all') next.delete('status');
      else next.set('status', safe);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const setAttemptChallengeFilter = useCallback(
    (nextId) => {
      const safe = nextId === 'all' ? null : parsePositiveChallengeParam(nextId);
      const next = new URLSearchParams(searchParams);
      if (!safe) next.delete('challenge');
      else next.set('challenge', String(safe));
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const [selectedChallengeId, setSelectedChallengeId] = useState(null);
  const [targetStage, setTargetStage] = useState(() => readInitialAttackerTier(location.search));
  const [leftSubTab, setLeftSubTab] = useState('brief');
  const [rightSubTab, setRightSubTab] = useState('source');
  const [sourceTier, setSourceTier] = useState(() => readInitialAttackerTier(location.search));
  const [auditedLine, setAuditedLine] = useState(null);
  const [jumpContext, setJumpContext] = useState(null);
  const [transferViewedByChallenge, setTransferViewedByChallenge] = useState({});
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [sourceState, setSourceState] = useState({ challengeId: null, data: null });
  const [payloadText, setPayloadText] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);
  const [userPrefs, setUserPrefs] = useState(() => getUserPrefs(user));
  const [dragSplitRatio, setDragSplitRatio] = useState(null);
  const compactTables = Boolean(userPrefs?.compactTables);
  const rememberDrafts = userPrefs?.rememberDrafts !== false;
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitErrorVariant, setSubmitErrorVariant] = useState('error');
  const [lastResult, setLastResult] = useState(null);
  const [lastLatencyMs, setLastLatencyMs] = useState(null);
  const [unlockedHintTier, setUnlockedHintTier] = useState(0);
  const [inspectedAttempt, setInspectedAttempt] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useFocusSidebarOpen(user);
  const [mentorOpen, setMentorOpen] = useState(false);
  const [mentorAutoPrompt, setMentorAutoPrompt] = useState(null);
  const [mentorAutoNonce, setMentorAutoNonce] = useState(0);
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
    const syncPrefs = () => {
      const next = getUserPrefs(user);
      setUserPrefs(next);
      applyCalmMotionPreference(Boolean(next?.calmMotion));
      if (next?.rememberDrafts === false) {
        setDraftRestored(false);
      }
    };
    syncPrefs();
    window.addEventListener(PREFS_UPDATED_EVENT, syncPrefs);
    return () => window.removeEventListener(PREFS_UPDATED_EVENT, syncPrefs);
  }, [user]);

  useEffect(() => {
    if (!selectedChallengeId) return undefined;

    const controller = new AbortController();

    apiFetch(
      `/api/challenges/${selectedChallengeId}/source`,
      { signal: controller.signal }
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setSourceState({ challengeId: selectedChallengeId, data: data || null });
          if (hydratedStarterIdRef.current !== selectedChallengeId) {
            const canUseDrafts = getUserPrefs(user).rememberDrafts !== false;
            const draft = canUseDrafts ? getWorkbenchDraft(user, selectedChallengeId) : null;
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
  }, [selectedChallengeId, sourceFetchNonce, user]);

  useEffect(() => {
    if (!user?.id || !selectedChallengeId) return undefined;
    if (!rememberDrafts) {
      clearWorkbenchDraft(user, selectedChallengeId);
      return undefined;
    }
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
  }, [user, selectedChallengeId, payloadText, httpMethod, sourceState, rememberDrafts]);

  const { courses: focusCatalog } = useCourseCatalog(
    activeTab === 'studio' || activeTab === 'attempts'
  );

  useEffect(() => {
    if (activeTab !== 'attempts' || loading || refreshing) return;
    const next = new URLSearchParams(searchParams);
    let dirty = false;
    if (searchParams.has('status')) {
      const raw = String(searchParams.get('status') || '').trim().toLowerCase();
      if (!VALID_ATTEMPT_STATUSES.has(raw) || raw === 'all') {
        next.delete('status');
        dirty = true;
      }
    }
    if (searchParams.has('challenge')) {
      const parsed = parsePositiveChallengeParam(searchParams.get('challenge'));
      if (
        !parsed ||
        (isChallengeCatalogAuthoritative &&
          !challenges.some((ch) => ch.challenge_id === parsed))
      ) {
        next.delete('challenge');
        dirty = true;
      }
    }
    if (dirty) setSearchParams(next, { replace: true });
  }, [
    activeTab,
    loading,
    refreshing,
    isChallengeCatalogAuthoritative,
    challenges,
    searchParams,
    setSearchParams,
  ]);
  const activeCourseId = useMemo(
    () =>
      urlCourseId ||
      inferCourseIdForChallenge(
        focusCatalog,
        challenges.find((ch) => ch.challenge_id === selectedChallengeId) || null
      ),
    [urlCourseId, focusCatalog, challenges, selectedChallengeId]
  );

  const { course: focusCourseDetail, loading: focusCourseLoading } = useCourseDetail(
    activeTab === 'studio' ? activeCourseId : null
  );

  const sourceLoading =
    Boolean(selectedChallengeId) && sourceState.challengeId !== selectedChallengeId;
  const challengeSource =
    selectedChallengeId && sourceState.challengeId === selectedChallengeId ? sourceState.data : null;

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
        const [challengeList, attemptList, trackList, roadmapData] = await Promise.all([
          apiFetch('/api/challenges'),
          apiFetch(`/api/attempts?attacker_id=${encodeURIComponent(attackerId)}`),
          apiFetch('/api/tracks').catch(() => []),
          fetchCurriculumRoadmap().catch(() => null),
        ]);
        if (!cancelled) {
          const nextChallenges = Array.isArray(challengeList) ? challengeList : [];
          const nextAttempts = Array.isArray(attemptList) ? attemptList : [];
          setTracks(Array.isArray(trackList) ? trackList : []);
          if (roadmapData) setRoadmap(roadmapData);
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
            const canUseDrafts =
              getUserPrefs({ id: attackerId, role: 'attacker' }).rememberDrafts !== false;
            const draft = canUseDrafts
              ? getWorkbenchDraft({ id: attackerId, role: 'attacker' }, targetId)
              : null;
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
          setLoadError(err.message || 'Unable to load challenges and attempt history.');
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
        const [challengeList, attemptList, trackList, roadmapData] = await Promise.all([
          apiFetch('/api/challenges'),
          apiFetch(`/api/attempts?attacker_id=${encodeURIComponent(attackerId)}`),
          apiFetch('/api/tracks').catch(() => []),
          fetchCurriculumRoadmap().catch(() => null),
        ]);
        const nextChallenges = Array.isArray(challengeList) ? challengeList : [];
        const nextAttempts = Array.isArray(attemptList) ? attemptList : [];
        setTracks(Array.isArray(trackList) ? trackList : []);
        if (roadmapData) setRoadmap(roadmapData);
        setChallenges(nextChallenges);
        setAttempts(nextAttempts);
        setSelectedChallengeId((prev) => {
          if (prev && nextChallenges.some((ch) => ch.challenge_id === prev)) return prev;
          return findInitialTargetId(nextChallenges, nextAttempts);
        });
        if (!silent) {
          pushToast('info', 'Progress synced', 'Loaded your latest labs and attempt history.');
        }
      } catch (err) {
        setLoadError(err.message || 'Unable to load challenges and attempt history.');
      } finally {
        setRefreshing(false);
      }
    },
    [attackerId, pushToast]
  );

  const setActiveTab = useCallback(
    (nextTab) => {
      const isStudio = nextTab === 'studio' || nextTab === 'labs';
      const targetPath = attackerPathForTab(nextTab, isStudio ? selectedChallengeId : null);
      const search = isStudio
        ? buildAttackerLabSearch(targetStage, activeCourseId)
        : '';
      const nextFull = `${targetPath}${search}`;
      if (`${location.pathname}${location.search}` !== nextFull) {
        navigate(nextFull);
      }
    },
    [navigate, location.pathname, location.search, selectedChallengeId, targetStage, activeCourseId]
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
    (challenge, { initialPayload = '', initialTier = 'low', focusEditor = false, courseId, replayContext = null } = {}) => {
      if (!challenge) return;
      const safeTier = VALID_REPLAY_TIERS.has(String(initialTier || '').toLowerCase())
        ? String(initialTier).toLowerCase()
        : 'low';
      const clampedPayload = String(initialPayload || '').slice(0, 4000);
      const resolvedCourseId =
        courseId !== undefined
          ? courseId
          : activeCourseId &&
              focusCourseDetail?.linked_labs?.some(
                (l) => String(l.challenge_id) === String(challenge.challenge_id)
              )
            ? activeCourseId
            : inferCourseIdForChallenge(focusCatalog, challenge) || null;
      const draft =
        !clampedPayload && !replayContext && rememberDrafts
          ? getWorkbenchDraft(user, challenge.challenge_id)
          : null;
      const hasDraft = Boolean(draft && (draft.payload || draft.method));
      setLeftSubTab(clampedPayload || hasDraft || focusEditor ? 'execute' : 'brief');
      setRightSubTab('source');
      setSelectedChallengeId(challenge.challenge_id);
      setTargetStage(safeTier);
      setSourceTier(safeTier);
      setAuditedLine(null);
      setLocateFeedback(null);
      hydratedStarterIdRef.current = clampedPayload || hasDraft ? challenge.challenge_id : null;
      setProbeResult(null);
      setLastResult(null);
      setLastLatencyMs(null);
      setUnlockedHintTier(0);
      setJumpContext(
        replayContext && ALLOWED_ATTACKER_RETURNS.has(replayContext.returnFrom)
          ? {
              ...replayContext,
              summary: `${safeTier.toUpperCase()} tier · edit before sending`,
              challengeId: challenge.challenge_id,
            }
          : null
      );
      resetWorkbenchFields(clampedPayload || (hasDraft ? draft.payload || '' : ''), hasDraft ? draft.method || '' : '', hasDraft);
      if (focusEditor) setFocusEditorNonce((n) => n + 1);
      skipNextUrlResetRef.current = String(challenge.challenge_id);
      const targetPath = `/studio/${challenge.challenge_id}${buildAttackerLabSearch(safeTier, resolvedCourseId)}`;
      if (`${location.pathname}${location.search}` !== targetPath) navigate(targetPath);
    },
    [navigate, location.pathname, location.search, activeCourseId, focusCourseDetail, focusCatalog, user, rememberDrafts, resetWorkbenchFields]
  );

  const openAttemptReplay = useCallback(
    (challenge, attempt) => {
      if (!challenge || !attempt) return;
      const rawTier = String(attempt.target_security_level || attempt.dvwa_security_level || 'low').toLowerCase();
      const safeParams = new URLSearchParams();
      if (attemptStatusFilter !== 'all' && VALID_ATTEMPT_STATUSES.has(attemptStatusFilter)) {
        safeParams.set('status', attemptStatusFilter);
      }
      if (attemptChallengeFilter !== 'all' && parsePositiveChallengeParam(attemptChallengeFilter)) {
        safeParams.set('challenge', attemptChallengeFilter);
      }
      const returnSearch = safeParams.toString() ? `?${safeParams.toString()}` : '';
      selectChallenge(challenge, {
        initialPayload: attempt.payload_used,
        initialTier: rawTier,
        focusEditor: true,
        replayContext: {
          returnFrom: '/attempts',
          returnSearch,
          badge: `Attempt #${attempt.attempt_id}`,
          draftNotice: `Draft loaded from Attempt #${attempt.attempt_id}`,
        },
      });
    },
    [selectChallenge, attemptStatusFilter, attemptChallengeFilter]
  );

  const isInvalidChallengeRoute = useMemo(
    () =>
      !loading &&
      challenges.length > 0 &&
      routeInfo.status === 'ok' &&
      activeTab === 'studio' &&
      Boolean(urlChallengeId) &&
      !challenges.some((ch) => String(ch.challenge_id) === String(urlChallengeId)),
    [loading, challenges, routeInfo.status, activeTab, urlChallengeId]
  );

  useEffect(() => {
    if (loading || routeInfo.status !== 'ok' || activeTab !== 'studio' || challenges.length === 0) {
      return undefined;
    }
    if (!urlChallengeId) {
      if (selectedChallengeId) {
        navigate(
          `${attackerPathForTab('studio', selectedChallengeId)}${buildAttackerLabSearch(targetStage, activeCourseId)}`,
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
          `${attackerPathForTab('studio', fallbackId)}${buildAttackerLabSearch(targetStage, activeCourseId)}`,
          { replace: true }
        );
        return () => {
          cancelled = true;
        };
      }
      return undefined;
    }
    if (skipNextUrlResetRef.current === String(urlChallengeId)) {
      skipNextUrlResetRef.current = null;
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
      const draft = rememberDrafts ? getWorkbenchDraft(user, matched.challenge_id) : null;
      const hasDraft = Boolean(draft && (draft.payload || draft.method));
      setLeftSubTab(hasDraft ? 'execute' : 'brief');
      setRightSubTab('source');
      setSelectedChallengeId(matched.challenge_id);
      setTargetStage(urlTier);
      setSourceTier(urlTier);
      setAuditedLine(null);
      setLocateFeedback(null);
      setJumpContext(null);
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
  }, [loading, routeInfo.status, activeTab, urlChallengeId, selectedChallengeId, challenges, attempts, navigate, location.search, targetStage, activeCourseId, user, rememberDrafts, resetWorkbenchFields]);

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
      document.title = 'Target Not Found | CyberForge';
      return;
    }
    const visibleTitle = selectedChallenge?.title || '';
    document.title = getPublicDocumentTitle(
      location.pathname,
      'attacker',
      visibleTitle
    );
  }, [location.pathname, selectedChallenge?.title, isInvalidChallengeRoute]);

  useEffect(() => {
    if (
      !user?.id ||
      routeInfo.status !== 'ok' ||
      activeTab !== 'studio' ||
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
      title: selectedChallenge.title,
      moduleKey: modKey,
      path: `${attackerPathForTab('studio', selectedChallenge.challenge_id)}${buildAttackerLabSearch(targetStage, activeCourseId)}`,
    });
  }, [
    user,
    routeInfo.status,
    activeTab,
    selectedChallenge,
    challengeSource?.module_key,
    isInvalidChallengeRoute,
    targetStage,
    activeCourseId,
  ]);

  const selectedChallengeAttempts = useMemo(() => {
    if (!selectedChallenge) return [];
    return attempts.filter((item) => item.challenge_id === selectedChallenge.challenge_id);
  }, [attempts, selectedChallenge]);

  const handleSelectNextUnsolved = useCallback(() => {
    const nextMatch = findNextTrackChallenge({
      challenges,
      roadmap,
      tracks,
      lastCourseId: getLastCourse(user),
      selectedChallengeId,
      isDone: (id) => Boolean(attemptSummaryByChallenge.get(id)?.solved),
    });
    if (nextMatch) {
      selectChallenge(nextMatch, { focusEditor: true });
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
    setJumpContext((prev) => (prev ? { ...prev, draftNotice: '' } : null));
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
        pushToast('success', 'Sink Verified', res.feedback || `Line ${lineNum} sink check passed.`);
      }
    } catch (err) {
      pushToast('error', 'Line Audit Error', err.message || 'Could not verify source line.');
    } finally {
      setLocatingLine(false);
    }
  }

  function handleAskTutorWhyFailed(diag) {
    const headline = diag?.headline || 'this request failed';
    setMentorAutoPrompt(
      `Why did my ${targetStage.toUpperCase()} tier attempt fail? Diagnostic: ${headline}. Point me to the exact source line to inspect.`
    );
    setMentorAutoNonce((n) => n + 1);
    setMentorOpen(true);
  }

  function handleOpenPostSolveDebrief() {
    setLeftSubTab('debrief');
    if (selectedChallenge?.challenge_id) {
      setTransferViewedByChallenge((prev) => ({
        ...prev,
        [selectedChallenge.challenge_id]: true,
      }));
    }
    setMentorAutoPrompt(
      `Explain why the root-cause fix stops this vulnerability and how it transfers across PHP, FastAPI, and Express.`
    );
    setMentorAutoNonce((n) => n + 1);
    setMentorOpen(true);
  }

  const postSolveCourseNext = useMemo(
    () =>
      computePostSolveNext({
        courses: focusCatalog,
        courseId: activeCourseId,
        challengeId: selectedChallengeId,
        isLabDone: (cid) => Boolean(attemptSummaryByChallenge.get(cid)?.solved),
        fallbackLabel: 'Next Target',
      }),
    [focusCatalog, activeCourseId, selectedChallengeId, attemptSummaryByChallenge]
  );

  function handlePostSolveNext() {
    if (postSolveCourseNext.kind === 'next_lab' && postSolveCourseNext.lab) {
      const matched = challenges.find((c) => c.challenge_id === postSolveCourseNext.lab.challenge_id);
      if (matched) {
        selectChallenge(matched, { focusEditor: false, courseId: postSolveCourseNext.courseId });
      } else {
        navigate(
          `/studio/${postSolveCourseNext.lab.challenge_id}${buildAttackerLabSearch('low', postSolveCourseNext.courseId)}`
        );
      }
      return;
    }
    if (postSolveCourseNext.kind === 'mini_exam' && postSolveCourseNext.courseId) {
      navigate(coursePath(postSolveCourseNext.courseId, 'exam'));
      return;
    }
    if (postSolveCourseNext.kind === 'next_course' && postSolveCourseNext.courseId) {
      navigate(coursePath(postSolveCourseNext.courseId));
      return;
    }
    handleSelectNextUnsolved();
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
      const response = await submitAttempt({
        attacker_id: attackerId,
        challenge_id: selectedChallenge.challenge_id,
        payload_used: payloadText,
        target_security_level: targetStage,
        ...buildWorkbenchOverrides(),
      });
      const elapsedMs = Math.max(
        1,
        Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
      );
      setLastLatencyMs(elapsedMs);
      setLastResult(response);
      setAttempts((prev) => [response, ...prev]);
      setSourceFetchNonce((n) => n + 1);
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
      const safeLabel = selectedChallenge.title;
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
        isBusy ? 'Lab Busy: Retry Shortly' : 'Evaluation failed',
        err.message || 'Could not submit payload.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  const navItems = useMemo(
    () => [
      { id: 'learn', label: 'Learn', icon: Compass },
      { id: 'courses', label: 'Courses', icon: BookOpen },
      { id: 'attempts', label: 'Progress', icon: ClockCounterClockwise, badge: attempts.length },
    ],
    [attempts.length]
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
      {
        id: 'nav-settings',
        label: 'Settings',
        hint: 'Configure darkroom typography, split pane, and calm motion',
        icon: Gear,
        onSelect: () => setActiveTab('settings'),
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
        label: 'Refresh Workspace',
        hint: 'Reload your latest labs and progress',
        icon: ArrowsClockwise,
        onSelect: () => loadData(),
      },
      ...(typeof onOpenOverview === 'function'
        ? [
            {
              id: 'action-overview',
              label: 'Open 3D Map',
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
      { heading: 'Range Targets', items: targetItems },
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
    if (activeTab === 'studio' && selectedChallengeId) {
      navigate(
        `${attackerPathForTab('studio', selectedChallengeId)}${buildAttackerLabSearch(nextTier, activeCourseId)}`,
        { replace: true }
      );
    }
  }

  function renderLabStudioTab() {
    const activeSummary = selectedChallenge
      ? attemptSummaryByChallenge.get(selectedChallenge.challenge_id)
      : null;
    const activePoints = selectedChallenge
      ? getPointsForDifficulty(selectedChallenge.difficulty)
      : 0;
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
    const targetMeta = formatTargetMeta(selectedChallenge, challengeSource);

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

        <FocusBreadcrumbBar
          role="attacker"
          courseDetail={focusCourseDetail}
          courseId={activeCourseId}
          moduleLabel={
            challengeSource?.owasp_category ||
            selectedChallenge?.vulnerability_type ||
            ''
          }
          tiers={ATTACKER_STAGES.map((st) => ({
            id: st.id,
            label: st.label,
            done: Boolean(activeSummary?.solvedTiers?.has(st.id)),
          }))}
          activeTier={targetStage}
          onTierChange={handleTierChange}
          showSidebarToggle={Boolean(activeCourseId)}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          hintsOpen={leftSubTab === 'hints'}
          onToggleHints={() => setLeftSubTab((prev) => (prev === 'hints' ? 'execute' : 'hints'))}
          mentorOpen={mentorOpen}
          onToggleMentor={() => setMentorOpen((prev) => !prev)}
          hintsSummary={{
            title: `Stage ${targetStage.toUpperCase()} Intel`,
            badge: challengeSource?.stage_guides?.[targetStage]?.label || null,
            body:
              progressiveHints[0]?.text ||
              'Trace how untrusted input reaches the execution sink in the active handler.',
            actionLabel: 'Open Hints Panel',
          }}
          onBack={() =>
            navigate(activeCourseId ? coursePath(activeCourseId) : '/courses')
          }
        />

        {loading ? (
          <SkeletonRows rows={6} columns={4} />
        ) : !selectedChallenge ? (
          <EmptyState
            icon={Crosshair}
            title="Select a target module"
            description="Pick an offensive module from your topic course or Command Palette (Ctrl+K) to inspect handler source and craft an exploit."
          />
        ) : (
          <div className="flex-1 lg:min-h-0 flex flex-col lg:flex-row gap-4 min-w-0">
            {activeCourseId && sidebarOpen && (
              <CourseFocusSidebar
                user={user}
                courseDetail={focusCourseDetail}
                loading={focusCourseLoading}
                activeChallengeId={selectedChallengeId}
                onOpenUnit={(unitId) => navigate(coursePath(activeCourseId, unitId))}
                onSelectLab={(lab) => {
                  const matched = challenges.find((c) => c.challenge_id === lab.challenge_id);
                  if (matched) {
                    selectChallenge(matched, {
                      focusEditor: false,
                      courseId: activeCourseId,
                    });
                  } else if (lab?.challenge_id) {
                    navigate(
                      `/studio/${lab.challenge_id}${buildAttackerLabSearch('low', activeCourseId)}`
                    );
                  }
                }}
              />
            )}
            <ResizableSplitPane
              className="flex-1 min-w-0 lg:min-h-0"
              ratio={dragSplitRatio ?? userPrefs?.splitRatio ?? 50}
              onRatioChange={(r) => setDragSplitRatio(r)}
              onCommitRatio={(r) => {
                setDragSplitRatio(null);
                setUserPrefs(saveUserPrefs(user, { splitRatio: r }));
              }}
              left={
                /* Left: Warm Archival Drafting Deck */
                <section className="flex-1 min-w-0 max-w-full bg-[#FAF8F3] border border-[#111317]/15 rounded-lg flex flex-col lg:min-h-0 overflow-hidden">
              {/* Target Header + Tier Switcher */}
              <div className="px-5 py-2.5 border-b border-[#111317]/15 shrink-0 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111317] leading-tight">
                        <KineticTitleRoll
                          text={selectedChallenge.title}
                          triggerKey={`${selectedChallenge.challenge_id}-${targetStage}`}
                          role="attacker"
                        />
                      </h1>
                      <Badge variant={getDifficultyVariant(selectedChallenge.difficulty)}>
                        {selectedChallenge.difficulty}
                      </Badge>
                      {activeSummary?.solved && (
                        <Badge variant="green">
                          <CheckCircle className="w-3.5 h-3.5" weight="bold" />
                          SOLVED
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap text-[13.5px] text-[#4B5260]">
                      <span className="font-editorial italic text-[16px] text-[#111317] leading-none">
                        {selectedChallenge.vulnerability_type}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-[#D92D20]">
                        +{activePoints} XP
                      </span>
                      {challengeSource?.owasp_category && (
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
                    <CopyChip
                      value={formatLabRoute(selectedChallenge.dvwa_page_ref)}
                      label={formatLabRoute(selectedChallenge.dvwa_page_ref)}
                    />
                  </div>
                </div>

                {/* Telemetry strip */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
                  <span className="text-xs font-mono text-[#4B5260] tabular-nums">
                    {activeSummary?.count || 0} attempts · {stats.successRate}% hit rate
                  </span>
                </div>
              </div>

              {jumpContext && String(jumpContext.challengeId) === String(selectedChallenge.challenge_id) && (
                <div className="px-3 sm:px-5 py-1.5 border-b border-[#B42318]/20 bg-[#D92D20]/6 flex items-center justify-between gap-2 text-xs shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-semibold text-[#B42318] shrink-0">
                      {jumpContext.badge}
                    </span>
                    <span className="text-[#4B5260] truncate hidden sm:inline">
                      · {jumpContext.summary}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const dest = jumpContext.returnFrom;
                        const backSearch = jumpContext.returnSearch || '';
                        setJumpContext(null);
                        if (ALLOWED_ATTACKER_RETURNS.has(dest)) navigate(`${dest}${backSearch}`);
                      }}
                      className="inline-flex items-center gap-1 h-6 px-2 rounded border border-[#B42318]/30 bg-[#FAF8F3] hover:bg-[#EAE4D7] text-[#111317] font-mono font-semibold cursor-pointer"
                    >
                      <ArrowLeft className="w-3 h-3" weight="bold" />
                      <span>Back to Attempts</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setJumpContext(null)}
                      aria-label="Dismiss replay banner"
                      className="p-1 rounded text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7] cursor-pointer"
                    >
                      <X className="w-3 h-3" weight="bold" />
                    </button>
                  </div>
                </div>
              )}

              <LabStepRail
                role="attacker"
                completedLabCount={stats.solved}
                pref={userPrefs?.labGuidePref || 'auto'}
                onPrefChange={(nextPref) =>
                  setUserPrefs(saveUserPrefs(user, { labGuidePref: nextPref }))
                }
                sinkLocated={Boolean(
                  challengeSource?.sink_located || displayedResult?.sink_located || showDebrief
                )}
                probed={Boolean(challengeSource?.probed || probeResult || showDebrief)}
                solved={Boolean(showDebrief)}
                transferViewed={Boolean(transferViewedByChallenge[selectedChallenge.challenge_id])}
                onSelectStep={(stepId) => {
                  if (stepId === 'locate') {
                    setLeftSubTab('brief');
                    setRightSubTab('source');
                    if (sourceTier !== 'low') setAuditedLine(null);
                    setSourceTier('low');
                  } else if (stepId === 'probe' || stepId === 'solve') {
                    setLeftSubTab('execute');
                    setFocusEditorNonce((n) => n + 1);
                  } else if (stepId === 'transfer') {
                    setLeftSubTab('debrief');
                    if (showDebrief) {
                      setTransferViewedByChallenge((prev) => ({
                        ...prev,
                        [selectedChallenge.challenge_id]: true,
                      }));
                    }
                  }
                }}
              />

              {/* 4-Beat Progressive Sub-Tabs: Brief | Execute | Hints | Transfer */}
              <div className="px-3 sm:px-5 py-2 border-b border-[#111317]/15 bg-[#EAE4D7]/35 flex items-center shrink-0">
                <TabPillGlide
                  items={[
                    { id: 'brief', label: 'Brief', icon: BookOpen },
                    { id: 'execute', label: 'Execute', icon: TerminalWindow },
                    { id: 'hints', label: 'Hints', icon: Lightbulb },
                    {
                      id: 'debrief',
                      label: 'Transfer',
                      icon: CheckCircle,
                      badge: showDebrief ? 'Unlocked' : undefined,
                    },
                  ]}
                  activeId={leftSubTab}
                  onChange={(tab) => {
                    setLeftSubTab(tab);
                    if (tab === 'debrief' && showDebrief) {
                      setTransferViewedByChallenge((prev) => ({
                        ...prev,
                        [selectedChallenge.challenge_id]: true,
                      }));
                    }
                  }}
                  ariaLabel="Exploit studio sections"
                  size="sm"
                  tone="attacker"
                />
              </div>

              {/* Sub-Tab Content */}
              <div className="flex-1 lg:min-h-0 overflow-y-auto p-4 sm:p-5">
                {leftSubTab === 'brief' && (
                  <StudioBriefPanel
                    key={selectedChallenge.challenge_id}
                    role="attacker"
                    challenge={selectedChallenge}
                    challengeSource={challengeSource}
                    onProceed={() => {
                      setLeftSubTab('execute');
                      setFocusEditorNonce((n) => n + 1);
                    }}
                  />
                )}

                {leftSubTab === 'execute' && (() => {
                  const anatomy = buildRequestAnatomy(selectedChallenge);
                  const activeDiagnostic = probeResult?.diagnostic || displayedResult?.diagnostic;
                  return (
                  <div className="flex flex-col gap-3">
                    {jumpContext &&
                      jumpContext.draftNotice &&
                      !draftRestored &&
                      String(jumpContext.challengeId) === String(selectedChallenge.challenge_id) && (
                        <div className="px-3 py-1.5 rounded-md bg-[#EAE4D7]/70 border border-[#B42318]/20 text-xs font-mono text-[#111317]">
                          {jumpContext.draftNotice} — review or edit before sending.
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

                    <Suspense fallback={<div className="p-4"><SkeletonRows rows={6} /></div>}>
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
                      submitSuccess={Boolean(
                        displayedResult?.status === 'success' &&
                          !probeResult &&
                          payloadText === displayedResult?.payload_used
                      )}
                      rememberDrafts={rememberDrafts}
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
                        setJumpContext((prev) => (prev ? { ...prev, draftNotice: '' } : null));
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
                    />
                    </Suspense>

                    <PacketBeam
                      active={submitting || probing}
                      accent="crimson"
                      fromLabel={`Vector (${targetStage})`}
                      toLabel={formatLabRoute(selectedChallenge.dvwa_page_ref) || targetMeta.rangeBadge}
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
                            {probeResult.verification_mode === 'dvwa_live'
                              ? 'Web Lab'
                              : probeResult.verification_mode === 'modern_live'
                                ? 'API Lab'
                                : probeResult.verification_mode === 'ai_live'
                                  ? 'AI Lab'
                                  : probeResult.verification_mode}
                          </span>
                        </div>
                        {probeResult.evidence && (
                          <div className="cf-darkroom rounded-md bg-[#0E1014] border border-[#111317] p-2 font-mono text-xs text-[#ECEFF4] max-h-20 overflow-y-auto whitespace-pre-wrap break-words">
                            {String(probeResult.evidence)}
                          </div>
                        )}
                        {activeDiagnostic && (
                          <div className="p-2 rounded bg-[#FAF8F3] border border-[#111317]/15 text-xs space-y-1.5">
                            <div className="font-bold text-[#111317]">
                              Diagnostic · {activeDiagnostic.headline}
                            </div>
                            <p className="text-[#1C1F26]">{activeDiagnostic.observation}</p>
                            {activeDiagnostic.next_question && (
                              <p className="font-mono text-[#1E40AF]">
                                Question: {activeDiagnostic.next_question}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => handleAskTutorWhyFailed(activeDiagnostic)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#111317] hover:bg-[#1C1F26] text-xs font-semibold text-[#FAF8F3] transition-colors"
                            >
                              <BookOpen className="w-3.5 h-3.5" weight="bold" />
                              <span>Ask AI Tutor why this failed</span>
                            </button>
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
                                displayedResult.verification_mode === 'modern_live' ||
                                displayedResult.verification_mode === 'ai_live'
                                  ? 'cobalt'
                                  : 'amber'
                              }
                            >
                              {displayedResult.verification_mode === 'dvwa_live'
                                ? `Web Lab · HTTP ${displayedResult.dvwa_http_status ?? 200}`
                                : displayedResult.verification_mode === 'modern_live'
                                  ? `API Lab · HTTP ${displayedResult.dvwa_http_status ?? 200}`
                                  : displayedResult.verification_mode === 'ai_live'
                                    ? `AI Lab · HTTP ${displayedResult.dvwa_http_status ?? 200}`
                                    : displayedResult.verification_mode}
                            </Badge>

                            {displayedResult.status === 'success' && nextEscalationStage ? (
                              <>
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
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={handlePostSolveNext}
                                >
                                  <span>{postSolveCourseNext.label}</span>
                                  <ArrowRight className="w-3.5 h-3.5" weight="bold" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={handleOpenPostSolveDebrief}
                                >
                                  <BookOpenText className="w-3.5 h-3.5" weight="bold" />
                                  <span>Cross-Stack Fix &amp; AI Debrief</span>
                                </Button>
                              </>
                            ) : displayedResult.status === 'success' ? (
                              <>
                                <Button
                                  type="button"
                                  variant="attacker"
                                  size="sm"
                                  onClick={handlePostSolveNext}
                                >
                                  <span>{postSolveCourseNext.label}</span>
                                  <ArrowRight className="w-4 h-4" weight="bold" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={handleOpenPostSolveDebrief}
                                >
                                  <BookOpenText className="w-3.5 h-3.5" weight="bold" />
                                  <span>Cross-Stack Fix &amp; AI Debrief</span>
                                </Button>
                              </>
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
                                    if (sourceTier !== targetStage) setAuditedLine(null);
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
                          <div className="p-2.5 rounded-md bg-[#FAF8F3] border border-[#111317]/15 text-xs space-y-1.5">
                            <div className="font-bold text-[#111317]">
                              Diagnostic · {activeDiagnostic.headline}
                            </div>
                            <p className="text-[#1C1F26] leading-relaxed">
                              {activeDiagnostic.observation}
                            </p>
                            {activeDiagnostic.next_question && (
                              <p className="font-mono text-[#1E40AF]">
                                Question: {activeDiagnostic.next_question}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => handleAskTutorWhyFailed(activeDiagnostic)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#111317] hover:bg-[#1C1F26] text-xs font-semibold text-[#FAF8F3] transition-colors"
                            >
                              <BookOpen className="w-3.5 h-3.5" weight="bold" />
                              <span>Ask AI Tutor why this failed</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ) : !probeResult ? (
                      <div className="p-3.5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-1.5">
                        <div className="text-[14px] font-bold text-[#111317]">
                          Target Ready: {selectedChallenge.title}
                        </div>
                        <p className="text-[13.5px] text-[#4B5260] leading-relaxed">
                          <strong className="text-[#111317]">Step 1: Locate Sink:</strong> Click the tainted {targetMeta.languageLabel} line in <span className="font-mono text-[#111317]">{targetMeta.tierFilename('low')}</span> on the right.{' '}
                          <strong className="text-[#111317]">Step 2: Non-Scoring Probe (unlocks Tier 2 Hint):</strong> Send a Probe above, then execute your exploit.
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
                          {selectedChallenge.title}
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
              }
              right={
                <StudioDarkroomPane
                  role="attacker"
                  rightSubTab={rightSubTab}
                  onRightSubTabChange={setRightSubTab}
                  sourceLoading={sourceLoading}
                  challengeSource={challengeSource}
                  sourceTier={sourceTier}
                  onSourceTierChange={(tierId) => {
                    setSourceTier(tierId);
                    setAuditedLine(null);
                  }}
                  targetStage={targetStage}
                  onSyncSourceTier={() => {
                    setSourceTier(targetStage);
                    setAuditedLine(null);
                  }}
                  activeSourceCode={activeSourceCode}
                  targetMeta={targetMeta}
                  selectedLine={auditedLine}
                  onSelectLine={handleLocateSink}
                  onClearLine={() => {
                    setAuditedLine(null);
                    setLocateFeedback(null);
                  }}
                  locateFeedback={locateFeedback}
                  vulnerableLines={vulnerableLines}
                  codeFontSize={userPrefs?.codeFontSize ?? 13}
                  codeLineWrap={Boolean(userPrefs?.codeLineWrap)}
                  wireTrace={probeResult?.wire_trace || displayedResult?.wire_trace}
                  sinkVisualizerProps={{
                    mode: 'attack',
                    moduleKey: challengeSource?.module_key,
                    pageRef: selectedChallenge.dvwa_page_ref,
                    vulnerabilityType: selectedChallenge.vulnerability_type,
                    payload: payloadText,
                    stageGuide: challengeSource?.stage_guides?.[targetStage] || null,
                  }}
                  sourceTitle={
                    challengeSource?.module_key
                      ? `${targetMeta.rangeBadge} (${targetMeta.tierFilename(sourceTier)} · ${challengeSource.module_key})`
                      : `${targetMeta.rangeBadge} (${targetMeta.tierFilename(sourceTier)})`
                  }
                  emptySourceMessage={`No ${targetMeta.rangeBadge} ${targetMeta.tierFilename(sourceTier)} source mapped for this target.`}
                  lineConfirmText={`Line ${auditedLine}: Active vulnerable sink handling untrusted input.`}
                  lineMissText={`Line ${auditedLine}: Tracing tainted variable toward sink...`}
                />
              }
            />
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
                          <span className="text-[14px] font-bold text-[#111317]">
                            {ch.title}
                          </span>
                          <Badge variant={getDifficultyVariant(ch.difficulty)}>
                            {ch.difficulty}
                          </Badge>
                        </div>
                        <div className="text-xs text-[#4B5260] truncate">
                          {ch.vulnerability_type} ·{' '}
                          <span className="font-mono text-[#111317]">
                            {formatLabRoute(ch.dvwa_page_ref)}
                          </span>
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
            <h1 className="text-2xl font-bold text-[#111317] tracking-tight">Attempt History</h1>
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
                {attemptChallengeFilter !== 'all' &&
                  !challenges.some((ch) => String(ch.challenge_id) === attemptChallengeFilter) && (
                    <option value={attemptChallengeFilter}>
                      Challenge #{attemptChallengeFilter}
                    </option>
                  )}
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
              <Button variant="attacker" size="sm" onClick={() => setActiveTab('studio')}>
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
                                    openAttemptReplay(targetChallenge, item);
                                  }}
                                >
                                  <span>
                                    {(() => {
                                      const safe = resolveReplayTier(item);
                                      return safe === 'low' ? 'Replay' : `Replay · ${formatTierWord(safe)}`;
                                    })()}
                                  </span>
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
          subtitle={
            inspectedTarget
              ? formatLabRoute(inspectedTarget.dvwa_page_ref)
              : undefined
          }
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
                      const snapshot = inspectedAttempt;
                      setInspectedAttempt(null);
                      openAttemptReplay(inspectedTarget, snapshot);
                    }}
                  >
                    <span>{`Replay on ${formatTierWord(resolveReplayTier(inspectedAttempt))}`}</span>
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
  const isFocusLab = activeTab === 'studio' && !hasRouteIssue;
  const shellActiveTab = hasRouteIssue
    ? ''
    : activeTab === 'course_room' || (activeTab === 'studio' && activeCourseId)
      ? 'courses'
      : activeTab;

  return (
    <LearnerSidebarShell
      user={user}
      roleTheme="attacker"
      navItems={navItems}
      activeTab={shellActiveTab}
      onTabChange={setActiveTab}
      searchPlaceholder={searchPlaceholder}
      commandGroups={commandGroups}
      autoCollapse={isFocusLab || Boolean(activeCourseId && sidebarOpen)}
      railCollapsed={Boolean(userPrefs?.railCollapsed)}
      onToggleRail={(nextCollapsed) => {
        const target =
          typeof nextCollapsed === 'boolean' ? nextCollapsed : !userPrefs?.railCollapsed;
        setUserPrefs(saveUserPrefs(user, { railCollapsed: target }));
      }}
      keyboardShortcuts={userPrefs?.keyboardShortcuts !== false}
      onOpenHome={onOpenOverview}
      onSignOut={onSignOut}
    >
      {routeInfo.status === 'forbidden' ? (() => {
        const bridge = resolveCrossRoleBridgePath(location.pathname, user?.role);
        return (
          <RouteFeedback
            code={403}
            requestedPath={location.pathname}
            primaryLabel={bridge ? bridge.label : 'Back to Courses'}
            onPrimary={() => navigate(bridge ? bridge.path : '/courses', { replace: true })}
            secondaryLabel={bridge ? 'Back to Courses' : undefined}
            onSecondary={bridge ? () => navigate('/courses', { replace: true }) : undefined}
          />
        );
      })() : routeInfo.status === 'not_found' ? (
        <RouteFeedback
          code={404}
          requestedPath={location.pathname}
          primaryLabel="Back to Courses"
          onPrimary={() => navigate('/courses', { replace: true })}
        />
      ) : isInvalidChallengeRoute ? (
        <RouteFeedback
          code={404}
          title="Target Not Found"
          description={`No target module matches challenge #${urlChallengeId}. Select a valid target from your topic courses.`}
          requestedPath={location.pathname}
          primaryLabel="Back to Courses"
          onPrimary={() => navigate('/courses', { replace: true })}
        />
      ) : (
        <>
          {(activeTab === 'learn' || activeTab === 'courses' || activeTab === 'course_room') && (
            <CourseHub
              user={user}
              view={activeTab}
              courseId={routeInfo.courseId}
              codeFontSize={userPrefs?.codeFontSize}
              codeLineWrap={Boolean(userPrefs?.codeLineWrap)}
            />
          )}
          {activeTab === 'studio' && renderLabStudioTab()}
          {activeTab === 'attempts' && renderAttemptsTab()}
          {(activeTab === 'profile' || activeTab === 'settings') && (
            <div className="flex-1 lg:min-h-0 lg:overflow-y-auto">
              <Suspense fallback={<div className="p-6"><SkeletonRows rows={6} /></div>}>
                <AccountHubView
                  user={user}
                  stats={profileStats}
                  initialSubTab={activeTab === 'settings' ? 'settings' : 'profile'}
                  onSubTabChange={(sub) => {
                    if (sub === 'settings' && activeTab !== 'settings') {
                      navigate('/settings');
                    } else if (sub === 'profile' && activeTab !== 'profile') {
                      navigate('/profile');
                    }
                  }}
                  onUserUpdated={onUserUpdated}
                  onAccountDeleted={onAccountDeleted || onSignOut}
                  onSignOut={onSignOut}
                />
              </Suspense>
            </div>
          )}
        </>
      )}
      {mentorOpen && (
        <Suspense fallback={null}>
          <SocraticMentorDrawer
            open={mentorOpen}
            onClose={() => setMentorOpen(false)}
            role="attacker"
            challengeId={selectedChallenge?.challenge_id ?? null}
            challengeTitle={selectedChallenge?.title || ''}
            courseId={activeCourseId}
            courseTitle={focusCourseDetail?.title || ''}
            tier={targetStage}
            solvedOrVerified={Boolean(
              selectedChallenge &&
                attemptSummaryByChallenge.get(selectedChallenge.challenge_id)?.solvedTiers?.size > 0
            )}
            lastWireStatus={
              probeResult?.wire_trace?.status_code ??
              probeResult?.dvwa_http_status ??
              lastResult?.wire_trace?.status_code ??
              lastResult?.dvwa_http_status ??
              null
            }
            lastDiagnostic={(() => {
              const diag =
                probeResult?.diagnostic ||
                (lastResult && lastResult.challenge_id === selectedChallenge?.challenge_id
                  ? lastResult.diagnostic
                  : null);
              if (!diag) return null;
              if (typeof diag === 'string') return diag.slice(0, 300);
              return `${diag.headline || ''}: ${diag.observation || ''}`.trim().slice(0, 300);
            })()}
            autoPrompt={mentorAutoPrompt}
            autoPromptNonce={mentorAutoNonce}
            onJumpToSourceLine={(tierId, lineNum) => {
              setRightSubTab('source');
              if (tierId) setSourceTier(tierId);
              if (lineNum) setAuditedLine(lineNum);
              setMentorOpen(false);
            }}
          />
        </Suspense>
      )}
      <TactileToast toasts={toasts} onDismiss={dismissToast} />
    </LearnerSidebarShell>
  );
}
