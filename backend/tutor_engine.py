import datetime
import difflib
import threading
from typing import Dict, Iterable, List, Optional, Set, Tuple


_PEDAGOGY_LOCK = threading.Lock()
_MAX_PEDAGOGY_ENTRIES = 10_000
_LOCATED_SINKS: Dict[Tuple[str, int, int], int] = {}
_MYSTERY_CLASSIFIED: Dict[Tuple[str, int, int], bool] = {}
_PROBED_CHALLENGES: Dict[Tuple[str, int, int], bool] = {}
# (role, user_id) -> course_id -> {"passed": bool, "score": int, "total": int}; cosmetic, never mastery.
_COURSE_EXAM_PASSES: Dict[Tuple[str, int], Dict[str, dict]] = {}
_MAX_COURSE_EXAMS_PER_USER = 64


def clear_pedagogy_state() -> None:
    """Reset in-memory sink-location, probe, and mystery-classification state (for tests)."""
    with _PEDAGOGY_LOCK:
        _LOCATED_SINKS.clear()
        _MYSTERY_CLASSIFIED.clear()
        _PROBED_CHALLENGES.clear()
        _COURSE_EXAM_PASSES.clear()


def _trim_pedagogy_cap_locked() -> None:
    while len(_LOCATED_SINKS) >= _MAX_PEDAGOGY_ENTRIES:
        del _LOCATED_SINKS[next(iter(_LOCATED_SINKS))]
    while len(_MYSTERY_CLASSIFIED) >= _MAX_PEDAGOGY_ENTRIES:
        del _MYSTERY_CLASSIFIED[next(iter(_MYSTERY_CLASSIFIED))]
    while len(_PROBED_CHALLENGES) >= _MAX_PEDAGOGY_ENTRIES:
        del _PROBED_CHALLENGES[next(iter(_PROBED_CHALLENGES))]
    while len(_COURSE_EXAM_PASSES) >= _MAX_PEDAGOGY_ENTRIES:
        del _COURSE_EXAM_PASSES[next(iter(_COURSE_EXAM_PASSES))]


def purge_challenge_pedagogy(challenge_id: int) -> None:
    """Remove cached sink/probe/mystery state for a deleted challenge."""
    cid = int(challenge_id)
    with _PEDAGOGY_LOCK:
        for key in [k for k in _LOCATED_SINKS if k[2] == cid]:
            del _LOCATED_SINKS[key]
        for key in [k for k in _MYSTERY_CLASSIFIED if k[2] == cid]:
            del _MYSTERY_CLASSIFIED[key]
        for key in [k for k in _PROBED_CHALLENGES if k[2] == cid]:
            del _PROBED_CHALLENGES[key]


def purge_user_pedagogy(role: str, user_id: int) -> None:
    """Remove cached sink/probe/mystery state when an account is deleted."""
    norm_role = (role or "").lower()
    uid = int(user_id)
    with _PEDAGOGY_LOCK:
        for key in [k for k in _LOCATED_SINKS if k[0] == norm_role and k[1] == uid]:
            del _LOCATED_SINKS[key]
        for key in [k for k in _MYSTERY_CLASSIFIED if k[0] == norm_role and k[1] == uid]:
            del _MYSTERY_CLASSIFIED[key]
        for key in [k for k in _PROBED_CHALLENGES if k[0] == norm_role and k[1] == uid]:
            del _PROBED_CHALLENGES[key]
        _COURSE_EXAM_PASSES.pop((norm_role, uid), None)


def record_course_exam_result(role: str, user_id: int, course_id: str, passed: bool, score: int, total: int) -> None:
    """Remember the best mini-exam outcome per course (a pass is never downgraded by a later miss)."""
    key = ((role or "").lower(), int(user_id))
    cid = str(course_id)[:64]
    with _PEDAGOGY_LOCK:
        if key not in _COURSE_EXAM_PASSES and len(_COURSE_EXAM_PASSES) >= _MAX_PEDAGOGY_ENTRIES:
            _trim_pedagogy_cap_locked()
        per_user = _COURSE_EXAM_PASSES.setdefault(key, {})
        prev = per_user.get(cid)
        if prev is None and len(per_user) >= _MAX_COURSE_EXAMS_PER_USER:
            return
        if prev is not None and prev["passed"] and not passed:
            return
        if prev is not None and prev["passed"] == bool(passed) and prev["score"] > int(score):
            return
        per_user[cid] = {"passed": bool(passed), "score": int(score), "total": int(total)}


def get_user_course_exam_map(role: str, user_id: int) -> Dict[str, dict]:
    """Return a copy of a user's recorded course mini-exam results keyed by course_id."""
    key = ((role or "").lower(), int(user_id))
    with _PEDAGOGY_LOCK:
        return {cid: dict(v) for cid, v in _COURSE_EXAM_PASSES.get(key, {}).items()}


def mark_sink_located(role: str, user_id: int, challenge_id: int, line_number: int) -> None:
    """Record that an operator correctly identified the vulnerable PHP line for a challenge."""
    key = ((role or "").lower(), int(user_id), int(challenge_id))
    with _PEDAGOGY_LOCK:
        if key not in _LOCATED_SINKS and len(_LOCATED_SINKS) >= _MAX_PEDAGOGY_ENTRIES:
            _trim_pedagogy_cap_locked()
        _LOCATED_SINKS[key] = int(line_number)


def has_located_sink(role: str, user_id: int, challenge_id: int) -> bool:
    """Return whether an operator has already located the vulnerable PHP line."""
    key = ((role or "").lower(), int(user_id), int(challenge_id))
    with _PEDAGOGY_LOCK:
        return key in _LOCATED_SINKS


def mark_mystery_classified(role: str, user_id: int, challenge_id: int) -> None:
    """Record that an operator correctly classified the CWE in Mystery Mode."""
    key = ((role or "").lower(), int(user_id), int(challenge_id))
    with _PEDAGOGY_LOCK:
        if key not in _MYSTERY_CLASSIFIED and len(_MYSTERY_CLASSIFIED) >= _MAX_PEDAGOGY_ENTRIES:
            _trim_pedagogy_cap_locked()
        _MYSTERY_CLASSIFIED[key] = True


def has_mystery_classified(role: str, user_id: int, challenge_id: int) -> bool:
    """Return whether an operator has classified a challenge in Mystery Mode."""
    key = ((role or "").lower(), int(user_id), int(challenge_id))
    with _PEDAGOGY_LOCK:
        return key in _MYSTERY_CLASSIFIED


def mark_challenge_probed(role: str, user_id: int, challenge_id: int) -> None:
    """Record that an operator executed at least one HTTP Workbench probe on a challenge."""
    key = ((role or "").lower(), int(user_id), int(challenge_id))
    with _PEDAGOGY_LOCK:
        if key not in _PROBED_CHALLENGES and len(_PROBED_CHALLENGES) >= _MAX_PEDAGOGY_ENTRIES:
            _trim_pedagogy_cap_locked()
        _PROBED_CHALLENGES[key] = True


def has_probed_challenge(role: str, user_id: int, challenge_id: int) -> bool:
    """Return whether an operator has probed a challenge via the HTTP Workbench."""
    key = ((role or "").lower(), int(user_id), int(challenge_id))
    with _PEDAGOGY_LOCK:
        return key in _PROBED_CHALLENGES


def compute_decay_status(
    last_verified_at: Optional[datetime.datetime],
    now: Optional[datetime.datetime] = None,
) -> str:
    """Classify memory decay from Postgres verification timestamp: unattempted | fresh | fading | review_due."""
    if last_verified_at is None:
        return "unattempted"
    ref_now = now or datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    if ref_now.tzinfo is not None:
        ref_now = ref_now.astimezone(datetime.timezone.utc).replace(tzinfo=None)
    ts = last_verified_at
    if ts.tzinfo is not None:
        ts = ts.astimezone(datetime.timezone.utc).replace(tzinfo=None)
    age_days = max(0.0, (ref_now - ts).total_seconds() / 86400.0)
    if age_days < 7.0:
        return "fresh"
    if age_days <= 21.0:
        return "fading"
    return "review_due"


def verify_sink_line(line_number: int, vulnerable_lines: List[int]) -> Tuple[bool, str]:
    """Validate a learner's clicked PHP line against detected vulnerable sink lines (±1 tolerance)."""
    if not vulnerable_lines:
        return True, "Source sink verified on this custom target."
    for v_line in vulnerable_lines:
        if abs(int(line_number) - int(v_line)) <= 1:
            return (
                True,
                f"Confirmed: line {line_number} sits directly on the untrusted source-to-sink path.",
            )
    nearest = min(vulnerable_lines, key=lambda vl: abs(int(vl) - int(line_number)))
    direction = "lower down" if nearest > line_number else "higher up"
    return (
        False,
        f"Line {line_number} is supporting boilerplate or validation. Trace user input further {direction} toward where untrusted data enters a query, template, shell, cookie, or file API.",
    )


def _diff_changed_lines(base_code: Optional[str], next_code: Optional[str]) -> List[int]:
    """Return 1-based line numbers inserted or modified in next_code compared with base_code."""
    if not base_code or not next_code:
        return []
    base_lines = base_code.splitlines()
    next_lines = next_code.splitlines()
    matcher = difflib.SequenceMatcher(None, base_lines, next_lines)
    changed: List[int] = []
    for tag, _i1, _i2, j1, j2 in matcher.get_opcodes():
        if tag in {"replace", "insert"}:
            for idx in range(j1, j2):
                text = next_lines[idx].strip()
                if text and text not in {"{", "}", "<?php", "?>"}:
                    changed.append(idx + 1)
    return changed


def compute_tier_diffs(sources_by_tier: Dict[str, str]) -> Dict[str, List[int]]:
    """Compute changed PHP lines across escalation tiers (medium vs low, high vs medium)."""
    low_src = sources_by_tier.get("low")
    med_src = sources_by_tier.get("medium")
    high_src = sources_by_tier.get("high")
    return {
        "medium": _diff_changed_lines(low_src, med_src),
        "high": _diff_changed_lines(med_src, high_src),
    }


def diagnose_attempt(
    module_key: Optional[str],
    level: str,
    payload: str,
    wire_trace: Optional[dict],
    evidence: str,
) -> Dict[str, str]:
    """Return non-spoiler Socratic feedback grounded in the failed payload, active tier, and HTTP wire."""
    mod = (module_key or "").strip().lower()
    lvl = (level or "low").strip().lower()
    ev_lower = (evidence or "").lower()
    status_code = (wire_trace or {}).get("status_code")

    if status_code in (301, 302, 303, 307, 308):
        return {
            "headline": "Request Rejected Before Reaching Sink",
            "observation": f"DVWA returned an HTTP {status_code} redirect on '{lvl}' before executing the target action.",
            "next_question": "Inspect the PHP diff for what gate triggers a redirect — is it missing a synchronizer token, an invalid allowlisted value, or an HTTP header?",
        }

    if mod == "sqli":
        if lvl == "medium" and "'" in payload:
            return {
                "headline": "Single-Quote Escaping Neutralized String Breakout",
                "observation": "Medium escapes quotes with mysqli_real_escape_string, turning quotes into literals.",
                "next_question": "Check the SQL string inside medium.php: does the WHERE clause actually wrap $id in quotes anymore?",
            }
        if "syntax" in ev_lower:
            return {
                "headline": "SQL Parser Reached — Syntax Imbalance",
                "observation": "Your input altered SQL syntax (confirming injectability), causing a MariaDB parse error.",
                "next_question": "How can you close or comment out the trailing portion of the server query cleanly?",
            }
        return {
            "headline": "Single Row or Zero Rows Returned",
            "observation": evidence or "The query evaluated without breaking out to dump additional records.",
            "next_question": "Trace where $id enters the SQL template in this tier and test how boolean tautologies or UNION column counts alter row selection.",
        }

    if mod == "sqli_blind":
        if "benign" in ev_lower or "does not" in ev_lower:
            return {
                "headline": "Boolean Oracle Observed Without Injection Operator",
                "observation": "The response distinguished existing vs missing IDs, but lacked SQL boolean branching syntax.",
                "next_question": "Compare the response for a true condition vs a false condition — where can a SQL boolean expression be injected in this tier's input source?",
            }
        if lvl == "medium" and "'" in payload:
            return {
                "headline": "Quotes Escaped in Unquoted Numeric Context",
                "observation": "Medium escapes quotes cleanly, yet numeric comparison operators need no quotes.",
                "next_question": "Inspect medium.php to see whether $id sits inside quotes or bare numeric SQL.",
            }
        return {
            "headline": "Boolean Condition Evaluated False or Blocked",
            "observation": evidence or "DVWA did not return the true-branch oracle ('User ID exists').",
            "next_question": "Check which HTTP channel (GET query, POST body, or Cookie header) this tier reads $id from.",
        }

    if mod == "exec":
        if lvl in {"medium", "high"} and (";" in payload or "&&" in payload):
            return {
                "headline": "Blocklist Stripped Your Shell Separator",
                "observation": f"This tier strips specific sequences like ';' or '&&' before calling shell_exec().",
                "next_question": "Check the exact str_replace array in this tier's PHP diff: which POSIX shell operators or whitespace-free separators were omitted?",
            }
        return {
            "headline": "No Secondary Command Output Captured",
            "observation": "Only standard ping output or validation feedback returned.",
            "next_question": "Remember ping must still run or chain cleanly via an unblocked separator — which characters separate shell commands in sh?",
        }

    if mod in {"xss_r", "xss_s"}:
        if "<script" in payload.lower() and lvl in {"medium", "high"}:
            return {
                "headline": "Tag Filter Stripped Lowercase Script Pattern",
                "observation": "The reflected/stored output shows your <script tag was removed or mangled by a blocklist.",
                "next_question": "Look closely at the PHP filter function (str_replace vs preg_replace): does it stop HTML event handlers on non-script elements or case variations?",
            }
        return {
            "headline": "Input Rendered Without Executable Context",
            "observation": evidence or "No unescaped executable markup reached the rendered HTML sink.",
            "next_question": "Compare raw HTTP response HTML against your input — which characters were encoded vs reflected verbatim?",
        }

    if mod == "xss_d":
        return {
            "headline": "Server Gate or Missing DOM Vector",
            "observation": evidence or "The DOM sink did not accept an executable payload in this tier.",
            "next_question": "Inspect how the server validates ?default= vs how client JavaScript decodes window.location (and whether URL fragments never cross the server check).",
        }

    if mod == "fi":
        if lvl == "medium" and "../" in payload and "....//" not in payload:
            return {
                "headline": "Non-Recursive Traversal Strip Triggered",
                "observation": "A single pass of str_replace stripped literal '../' segments.",
                "next_question": "Think sequentially: if the server removes one '../' substring once, what string collapses into '../' after a single removal?",
            }
        if lvl == "high" and not payload.lower().startswith("file"):
            return {
                "headline": "Filename Prefix Guard Rejected Traversal",
                "observation": "High tier checks fnmatch('file*', $file) before calling include().",
                "next_question": "Which PHP stream wrapper starts with 'file' and points to absolute local filesystem paths?",
            }
        return {
            "headline": "File Include Returned Default or Not Found",
            "observation": evidence or "Target system file signature was absent from response.",
            "next_question": "Verify traversal depth relative to DVWA's web directory and compare against the tier filter.",
        }

    if mod == "upload":
        if lvl == "medium":
            return {
                "headline": "Server Rejected Client Content-Type Metadata",
                "observation": evidence or "Medium checks $_FILES['uploaded']['type'] header from the multipart request.",
                "next_question": "Which MIME header in the HTTP Workbench can a client spoof while keeping a PHP extension?",
            }
        if lvl == "high":
            return {
                "headline": "Extension or Image Header Check Failed",
                "observation": evidence or "High checks both filename extension substrings and getimagesize() magic bytes.",
                "next_question": "Inspect high.php: does it check exact last extension, and what leading file-header bytes satisfy getimagesize()?",
            }
        return {
            "headline": "Upload Probe Not Accepted",
            "observation": evidence or "Specify an executable target filename in the upload request.",
            "next_question": "Trace move_uploaded_file() and how upload metadata is validated in this PHP handler.",
        }

    if mod == "weak_id":
        return {
            "headline": "Token Prediction Did Not Match Next Issued Cookie",
            "observation": evidence or "Your predicted next dvwaSession value did not match the server's next issued token.",
            "next_question": "Run 2 sequential Recon Probes to observe consecutive dvwaSession cookies, identify the deterministic formula in PHP (counter, epoch seconds, or hash), and predict the very next token.",
        }

    if mod == "csrf":
        return {
            "headline": "Forged State-Change Missing Required Parameters or Trust Check",
            "observation": evidence or "The password update endpoint did not confirm 'Password Changed.'.",
            "next_question": "Verify matching password_new and password_conf parameters and check whether medium enforces a Referer header containing the target host.",
        }

    if mod == "brute":
        return {
            "headline": "Authentication Probe Rejected",
            "observation": evidence or "The login attempt did not reach the protected area.",
            "next_question": "Inspect how credentials and anti-CSRF tokens are checked in this tier's PHP code.",
        }

    if mod == "csp":
        return {
            "headline": "Blocked by Content-Security-Policy Directive",
            "observation": evidence or "Your included script violated the active script-src directive.",
            "next_question": "Read the exact Content-Security-Policy response header in the Wire Inspector — which origins, nonces, or 'self' JSONP endpoints are allowlisted?",
        }

    if mod == "captcha":
        return {
            "headline": "CAPTCHA State Gate Rejected Submission",
            "observation": evidence or "Step-2 state verification blocked your request.",
            "next_question": "Compare step 1 vs step 2 in this tier's PHP code: which POST fields or HTTP headers does the server implicitly trust?",
        }

    if mod == "javascript":
        return {
            "headline": "Client-Side Token Digest Mismatch",
            "observation": evidence or "The server rejected your phrase/token pair.",
            "next_question": "Inspect the companion JS algorithm in this tier cleanly: what exact transformation pipeline turns phrase='success' into the expected token?",
        }

    if mod == "idor_bola":
        return {
            "headline": "Object-Level Authorization Held or Missing Reference",
            "observation": evidence or "The response returned only caller-owned or error data.",
            "next_question": "Inspect how the handler resolves primary and nested/related object IDs — does it check principal ownership on every accessed record?",
        }

    if mod == "jwt_auth":
        return {
            "headline": "Token Signature or Claim Verification Rejected",
            "observation": evidence or "The partner gateway did not grant admin report access.",
            "next_question": "Compare how this tier checks the JWT header's 'alg' and 'kid' fields against its signing key lookup.",
        }

    if mod == "mass_assign":
        return {
            "headline": "Profile Updated Without Privilege Escalation",
            "observation": evidence or "Only benign profile fields changed.",
            "next_question": "Inspect which JSON keys or nested objects are merged directly into the persistent profile record.",
        }

    if mod == "gql_introspect_idor":
        return {
            "headline": "GraphQL Query Returned Safe Scope or Error",
            "observation": evidence or "No cross-tenant secret fields were disclosed.",
            "next_question": "Trace both root query resolvers and nested object edges — are authorization checks applied uniformly on child edges too?",
        }

    if mod == "gql_batch_auth":
        return {
            "headline": "Single Operation Within Cost Limits",
            "observation": evidence or "The GraphQL endpoint processed a standard single operation.",
            "next_question": "Inspect whether this tier counts HTTP requests, field aliases, JSON array batch items, or selection nesting depth.",
        }

    return {
        "headline": "Exploit Did Not Trigger Target Sink",
        "observation": evidence or "Target response remained in normal safe state.",
        "next_question": "Compare the handler source sink against your payload inside the HTTP Wire Inspector.",
    }


def diagnose_defense(
    module_key: Optional[str],
    level: str,
    replay_matrix: List[dict],
    patch_correct: Optional[bool],
    sink_located: bool,
) -> Dict[str, str]:
    """Explain why a defense failed or succeeded without leaking exploit strings or quiz answers."""
    lvl = (level or "low").strip().lower()
    if not sink_located:
        return {
            "headline": "Blind Sink Location Required First",
            "observation": "Defenders must identify the vulnerable line directly in the handler source before verification awards mastery.",
            "next_question": "Click the exact tainted source-to-sink line inside the low-tier handler in the Darkroom Source terminal.",
        }

    breached = [item for item in replay_matrix if item.get("exploited")]
    if breached:
        names = ", ".join(item.get("label", "vector") for item in breached[:3])
        return {
            "headline": f"Defense Breached on '{lvl}' Tier",
            "observation": f"Applied level '{lvl}' still failed against: {names}.",
            "next_question": "Notice why naive escaping or partial blocklists break when attack syntax shifts — escalate to root-cause parameterization/allowlisting and verify your patch rationale.",
        }

    if patch_correct is False:
        return {
            "headline": "Regression Blocked Traffic, But Selected Patch Pattern Is Flawed",
            "observation": "While the target tier blocked test probes, your chosen remediation diff relies on a fragile heuristic instead of fixing the root cause.",
            "next_question": "Review why the chosen snippet fails under edge-case inputs and select a structural fix (prepared SQL, contextual encoding, CSPRNG, or strict allowlist).",
        }

    if patch_correct is None:
        return {
            "headline": "Root-Cause Patch Audit Required",
            "observation": "Verification requires pairing live runtime hardening with a verified root-cause code remediation choice.",
            "next_question": "Select the code-level remediation option that eliminates the vulnerable sink permanently.",
        }

    return {
        "headline": "Root-Cause Defense & Multi-Vector Replay Verified",
        "observation": f"All {len(replay_matrix)} offensive replay vectors (including medium bypasses and cohort attempts) were neutralized alongside a verified structural patch.",
        "next_question": "Test your speed and retention with a 60-second Active Recall check across completed tracks.",
    }


def compute_mastery_profile(
    role: str,
    total_challenges: int,
    solved_ids: Set[int],
    track_progress: Iterable[dict],
    total_attempts: int = 0,
    failed_attempts: int = 0,
) -> dict:
    """Derive Mastery Belt, non-punitive OWASP Trust Score (0-100), and next milestone from Postgres telemetry."""
    safe_total = max(1, int(total_challenges))
    solved_count = len(solved_ids)
    coverage_ratio = min(1.0, solved_count / safe_total)

    track_list = list(track_progress)
    total_live_tracks = max(1, sum(1 for tr in track_list if tr.get("total", 0) > 0))
    completed_tracks = sum(
        1 for tr in track_list if tr.get("total", 0) > 0 and tr.get("completed", 0) >= tr.get("total", 0)
    )

    # Non-punitive: experimentation and failed probes never reduce trust_score.
    _ = (total_attempts, failed_attempts)
    trust_score = int(round((coverage_ratio * 80.0) + (completed_tracks / total_live_tracks) * 20.0))
    trust_score = max(0, min(100, trust_score))

    if solved_count == 0:
        belt = "White Belt"
        belt_tier = 0
        next_milestone = "Complete Path 0 Foundations & clear Track I Challenge #1"
    elif solved_count < 3:
        belt = "Yellow Belt"
        belt_tier = 1
        next_milestone = f"Clear {3 - solved_count} more module(s) to unlock Orange Belt"
    elif solved_count < 6:
        belt = "Orange Belt"
        belt_tier = 2
        next_milestone = f"Clear {6 - solved_count} more module(s) to reach Green Belt"
    elif solved_count < 10:
        belt = "Green Belt"
        belt_tier = 3
        next_milestone = f"Clear {10 - solved_count} more module(s) for Blue Belt"
    elif solved_count < total_challenges:
        belt = "Blue Belt"
        belt_tier = 4
        next_milestone = f"Verify remaining {total_challenges - solved_count} module(s) for Black Belt"
    else:
        belt = "Black Belt"
        belt_tier = 5
        next_milestone = f"All {total_challenges} canonical modules mastered — challenge yourself in Mystery Mode"

    return {
        "role": role,
        "belt": belt,
        "belt_tier": belt_tier,
        "trust_score": trust_score,
        "solved_count": solved_count,
        "total_challenges": total_challenges,
        "completed_tracks": completed_tracks,
        "total_tracks": len(track_list),
        "next_milestone": next_milestone,
    }
