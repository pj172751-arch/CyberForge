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
  Compass,
  Cube,
  Gear,
  ShieldCheck,
  ShieldWarning,
  SlidersHorizontal,
  Trophy,
  User,
  Warning,
  X,
} from '@phosphor-icons/react';
import { apiFetch } from '../../shared/api/client';
import {
  applyCalmMotionPreference,
  getLastCourse,
  getUserPrefs,
  PREFS_UPDATED_EVENT,
  saveUserPrefs,
  setLastLab,
} from '../../shared/api/sessionSync';
import {
  fetchCurriculumRoadmap,
  locateChallengeSink,
} from '../../public/api/learnerApi';
import {
  formatTargetMeta,
  formatUtcTimestamp,
  getDifficultyVariant,
} from '../../shared/utils/formatters';
import {
  buildLabSearch,
  classifyPublicPath,
  coursePath,
  defenderPathForTab,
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
import { ButtonToProgress, TabPillGlide } from '../ui/microSpells';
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
const SocraticMentorDrawer = lazy(() => import('../../public/learning/SocraticMentorDrawer'));
import StudioDarkroomPane from '../../public/learning/StudioDarkroomPane';
import {
  computePostSolveNext,
  findNextTrackChallenge,
  formatLabRoute,
  getRemediationGuidance,
  inferCourseIdForChallenge,
  SECURITY_LEVELS,
} from '../../public/learning/learningUtils';
import {
  useCourseCatalog,
  useCourseDetail,
  useFocusSidebarOpen,
} from '../../public/learning/useCourseData';

const LEVEL_BADGE_VARIANT = { low: 'red', medium: 'amber', high: 'cobalt', impossible: 'green' };
const HARDENING_STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'unverified', label: 'Unverified' },
  { id: 'verified', label: 'Verified' },
];
const ALLOWED_DEFENDER_RETURNS = new Set(['/alerts', '/defenses']);
const VALID_DEFENSE_VERIFIED = new Set(['all', 'verified', 'unverified']);
const VALID_DEFENSE_LEVELS = new Set(['all', 'low', 'medium', 'high', 'impossible']);
const VALID_ALERT_TYPES = new Set(['all', 'EXPLOIT', 'DEFENSE']);
const formatTierWord = (t) => {
  const s = String(t || 'low').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const clampDefenderReplayTier = (rawTier, allowImpossible = false) => {
  const raw = String(rawTier || 'low').trim().toLowerCase();
  if (!DEFENDER_TIER_SET.has(raw)) return 'low';
  return raw === 'impossible' && !allowImpossible ? 'high' : raw;
};
const DEFENSE_VERIFIED_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'verified', label: 'Verified' },
  { id: 'unverified', label: 'Unverified' },
];
const ALERT_TYPE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'EXPLOIT', label: 'Exploits' },
  { id: 'DEFENSE', label: 'Defenses' },
];
const PAGE_SIZE = 8;

const DEFENDER_TIER_SET = new Set(['low', 'medium', 'high', 'impossible']);
const readInitialDefenderTier = (s) => {
  const raw = String(new URLSearchParams(s || '').get('tier') || '').trim().toLowerCase();
  return DEFENDER_TIER_SET.has(raw) ? raw : '';
};
const buildDefenderLabSearch = (tier, courseId = null) =>
  buildLabSearch({ tier, courseId, tiers: DEFENDER_TIER_SET });
const getLevelBadgeVariant = (level) => LEVEL_BADGE_VARIANT[(level || '').trim().toLowerCase()] || 'neutral';
const getAlertBadgeVariant = (alertType) => {
  const upper = String(alertType || '').toUpperCase();
  return upper.includes('EXPLOIT') || upper.includes('RECON') ? 'red' : upper.includes('DEFENSE') || upper.includes('VERIFIED') ? 'green' : 'amber';
};
let nextDefenderToastId = 0;
const findInitialTarget = (list, defs) => {
  if (!Array.isArray(list) || !list.length) return null;
  const ids = new Set((defs || []).filter((i) => i.verified).map((i) => i.challenge_id));
  return list.find((ch) => !ids.has(ch.challenge_id)) || list[0];
};
const initialLevelForChallenge = (id, defs) => (defs || []).find((d) => d.challenge_id === id)?.security_level_applied || 'low';

export default function DefenderConsole({
  user,
  onSignOut,
  onOpenOverview,
  onUserUpdated,
  onAccountDeleted,
}) {
  const defenderId = user?.id;
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const routeInfo = useMemo(
    () => classifyPublicPath(location.pathname, 'defender'),
    [location.pathname]
  );
  const activeTab = routeInfo.tab;
  const urlChallengeId = routeInfo.challengeId;
  const urlCourseId = useMemo(() => getLabCourseQuery(location.search), [location.search]);
  const initialUrlChallengeIdRef = useRef(urlChallengeId);
  const skipNextUrlResetRef = useRef(null);
  const initialUrlTierRef = useRef(readInitialDefenderTier(location.search));

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [defensesPage, setDefensesPage] = useState(1);
  const [alertsPage, setAlertsPage] = useState(1);

  const rawDefVerified =
    activeTab === 'defenses' ? String(searchParams.get('verified') || '').trim().toLowerCase() : '';
  const defenseVerifiedFilter = VALID_DEFENSE_VERIFIED.has(rawDefVerified)
    ? rawDefVerified
    : 'all';
  const rawDefLevel =
    activeTab === 'defenses' ? String(searchParams.get('level') || '').trim().toLowerCase() : '';
  const defenseLevelFilter = VALID_DEFENSE_LEVELS.has(rawDefLevel) ? rawDefLevel : 'all';
  const rawAlertType =
    activeTab === 'alerts' ? String(searchParams.get('type') || '').trim().toUpperCase() : '';
  const alertTypeFilter = VALID_ALERT_TYPES.has(rawAlertType) ? rawAlertType : 'all';

  const setDefenseVerifiedFilter = useCallback(
    (nextVal) => {
      const safe = VALID_DEFENSE_VERIFIED.has(nextVal) ? nextVal : 'all';
      const next = new URLSearchParams(searchParams);
      if (safe === 'all') next.delete('verified');
      else next.set('verified', safe);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const setDefenseLevelFilter = useCallback(
    (nextVal) => {
      const safe = VALID_DEFENSE_LEVELS.has(nextVal) ? nextVal : 'all';
      const next = new URLSearchParams(searchParams);
      if (safe === 'all') next.delete('level');
      else next.set('level', safe);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const setAlertTypeFilter = useCallback(
    (nextVal) => {
      const safe = nextVal === 'all' ? 'all' : String(nextVal || '').toUpperCase();
      const valid = VALID_ALERT_TYPES.has(safe) ? safe : 'all';
      const next = new URLSearchParams(searchParams);
      if (valid === 'all') next.delete('type');
      else next.set('type', valid);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const [tracks, setTracks] = useState([]);
  const [roadmap, setRoadmap] = useState(null);
  const [challenges, setChallenges] = useState([]);
  const [defenses, setDefenses] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(() => Boolean(defenderId));
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [selectedChallengeId, setSelectedChallengeId] = useState(null);
  const [leftSubTab, setLeftSubTab] = useState('brief');
  const [rightSubTab, setRightSubTab] = useState('source');
  const [sourceTier, setSourceTier] = useState(() => readInitialDefenderTier(location.search) || 'low');
  const [diagnosedLine, setDiagnosedLine] = useState(null);
  const [jumpContext, setJumpContext] = useState(null);
  const [transferViewedByChallenge, setTransferViewedByChallenge] = useState({});
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [sourceState, setSourceState] = useState({ challengeId: null, data: null });
  const [selectedPatchOptionId, setSelectedPatchOptionId] = useState(null);
  const [selectedLevel, setSelectedLevel] = useState(() => readInitialDefenderTier(location.search) || 'low');
  const [userPrefs, setUserPrefs] = useState(() => getUserPrefs(user));
  const [dragSplitRatio, setDragSplitRatio] = useState(null);
  const compactTables = Boolean(userPrefs?.compactTables);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitErrorVariant, setSubmitErrorVariant] = useState('error');
  const [lastResult, setLastResult] = useState(null);
  const [inspectedDefense, setInspectedDefense] = useState(null);
  const [inspectedAlert, setInspectedAlert] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useFocusSidebarOpen(user);
  const [mentorOpen, setMentorOpen] = useState(false);
  const [mentorAutoPrompt, setMentorAutoPrompt] = useState(null);
  const [mentorAutoNonce, setMentorAutoNonce] = useState(0);
  const [sourceFetchNonce, setSourceFetchNonce] = useState(0);
  const [locatingLine, setLocatingLine] = useState(false);
  const [locateFeedback, setLocateFeedback] = useState(null);

  const { courses: focusCatalog } = useCourseCatalog(
    activeTab === 'remediate' || activeTab === 'defenses' || activeTab === 'alerts'
  );

  useEffect(() => {
    if (loading || (activeTab !== 'defenses' && activeTab !== 'alerts')) return;
    const next = new URLSearchParams(searchParams);
    let dirty = false;
    if (activeTab === 'defenses') {
      if (searchParams.has('verified')) {
        const raw = String(searchParams.get('verified') || '').trim().toLowerCase();
        if (!VALID_DEFENSE_VERIFIED.has(raw) || raw === 'all') {
          next.delete('verified');
          dirty = true;
        }
      }
      if (searchParams.has('level')) {
        const raw = String(searchParams.get('level') || '').trim().toLowerCase();
        if (!VALID_DEFENSE_LEVELS.has(raw) || raw === 'all') {
          next.delete('level');
          dirty = true;
        }
      }
    } else if (activeTab === 'alerts' && searchParams.has('type')) {
      const raw = String(searchParams.get('type') || '').trim().toUpperCase();
      if (!VALID_ALERT_TYPES.has(raw) || raw === 'ALL') {
        next.delete('type');
        dirty = true;
      }
    }
    if (dirty) setSearchParams(next, { replace: true });
  }, [activeTab, loading, searchParams, setSearchParams]);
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
    activeTab === 'remediate' ? activeCourseId : null
  );

  useEffect(() => {
    const syncPrefs = () => {
      const next = getUserPrefs(user);
      setUserPrefs(next);
      applyCalmMotionPreference(Boolean(next?.calmMotion));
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
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setSourceState({ challengeId: selectedChallengeId, data: null });
      });

    return () => controller.abort();
  }, [selectedChallengeId, sourceFetchNonce]);

  const sourceLoading =
    Boolean(selectedChallengeId) && sourceState.challengeId !== selectedChallengeId;
  const challengeSource =
    selectedChallengeId && sourceState.challengeId === selectedChallengeId ? sourceState.data : null;

  const pushToast = useCallback((variant, title, message) => {
    nextDefenderToastId += 1;
    const id = `def-toast-${nextDefenderToastId}`;
    setToasts((prev) => [...prev, { id, variant, title, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    if (!defenderId) return undefined;
    let cancelled = false;

    async function fetchInitial() {
      try {
        const [challengeList, defenseList, trackList, alertList, roadmapData] = await Promise.all([
          apiFetch('/api/challenges'),
          apiFetch(`/api/defenses?defender_id=${encodeURIComponent(defenderId)}`),
          apiFetch('/api/tracks').catch(() => []),
          apiFetch('/api/alerts?limit=100').catch(() => []),
          fetchCurriculumRoadmap().catch(() => null),
        ]);
        if (!cancelled) {
          const nextChallenges = Array.isArray(challengeList) ? challengeList : [];
          const nextDefenses = Array.isArray(defenseList) ? defenseList : [];
          setTracks(Array.isArray(trackList) ? trackList : []);
          setAlerts(Array.isArray(alertList) ? alertList : []);
          if (roadmapData) setRoadmap(roadmapData);
          setChallenges(nextChallenges);
          setDefenses(nextDefenses);
          const explicitUrlTier = initialUrlTierRef.current;
          const deepLinkId = initialUrlChallengeIdRef.current;
          const deepLinkMatch = deepLinkId
            ? nextChallenges.find((ch) => String(ch.challenge_id) === String(deepLinkId))
            : null;
          if (deepLinkMatch) {
            setSelectedChallengeId(deepLinkMatch.challenge_id);
            setSelectedLevel(
              explicitUrlTier || initialLevelForChallenge(deepLinkMatch.challenge_id, nextDefenses)
            );
          } else if (!deepLinkId) {
            const initialTarget = findInitialTarget(nextChallenges, nextDefenses);
            if (initialTarget) {
              setSelectedChallengeId((prev) => prev ?? initialTarget.challenge_id);
              if (!explicitUrlTier) {
                setSelectedLevel(initialLevelForChallenge(initialTarget.challenge_id, nextDefenses));
              }
            }
          }
          setLoadError('');
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err.message || 'Unable to load assigned challenges and defenses.');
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
  }, [defenderId]);

  const loadData = useCallback(
    async ({ silent = false } = {}) => {
      if (!defenderId) return;
      setRefreshing(true);
      setLoadError('');
      try {
        const [challengeList, defenseList, trackList, alertList, roadmapData] = await Promise.all([
          apiFetch('/api/challenges'),
          apiFetch(`/api/defenses?defender_id=${encodeURIComponent(defenderId)}`),
          apiFetch('/api/tracks').catch(() => []),
          apiFetch('/api/alerts?limit=100').catch(() => []),
          fetchCurriculumRoadmap().catch(() => null),
        ]);
        const nextChallenges = Array.isArray(challengeList) ? challengeList : [];
        const nextDefenses = Array.isArray(defenseList) ? defenseList : [];
        setTracks(Array.isArray(trackList) ? trackList : []);
        setAlerts(Array.isArray(alertList) ? alertList : []);
        if (roadmapData) setRoadmap(roadmapData);
        setChallenges(nextChallenges);
        setDefenses(nextDefenses);
        setSelectedChallengeId((prev) => {
          if (prev && nextChallenges.some((ch) => ch.challenge_id === prev)) return prev;
          return findInitialTarget(nextChallenges, nextDefenses)?.challenge_id ?? null;
        });
        if (!silent) {
          pushToast('info', 'Posture synced', 'Loaded latest range targets, defenses, and SOC alerts.');
        }
      } catch (err) {
        setLoadError(err.message || 'Unable to load assigned challenges and defenses.');
      } finally {
        setRefreshing(false);
      }
    },
    [defenderId, pushToast]
  );

  const defenseSummaryByChallenge = useMemo(() => {
    const map = new Map();
    for (const def of defenses) {
      const prev = map.get(def.challenge_id);
      if (!prev) {
        map.set(def.challenge_id, {
          count: 1,
          verified: Boolean(def.verified),
          latest: def,
        });
      } else {
        map.set(def.challenge_id, {
          count: prev.count + 1,
          verified: prev.verified || Boolean(def.verified),
          latest: prev.latest,
        });
      }
    }
    return map;
  }, [defenses]);

  const setActiveTab = useCallback(
    (nextTab) => {
      const targetPath = defenderPathForTab(
        nextTab,
        nextTab === 'remediate' ? selectedChallengeId : null
      );
      const search =
        nextTab === 'remediate'
          ? buildDefenderLabSearch(selectedLevel, activeCourseId)
          : '';
      const nextFull = `${targetPath}${search}`;
      if (`${location.pathname}${location.search}` !== nextFull) {
        navigate(nextFull);
      }
    },
    [navigate, location.pathname, location.search, selectedChallengeId, selectedLevel, activeCourseId]
  );

  const resetTargetViewState = useCallback(
    (chId, nextLvl, nextSourceTier) => {
      setLeftSubTab('brief');
      setRightSubTab('source');
      setSourceTier(nextSourceTier);
      setDiagnosedLine(null);
      setLocateFeedback(null);
      setSelectedChallengeId(chId);
      setSelectedLevel(nextLvl);
      setSelectedPatchOptionId(null);
      setSubmitError('');
      setLastResult(null);
    },
    []
  );

  const selectChallenge = useCallback(
    (challenge, { courseId, initialTier, initialSubTab, incidentContext = null } = {}) => {
      if (!challenge) return;
      const resolvedCourseId =
        courseId !== undefined
          ? courseId
          : activeCourseId &&
              focusCourseDetail?.linked_labs?.some(
                (l) => String(l.challenge_id) === String(challenge.challenge_id)
              )
            ? activeCourseId
            : inferCourseIdForChallenge(focusCatalog, challenge) || null;
      const summary = defenseSummaryByChallenge.get(challenge.challenge_id);
      const isVerified = Boolean(incidentContext?.allowImpossible ?? summary?.verified);
      const nextTier = clampDefenderReplayTier(
        initialTier || summary?.latest?.security_level_applied || 'low',
        isVerified
      );
      const nextSourceTier = isVerified || nextTier !== 'impossible' ? nextTier : 'low';
      resetTargetViewState(challenge.challenge_id, nextTier, nextSourceTier);
      if (initialSubTab === 'remediate') {
        setLeftSubTab('remediate');
      }
      setJumpContext(
        incidentContext && ALLOWED_DEFENDER_RETURNS.has(incidentContext.returnFrom)
          ? { ...incidentContext, challengeId: challenge.challenge_id }
          : null
      );
      skipNextUrlResetRef.current = String(challenge.challenge_id);
      const targetPath = `/remediate/${challenge.challenge_id}${buildDefenderLabSearch(nextTier, resolvedCourseId)}`;
      if (`${location.pathname}${location.search}` !== targetPath) navigate(targetPath);
    },
    [defenseSummaryByChallenge, navigate, location.pathname, location.search, activeCourseId, focusCourseDetail, focusCatalog, resetTargetViewState]
  );

  const openDefenseReverify = useCallback(
    (challenge, defense) => {
      if (!challenge || !defense) return;
      const safeTier = clampDefenderReplayTier(
        defense.security_level_applied,
        Boolean(defense.verified)
      );
      const qs = new URLSearchParams();
      if (defenseVerifiedFilter !== 'all' && VALID_DEFENSE_VERIFIED.has(defenseVerifiedFilter)) {
        qs.set('verified', defenseVerifiedFilter);
      }
      if (defenseLevelFilter !== 'all' && VALID_DEFENSE_LEVELS.has(defenseLevelFilter)) {
        qs.set('level', defenseLevelFilter);
      }
      const returnSearch = qs.toString() ? `?${qs.toString()}` : '';
      selectChallenge(challenge, {
        initialTier: safeTier,
        initialSubTab: 'remediate',
        incidentContext: {
          returnFrom: '/defenses',
          returnSearch,
          allowImpossible: Boolean(defense.verified),
          badge: `Defense #${defense.defense_id}`,
          summary: `Loaded ${safeTier.toUpperCase()} tier · verify when ready`,
        },
      });
    },
    [selectChallenge, defenseVerifiedFilter, defenseLevelFilter]
  );

  const openAlertInvestigate = useCallback(
    (challenge, alert) => {
      if (!challenge || !alert) return;
      const qs = new URLSearchParams();
      if (alertTypeFilter !== 'all' && VALID_ALERT_TYPES.has(alertTypeFilter)) {
        qs.set('type', alertTypeFilter);
      }
      const returnSearch = qs.toString() ? `?${qs.toString()}` : '';
      selectChallenge(challenge, {
        incidentContext: {
          returnFrom: '/alerts',
          returnSearch,
          badge: `Investigating Alert #${alert.alert_id}`,
          summary: String(alert.message || alert.alert_type || '').slice(0, 110),
        },
      });
    },
    [selectChallenge, alertTypeFilter]
  );

  const isInvalidChallengeRoute = useMemo(
    () =>
      !loading &&
      challenges.length > 0 &&
      routeInfo.status === 'ok' &&
      activeTab === 'remediate' &&
      Boolean(urlChallengeId) &&
      !challenges.some((ch) => String(ch.challenge_id) === String(urlChallengeId)),
    [loading, challenges, routeInfo.status, activeTab, urlChallengeId]
  );

  useEffect(() => {
    if (
      loading ||
      routeInfo.status !== 'ok' ||
      activeTab !== 'remediate' ||
      challenges.length === 0
    ) {
      return undefined;
    }
    if (!urlChallengeId) {
      if (selectedChallengeId) {
        navigate(
          `${defenderPathForTab('remediate', selectedChallengeId)}${buildDefenderLabSearch(selectedLevel, activeCourseId)}`,
          { replace: true }
        );
        return undefined;
      }
      const fallbackTarget = findInitialTarget(challenges, defenses);
      if (fallbackTarget) {
        const nextLvl = initialLevelForChallenge(fallbackTarget.challenge_id, defenses);
        let cancelled = false;
        Promise.resolve().then(() => {
          if (cancelled) return;
          setSelectedChallengeId(fallbackTarget.challenge_id);
          setSelectedLevel(nextLvl);
        });
        navigate(
          `${defenderPathForTab('remediate', fallbackTarget.challenge_id)}${buildDefenderLabSearch(nextLvl, activeCourseId)}`,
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
      const summary = defenseSummaryByChallenge.get(matched.challenge_id);
      const current = summary?.latest?.security_level_applied;
      const urlTier = readInitialDefenderTier(location.search);
      const nextLvl = urlTier || current || 'low';
      setJumpContext(null);
      resetTargetViewState(matched.challenge_id, nextLvl, nextLvl);
    });
    return () => {
      cancelled = true;
    };
  }, [loading, routeInfo.status, activeTab, urlChallengeId, selectedChallengeId, challenges, defenses, defenseSummaryByChallenge, navigate, location.search, selectedLevel, activeCourseId, resetTargetViewState]);

  const stats = useMemo(() => {
    let verifiedCount = 0;
    const tierCounts = { none: 0, low: 0, medium: 0, high: 0, impossible: 0 };

    for (const ch of challenges) {
      const summary = defenseSummaryByChallenge.get(ch.challenge_id);
      if (summary?.verified) verifiedCount += 1;
      const tier = (summary?.latest?.security_level_applied || 'none').toLowerCase();
      if (Object.hasOwn(tierCounts, tier)) {
        tierCounts[tier] += 1;
      } else {
        tierCounts.none += 1;
      }
    }

    const pendingCount = Math.max(0, challenges.length - verifiedCount);
    const totalScore = defenses.reduce((sum, item) => sum + (Number(item.score_earned) || 0), 0);
    const verifiedSubmissions = defenses.filter((item) => item.verified).length;
    const pctVerified = challenges.length > 0 ? Math.round((verifiedCount / challenges.length) * 100) : 0;

    return {
      assigned: challenges.length,
      verified: verifiedCount,
      pending: pendingCount,
      totalScore,
      verifiedSubmissions,
      unverifiedSubmissions: Math.max(0, defenses.length - verifiedSubmissions),
      pctVerified,
      tierCounts,
    };
  }, [challenges, defenses, defenseSummaryByChallenge]);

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
      const summary = defenseSummaryByChallenge.get(ch.challenge_id);
      const currentLevel = (summary?.latest?.security_level_applied || 'none').toLowerCase();

      if (categoryFilter !== 'all' && (ch.vulnerability_type || '').trim() !== categoryFilter) {
        return false;
      }
      if (levelFilter !== 'all' && currentLevel !== levelFilter) {
        return false;
      }
      if (statusFilter === 'verified' && !summary?.verified) return false;
      if (statusFilter === 'unverified' && (!summary || summary.verified)) return false;
      if (statusFilter === 'pending' && summary?.count > 0) return false;

      if (!q) return true;
      return (
        (ch.title || '').toLowerCase().includes(q) ||
        (ch.vulnerability_type || '').toLowerCase().includes(q) ||
        (ch.difficulty || '').toLowerCase().includes(q) ||
        (ch.dvwa_page_ref || '').toLowerCase().includes(q) ||
        currentLevel.includes(q)
      );
    });
  }, [challenges, categoryFilter, levelFilter, statusFilter, searchQuery, defenseSummaryByChallenge]);

  const filteredDefenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return defenses.filter((item) => {
      if (defenseVerifiedFilter === 'verified' && !item.verified) return false;
      if (defenseVerifiedFilter === 'unverified' && item.verified) return false;
      if (
        defenseLevelFilter !== 'all' &&
        (item.security_level_applied || '').toLowerCase() !== defenseLevelFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (item.challenge_title || '').toLowerCase().includes(q) ||
        (item.security_level_applied || '').toLowerCase().includes(q) ||
        String(item.defense_id).includes(q)
      );
    });
  }, [defenses, defenseVerifiedFilter, defenseLevelFilter, searchQuery]);

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter((al) => {
      const typeUpper = String(al.alert_type || '').toUpperCase();
      if (alertTypeFilter !== 'all' && !typeUpper.includes(alertTypeFilter)) {
        return false;
      }
      if (!q) return true;
      const targetCh = challenges.find((ch) => ch.challenge_id === al.challenge_id);
      return (
        (al.alert_type || '').toLowerCase().includes(q) ||
        (al.message || '').toLowerCase().includes(q) ||
        (targetCh?.title || '').toLowerCase().includes(q) ||
        String(al.alert_id).includes(q)
      );
    });
  }, [alerts, alertTypeFilter, searchQuery, challenges]);

  const totalDefensePages = Math.max(1, Math.ceil(filteredDefenses.length / PAGE_SIZE));
  const safeDefensePage = Math.min(Math.max(1, defensesPage), totalDefensePages);
  const pagedDefenses = useMemo(() => {
    const start = (safeDefensePage - 1) * PAGE_SIZE;
    return filteredDefenses.slice(start, start + PAGE_SIZE);
  }, [filteredDefenses, safeDefensePage]);

  const totalAlertPages = Math.max(1, Math.ceil(filteredAlerts.length / PAGE_SIZE));
  const safeAlertPage = Math.min(Math.max(1, alertsPage), totalAlertPages);
  const pagedAlerts = useMemo(() => {
    const start = (safeAlertPage - 1) * PAGE_SIZE;
    return filteredAlerts.slice(start, start + PAGE_SIZE);
  }, [filteredAlerts, safeAlertPage]);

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
      'defender',
      visibleTitle
    );
  }, [location.pathname, selectedChallenge?.title, isInvalidChallengeRoute]);

  useEffect(() => {
    if (
      !user?.id ||
      routeInfo.status !== 'ok' ||
      activeTab !== 'remediate' ||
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
      path: `${defenderPathForTab('remediate', selectedChallenge.challenge_id)}${buildDefenderLabSearch(selectedLevel, activeCourseId)}`,
    });
  }, [
    user,
    routeInfo.status,
    activeTab,
    selectedChallenge,
    challengeSource?.module_key,
    isInvalidChallengeRoute,
    selectedLevel,
    activeCourseId,
  ]);

  const handleSelectNextPending = useCallback(() => {
    const nextPending =
      findNextTrackChallenge({
        challenges,
        roadmap,
        tracks,
        lastCourseId: getLastCourse(user),
        selectedChallengeId,
        isDone: (id) => Boolean(defenseSummaryByChallenge.get(id)?.verified),
      }) || challenges[0];
    if (nextPending) selectChallenge(nextPending);
  }, [challenges, roadmap, tracks, user, selectedChallengeId, defenseSummaryByChallenge, selectChallenge]);

  function resetTargetFilters() {
    setCategoryFilter('all');
    setLevelFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  }

  async function handleLocateSink(lineNum) {
    if (!selectedChallenge) return;
    setDiagnosedLine(lineNum);
    if (sourceTier !== 'low' || locatingLine) return;
    setLocatingLine(true);
    try {
      const res = await locateChallengeSink(selectedChallenge.challenge_id, lineNum);
      setLocateFeedback(res);
      if (res?.correct || res?.sink_located) {
        setSourceFetchNonce((n) => n + 1);
        pushToast('success', 'Gate 1 Passed', res.feedback || `Tainted sink located at line ${lineNum}.`);
      }
    } catch (err) {
      pushToast('error', 'Line Audit Failed', err.message || 'Unable to verify sink line.');
    } finally {
      setLocatingLine(false);
    }
  }

  function handleAskTutorWhyFailed(diag) {
    const headline = diag?.headline || 'defense verification failed';
    setMentorAutoPrompt(
      `Why did my ${selectedLevel.toUpperCase()} tier defense fail verification? Diagnostic: ${headline}. Point me to the exact source line to harden.`
    );
    setMentorAutoNonce((n) => n + 1);
    setMentorOpen(true);
  }

  function handleOpenPostSolveDebrief() {
    setLeftSubTab('incidents');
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
        isLabDone: (cid) => Boolean(defenseSummaryByChallenge.get(cid)?.verified),
        fallbackLabel: 'Next Target',
      }),
    [focusCatalog, activeCourseId, selectedChallengeId, defenseSummaryByChallenge]
  );

  function handlePostSolveNext() {
    if (postSolveCourseNext.kind === 'next_lab' && postSolveCourseNext.lab) {
      const matched = challenges.find((c) => c.challenge_id === postSolveCourseNext.lab.challenge_id);
      if (matched) {
        selectChallenge(matched, { courseId: postSolveCourseNext.courseId });
      } else {
        navigate(
          `/remediate/${postSolveCourseNext.lab.challenge_id}${buildDefenderLabSearch('low', postSolveCourseNext.courseId)}`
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
    handleSelectNextPending();
  }

  function handleTierChange(nextLvl) {
    setSelectedLevel(nextLvl);
    setSourceTier(nextLvl);
    if (activeTab === 'remediate' && selectedChallengeId) {
      navigate(
        `${defenderPathForTab('remediate', selectedChallengeId)}${buildDefenderLabSearch(nextLvl, activeCourseId)}`,
        { replace: true }
      );
    }
  }

  async function submitDefenseLevel(levelToApply) {
    if (!selectedChallenge || !defenderId || submitting) return;
    const targetLevel = levelToApply || selectedLevel;

    setSubmitting(true);
    setSubmitError('');
    setSubmitErrorVariant('error');
    try {
      const response = await apiFetch('/api/defenses', {
        method: 'POST',
        body: {
          defender_id: defenderId,
          challenge_id: selectedChallenge.challenge_id,
          security_level_applied: targetLevel,
          patch_option_id: selectedPatchOptionId || null,
          located_line: diagnosedLine || null,
        },
      });
      setLastResult(response);
      setDefenses((prev) => [response, ...prev]);
      setLeftSubTab('remediate');
      setSourceFetchNonce((n) => n + 1);
      const safeLabel = selectedChallenge.title;
      if (response.verified) {
        pushToast(
          'success',
          `Patch verified (+${response.score_earned} pts)`,
          `${safeLabel} hardened to ${response.security_level_applied}.`
        );
      } else {
        pushToast(
          'info',
          `Tier '${response.security_level_applied}' active (+${response.score_earned} pts)`,
          'Replay matrix breached or remediation gate pending. Review diagnostics below.'
        );
      }
    } catch (err) {
      const isBusy = err?.status === 429;
      setSubmitErrorVariant(isBusy ? 'warning' : 'error');
      setSubmitError(err.message || 'Failed to apply defense configuration.');
      pushToast(
        isBusy ? 'info' : 'error',
        isBusy ? 'Lab Busy: Retry Shortly' : 'Defense failed',
        err.message || 'Unable to apply security tier.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmitDefense(event) {
    if (event) event.preventDefault();
    submitDefenseLevel(selectedLevel);
  }

  const navItems = useMemo(
    () => [
      { id: 'learn', label: 'Learn', icon: Compass },
      { id: 'courses', label: 'Courses', icon: BookOpen },
      { id: 'defenses', label: 'Progress', icon: ClockCounterClockwise, badge: defenses.length },
      { id: 'alerts', label: 'Alerts', icon: Warning, badge: alerts.length },
    ],
    [defenses.length, alerts.length]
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
        id: 'action-next-pending',
        label: 'Harden Next Pending Target',
        hint: 'Jump to next unverified module in Remediate Studio',
        icon: ShieldWarning,
        onSelect: handleSelectNextPending,
      },
      {
        id: 'action-refresh',
        label: 'Refresh Workspace',
        hint: 'Reload your latest labs, defenses, and alerts',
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

    const targetItems = challenges.map((ch) => {
      const current = defenseSummaryByChallenge.get(ch.challenge_id)?.latest?.security_level_applied;
      return {
        id: `target-${ch.challenge_id}`,
        label: ch.title,
        hint: `${ch.vulnerability_type} · Current: ${current || 'none'}`,
        icon: ShieldCheck,
        onSelect: () => selectChallenge(ch),
      };
    });

    return [
      { heading: 'Console Views', items: viewItems },
      { heading: 'Quick Actions', items: actionItems },
      { heading: 'Assigned Targets', items: targetItems },
    ];
  }, [
    navItems,
    challenges,
    defenseSummaryByChallenge,
    handleSelectNextPending,
    loadData,
    onOpenOverview,
    selectChallenge,
    setActiveTab,
  ]);

  const profileStats = [
    { label: 'Assigned', value: stats.assigned, detail: `${categories.length} vulnerability classes`, icon: ShieldCheck },
    { label: 'Verified', value: stats.verified, detail: `${stats.pctVerified}% hardened`, icon: CheckCircle, accent: 'green' },
    { label: 'Pending', value: stats.pending, detail: 'Awaiting verified remediation', icon: ShieldWarning, accent: 'amber' },
    { label: 'Total Score', value: stats.totalScore, detail: '150 pts per verified fix', icon: Trophy, accent: 'blue' },
  ];

  const hasActiveTargetFilters =
    categoryFilter !== 'all' ||
    levelFilter !== 'all' ||
    statusFilter !== 'all' ||
    Boolean(searchQuery);

  const searchPlaceholder =
    activeTab === 'defenses'
      ? 'Filter defenses by challenge or security tier...'
      : activeTab === 'alerts'
        ? 'Filter SOC alerts by message, type, or module...'
        : 'Search assigned targets by title, class, or tier...';

  function renderRemediateStudioTab() {
    const activeSummary = selectedChallenge
      ? defenseSummaryByChallenge.get(selectedChallenge.challenge_id)
      : null;
    const currentApplied = activeSummary?.latest?.security_level_applied || null;
    const displayedResult =
      lastResult && selectedChallenge && lastResult.challenge_id === selectedChallenge.challenge_id
        ? lastResult
        : null;
    const guidance = selectedChallenge
      ? getRemediationGuidance(selectedChallenge.vulnerability_type)
      : [];
    const patchQuiz = challengeSource?.patch_quiz;
    const patchOptions = Array.isArray(patchQuiz?.options) ? patchQuiz.options : [];
    const hasPatchQuiz = patchOptions.length > 0;
    const selectedPatchOption =
      patchOptions.find((opt) => opt.id === selectedPatchOptionId) || null;
    const activeLevelMeta =
      SECURITY_LEVELS.find((lvl) => lvl.value === selectedLevel) || SECURITY_LEVELS[0];
    const vulnerableLines = Array.isArray(challengeSource?.vulnerable_lines)
      ? challengeSource.vulnerable_lines
      : [];
    const afterLevel =
      displayedResult?.dvwa_security_level ||
      displayedResult?.security_level_applied ||
      selectedLevel;
    const beforeExploited = displayedResult?.baseline_before
      ? Boolean(displayedResult.baseline_before.exploited)
      : true;
    const targetMeta = formatTargetMeta(selectedChallenge, challengeSource);
    const tierLabels = challengeSource?.tier_labels || null;
    const activeLevelLabel = tierLabels?.[selectedLevel] || activeLevelMeta.label;
    const currentAppliedLabel = currentApplied
      ? tierLabels?.[currentApplied] || currentApplied
      : 'none';
    const beforeTierLabel = tierLabels?.low || 'low';
    const afterTierLabel = tierLabels?.[afterLevel] || afterLevel;
    const activeSourceCode = challengeSource?.source_available
      ? challengeSource?.sources_by_tier?.[sourceTier] ||
        (sourceTier === 'low' ? challengeSource?.vulnerable_code : '') ||
        (sourceTier === 'impossible' ? challengeSource?.hardened_code : '')
      : '';
    const socIncidents = alerts
      .filter((al) => {
        if (!selectedChallenge) return true;
        return al.challenge_id === selectedChallenge.challenge_id || String(al.alert_type || '').toUpperCase().includes('EXPLOIT');
      })
      .slice(0, 6);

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
          role="defender"
          courseDetail={focusCourseDetail}
          courseId={activeCourseId}
          moduleLabel={
            challengeSource?.owasp_category ||
            selectedChallenge?.vulnerability_type ||
            ''
          }
          tiers={SECURITY_LEVELS.map((lvl) => ({
            id: lvl.value,
            label: tierLabels?.[lvl.value] || lvl.label,
          }))}
          activeTier={selectedLevel}
          onTierChange={handleTierChange}
          showSidebarToggle={Boolean(activeCourseId)}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          hintsOpen={leftSubTab === 'quiz'}
          hintsLabel="Patch Audit"
          onToggleHints={() => setLeftSubTab((prev) => (prev === 'quiz' ? 'remediate' : 'quiz'))}
          mentorOpen={mentorOpen}
          onToggleMentor={() => setMentorOpen((prev) => !prev)}
          hintsSummary={{
            title: `3-Gate Posture · ${activeLevelLabel}`,
            badge: selectedPatchOption ? 'Quiz Ready' : 'Quiz Pending',
            body:
              guidance[0] ||
              '1. Locate sink line -> 2. Select secure fix in Patch Audit -> 3. Apply & Verify live replay.',
            actionLabel: 'Open Patch Audit',
          }}
          onBack={() =>
            navigate(activeCourseId ? coursePath(activeCourseId) : '/courses')
          }
        />

        {loading ? (
          <SkeletonRows rows={6} columns={4} />
        ) : !selectedChallenge ? (
          <EmptyState
            icon={ShieldCheck}
            title="Select an assigned target"
            description="Choose a challenge from your topic course or Command Palette (Ctrl+K) to audit handler code and verify hardening."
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
                      courseId: activeCourseId,
                    });
                  } else if (lab?.challenge_id) {
                    navigate(
                      `/remediate/${lab.challenge_id}${buildDefenderLabSearch('low', activeCourseId)}`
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
              {/* Target Header + 4-Tier Switcher + Apply & Verify */}
              <div className="px-5 py-2.5 border-b border-[#111317]/15 shrink-0 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111317] leading-tight">
                        <KineticTitleRoll
                          text={selectedChallenge.title}
                          triggerKey={`${selectedChallenge.challenge_id}-${selectedLevel}`}
                          role="defender"
                        />
                      </h1>
                      <Badge variant={getDifficultyVariant(selectedChallenge.difficulty)}>
                        {selectedChallenge.difficulty}
                      </Badge>
                      {activeSummary?.verified ? (
                        <Badge variant="green">
                          <CheckCircle className="w-3.5 h-3.5" weight="bold" />
                          VERIFIED
                        </Badge>
                      ) : currentApplied ? (
                        <Badge variant={getLevelBadgeVariant(currentApplied)}>
                          Tier: {currentApplied}
                        </Badge>
                      ) : (
                        <Badge variant="neutral">Pending</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap text-[13.5px] text-[#4B5260]">
                      <span className="font-editorial italic text-[16px] text-[#111317] leading-none">
                        {selectedChallenge.vulnerability_type}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-[#1E40AF]">+150 XP verified</span>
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

                {/* Apply & Verify */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
                  <ButtonToProgress
                    type="button"
                    variant="defender"
                    loading={submitting}
                    success={Boolean(
                      displayedResult?.verified &&
                        displayedResult?.security_level_applied === selectedLevel
                    )}
                    onClick={() => submitDefenseLevel(selectedLevel)}
                    icon={ShieldCheck}
                    idleLabel="Apply & Verify"
                    loadingLabel="Verifying..."
                    successLabel="Patch Verified"
                    className="h-9 px-3 text-[13px]"
                  />
                </div>
              </div>

              {jumpContext && String(jumpContext.challengeId) === String(selectedChallenge.challenge_id) && (
                <div className="px-3 sm:px-5 py-1.5 border-b border-[#1E40AF]/20 bg-[#1E40AF]/6 flex items-center justify-between gap-2 text-xs shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-semibold text-[#1E3A8A] shrink-0">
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
                        if (ALLOWED_DEFENDER_RETURNS.has(dest)) navigate(`${dest}${backSearch}`);
                      }}
                      className="inline-flex items-center gap-1 h-6 px-2 rounded border border-[#1E40AF]/30 bg-[#FAF8F3] hover:bg-[#EAE4D7] text-[#111317] font-mono font-semibold cursor-pointer"
                    >
                      <ArrowLeft className="w-3 h-3" weight="bold" />
                      <span>
                        {jumpContext.returnFrom === '/alerts' ? 'Back to Alerts' : 'Back to Defenses'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setJumpContext(null)}
                      aria-label="Dismiss context banner"
                      className="p-1 rounded text-[#4B5260] hover:text-[#111317] hover:bg-[#EAE4D7] cursor-pointer"
                    >
                      <X className="w-3 h-3" weight="bold" />
                    </button>
                  </div>
                </div>
              )}

              <LabStepRail
                role="defender"
                completedLabCount={stats.verified}
                pref={userPrefs?.labGuidePref || 'auto'}
                onPrefChange={(nextPref) =>
                  setUserPrefs(saveUserPrefs(user, { labGuidePref: nextPref }))
                }
                sinkLocated={Boolean(
                  challengeSource?.sink_located ||
                    displayedResult?.sink_located ||
                    activeSummary?.verified
                )}
                patchPassed={Boolean(
                  displayedResult?.patch_correct ||
                    displayedResult?.verified ||
                    activeSummary?.verified
                )}
                verified={Boolean(activeSummary?.verified || displayedResult?.verified)}
                transferViewed={Boolean(transferViewedByChallenge[selectedChallenge.challenge_id])}
                onSelectStep={(stepId) => {
                  if (stepId === 'locate') {
                    setLeftSubTab('brief');
                    setRightSubTab('source');
                    if (sourceTier !== 'low') setDiagnosedLine(null);
                    setSourceTier('low');
                  } else if (stepId === 'quiz') {
                    setLeftSubTab('quiz');
                  } else if (stepId === 'verify') {
                    setLeftSubTab('remediate');
                  } else if (stepId === 'transfer') {
                    setLeftSubTab('incidents');
                    if (activeSummary?.verified || displayedResult?.verified) {
                      setTransferViewedByChallenge((prev) => ({
                        ...prev,
                        [selectedChallenge.challenge_id]: true,
                      }));
                    }
                  }
                }}
              />

              {/* 4-Beat Progressive Sub-Tabs: Brief | Remediate | Patch Audit | Transfer */}
              <div className="px-3 sm:px-5 py-2 border-b border-[#111317]/15 bg-[#EAE4D7]/35 flex items-center shrink-0">
                <TabPillGlide
                  items={[
                    { id: 'brief', label: 'Brief', icon: BookOpen },
                    { id: 'remediate', label: 'Remediate', icon: SlidersHorizontal },
                    { id: 'quiz', label: 'Patch Audit', icon: ShieldCheck },
                    {
                      id: 'incidents',
                      label: 'Transfer',
                      icon: CheckCircle,
                      badge:
                        activeSummary?.verified || displayedResult?.verified
                          ? 'Unlocked'
                          : socIncidents.length > 0
                            ? socIncidents.length
                            : undefined,
                    },
                  ]}
                  activeId={leftSubTab}
                  onChange={(tab) => {
                    setLeftSubTab(tab);
                    if (tab === 'incidents' && (activeSummary?.verified || displayedResult?.verified)) {
                      setTransferViewedByChallenge((prev) => ({
                        ...prev,
                        [selectedChallenge.challenge_id]: true,
                      }));
                    }
                  }}
                  ariaLabel="Defensive studio sections"
                  size="sm"
                  tone="defender"
                />
              </div>

              {/* Sub-Tab Content */}
              <div className="flex-1 lg:min-h-0 overflow-y-auto p-4 sm:p-5">
                {leftSubTab === 'brief' && (
                  <div className="space-y-4">
                    <StudioBriefPanel
                      key={selectedChallenge.challenge_id}
                      role="defender"
                      challenge={selectedChallenge}
                      challengeSource={challengeSource}
                      onProceed={() => setLeftSubTab('remediate')}
                    />
                  </div>
                )}

                {leftSubTab === 'remediate' && (
                  <div className="flex flex-col gap-2.5">
                    {/* Strict 3-Gate Remediation Checklist */}
                    <div className="grid grid-cols-3 gap-1.5 text-xs font-mono">
                      {[
                        { label: '1. Locate Sink', done: Boolean(challengeSource?.sink_located || displayedResult?.sink_located) },
                        { label: '2. Patch Audit', done: Boolean(displayedResult?.patch_correct) },
                        { label: '3. Vector Replay', done: Boolean(displayedResult?.verified) },
                      ].map((gate) => (
                        <div
                          key={gate.label}
                          className={[
                            'px-2 py-1.5 rounded border flex items-center justify-between gap-1',
                            gate.done
                              ? 'bg-[#047857]/10 border-[#047857]/35 text-[#047857]'
                              : 'bg-[#EAE4D7]/55 border-[#111317]/15 text-[#4B5260]',
                          ].join(' ')}
                        >
                          <span className="truncate font-semibold">{gate.label}</span>
                          <CheckCircle className="w-3.5 h-3.5 shrink-0" weight={gate.done ? 'fill' : 'regular'} />
                        </div>
                      ))}
                    </div>

                    <form onSubmit={handleSubmitDefense} className="space-y-2.5">
                      {submitError && (
                        <AlertBanner
                          variant={submitErrorVariant === 'warning' ? 'warning' : 'error'}
                          message={submitError}
                          onDismiss={() => {
                            setSubmitError('');
                            setSubmitErrorVariant('error');
                          }}
                        />
                      )}

                      <div className="p-3 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[15px] font-bold text-[#111317]">
                            Selected Security Posture: {activeLevelLabel}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {hasPatchQuiz && (
                              <Badge variant={selectedPatchOption ? 'green' : 'amber'}>
                                {selectedPatchOption ? 'Quiz Answered' : 'Quiz Pending'}
                              </Badge>
                            )}
                            <Badge variant={activeLevelMeta.badge}>{activeLevelLabel}</Badge>
                          </div>
                        </div>
                        <p className="text-[14px] text-[#1C1F26] leading-relaxed">
                          {activeLevelMeta.description}
                        </p>
                        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#4B5260]">
                          <span>
                            Transition: <strong className="text-[#111317]">{currentAppliedLabel}</strong>{' '}
                            &rarr; <strong className="text-[#1E40AF]">{activeLevelLabel}</strong>
                          </span>
                          {hasPatchQuiz && (
                            <button
                              type="button"
                              onClick={() => setLeftSubTab('quiz')}
                              className="font-sans text-[13px] font-semibold text-[#1E40AF] hover:underline"
                            >
                              {selectedPatchOption
                                ? `Fix chosen: ${selectedPatchOption.label}`
                                : 'Pick code fix in Patch Audit Quiz ->'}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setLeftSubTab('quiz')}
                        >
                          <ShieldCheck className="w-4 h-4 text-[#1E40AF]" weight="regular" />
                          <span>{hasPatchQuiz ? 'Patch Audit Quiz' : 'Guidance'}</span>
                        </Button>

                        <ButtonToProgress
                          type="submit"
                          variant="defender"
                          loading={submitting}
                          success={Boolean(
                            displayedResult?.verified &&
                              displayedResult?.security_level_applied === selectedLevel
                          )}
                          icon={ShieldCheck}
                          idleLabel="Apply & Verify Replay"
                          loadingLabel="Replaying Exploit..."
                          successLabel="Patch Verified"
                        />
                      </div>
                    </form>

                    <PacketBeam
                      active={submitting}
                      accent="cobalt"
                      fromLabel={`Replay (${activeLevelLabel})`}
                      toLabel={formatLabRoute(selectedChallenge.dvwa_page_ref) || targetMeta.rangeBadge}
                      statusText={
                        submitting
                          ? 'REPLAYING...'
                          : displayedResult
                            ? `HTTP ${displayedResult.dvwa_http_status ?? 200} · ${afterLevel.toUpperCase()}`
                            : 'READY'
                      }
                    />

                    {displayedResult ? (
                      <div className="p-3 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <VerdictStamp
                            status={displayedResult.verified ? 'patched' : 'blocked'}
                            label={displayedResult.verified ? 'PATCH VERIFIED' : 'STILL VULNERABLE'}
                            sublabel={`+${displayedResult.score_earned} PTS · ${afterLevel.toUpperCase()}`}
                          />

                          <div className="flex items-center gap-2 flex-wrap">
                            {displayedResult.patch_correct !== null &&
                              displayedResult.patch_correct !== undefined && (
                                <Badge variant={displayedResult.patch_correct ? 'green' : 'amber'}>
                                  {displayedResult.patch_correct
                                    ? 'Accurate Code Fix'
                                    : 'Suboptimal Fix'}
                                </Badge>
                              )}
                            {displayedResult.verified ? (
                              <>
                                <Button
                                  type="button"
                                  variant="defender"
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
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => setLeftSubTab('quiz')}
                              >
                                <span>Audit Patch &amp; Retry</span>
                                <ArrowRight className="w-4 h-4" weight="bold" />
                              </Button>
                            )}
                          </div>
                        </div>

                        {Array.isArray(displayedResult.replay_matrix) &&
                          displayedResult.replay_matrix.length > 0 && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {displayedResult.replay_matrix.map((vec, idx) => (
                                <div
                                  key={`${vec.id || idx}-${vec.label || ''}`}
                                  className={[
                                    'px-2 py-1.5 rounded border text-xs font-mono flex items-center justify-between gap-1',
                                    !vec.exploited
                                      ? 'bg-[#047857]/12 border-[#047857]/35 text-[#047857]'
                                      : 'bg-[#D92D20]/12 border-[#D92D20]/35 text-[#B42318]',
                                  ].join(' ')}
                                  title={vec.evidence || vec.label}
                                >
                                  <span className="truncate">{vec.label || vec.id}</span>
                                  <span className="font-bold shrink-0">
                                    {vec.id === 'legitimate_check'
                                      ? (!vec.exploited ? 'OK' : 'FAIL')
                                      : (!vec.exploited ? 'BLK' : 'BRCH')}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="cf-darkroom rounded-md bg-[#0E1014] border border-[#111317] p-2.5 space-y-1">
                            <div className="flex items-center justify-between text-xs font-mono">
                              <span className="text-[#ECEFF4] font-bold">BEFORE · {beforeTierLabel}</span>
                              <span className={beforeExploited ? 'text-[#FCA5A5]' : 'text-[#A7F3D0]'}>
                                {beforeExploited ? 'BREACHED' : 'NEUTRALIZED'}
                              </span>
                            </div>
                            <pre className="font-mono text-xs text-[#D1D5DB] max-h-16 overflow-y-auto whitespace-pre-wrap break-words">
                              {displayedResult.baseline_before?.evidence
                                ? String(displayedResult.baseline_before.evidence)
                                : `Baseline vector bypassed ${targetMeta.tierFilename('low')} handler.`}
                            </pre>
                          </div>

                          <div className="cf-darkroom rounded-md bg-[#0E1014] border border-[#111317] p-2.5 space-y-1">
                            <div className="flex items-center justify-between text-xs font-mono">
                              <span className="text-[#ECEFF4] font-bold">AFTER · {afterTierLabel}</span>
                              <span
                                className={displayedResult.verified ? 'text-[#A7F3D0]' : 'text-[#FCA5A5]'}
                              >
                                {displayedResult.verified ? 'NEUTRALIZED' : 'VULNERABLE'}
                              </span>
                            </div>
                            <pre className="font-mono text-xs text-[#ECEFF4] max-h-16 overflow-y-auto whitespace-pre-wrap break-words">
                              {displayedResult.evidence
                                ? String(displayedResult.evidence)
                                : displayedResult.verified
                                  ? `Exploit vector neutralized at '${afterTierLabel}'.`
                                  : `Exploit vector still succeeds at '${afterTierLabel}'.`}
                            </pre>
                          </div>
                        </div>

                        {displayedResult.diagnostic && (
                          <div className="p-2.5 rounded-md bg-[#FAF8F3] border border-[#111317]/15 text-xs space-y-1.5">
                            <div className="font-bold text-[#111317]">
                              Diagnostic · {displayedResult.diagnostic.headline}
                            </div>
                            <p className="text-[#1C1F26] leading-relaxed">
                              {displayedResult.diagnostic.observation}
                            </p>
                            {displayedResult.diagnostic.next_question && (
                              <p className="font-mono text-[#1E40AF]">
                                Question: {displayedResult.diagnostic.next_question}
                              </p>
                            )}
                            {!displayedResult.verified && (
                              <button
                                type="button"
                                onClick={() => handleAskTutorWhyFailed(displayedResult.diagnostic)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#111317] hover:bg-[#1C1F26] text-xs font-semibold text-[#FAF8F3] transition-colors"
                              >
                                <BookOpen className="w-3.5 h-3.5" weight="bold" />
                                <span>Ask AI Tutor why this failed</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-1.5">
                        <div className="text-[15px] font-bold text-[#111317]">
                          Live Exploit Replay Ready
                        </div>
                        <p className="text-[14px] text-[#4B5260] leading-relaxed">
                          Audit the vulnerable source lines on the right terminal, pick your target
                          tier above, and click <strong>Apply &amp; Verify Replay</strong> to test
                          the attack vector before and after hardening.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {leftSubTab === 'quiz' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-lg font-bold text-[#111317]">Patch Audit Quiz</h2>
                        <p className="text-[14px] text-[#4B5260]">
                          Identify the secure {targetMeta.languageLabel} remediation pattern for{' '}
                          {selectedChallenge.title}.
                        </p>
                      </div>
                      <Button
                        variant="defender"
                        size="sm"
                        onClick={() => setLeftSubTab('remediate')}
                      >
                        <span>Back to Remediate</span>
                      </Button>
                    </div>

                    {displayedResult?.patch_feedback && (
                      <AlertBanner
                        variant={displayedResult.patch_correct ? 'success' : 'warning'}
                        title={
                          displayedResult.patch_correct
                            ? 'Accurate Remediation Choice'
                            : 'Review Remediation Pattern'
                        }
                        message={displayedResult.patch_feedback}
                      />
                    )}

                    {hasPatchQuiz ? (
                      <div className="space-y-3">
                        {patchQuiz.prompt && (
                          <p className="text-[15px] font-medium text-[#111317] leading-relaxed">
                            {patchQuiz.prompt}
                          </p>
                        )}
                        <div
                          role="radiogroup"
                          aria-label="Select secure code fix"
                          className="space-y-2.5"
                        >
                          {patchOptions.map((opt) => {
                            const isSelected = selectedPatchOptionId === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                role="radio"
                                aria-checked={isSelected}
                                onClick={() => setSelectedPatchOptionId(opt.id)}
                                className={[
                                  'w-full text-left p-3.5 rounded-lg border transition-colors',
                                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]',
                                  isSelected
                                    ? 'bg-[#1E40AF]/10 border-[#1E40AF] ring-1 ring-inset ring-[#1E40AF]/35'
                                    : 'bg-[#FAF8F3] border-[#111317]/20 hover:bg-[#EAE4D7]/50',
                                ].join(' ')}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[14px] font-bold text-[#111317]">
                                      {opt.label}
                                    </span>
                                    {displayedResult && isSelected && displayedResult.patch_is_copilot_trap && (
                                      <Badge variant="amber">AI-Copilot Trap</Badge>
                                    )}
                                  </div>
                                  <span
                                    className={[
                                      'w-4 h-4 rounded-full border shrink-0',
                                      isSelected
                                        ? 'border-[#1E40AF] bg-[#1E40AF]'
                                        : 'border-[#111317]/35 bg-transparent',
                                    ].join(' ')}
                                  />
                                </div>
                                {opt.code_snippet && (
                                  <pre className="cf-darkroom mt-2 p-2.5 rounded bg-[#0E1014] border border-[#111317] font-mono text-[13px] text-[#ECEFF4] whitespace-pre-wrap break-all">
                                    {opt.code_snippet}
                                  </pre>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-2">
                        <div className="text-[15px] font-bold text-[#111317]">
                          OWASP Remediation Playbook
                        </div>
                        <ul className="space-y-1.5 text-[14px] text-[#1C1F26] leading-relaxed list-disc pl-5">
                          {guidance.map((tip) => (
                            <li key={tip}>{tip}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {leftSubTab === 'incidents' && (
                  <div className="space-y-4">
                    {(activeSummary?.verified || displayedResult?.verified) &&
                    (challengeSource?.cross_stack_fixes || challengeSource?.cross_role_debrief) ? (
                      <CrossStackTransferCard
                        crossStackFixes={challengeSource?.cross_stack_fixes}
                        crossRoleDebrief={challengeSource?.cross_role_debrief}
                        role="defender"
                        language={challengeSource?.language || 'php'}
                      />
                    ) : (
                      <div className="p-4 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-1.5">
                        <h2 className="text-[15px] font-bold text-[#111317]">
                          Cross-Stack Transfer Locked
                        </h2>
                        <p className="text-[13.5px] text-[#4B5260] leading-relaxed">
                          Complete 3-Gate{' '}
                          <span className="font-mono text-[#111317]">
                            {tierLabels?.impossible || 'impossible'}
                          </span>{' '}
                          verification to unlock hardened PHP / Python FastAPI / Node Express fixes
                          and Red-Team Medium bypass anatomy.
                        </p>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-lg font-bold text-[#111317]">Live SOC Incidents</h2>
                        <p className="text-[14px] text-[#4B5260]">
                          Recent offensive alerts and range events requiring Blue-Team triage.
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setActiveTab('alerts')}
                      >
                        <span>All Alerts</span>
                        <ArrowRight className="w-3.5 h-3.5" weight="bold" />
                      </Button>
                    </div>

                    {socIncidents.length === 0 ? (
                      <div className="p-5 rounded-lg bg-[#EAE4D7]/45 border border-[#111317]/15 text-[14px] text-[#4B5260]">
                        No exploit alerts recorded yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-[#111317]/12 rounded-lg border border-[#111317]/15 bg-[#FAF8F3]">
                        {socIncidents.map((inc) => {
                          const targetCh = challenges.find(
                            (c) => c.challenge_id === inc.challenge_id
                          );
                          return (
                            <div
                              key={inc.alert_id}
                              className="px-4 py-3 flex items-start justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Badge variant={getAlertBadgeVariant(inc.alert_type)}>
                                    {inc.alert_type}
                                  </Badge>
                                  <span className="text-xs font-mono text-[#4B5260]">
                                    {formatUtcTimestamp(inc.timestamp)}
                                  </span>
                                </div>
                                <p className="text-[14px] text-[#111317] leading-snug">
                                  {inc.message}
                                </p>
                              </div>
                              {targetCh && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => selectChallenge(targetCh)}
                                  className="shrink-0"
                                >
                                  Triage
                                </Button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
              }
              right={
                <StudioDarkroomPane
                  role="defender"
                  rightSubTab={rightSubTab}
                  onRightSubTabChange={setRightSubTab}
                  sourceLoading={sourceLoading}
                  challengeSource={challengeSource}
                  sourceTier={sourceTier}
                  onSourceTierChange={(tierId) => {
                    setSourceTier(tierId);
                    setDiagnosedLine(null);
                  }}
                  activeSourceCode={activeSourceCode}
                  targetMeta={targetMeta}
                  selectedLine={diagnosedLine}
                  onSelectLine={handleLocateSink}
                  onClearLine={() => {
                    setDiagnosedLine(null);
                    setLocateFeedback(null);
                  }}
                  locateFeedback={locateFeedback}
                  vulnerableLines={vulnerableLines}
                  codeFontSize={userPrefs?.codeFontSize ?? 13}
                  codeLineWrap={Boolean(userPrefs?.codeLineWrap)}
                  targetStage={afterLevel}
                  wireTrace={displayedResult?.wire_trace}
                  replayMatrix={displayedResult?.replay_matrix}
                  sinkVisualizerProps={{
                    mode: 'defend',
                    moduleKey: challengeSource?.module_key,
                    pageRef: selectedChallenge.dvwa_page_ref,
                    vulnerabilityType: selectedChallenge.vulnerability_type,
                    referencePayload: selectedChallenge.reference_payload,
                    selectedPatchLabel: selectedPatchOption?.label || '',
                    selectedPatchSnippet: selectedPatchOption?.code_snippet || '',
                    securityLevel: selectedLevel,
                  }}
                  sourceTitle={
                    challengeSource?.module_key
                      ? `Handler Audit (${targetMeta.tierFilename(sourceTier)} · ${challengeSource.module_key})`
                      : `Handler Audit (${targetMeta.tierFilename(sourceTier)})`
                  }
                  emptySourceMessage={
                    sourceTier === 'impossible'
                      ? `${targetMeta.tierFilename('impossible')} unlocks once you locate the vulnerable ${targetMeta.languageLabel} sink, complete the Patch Audit Quiz, and verify defense replay.`
                      : `No ${targetMeta.rangeBadge} ${targetMeta.tierFilename(sourceTier)} source mapped for this target.`
                  }
                  lineConfirmText={`Line ${diagnosedLine} confirmed as a vulnerable sink handling untrusted input.`}
                  lineMissText={`Line ${diagnosedLine} is safe scaffolding context. Keep tracing untrusted input toward the sink.`}
                />
              }
            />
          </div>
        )}

        {/* All Labs Catalog Drawer */}
        <SlideOverInspector
          open={catalogOpen}
          onClose={() => setCatalogOpen(false)}
          title="All Defensive Labs"
          subtitle={`${stats.verified} of ${stats.assigned} verified · ${stats.totalScore} XP`}
          badge={<Badge variant="cobalt">{filteredChallenges.length} shown</Badge>}
          footer={
            <div className="flex items-center justify-between w-full gap-2">
              {hasActiveTargetFilters ? (
                <Button variant="ghost" size="sm" onClick={resetTargetFilters}>
                  Reset Filters
                </Button>
              ) : (
                <span className="text-xs text-[#4B5260] font-mono">
                  {categories.length} classes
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
                  aria-label="Filter by security level"
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                >
                  <option value="all">All Applied Tiers</option>
                  <option value="none">Not Applied</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="impossible">Impossible</option>
                </Select>
              </div>

              <div
                role="group"
                aria-label="Filter by verification status"
                className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-[#EAE4D7] border border-[#111317]/15"
              >
                {HARDENING_STATUS_FILTERS.map((opt) => {
                  const active = statusFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatusFilter(opt.id)}
                      className={[
                        'flex-1 px-2.5 py-1 rounded text-xs font-semibold transition-colors',
                        active
                          ? 'bg-[#1E40AF] text-[#FAF8F3]'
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
                  No assigned targets match your current filters.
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
                  const summary = defenseSummaryByChallenge.get(ch.challenge_id);
                  const currentLevel = summary?.latest?.security_level_applied || null;
                  const isSelected = selectedChallengeId === ch.challenge_id;
                  return (
                    <button
                      key={ch.challenge_id}
                      type="button"
                      onClick={() => {
                        selectChallenge(ch);
                        setCatalogOpen(false);
                      }}
                      className={[
                        'w-full text-left px-3.5 py-3 flex items-start justify-between gap-3 transition-colors',
                        isSelected ? 'bg-[#1E40AF]/10' : 'hover:bg-[#EAE4D7]/50',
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
                        <Badge variant={currentLevel ? getLevelBadgeVariant(currentLevel) : 'neutral'}>
                          {currentLevel || 'none'}
                        </Badge>
                        {summary?.verified ? (
                          <Badge variant="green">Verified</Badge>
                        ) : currentLevel ? (
                          <Badge variant="amber">Unverified</Badge>
                        ) : (
                          <Badge variant="neutral">Pending</Badge>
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

  function renderDefensesTab() {
    const inspectedTarget = inspectedDefense
      ? challenges.find((ch) => ch.challenge_id === inspectedDefense.challenge_id)
      : null;
    const cellPad = compactTables ? 'py-1.5 px-3 text-[13px]' : 'py-3 px-4';

    return (
      <div className="lg:h-full lg:min-h-0 flex flex-col gap-3">
        <div className="shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#111317] tracking-tight">Defense Ledger</h1>
            <p className="text-[14px] text-[#4B5260] mt-0.5">
              {defenses.length} submissions · {stats.verifiedSubmissions} verified ·{' '}
              {stats.unverifiedSubmissions} unverified · {stats.totalScore} XP
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-52">
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setDefensesPage(1);
                }}
                placeholder="Filter challenge or tier..."
                aria-label="Filter defense history"
              />
            </div>

            <div
              role="group"
              aria-label="Filter defenses by verification status"
              className="inline-flex items-center p-1 rounded-md bg-[#EAE4D7] border border-[#111317]/15"
            >
              {DEFENSE_VERIFIED_FILTERS.map((opt) => {
                const active = defenseVerifiedFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setDefenseVerifiedFilter(opt.id);
                      setDefensesPage(1);
                    }}
                    className={[
                      'px-2.5 py-1 rounded text-xs font-semibold transition-colors',
                      active
                        ? 'bg-[#1E40AF] text-[#FAF8F3]'
                        : 'text-[#4B5260] hover:text-[#111317]',
                    ].join(' ')}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="w-36">
              <Select
                aria-label="Filter defenses by security level"
                value={defenseLevelFilter}
                onChange={(e) => {
                  setDefenseLevelFilter(e.target.value);
                  setDefensesPage(1);
                }}
              >
                <option value="all">All Levels</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="impossible">Impossible</option>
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
        ) : filteredDefenses.length === 0 ? (
          <EmptyState
            icon={ClockCounterClockwise}
            title="No defenses submitted yet"
            description="Raise a target's security level in Remediate Studio to verify remediation."
            action={
              <Button variant="defender" size="sm" onClick={() => setActiveTab('remediate')}>
                Open Remediate Studio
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
                      <th className={cellPad}>Security Tier</th>
                      <th className={cellPad}>Verification</th>
                      <th className={`${cellPad} text-right`}>Score</th>
                      <th className={cellPad}>Timestamp</th>
                      <th className={`${cellPad} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#111317]/10 text-[14px]">
                    {pagedDefenses.map((item) => {
                      const targetChallenge = challenges.find(
                        (ch) => ch.challenge_id === item.challenge_id
                      );
                      return (
                        <tr
                          key={item.defense_id}
                          onClick={() => setInspectedDefense(item)}
                          className="cursor-pointer hover:bg-[#EAE4D7]/45 transition-colors"
                        >
                          <td className={`${cellPad} font-mono tabular-nums text-[#4B5260] whitespace-nowrap`}>
                            #{item.defense_id}
                          </td>
                          <td className={`${cellPad} font-semibold text-[#111317] whitespace-nowrap`}>
                            {item.challenge_title || `Challenge #${item.challenge_id}`}
                          </td>
                          <td className={`${cellPad} whitespace-nowrap`}>
                            <Badge variant={getLevelBadgeVariant(item.security_level_applied)}>
                              {item.security_level_applied}
                            </Badge>
                          </td>
                          <td className={`${cellPad} whitespace-nowrap`}>
                            <Badge variant={item.verified ? 'green' : 'amber'}>
                              {item.verified ? 'Verified' : 'Unverified'}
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
                                  setInspectedDefense(item);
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
                                    openDefenseReverify(targetChallenge, item);
                                  }}
                                >
                                  <span>
                                    Re-Verify ·{' '}
                                    {formatTierWord(
                                      clampDefenderReplayTier(
                                        item.security_level_applied,
                                        Boolean(item.verified)
                                      )
                                    )}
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
              page={safeDefensePage}
              totalPages={totalDefensePages}
              totalItems={filteredDefenses.length}
              pageSize={PAGE_SIZE}
              onPageChange={setDefensesPage}
              itemLabel="defenses"
            />
          </div>
        )}

        <SlideOverInspector
          open={Boolean(inspectedDefense)}
          onClose={() => setInspectedDefense(null)}
          title={
            inspectedDefense
              ? `Defense #${inspectedDefense.defense_id} · ${
                  inspectedDefense.challenge_title || `Challenge #${inspectedDefense.challenge_id}`
                }`
              : ''
          }
          subtitle={
            inspectedTarget
              ? formatLabRoute(inspectedTarget.dvwa_page_ref)
              : undefined
          }
          badge={
            inspectedDefense && (
              <Badge variant={inspectedDefense.verified ? 'green' : 'amber'}>
                {inspectedDefense.verified ? 'Verified' : 'Unverified'}
              </Badge>
            )
          }
          footer={
            inspectedDefense && (
              <>
                <Button variant="secondary" size="sm" onClick={() => setInspectedDefense(null)}>
                  Close
                </Button>
                {inspectedTarget && (
                  <Button
                    type="button"
                    variant="defender"
                    size="sm"
                    onClick={() => {
                      const snapshot = inspectedDefense;
                      setInspectedDefense(null);
                      openDefenseReverify(inspectedTarget, snapshot);
                    }}
                  >
                    <span>
                      Re-Verify ·{' '}
                      {formatTierWord(
                        clampDefenderReplayTier(
                          inspectedDefense.security_level_applied,
                          Boolean(inspectedDefense.verified)
                        )
                      )}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" weight="bold" />
                  </Button>
                )}
              </>
            )
          }
        >
          {inspectedDefense && (
            <div className="space-y-4 text-[14px]">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15">
                  <div className="text-xs font-semibold text-[#4B5260]">Applied Security</div>
                  <div className="mt-1.5">
                    <Badge variant={getLevelBadgeVariant(inspectedDefense.security_level_applied)}>
                      {inspectedDefense.security_level_applied}
                    </Badge>
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15">
                  <div className="text-xs font-semibold text-[#4B5260]">Score Earned</div>
                  <div className="font-display text-2xl font-extrabold text-[#1E40AF] mt-1">
                    +{inspectedDefense.score_earned} pts
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4B5260]">Submitted</span>
                  <span className="font-mono text-xs text-[#111317]">
                    {formatUtcTimestamp(inspectedDefense.timestamp)}
                  </span>
                </div>
                {inspectedTarget && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#4B5260]">Vulnerability Class</span>
                      <span className="font-semibold text-[#111317]">
                        {inspectedTarget.vulnerability_type}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#4B5260]">Target Endpoint</span>
                      <CopyChip
                        value={formatLabRoute(inspectedTarget.dvwa_page_ref)}
                        label={formatLabRoute(inspectedTarget.dvwa_page_ref)}
                      />
                    </div>
                  </>
                )}
              </div>

              {inspectedTarget?.reference_payload && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#111317]">Replayed Attack Vector</span>
                    <CopyChip value={inspectedTarget.reference_payload} label="Copy vector" />
                  </div>
                  <pre className="cf-darkroom p-3.5 rounded-lg bg-[#0E1014] border border-[#111317] font-mono text-[13.5px] text-[#ECEFF4] whitespace-pre-wrap break-all">
                    {inspectedTarget.reference_payload}
                  </pre>
                </div>
              )}
            </div>
          )}
        </SlideOverInspector>
      </div>
    );
  }

  function renderAlertsTab() {
    const inspectedTarget = inspectedAlert
      ? challenges.find((ch) => ch.challenge_id === inspectedAlert.challenge_id)
      : null;
    const cellPad = compactTables ? 'py-1.5 px-3 text-[13px]' : 'py-3 px-4';

    return (
      <div className="lg:h-full lg:min-h-0 flex flex-col gap-3">
        <div className="shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#111317] tracking-tight">Security Alerts</h1>
            <p className="text-[14px] text-[#4B5260] mt-0.5">
              {alerts.length} total SOC alerts recorded across range modules and Canary traps.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-52">
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setAlertsPage(1);
                }}
                placeholder="Filter alert message or type..."
                aria-label="Filter security alerts"
              />
            </div>

            <div
              role="group"
              aria-label="Filter alerts by category"
              className="inline-flex items-center p-1 rounded-md bg-[#EAE4D7] border border-[#111317]/15"
            >
              {ALERT_TYPE_FILTERS.map((opt) => {
                const active = alertTypeFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAlertTypeFilter(opt.id);
                      setAlertsPage(1);
                    }}
                    className={[
                      'px-2.5 py-1 rounded text-xs font-semibold transition-colors',
                      active
                        ? 'bg-[#1E40AF] text-[#FAF8F3]'
                        : 'text-[#4B5260] hover:text-[#111317]',
                    ].join(' ')}
                  >
                    {opt.label}
                  </button>
                );
              })}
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
          <SkeletonRows rows={6} columns={4} />
        ) : filteredAlerts.length === 0 ? (
          <EmptyState
            icon={Warning}
            title="No matching security alerts"
            description="Alerts appear here when Red Team exploit attempts or Blue Team defense verifications fire in your cohort."
          />
        ) : (
          <div className="flex-1 lg:min-h-0 flex flex-col gap-3">
            <div className="flex-1 lg:min-h-0 bg-[#FAF8F3] border border-[#111317]/15 rounded-lg overflow-hidden flex flex-col">
              <div className="flex-1 overflow-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#EAE4D7]/90 border-b border-[#111317]/15">
                    <tr className="text-xs font-bold uppercase tracking-wider text-[#4B5260]">
                      <th className={cellPad}>ID</th>
                      <th className={cellPad}>Type</th>
                      <th className={cellPad}>Target Module</th>
                      <th className={cellPad}>Alert Message</th>
                      <th className={cellPad}>Timestamp</th>
                      <th className={`${cellPad} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#111317]/10 text-[14px]">
                    {pagedAlerts.map((al) => {
                      const targetCh = challenges.find((ch) => ch.challenge_id === al.challenge_id);
                      return (
                        <tr
                          key={al.alert_id}
                          onClick={() => setInspectedAlert(al)}
                          className="cursor-pointer hover:bg-[#EAE4D7]/45 transition-colors"
                        >
                          <td className={`${cellPad} font-mono tabular-nums text-[#4B5260] whitespace-nowrap`}>
                            #{al.alert_id}
                          </td>
                          <td className={`${cellPad} whitespace-nowrap`}>
                            <Badge variant={getAlertBadgeVariant(al.alert_type)}>
                              {al.alert_type}
                            </Badge>
                          </td>
                          <td className={`${cellPad} font-semibold text-[#111317] whitespace-nowrap`}>
                            {targetCh
                              ? targetCh.title
                              : al.challenge_id
                                ? `Challenge #${al.challenge_id}`
                                : 'Platform'}
                          </td>
                          <td className={`${cellPad} text-[#1C1F26] max-w-[340px] truncate`}>
                            {al.message}
                          </td>
                          <td className={`${cellPad} font-mono text-[13px] tabular-nums text-[#4B5260] whitespace-nowrap`}>
                            {formatUtcTimestamp(al.timestamp)}
                          </td>
                          <td className={`${cellPad} text-right whitespace-nowrap`}>
                            <div className="inline-flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setInspectedAlert(al);
                                }}
                              >
                                Inspect
                              </Button>
                              {targetCh && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openAlertInvestigate(targetCh, al);
                                  }}
                                >
                                  <span>Investigate &amp; Harden</span>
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
              page={safeAlertPage}
              totalPages={totalAlertPages}
              totalItems={filteredAlerts.length}
              pageSize={PAGE_SIZE}
              onPageChange={setAlertsPage}
              itemLabel="alerts"
            />
          </div>
        )}

        <SlideOverInspector
          open={Boolean(inspectedAlert)}
          onClose={() => setInspectedAlert(null)}
          title={inspectedAlert ? `Alert #${inspectedAlert.alert_id} · ${inspectedAlert.alert_type}` : ''}
          subtitle={
            inspectedTarget
              ? `${inspectedTarget.title} (${formatLabRoute(inspectedTarget.dvwa_page_ref)})`
              : 'Security Alerts'
          }
          badge={
            inspectedAlert && (
              <Badge variant={getAlertBadgeVariant(inspectedAlert.alert_type)}>
                {inspectedAlert.alert_type}
              </Badge>
            )
          }
          footer={
            inspectedAlert && (
              <>
                <Button variant="secondary" size="sm" onClick={() => setInspectedAlert(null)}>
                  Close
                </Button>
                {inspectedTarget && (
                  <Button
                    type="button"
                    variant="defender"
                    size="sm"
                    onClick={() => {
                      const snapshot = inspectedAlert;
                      setInspectedAlert(null);
                      openAlertInvestigate(inspectedTarget, snapshot);
                    }}
                  >
                    <span>Investigate &amp; Harden</span>
                    <ArrowRight className="w-3.5 h-3.5" weight="bold" />
                  </Button>
                )}
              </>
            )
          }
        >
          {inspectedAlert && (
            <div className="space-y-4 text-[14px]">
              <div className="p-3.5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4B5260]">Recorded</span>
                  <span className="font-mono text-xs text-[#111317]">
                    {formatUtcTimestamp(inspectedAlert.timestamp)}
                  </span>
                </div>
                {inspectedTarget && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#4B5260]">Module</span>
                    <span className="font-semibold text-[#111317]">
                      {inspectedTarget.title}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="font-bold text-[#111317]">Incident Detail</div>
                <div className="p-3.5 rounded-lg bg-[#EAE4D7]/45 border border-[#111317]/15 text-[#111317] leading-relaxed">
                  {inspectedAlert.message}
                </div>
              </div>
            </div>
          )}
        </SlideOverInspector>
      </div>
    );
  }

  const hasRouteIssue = routeInfo.status !== 'ok' || isInvalidChallengeRoute;
  const isFocusLab = activeTab === 'remediate' && !hasRouteIssue;
  const shellActiveTab = hasRouteIssue
    ? ''
    : activeTab === 'course_room' || (activeTab === 'remediate' && activeCourseId)
      ? 'courses'
      : activeTab;

  return (
    <LearnerSidebarShell
      user={user}
      roleTheme="defender"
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
          {activeTab === 'remediate' && renderRemediateStudioTab()}
          {activeTab === 'defenses' && renderDefensesTab()}
          {activeTab === 'alerts' && renderAlertsTab()}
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
            role="defender"
            challengeId={selectedChallenge?.challenge_id ?? null}
            challengeTitle={selectedChallenge?.title || ''}
            courseId={activeCourseId}
            courseTitle={focusCourseDetail?.title || ''}
            tier={selectedLevel}
            solvedOrVerified={Boolean(
              selectedChallenge &&
                defenseSummaryByChallenge.get(selectedChallenge.challenge_id)?.verified
            )}
            lastWireStatus={
              lastResult && lastResult.challenge_id === selectedChallenge?.challenge_id
                ? (lastResult.wire_trace?.status_code ?? lastResult.dvwa_http_status ?? null)
                : null
            }
            lastDiagnostic={(() => {
              const diag =
                lastResult && lastResult.challenge_id === selectedChallenge?.challenge_id
                  ? lastResult.diagnostic
                  : null;
              if (!diag) return null;
              if (typeof diag === 'string') return diag.slice(0, 300);
              return `${diag.headline || ''}: ${diag.observation || ''}`.trim().slice(0, 300);
            })()}
            autoPrompt={mentorAutoPrompt}
            autoPromptNonce={mentorAutoNonce}
            onJumpToSourceLine={(tierId, lineNum) => {
              setRightSubTab('source');
              if (tierId) setSourceTier(tierId);
              if (lineNum) setDiagnosedLine(lineNum);
              setMentorOpen(false);
            }}
          />
        </Suspense>
      )}
      <TactileToast toasts={toasts} onDismiss={dismissToast} />
    </LearnerSidebarShell>
  );
}
