import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import {
  ArrowsClockwise,
  Clock,
  WifiSlash,
} from '@phosphor-icons/react';
import BrandMark from './components/ui/BrandMark';
import { Button } from './components/ui/primitives';
import { ensurePublicSiteFonts } from './public/site/fontLoader';
import { getCsrfToken, setUnauthorizedHandler, tryRefreshSession } from './shared/api/client';
import {
  applyCalmMotionPreference,
  clearUserSessionDrafts,
  getUserPrefs,
  subscribeAuthSync,
} from './shared/api/sessionSync';
import { formatLabRoute } from './public/learning/learningUtils';
import {
  clearCurrentUser,
  fetchSessionUser,
  loginUser,
  logoutUser,
  registerUser,
} from './utils/authStorage';
import {
  defaultRouteForPublicRole,
  describePublicNextPath,
  getPublicDocumentTitle,
  isPublicMarketingPath,
  resolvePostAuthPublicNext,
  sanitizePublicNextPath,
} from './utils/publicRoutes';

const loadPublicHomePage = () => import('./public/site/PublicHomePage');
const loadPublicAuthView = () => import('./public/site/PublicAuthView');
const loadRangesPage = () => import('./public/site/RangesPage');
const loadCurriculumPage = () => import('./public/site/CurriculumPage');
const loadLegalPage = () => import('./public/site/LegalPage');
const loadKineticTypeCurtain = () =>
  import('./components/ui/kinetic').then((m) => ({ default: m.KineticTypeCurtain }));
const loadRoleLandingPage = () => import('./components/RoleLandingPage');
const loadAttackerConsole = () => import('./components/console/AttackerConsole');
const loadDefenderConsole = () => import('./components/console/DefenderConsole');

const PublicHomePage = lazy(loadPublicHomePage);
const PublicAuthView = lazy(loadPublicAuthView);
const RangesPage = lazy(loadRangesPage);
const CurriculumPage = lazy(loadCurriculumPage);
const LegalPage = lazy(loadLegalPage);
const KineticTypeCurtain = lazy(loadKineticTypeCurtain);
const RoleLandingPage = lazy(loadRoleLandingPage);
const AttackerConsole = lazy(loadAttackerConsole);
const DefenderConsole = lazy(loadDefenderConsole);

const ALLOWED_SIGNUP_ROLES = new Set(['attacker', 'defender']);

function readSignupRoleFromSearch(search) {
  const raw = String(new URLSearchParams(search || '').get('role') || '')
    .trim()
    .toLowerCase();
  return ALLOWED_SIGNUP_ROLES.has(raw) ? raw : null;
}

function parseExpiresAtMs(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return value < 1e12 ? value * 1000 : value;
  }
  const str = String(value).trim();
  if (/^\d+(\.\d+)?$/.test(str)) {
    const num = Number.parseFloat(str);
    return num < 1e12 ? num * 1000 : num;
  }
  const parsed = Date.parse(str);
  return Number.isFinite(parsed) ? parsed : null;
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const curtainRef = useRef(null);
  const locationRef = useRef(`${location.pathname}${location.search}`);
  const navigateRef = useRef(navigate);
  const accessExpiresAtRef = useRef(null);
  const currentUserRef = useRef(null);
  const hiddenAtRef = useRef(null);

  useEffect(() => {
    locationRef.current = `${location.pathname}${location.search}`;
  }, [location.pathname, location.search]);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  const [curtainActive, setCurtainActive] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [capabilities, setCapabilities] = useState([]);
  const [sessionStatus, setSessionStatus] = useState(() =>
    typeof window !== 'undefined' && isPublicMarketingPath(window.location.pathname)
      ? 'unauthenticated'
      : 'checking'
  ); // 'checking' | 'authenticated' | 'unauthenticated' | 'rate_limited' | 'offline'
  const [sessionRetryAfter, setSessionRetryAfter] = useState(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [suppressNextRedirect, setSuppressNextRedirect] = useState(false);
  const [pendingAuthNotice, setPendingAuthNotice] = useState(null);
  const [accessExpiresAt, setAccessExpiresAt] = useState(null);
  const [isTabVisible, setIsTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );

  useEffect(() => {
    currentUserRef.current = currentUser;
    applyCalmMotionPreference(Boolean(getUserPrefs(currentUser)?.calmMotion));
  }, [currentUser]);

  const updateAccessExpiresAt = useCallback((value) => {
    accessExpiresAtRef.current = value ?? null;
    setAccessExpiresAt(value ?? null);
  }, []);

  useEffect(() => {
    if (!suppressNextRedirect || currentUser || location.pathname !== '/login') {
      return undefined;
    }
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setSuppressNextRedirect(false);
      }
    });
    return () => {
      active = false;
    };
  }, [suppressNextRedirect, currentUser, location.pathname]);

  const isSignUp = location.pathname !== '/login';
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [roleChoice, setRoleChoice] = useState({
    search: location.search,
    role: readSignupRoleFromSearch(location.search) || 'attacker',
  }); // Sign-up role selector: 'attacker' | 'defender'
  const urlSignupRole = !currentUser && isSignUp ? readSignupRoleFromSearch(location.search) : null;
  const role =
    roleChoice.search === location.search ? roleChoice.role : urlSignupRole || 'attacker';
  const setRole = useCallback(
    (nextRole) => setRoleChoice({ search: location.search, role: nextRole }),
    [location.search]
  );
  const [rememberMe, setRememberMe] = useState(true);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [authError, setAuthError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (
      location.pathname === '/login' ||
      location.pathname === '/signup' ||
      isPublicMarketingPath(location.pathname)
    ) {
      ensurePublicSiteFonts();
    }
  }, [location.pathname]);

  const hydrateSession = useCallback(
    async (opts) => {
      const background = opts?.background === true;
      if (!background) {
        setSessionStatus('checking');
      }
      const res = await fetchSessionUser();
      if (res.status === 'authenticated' && res.user) {
        const userRole = res.user.role;
        if (userRole !== 'attacker' && userRole !== 'defender') {
          clearCurrentUser();
          updateAccessExpiresAt(null);
          setCurrentUser(null);
          setCapabilities([]);
          setSessionRetryAfter(null);
          setSessionStatus('unauthenticated');
          return;
        }
        updateAccessExpiresAt(res.accessExpiresAt ?? null);
        setCurrentUser(res.user);
        setCapabilities(res.capabilities || []);
        setFullName(res.user.username || '');
        setEmail(res.user.email || '');
        setSessionRetryAfter(null);
        setSessionStatus('authenticated');
        return;
      }

      if (res.status === 'rate_limited') {
        if (background && currentUserRef.current) return;
        updateAccessExpiresAt(null);
        setCurrentUser(null);
        setCapabilities([]);
        setSessionRetryAfter(res.retryAfter ?? 30);
        setSessionStatus('rate_limited');
        return;
      }
      if (res.status === 'offline') {
        if (background && currentUserRef.current) return;
        updateAccessExpiresAt(null);
        setCurrentUser(null);
        setCapabilities([]);
        setSessionRetryAfter(null);
        setSessionStatus('offline');
        return;
      }
      updateAccessExpiresAt(null);
      setCurrentUser(null);
      setCapabilities([]);
      setSessionRetryAfter(null);
      setSessionStatus('unauthenticated');
    },
    [updateAccessExpiresAt]
  );

  useEffect(() => {
    let mounted = true;
    setUnauthorizedHandler(() => {
      if (!mounted) return;
      curtainRef.current?.cancel?.();
      clearCurrentUser();
      updateAccessExpiresAt(null);
      const currentPath = locationRef.current;
      const safeNext = sanitizePublicNextPath(currentPath);
      setCurrentUser(null);
      setCapabilities([]);
      setSessionStatus('unauthenticated');
      setPendingAuthNotice('session_expired');
      setPassword('');
      const targetLogin = safeNext
        ? `/login?next=${encodeURIComponent(safeNext)}`
        : '/login';
      navigateRef.current(targetLogin, {
        replace: true,
        state: { authNotice: 'session_expired' },
      });
    });

    const unsubscribeSync = subscribeAuthSync((event) => {
      if (!mounted || !event) return;
      if (event.type === 'LOGOUT') {
        if (currentUserRef.current) {
          clearUserSessionDrafts(currentUserRef.current);
        }
        curtainRef.current?.cancel?.();
        clearCurrentUser();
        updateAccessExpiresAt(null);
        setSuppressNextRedirect(true);
        setPendingAuthNotice('signed_out');
        setCurrentUser(null);
        setCapabilities([]);
        setSessionStatus('unauthenticated');
        setAuthError('');
        setFullName('');
        setAge('');
        setEmail('');
        setPassword('');
        setRoleChoice({ search: null, role: 'attacker' });
        setRememberMe(true);
        setAcceptedTerms(false);
        navigateRef.current('/login', {
          replace: true,
          state: { authNotice: 'signed_out' },
        });
        return;
      }
      if (event.type === 'LOGIN') {
        const activeUser = currentUserRef.current;
        if (!activeUser || event.userId !== activeUser.id || event.role !== activeUser.role) {
          hydrateSession({ background: true });
        }
        return;
      }
      if (event.type === 'REFRESHED' && event.accessExpiresAt) {
        updateAccessExpiresAt(event.accessExpiresAt);
      }
    });

    Promise.resolve().then(() => {
      if (!mounted) return;
      const isPublicSite = isPublicMarketingPath(window.location.pathname);
      if (isPublicSite && !getCsrfToken()) {
        return;
      }
      hydrateSession({ background: isPublicSite });
    });

    return () => {
      mounted = false;
      unsubscribeSync();
      setUnauthorizedHandler(null);
    };
  }, [hydrateSession, updateAccessExpiresAt]);

  useEffect(() => {
    const handlePageShow = (event) => {
      if (event.persisted) {
        hydrateSession({ background: true });
      }
    };

    const handleVisibilityChange = () => {
      const visible = document.visibilityState === 'visible';
      setIsTabVisible(visible);
      if (!visible) {
        hiddenAtRef.current = Date.now();
        return;
      }
      const hiddenDuration = hiddenAtRef.current ? Date.now() - hiddenAtRef.current : 0;
      hiddenAtRef.current = null;
      const expMs = parseExpiresAtMs(accessExpiresAtRef.current);
      const nearExpiry = expMs !== null && expMs - Date.now() <= 90000;
      if (nearExpiry && currentUserRef.current) {
        tryRefreshSession().then((refreshed) => {
          if (refreshed.ok && refreshed.accessExpiresAt) {
            updateAccessExpiresAt(refreshed.accessExpiresAt);
          } else {
            hydrateSession({ background: true });
          }
        });
      } else if (hiddenDuration >= 60000) {
        hydrateSession({ background: true });
      }
    };

    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [hydrateSession, updateAccessExpiresAt]);

  useEffect(() => {
    if (sessionStatus !== 'authenticated' || !currentUser || !isTabVisible) {
      return undefined;
    }
    const expMs = parseExpiresAtMs(accessExpiresAt);
    if (expMs === null) return undefined;
    const delayMs = Math.max(5000, expMs - Date.now() - 60000);
    const timerId = window.setTimeout(async () => {
      if (document.visibilityState !== 'visible') return;
      const refreshed = await tryRefreshSession();
      if (refreshed.ok && refreshed.accessExpiresAt) {
        updateAccessExpiresAt(refreshed.accessExpiresAt);
      } else if (refreshed.ok && refreshed.reusedFromSibling) {
        hydrateSession({ background: true });
      }
    }, delayMs);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [sessionStatus, currentUser, isTabVisible, accessExpiresAt, hydrateSession, updateAccessExpiresAt]);

  useEffect(() => {
    if (sessionStatus === 'checking') {
      document.title = 'Verifying Session | CyberForge';
      return;
    }
    const isSeoManagedRoute =
      isPublicMarketingPath(location.pathname) ||
      location.pathname === '/login' ||
      location.pathname === '/signup';
    if (!currentUser) {
      if (!isSeoManagedRoute) {
        document.title = getPublicDocumentTitle(location.pathname, null);
      }
      return;
    }
    if (location.pathname === '/home') {
      document.title = getPublicDocumentTitle(location.pathname, currentUser.role);
    }
    if (!isSeoManagedRoute) {
      let robotsTag = document.head.querySelector('meta[name="robots"]');
      if (!robotsTag) {
        robotsTag = document.createElement('meta');
        robotsTag.setAttribute('name', 'robots');
        document.head.appendChild(robotsTag);
      }
      robotsTag.setAttribute('content', 'noindex, nofollow');
    }
  }, [sessionStatus, currentUser, location.pathname]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (isSignUp && !acceptedTerms) {
      setAuthError(
        'Please accept the Terms of Service, Privacy Policy, and Acceptable Use Policy to create an account.'
      );
      return;
    }
    setAuthError('');
    setPendingAuthNotice(null);
    setIsSubmitting(true);

    try {
      const signupRole = role === 'defender' ? 'defender' : 'attacker';
      const res = isSignUp
        ? await registerUser({
            fullName,
            age,
            email,
            password,
            role: signupRole,
            rememberMe,
            acceptedTerms,
          })
        : await loginUser({ email, password, rememberMe });

      if (!res.success) {
        setAuthError(res.error);
        return;
      }

      const user = res.user;
      if (user.role !== 'attacker' && user.role !== 'defender') {
        clearCurrentUser();
        setAuthError('Invalid username/email or password.');
        return;
      }

      updateAccessExpiresAt(res.accessExpiresAt ?? null);
      setCurrentUser(user);
      setCapabilities(res.capabilities || []);
      setSessionStatus('authenticated');
      setEmail(user.email);
      setFullName(user.username || '');
      setPassword('');

      const nextParam = new URLSearchParams(location.search).get('next');
      const { path: safeNext } = resolvePostAuthPublicNext(nextParam, user.role);
      const defaultTarget = defaultRouteForPublicRole(user.role);
      navigate(safeNext || defaultTarget, { replace: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUserUpdated = useCallback((updatedUser) => {
    if (updatedUser && typeof updatedUser === 'object') {
      setCurrentUser((prev) => ({ ...prev, ...updatedUser }));
    }
  }, []);

  const handleLogout = async (options) => {
    curtainRef.current?.cancel?.();
    const activeUser = currentUserRef.current || currentUser;
    clearUserSessionDrafts(activeUser);
    setIsLoggingOut(true);
    let logoutConfirmed = true;
    try {
      if (options?.skipServerLogout === true) {
        clearCurrentUser();
      } else {
        const res = await logoutUser();
        logoutConfirmed = res?.confirmed !== false;
      }
    } finally {
      clearCurrentUser();
      updateAccessExpiresAt(null);
      setSuppressNextRedirect(true);
      setPendingAuthNotice(logoutConfirmed ? 'signed_out' : 'logout_unconfirmed');
      setCurrentUser(null);
      setCapabilities([]);
      setSessionStatus('unauthenticated');
      setAuthError('');
      setFullName('');
      setAge('');
      setEmail('');
      setPassword('');
      setRole('attacker');
      setRememberMe(true);
      setAcceptedTerms(false);
      setIsLoggingOut(false);
      navigate('/login', {
        replace: true,
        state: { authNotice: logoutConfirmed ? 'signed_out' : 'logout_unconfirmed' },
      });
    }
  };

  const handleSelectAuthMode = (targetMode) => {
    const nextIsSignUp = targetMode === 'signup';
    if (nextIsSignUp === isSignUp) return;
    setAuthError('');
    setPendingAuthNotice(null);
    setFullName('');
    setAge('');
    setEmail('');
    setPassword('');
    const preservedRole = readSignupRoleFromSearch(location.search);
    setRole(preservedRole || 'attacker');
    setRememberMe(true);
    setAcceptedTerms(false);
    const nextSearch = location.search || '';
    navigate(`${nextIsSignUp ? '/signup' : '/login'}${nextSearch}`, { replace: true });
  };

  const handlePrefetchApp = useCallback(() => {
    loadPublicAuthView();
    loadKineticTypeCurtain();
    if (currentUserRef.current?.role === 'defender') {
      loadDefenderConsole();
    } else if (currentUserRef.current?.role === 'attacker') {
      loadAttackerConsole();
    }
  }, []);

  const handleClearNextParam = useCallback(() => {
    const params = new URLSearchParams(location.search);
    params.delete('next');
    const qs = params.toString();
    navigate(`${location.pathname}${qs ? `?${qs}` : ''}`, { replace: true });
  }, [location.pathname, location.search, navigate]);

  const triggerKineticTransition = useCallback((options) => {
    if (curtainRef.current?.trigger) {
      curtainRef.current.trigger(options);
    } else {
      options?.onMidpoint?.();
    }
  }, []);

  const handleEnterConsole = useCallback(
    (challenge = null) => {
      const activeRole = currentUser?.role || role;
      if (activeRole === 'defender') {
        loadDefenderConsole();
      } else {
        loadAttackerConsole();
      }
      const targetPath = challenge?.challenge_id
        ? activeRole === 'defender'
          ? `/remediate/${challenge.challenge_id}`
          : `/studio/${challenge.challenge_id}`
        : '/dashboard';
      if (locationRef.current === targetPath) {
        return;
      }
      triggerKineticTransition({
        role: activeRole,
        title: challenge?.title || 'Role Dashboard',
        subtitle: challenge?.vulnerability_type || 'Topic Courses & Live Labs',
        trackLabel: challenge
          ? formatLabRoute(challenge.dvwa_page_ref) || 'DIRECT LAB LAUNCH'
          : 'LEARNING DASHBOARD',
        onMidpoint: () => {
          if (locationRef.current !== targetPath) {
            navigate(targetPath);
          }
        },
      });
    },
    [currentUser?.role, role, triggerKineticTransition, navigate]
  );

  const handleOpenOverview = useCallback(() => {
    const activeRole = currentUser?.role || role;
    loadRoleLandingPage();
    if (locationRef.current === '/home') {
      return;
    }
    triggerKineticTransition({
      role: activeRole,
      title: '3D Mission Hub',
      subtitle: 'Interactive Range Matrix',
      trackLabel: 'RETURN TO HUB',
      onMidpoint: () => {
        if (locationRef.current !== '/home') {
          navigate('/home');
        }
      },
    });
  }, [currentUser?.role, role, triggerKineticTransition, navigate]);

  const activeAuthNotice = location.state?.authNotice || pendingAuthNotice;
  const sessionExpiredNotice = !isSignUp && activeAuthNotice === 'session_expired';
  const logoutUnconfirmedNotice = !isSignUp && activeAuthNotice === 'logout_unconfirmed';
  const signedOutNotice = !isSignUp && activeAuthNotice === 'signed_out';

  const nextParamRaw = new URLSearchParams(location.search).get('next');
  const activeSafeNext = sanitizePublicNextPath(nextParamRaw);
  const activeNextLabel = activeSafeNext ? describePublicNextPath(activeSafeNext) : null;

  const authElement = (
    <PublicAuthView
      isSignUp={isSignUp}
      fullName={fullName}
      setFullName={setFullName}
      age={age}
      setAge={setAge}
      email={email}
      setEmail={setEmail}
      password={password}
      setPassword={setPassword}
      showPassword={showPassword}
      setShowPassword={setShowPassword}
      role={role}
      setRole={setRole}
      rememberMe={rememberMe}
      setRememberMe={setRememberMe}
      acceptedTerms={acceptedTerms}
      setAcceptedTerms={setAcceptedTerms}
      authError={authError}
      setAuthError={setAuthError}
      isSubmitting={isSubmitting}
      activeNextLabel={activeNextLabel}
      signedOutNotice={signedOutNotice}
      sessionExpiredNotice={sessionExpiredNotice}
      logoutUnconfirmedNotice={logoutUnconfirmedNotice}
      onClearNextParam={handleClearNextParam}
      onSubmit={handleSubmit}
      onSelectMode={handleSelectAuthMode}
    />
  );

  let routedContent = null;
  if (isLoggingOut) {
    routedContent = (
      <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
        <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-lg bg-[#FAF8F3] border border-[#111317]/15">
          <BrandMark size={24} showWordmark surface="light" />
          <div className="inline-flex items-center gap-2 text-sm font-mono text-[#4B5260]">
            <span className="w-2 h-2 rounded-full bg-[#C81E1E] animate-pulse" />
            <span>Signing out...</span>
          </div>
        </div>
      </div>
    );
  } else if (sessionStatus === 'checking') {
    routedContent = (
      <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
        <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-lg bg-[#FAF8F3] border border-[#111317]/15">
          <BrandMark size={24} showWordmark surface="light" />
          <div className="inline-flex items-center gap-2 text-sm font-mono text-[#4B5260]">
            <span className="w-2 h-2 rounded-full bg-[#1E40AF] animate-pulse" />
            <span>Verifying active session...</span>
          </div>
        </div>
      </div>
    );
  } else if (sessionStatus === 'rate_limited') {
    routedContent = (
      <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
        <section className="w-full max-w-md bg-[#FAF8F3] border border-[#B45309]/35 rounded-lg overflow-hidden">
          <div className="px-6 py-5 border-b border-[#111317]/15 flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-[#B45309]/10 border border-[#B45309]/35 flex items-center justify-center text-[#B45309] shrink-0">
              <Clock className="w-5 h-5" weight="bold" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#111317]">Rate Limit Cooldown</h1>
              <p className="text-xs font-mono text-[#92400E]">
                Retry-After: {sessionRetryAfter ?? 30}s
              </p>
            </div>
          </div>
          <div className="px-6 py-5 space-y-4">
            <p className="text-[14px] text-[#1C1F26] leading-relaxed">
              Too many session requests were detected from this address. Wait for the cooldown
              window to clear before retrying.
            </p>
            <Button variant="primary" size="md" onClick={hydrateSession}>
              <ArrowsClockwise className="w-4 h-4" weight="bold" />
              <span>Retry Session Check</span>
            </Button>
          </div>
        </section>
      </div>
    );
  } else if (sessionStatus === 'offline') {
    routedContent = (
      <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
        <section className="w-full max-w-md bg-[#FAF8F3] border border-[#C81E1E]/35 rounded-lg overflow-hidden">
          <div className="px-6 py-5 border-b border-[#111317]/15 flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-[#C81E1E]/10 border border-[#C81E1E]/35 flex items-center justify-center text-[#C81E1E] shrink-0">
              <WifiSlash className="w-5 h-5" weight="bold" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#111317]">Service Unavailable</h1>
              <p className="text-xs font-mono text-[#B91C1C]">Temporarily offline</p>
            </div>
          </div>
          <div className="px-6 py-5 space-y-4">
            <p className="text-[14px] text-[#1C1F26] leading-relaxed">
              CyberForge could not verify your session right now. Please try again shortly.
            </p>
            <Button variant="primary" size="md" onClick={hydrateSession}>
              <ArrowsClockwise className="w-4 h-4" weight="bold" />
              <span>Retry Connection</span>
            </Button>
          </div>
        </section>
      </div>
    );
  } else {
    const publicSiteRoutes = (user, landingPath) => {
      const siteProps = {
        currentUser: user,
        defaultAuthLanding: landingPath,
        onPrefetchApp: handlePrefetchApp,
      };
      return (
        <>
          <Route path="/" element={<PublicHomePage {...siteProps} />} />
          <Route path="/ranges" element={<RangesPage {...siteProps} />} />
          <Route path="/curriculum" element={<CurriculumPage {...siteProps} />} />
          <Route path="/terms" element={<LegalPage docType="terms" {...siteProps} />} />
          <Route path="/privacy" element={<LegalPage docType="privacy" {...siteProps} />} />
          <Route
            path="/acceptable-use"
            element={<LegalPage docType="acceptable-use" {...siteProps} />}
          />
        </>
      );
    };

    if (!currentUser) {
      const requestedTarget = `${location.pathname}${location.search}`;
      const safeNext = suppressNextRedirect ? null : sanitizePublicNextPath(requestedTarget);
      const loginRedirect = suppressNextRedirect
        ? '/login'
        : safeNext
          ? `/login?next=${encodeURIComponent(safeNext)}`
          : '/login';
      routedContent = (
        <Routes>
          {publicSiteRoutes(null, '/dashboard')}
          <Route path="/login" element={authElement} />
          <Route path="/signup" element={authElement} />
          <Route path="*" element={<Navigate to={loginRedirect} replace />} />
        </Routes>
      );
    } else {
      const nextParam = new URLSearchParams(location.search).get('next');
      const { path: safeAuthNext } = resolvePostAuthPublicNext(nextParam, currentUser.role);
      const defaultAuthLanding = defaultRouteForPublicRole(currentUser.role);
      const RoleConsole = currentUser.role === 'defender' ? DefenderConsole : AttackerConsole;
      routedContent = (
        <Routes>
          {publicSiteRoutes(currentUser, defaultAuthLanding)}
          <Route path="/tracks" element={<Navigate to="/courses" replace />} />
          <Route
            path="/login"
            element={<Navigate to={safeAuthNext || defaultAuthLanding} replace />}
          />
          <Route
            path="/signup"
            element={<Navigate to={safeAuthNext || defaultAuthLanding} replace />}
          />
          <Route
            path="/home"
            element={
              <RoleLandingPage
                user={currentUser}
                role={currentUser.role || role}
                email={currentUser.email || email}
                onSignOut={handleLogout}
                onNavigateToTasks={() => handleEnterConsole(null)}
                onSelectChallenge={(challenge) => handleEnterConsole(challenge)}
              />
            }
          />
          <Route
            path="/*"
            element={
              <RoleConsole
                user={currentUser}
                capabilities={capabilities}
                onSignOut={handleLogout}
                onOpenOverview={handleOpenOverview}
                onUserUpdated={handleUserUpdated}
                onAccountDeleted={handleLogout}
              />
            }
          />
        </Routes>
      );
    }
  }

  return (
    <>
      <div inert={curtainActive} className="min-h-[100dvh]">
        <Suspense
          fallback={
            <div className="min-h-[100dvh] w-full bg-[#F7F8F5] text-[#0F1614] flex items-center justify-center p-6 font-sans">
              <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-lg bg-white border border-[#0F1614]/12 cf-ao-card">
                <BrandMark size={24} showWordmark surface="light" />
                <div className="inline-flex items-center gap-2 text-sm font-mono text-[#434E4B]">
                  <span className="w-2 h-2 rounded-full bg-[#1D4ED8] animate-pulse" />
                  <span>Loading module...</span>
                </div>
              </div>
            </div>
          }
        >
          {routedContent}
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <KineticTypeCurtain ref={curtainRef} onActiveChange={setCurtainActive} />
      </Suspense>
    </>
  );
}
