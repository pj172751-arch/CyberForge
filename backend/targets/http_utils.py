"""Shared HTTP, header-sanitization, health-cache, and disk-source helpers for target adapters."""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import AbstractSet, Any, Callable, Dict, Iterable, Optional, Tuple

import httpx

MAX_RESPONSE_BYTES = 262_144


@dataclass
class TargetCheckResult:
    matched: bool
    verification_mode: str
    http_status: Optional[int]
    security_level: str
    evidence: str
    wire_trace: Optional[dict] = None


def validate_no_crlf(value: str, field_name: str = "payload") -> str:
    """Reject CR/LF/NUL characters in user-controlled values sent to target ranges."""
    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be a string")
    if "\r" in value or "\n" in value or "\x00" in value:
        raise ValueError(f"Invalid control characters (CR/LF/NUL) in {field_name}")
    return value


def validate_ascii_header_value(val: str, label: str, max_len: int = 512) -> str:
    """Enforce printable ASCII (32..126), bounded length, and zero CR/LF/NUL."""
    s = (val or "").strip()
    if any(ch in s for ch in ("\r", "\n", "\x00")):
        raise ValueError(f"CR/LF/NUL characters are forbidden in {label}")
    if not all(32 <= ord(ch) <= 126 for ch in s):
        raise ValueError(f"Non-ASCII or control characters are forbidden in {label}")
    if len(s) > max_len:
        raise ValueError(f"{label} must be at most {max_len} characters")
    return s


def sanitize_allowlisted_headers(
    request_overrides: Optional[dict],
    allowed_headers: AbstractSet[str],
) -> Dict[str, str]:
    """Filter request override headers strictly against an allowlist + ASCII/length guards."""
    if not request_overrides:
        return {}
    raw_headers = request_overrides.get("headers") or {}
    if not isinstance(raw_headers, dict):
        return {}
    canonical = {h.lower(): h for h in allowed_headers}
    cleaned: Dict[str, str] = {}
    for k, v in list(raw_headers.items())[:8]:
        if v is None:
            continue
        canon = canonical.get(str(k).strip().lower())
        if not canon:
            continue
        val = validate_ascii_header_value(str(v), f"header:{canon}")
        if val:
            cleaned[canon] = val
    return cleaned


def safe_resp_bytes_text(resp: httpx.Response, max_bytes: int = MAX_RESPONSE_BYTES) -> Tuple[str, int]:
    """Decode response body bounded to max_bytes and return (safe_text, raw_byte_length)."""
    content = getattr(resp, "content", None)
    if isinstance(content, (bytes, bytearray)):
        raw_len = len(content)
        bounded = bytes(content[:max_bytes])
        encoding = getattr(resp, "encoding", None) or "utf-8"
        return bounded.decode(encoding, errors="replace"), raw_len
    text = getattr(resp, "text", "") or ""
    encoded = text.encode("utf-8", errors="replace")
    return text[:max_bytes], len(encoded)


class SingleflightHealthCache:
    """Thread-safe TTL cache with a singleflight fetch lock to protect health probes from bursts."""

    def __init__(self, ttl: float = 8.0) -> None:
        self.ttl = float(ttl)
        self._cache_lock = threading.Lock()
        self._fetch_lock = threading.Lock()
        self._entry: Optional[Tuple[float, Dict[str, Any]]] = None

    def clear(self) -> None:
        with self._cache_lock:
            self._entry = None

    def get_or_fetch(self, probe_fn: Callable[[], Dict[str, Any]], force: bool = False) -> Dict[str, Any]:
        now = time.monotonic()
        if not force:
            with self._cache_lock:
                if self._entry is not None:
                    cached_at, cached_payload = self._entry
                    age = now - cached_at
                    if age < self.ttl:
                        return {**cached_payload, "cached": True, "cache_age_seconds": max(0, int(age))}

        with self._fetch_lock:
            now = time.monotonic()
            if not force:
                with self._cache_lock:
                    if self._entry is not None:
                        cached_at, cached_payload = self._entry
                        age = now - cached_at
                        if age < self.ttl:
                            return {**cached_payload, "cached": True, "cache_age_seconds": max(0, int(age))}

            fresh = probe_fn()
            with self._cache_lock:
                self._entry = (time.monotonic(), fresh)
            return {**fresh, "cached": False, "cache_age_seconds": 0}


def resolve_handler_path(
    handlers_root: Path,
    valid_modules: AbstractSet[str],
    valid_levels: Iterable[str],
    module_key: str,
    level: str,
) -> Path:
    """Resolve a target tier .py path on disk while preventing path traversal outside handlers_root."""
    if module_key not in valid_modules or level not in valid_levels:
        raise ValueError("Invalid module or tier")
    root_resolved = handlers_root.resolve()
    candidate = (root_resolved / module_key / f"{level}.py").resolve()
    if not candidate.is_relative_to(root_resolved):
        raise ValueError("Handler path escapes HANDLERS_ROOT")
    return candidate


@lru_cache(maxsize=64)
def read_disk_handler(
    handlers_root: Path,
    valid_modules: frozenset[str],
    valid_levels: tuple[str, ...],
    module_key: str,
    level: str,
) -> Optional[str]:
    """Read and cache a validated handler file from disk."""
    if module_key not in valid_modules or level not in valid_levels:
        return None
    target_path = resolve_handler_path(handlers_root, valid_modules, valid_levels, module_key, level)
    if not target_path.is_file():
        return None
    return target_path.read_text(encoding="utf-8")


def build_json_wire_trace(
    resp: httpx.Response,
    req_method: str,
    req_url: str,
    req_headers: Dict[str, str],
    req_body_preview: str,
    safe_text: str,
    body_bytes: int,
    latency_ms: float,
    extra_fields: Optional[Dict[str, Any]] = None,
) -> dict:
    """Build a sanitized HTTP wire trace dictionary with masked Authorization headers."""
    masked_headers: Dict[str, str] = {}
    for k, v in req_headers.items():
        if k.lower() == "authorization":
            masked_headers[k] = "Bearer [redacted]" if v.lower().startswith("bearer ") else "[redacted]"
        else:
            masked_headers[k] = v[:180]
    resp_headers: Dict[str, str] = {}
    for key in ("content-type", "cache-control", "location", "server"):
        val = resp.headers.get(key)
        if val:
            resp_headers[key] = val[:240]
    trace: Dict[str, Any] = {
        "request_method": req_method,
        "request_url": req_url,
        "request_headers": masked_headers,
        "request_body_preview": (req_body_preview or "")[:240],
        "response_status": resp.status_code,
        "status_code": resp.status_code,
        "body_bytes": body_bytes,
        "response_headers": resp_headers,
        "set_cookies": [],
        "body_snippet": safe_text[:600],
        "latency_ms": round(latency_ms, 1),
    }
    if extra_fields:
        trace.update(extra_fields)
    return trace
