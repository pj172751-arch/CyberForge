"""Unified per-user and global range execution concurrency semaphore."""

from __future__ import annotations

import os
import threading
import time
from contextlib import contextmanager
from typing import Dict, Iterator

from fastapi import HTTPException

_GLOBAL_RANGE_MAX = max(
    1,
    int(os.getenv("RANGE_MAX_GLOBAL_CONCURRENCY", os.getenv("DVWA_MAX_GLOBAL_CONCURRENCY", "8"))),
)
_USER_RANGE_MAX = max(
    1,
    int(os.getenv("RANGE_MAX_USER_CONCURRENCY", os.getenv("DVWA_MAX_USER_CONCURRENCY", "2"))),
)
_MAX_RANGE_SEM_ENTRIES = 10_000
_GLOBAL_RANGE_SEM = threading.BoundedSemaphore(_GLOBAL_RANGE_MAX)
_USER_RANGE_SEMS: Dict[str, threading.BoundedSemaphore] = {}
_USER_RANGE_LAST_SEEN: Dict[str, float] = {}
_USER_RANGE_LOCK = threading.Lock()


@contextmanager
def acquire_range_slot(user_key: str) -> Iterator[None]:
    """Acquire per-user and global target-range semaphores across all engines with split 429 copy."""
    key = (user_key or "anonymous").strip() or "anonymous"
    now = time.time()
    with _USER_RANGE_LOCK:
        if len(_USER_RANGE_SEMS) >= _MAX_RANGE_SEM_ENTRIES and key not in _USER_RANGE_SEMS:
            stale_keys = [k for k, ts in _USER_RANGE_LAST_SEEN.items() if now - ts > 1800.0]
            for sk in stale_keys:
                _USER_RANGE_SEMS.pop(sk, None)
                _USER_RANGE_LAST_SEEN.pop(sk, None)
            while len(_USER_RANGE_SEMS) >= _MAX_RANGE_SEM_ENTRIES:
                oldest = min(_USER_RANGE_LAST_SEEN, key=_USER_RANGE_LAST_SEEN.get, default=None)
                if oldest is None:
                    break
                _USER_RANGE_SEMS.pop(oldest, None)
                _USER_RANGE_LAST_SEEN.pop(oldest, None)
        user_sem = _USER_RANGE_SEMS.get(key)
        if user_sem is None:
            user_sem = threading.BoundedSemaphore(_USER_RANGE_MAX)
            _USER_RANGE_SEMS[key] = user_sem
        _USER_RANGE_LAST_SEEN[key] = now

    if not user_sem.acquire(timeout=2.0):
        raise HTTPException(
            status_code=429,
            detail="Another lab run is still finishing on your account — wait a moment and retry.",
            headers={"Retry-After": "3"},
        )
    try:
        if not _GLOBAL_RANGE_SEM.acquire(timeout=2.0):
            raise HTTPException(
                status_code=429,
                detail="Lab range is busy with other trainees — your run was not scored. Retry in ~3s.",
                headers={"Retry-After": "3"},
            )
        try:
            yield
        finally:
            _GLOBAL_RANGE_SEM.release()
    finally:
        user_sem.release()
