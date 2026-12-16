import { useCallback, useEffect, useState } from 'react';
import { getUserScopedKey } from '../../shared/api/sessionSync';
import { fetchRoleCourse, fetchRoleCourses } from '../api/learnerApi';

const SIDEBAR_PREF_PREFIX = 'cf_focus_sidebar';

function isAbort(err, signal) {
  return err?.name === 'AbortError' || Boolean(signal?.aborted);
}

function readInitialSidebarOpen(user) {
  const key = getUserScopedKey(SIDEBAR_PREF_PREFIX, user);
  if (key && typeof window !== 'undefined') {
    try {
      const stored = window.localStorage?.getItem(key);
      if (stored === 'open') return true;
      if (stored === 'closed') return false;
    } catch {
      // Ignore storage errors; fall back to viewport default.
    }
  }
  // Default collapsed so the 50/50 dual-screen Focus Lab breathes; users can open Sidebar anytime.
  return false;
}

/** User-scoped open/collapsed preference for the lab focus sidebar (UI-only, no sensitive data). */
export function useFocusSidebarOpen(user) {
  const [open, setOpen] = useState(() => readInitialSidebarOpen(user));
  const userKey = getUserScopedKey(SIDEBAR_PREF_PREFIX, user);

  useEffect(() => {
    if (!userKey || typeof window === 'undefined') return;
    try {
      window.localStorage?.setItem(userKey, open ? 'open' : 'closed');
    } catch {
      // Ignore storage errors
    }
  }, [open, userKey]);

  return [open, setOpen];
}

/**
 * Role-scoped course catalog (`GET /api/curriculum/courses`). Refetches every time
 * `enabled` flips on so progress stays fresh after returning from a live lab.
 */
export function useCourseCatalog(enabled = true) {
  const [state, setState] = useState({ courses: [], summary: null, error: '', settledNonce: -1 });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    fetchRoleCourses({ signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({
          courses: Array.isArray(data?.courses) ? data.courses : [],
          summary: data?.summary || null,
          error: '',
          settledNonce: nonce,
        });
      })
      .catch((err) => {
        if (isAbort(err, controller.signal)) return;
        setState((prev) => ({
          ...prev,
          error: err?.message || 'Unable to load topic courses.',
          settledNonce: nonce,
        }));
      });
    return () => controller.abort();
  }, [enabled, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return {
    courses: state.courses,
    summary: state.summary,
    loading: Boolean(enabled) && state.settledNonce !== nonce,
    error: state.error,
    reload,
  };
}

/**
 * One course with its syllabus (`GET /api/curriculum/courses/:id`). Mystery masking and
 * answer-key stripping happen server-side; the client renders the payload as-is.
 */
export function useCourseDetail(courseId) {
  const [state, setState] = useState({
    courseId: null,
    course: null,
    error: '',
    settledNonce: -1,
  });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!courseId) return undefined;
    const controller = new AbortController();
    fetchRoleCourse(courseId, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({ courseId, course: data || null, error: '', settledNonce: nonce });
      })
      .catch((err) => {
        if (isAbort(err, controller.signal)) return;
        setState({
          courseId,
          course: null,
          error:
            err?.status === 403
              ? 'This course belongs to the other training role.'
              : err?.status === 404
                ? 'That course does not exist.'
                : err?.message || 'Unable to open this course.',
          settledNonce: nonce,
        });
      });
    return () => controller.abort();
  }, [courseId, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  if (!courseId) {
    return { course: null, loading: false, error: '', reload };
  }
  const stale = state.courseId !== courseId;
  return {
    course: stale ? null : state.course,
    loading: stale || state.settledNonce !== nonce,
    error: stale ? '' : state.error,
    reload,
  };
}
