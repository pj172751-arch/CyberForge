import datetime
import os
import re
from typing import Dict, Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, StrictInt, field_validator, model_validator

from .security import validate_strong_password


RoleType = Literal["admin", "moderator", "attacker", "defender"]

_DVWA_PAGE_REF_RE = re.compile(
    r"(?:vulnerabilities|modern|ai)/[a-z0-9_]+/(?:\?[a-z0-9_=&%-]*)?",
    re.IGNORECASE,
)


def validate_optional_strong_password(
    v: Optional[str],
    username: Optional[str] = None,
    email: Optional[str] = None,
) -> Optional[str]:
    """Validate optional update password only when non-empty."""
    if v is None or v == "":
        return None
    return validate_strong_password(v, username=username, email=email)


def validate_dvwa_page_ref(value: str) -> str:
    """Enforce SSRF-safe canonical relative DVWA vulnerability paths."""
    if not isinstance(value, str):
        raise ValueError("dvwa_page_ref must be a string")
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("dvwa_page_ref cannot be empty")
    if any(ord(ch) < 32 or ord(ch) == 127 or ch.isspace() for ch in cleaned):
        raise ValueError("dvwa_page_ref must not contain whitespace or control characters")
    lowered = cleaned.lower()
    if "://" in lowered or lowered.startswith(("http:", "https:", "//")) or ".." in cleaned or "@" in cleaned:
        raise ValueError("dvwa_page_ref must be a relative vulnerabilities/<module>/ path")
    if not _DVWA_PAGE_REF_RE.fullmatch(cleaned):
        raise ValueError("dvwa_page_ref must match vulnerabilities/<module>/, modern/<module>/, or ai/<module>/")
    return cleaned


# --- Auth & Account Schemas ---
class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username_or_email: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=256)
    account_type: Optional[str] = Field(default=None, max_length=20)  # 'admin', 'moderator', 'attacker', 'defender'
    remember_me: bool = Field(default=True)


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=2, max_length=50)
    email: EmailStr
    password: str = Field(min_length=10, max_length=72)
    role: Literal["attacker", "defender"]
    age: StrictInt = Field(ge=13, le=120)
    remember_me: bool = Field(default=True)
    accepted_terms: bool

    @field_validator("accepted_terms")
    @classmethod
    def check_accepted_terms(cls, v: bool) -> bool:
        if v is not True:
            raise ValueError(
                "You must accept the Terms of Service, Privacy Policy, and Acceptable Use Policy to register."
            )
        return v

    @field_validator("password")
    @classmethod
    def check_password_strength(cls, v: str) -> str:
        return validate_strong_password(v)

    @model_validator(mode="after")
    def check_password_against_identity(self):
        validate_strong_password(self.password, username=self.username, email=str(self.email))
        return self


class AuthUserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: int
    username: str
    email: str
    role: str
    age: Optional[int] = None
    created_at: datetime.datetime


class LoginResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    status: str
    message: str
    user: AuthUserResponse
    csrf_token: Optional[str] = None
    access_token: Optional[str] = None


class SessionResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    user: AuthUserResponse
    csrf_token: str


class PasswordChangeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Optional[RoleType] = None
    user_id: Optional[int] = None
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=10, max_length=72)

    @field_validator("new_password")
    @classmethod
    def check_new_password_strength(cls, v: str) -> str:
        return validate_strong_password(v)


class AccountDeleteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Optional[RoleType] = None
    user_id: Optional[int] = None
    password: str = Field(min_length=1, max_length=256)


class ModeratorCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=2, max_length=50)
    email: EmailStr
    password: str = Field(min_length=10, max_length=72)
    admin_id: Optional[int] = None

    @field_validator("password")
    @classmethod
    def check_password_strength(cls, v: str) -> str:
        return validate_strong_password(v)

    @model_validator(mode="after")
    def check_password_against_identity(self):
        validate_strong_password(self.password, username=self.username, email=str(self.email))
        return self


class ModeratorUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: Optional[str] = Field(default=None, min_length=2, max_length=50)
    email: Optional[EmailStr] = None
    password: Optional[str] = None
    admin_id: Optional[int] = None

    @field_validator("password")
    @classmethod
    def check_optional_password(cls, v: Optional[str]) -> Optional[str]:
        return validate_optional_strong_password(v)

    @model_validator(mode="after")
    def check_password_against_identity(self):
        if self.password:
            validate_strong_password(
                self.password,
                username=self.username,
                email=str(self.email) if self.email is not None else None,
            )
        return self


class ModeratorResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    moderator_id: int
    admin_id: Optional[int] = None
    username: str
    email: str
    created_at: datetime.datetime
    challenges_count: int = 0
    accounts_managed: int = 0


class AttackerCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=2, max_length=50)
    email: EmailStr
    password: str = Field(min_length=10, max_length=72)
    moderator_id: Optional[int] = None

    @field_validator("password")
    @classmethod
    def check_password_strength(cls, v: str) -> str:
        return validate_strong_password(v)

    @model_validator(mode="after")
    def check_password_against_identity(self):
        validate_strong_password(self.password, username=self.username, email=str(self.email))
        return self


class AttackerUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: Optional[str] = Field(default=None, min_length=2, max_length=50)
    email: Optional[EmailStr] = None
    password: Optional[str] = None
    moderator_id: Optional[int] = None

    @field_validator("password")
    @classmethod
    def check_optional_password(cls, v: Optional[str]) -> Optional[str]:
        return validate_optional_strong_password(v)

    @model_validator(mode="after")
    def check_password_against_identity(self):
        if self.password:
            validate_strong_password(
                self.password,
                username=self.username,
                email=str(self.email) if self.email is not None else None,
            )
        return self


class AttackerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    attacker_id: int
    moderator_id: Optional[int] = None
    username: str
    email: str
    created_at: datetime.datetime
    attempts_count: int = 0
    total_score: int = 0


class DefenderCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=2, max_length=50)
    email: EmailStr
    password: str = Field(min_length=10, max_length=72)
    moderator_id: Optional[int] = None

    @field_validator("password")
    @classmethod
    def check_password_strength(cls, v: str) -> str:
        return validate_strong_password(v)

    @model_validator(mode="after")
    def check_password_against_identity(self):
        validate_strong_password(self.password, username=self.username, email=str(self.email))
        return self


class DefenderUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: Optional[str] = Field(default=None, min_length=2, max_length=50)
    email: Optional[EmailStr] = None
    password: Optional[str] = None
    moderator_id: Optional[int] = None

    @field_validator("password")
    @classmethod
    def check_optional_password(cls, v: Optional[str]) -> Optional[str]:
        return validate_optional_strong_password(v)

    @model_validator(mode="after")
    def check_password_against_identity(self):
        if self.password:
            validate_strong_password(
                self.password,
                username=self.username,
                email=str(self.email) if self.email is not None else None,
            )
        return self


class DefenderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    defender_id: int
    moderator_id: Optional[int] = None
    username: str
    email: str
    created_at: datetime.datetime
    defenses_count: int = 0
    total_score: int = 0


# --- Challenge Schemas ---
class ChallengeBase(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=100)
    vulnerability_type: str = Field(min_length=1, max_length=50)
    difficulty: str = Field(default="Medium", min_length=1, max_length=20)
    dvwa_page_ref: str = Field(min_length=1, max_length=100)
    reference_payload: str = Field(min_length=1)

    @field_validator("dvwa_page_ref")
    @classmethod
    def check_dvwa_page_ref(cls, v: str) -> str:
        return validate_dvwa_page_ref(v)


class ChallengeCreate(ChallengeBase):
    moderator_id: Optional[int] = None


class ChallengeUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Optional[str] = Field(default=None, min_length=1, max_length=100)
    vulnerability_type: Optional[str] = Field(default=None, min_length=1, max_length=50)
    difficulty: Optional[str] = Field(default=None, min_length=1, max_length=20)
    dvwa_page_ref: Optional[str] = Field(default=None, min_length=1, max_length=100)
    reference_payload: Optional[str] = Field(default=None, min_length=1)
    moderator_id: Optional[int] = None

    @field_validator("dvwa_page_ref")
    @classmethod
    def check_optional_dvwa_page_ref(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return validate_dvwa_page_ref(v)


class ChallengeResponse(ChallengeBase):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    challenge_id: int
    moderator_id: Optional[int] = None
    reference_payload: Optional[str] = None


class ChallengeSourceResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    challenge_id: int
    module_key: Optional[str] = None
    source_available: bool
    vulnerable_code: Optional[str] = None
    hardened_code: Optional[str] = None
    sources_by_tier: dict[str, str] = {}
    sink_pattern: Optional[str] = None
    vulnerable_lines: list[int] = []
    sink_located: bool = False
    track_id: str = ""
    track_title: str = ""
    track_order: int = 0
    language: str = "php"
    target_engine: str = "dvwa"
    estimated_mins: int = 20
    stage_guides: dict[str, dict] = {}
    incident_brief: dict = {}
    owasp_category: str
    cwe_id: Optional[str] = None
    cwe_label: Optional[str] = None
    hints: list[dict]
    unlocked_hint_tier: int = 1
    total_hint_tiers: int = 3
    taint_pipeline: list[dict] = []
    predict_check: Optional[dict] = None
    ai_offense_note: Optional[str] = None
    probed: bool = False
    tier_diffs: dict[str, list[int]] = {}
    debrief: dict
    cross_stack_fixes: Optional[dict] = None
    cross_role_debrief: Optional[dict] = None
    patch_quiz: dict
    patch_workbench: Optional[dict] = None
    solved_tiers: list[str] = []
    verified: bool = False
    request_mode: Literal["form_param", "rest_json", "graphql", "ai_prompt", "mcp_json"] = "form_param"
    starter_request: Optional[dict] = None
    tier_labels: Optional[dict[str, str]] = None


class DvwaHealthResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    status: Literal["ok", "setup_required", "offline"]
    reachable: bool
    initialized: bool
    base_url: str
    cached: bool = False
    cache_age_seconds: int = 0


class RangesHealthResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    dvwa: DvwaHealthResponse
    modern: DvwaHealthResponse
    ai: Optional[DvwaHealthResponse] = None
    overall_status: Literal["ok", "degraded"]


def _validate_kv_map(mapping: Optional[dict[str, str]], label: str) -> Optional[dict[str, str]]:
    if mapping is None:
        return None
    if len(mapping) > 8:
        raise ValueError(f"Too many {label} entries")
    max_val_len = 512 if label == "headers" else 256
    cleaned: dict[str, str] = {}
    for k, v in mapping.items():
        ks = str(k).strip()
        vs = str(v).strip()
        if any(ch in ks for ch in ("\r", "\n", "\x00")) or any(ch in vs for ch in ("\r", "\n", "\x00")):
            raise ValueError(f"CR/LF/NUL characters are forbidden in {label}")
        if label == "headers" and not all(32 <= ord(ch) <= 126 for ch in vs):
            raise ValueError(f"Non-ASCII or control characters are forbidden in {label}")
        if not ks or len(ks) > 64 or len(vs) > max_val_len:
            raise ValueError(f"Invalid key or value length in {label}")
        cleaned[ks] = vs
    return cleaned


def _validate_clean_short_str(val: Optional[str], label: str, max_len: int = 120) -> Optional[str]:
    if val is None:
        return None
    s = val.strip()
    if not s:
        return None
    if any(ch in s for ch in ("\r", "\n", "\x00")):
        raise ValueError(f"CR/LF/NUL characters are forbidden in {label}")
    if len(s) > max_len:
        raise ValueError(f"{label} must be at most {max_len} characters")
    return s


def _validate_safe_upload_filename(val: Optional[str]) -> Optional[str]:
    cleaned = _validate_clean_short_str(val, "filename", max_len=64)
    if cleaned is None:
        return None
    if "/" in cleaned or "\\" in cleaned or ".." in cleaned:
        raise ValueError("Upload filename must be a plain basename without path separators or '..'")
    base = os.path.basename(cleaned)
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.\-]{0,63}", base):
        raise ValueError("Upload filename contains unsupported characters")
    return base


def _validate_file_header_enum(val: Optional[str]) -> Optional[str]:
    if val is None:
        return None
    s = str(val).strip().lower()
    if not s:
        return None
    if s not in {"none", "gif89a", "png", "jpeg"}:
        raise ValueError("file_header must be one of: none, gif89a, png, jpeg")
    return s


# --- Attempt Schemas (Attacker) ---
class AttemptCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    attacker_id: Optional[int] = None
    challenge_id: int
    payload_used: str = Field(min_length=1, max_length=4000)
    target_security_level: Optional[str] = "low"
    method: Optional[Literal["GET", "POST", "PUT", "PATCH"]] = None
    headers: Optional[dict[str, str]] = None
    cookies: Optional[dict[str, str]] = None
    filename: Optional[str] = Field(default=None, max_length=64)
    mime_type: Optional[str] = Field(default=None, max_length=80)
    file_header: Optional[Literal["none", "gif89a", "png", "jpeg"]] = None

    @field_validator("payload_used")
    @classmethod
    def sanitize_payload_used(cls, v: str) -> str:
        cleaned = v.replace("\x00", "")
        if not cleaned:
            raise ValueError("payload_used cannot be empty")
        if len(cleaned) > 4000:
            raise ValueError("payload_used must be at most 4000 characters")
        return cleaned

    @field_validator("headers")
    @classmethod
    def sanitize_headers(cls, v: Optional[dict[str, str]]) -> Optional[dict[str, str]]:
        return _validate_kv_map(v, "headers")

    @field_validator("cookies")
    @classmethod
    def sanitize_cookies(cls, v: Optional[dict[str, str]]) -> Optional[dict[str, str]]:
        return _validate_kv_map(v, "cookies")

    @field_validator("filename")
    @classmethod
    def sanitize_attempt_filename(cls, v: Optional[str]) -> Optional[str]:
        return _validate_safe_upload_filename(v)

    @field_validator("mime_type")
    @classmethod
    def sanitize_attempt_mime(cls, v: Optional[str]) -> Optional[str]:
        return _validate_clean_short_str(v, "mime_type", max_len=80)

    @field_validator("file_header", mode="before")
    @classmethod
    def normalize_attempt_file_header(cls, v: Optional[str]) -> Optional[str]:
        return _validate_file_header_enum(v)


class AttemptResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    attempt_id: int
    attacker_id: int
    challenge_id: int
    challenge_title: Optional[str] = None
    payload_used: str
    status: str
    timestamp: datetime.datetime
    score_earned: int
    target_security_level: str = "low"
    verification_mode: Optional[Literal["dvwa_live", "modern_live", "ai_live", "simulated_workflow", "heuristic_fallback"]] = None
    dvwa_http_status: Optional[int] = None
    dvwa_security_level: Optional[str] = None
    evidence: Optional[str] = None
    wire_trace: Optional[dict] = None
    diagnostic: Optional[dict] = None


# --- Defense Schemas (Defender) ---
class DefenseCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    defender_id: Optional[int] = None
    challenge_id: int
    security_level_applied: str
    patch_option_id: Optional[str] = Field(default=None, max_length=64)
    slot_ids: Optional[Dict[str, str]] = None
    located_line: Optional[int] = Field(default=None, ge=1, le=5000)

    @field_validator("slot_ids")
    @classmethod
    def validate_slot_ids(cls, v: Optional[Dict[str, str]]) -> Optional[Dict[str, str]]:
        if v is None:
            return None
        if len(v) > 4:
            raise ValueError("slot_ids must contain at most 4 entries")
        cleaned: Dict[str, str] = {}
        for k, val in v.items():
            ck = str(k).strip()
            cv = str(val).strip()
            if not ck or len(ck) > 64 or not cv or len(cv) > 64:
                raise ValueError("slot_ids keys and values must be 1-64 characters")
            cleaned[ck] = cv
        return cleaned

    @field_validator("security_level_applied")
    @classmethod
    def check_security_level(cls, v: str) -> str:
        normalized = v.strip().lower()
        if normalized not in {"low", "medium", "high", "impossible"}:
            raise ValueError("security_level_applied must be one of: low, medium, high, impossible")
        return normalized


class DefenseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    defense_id: int
    defender_id: int
    challenge_id: int
    challenge_title: Optional[str] = None
    security_level_applied: str
    verified: bool
    timestamp: datetime.datetime
    score_earned: int
    verification_mode: Optional[Literal["dvwa_live", "modern_live", "ai_live", "simulated_workflow", "heuristic_fallback"]] = None
    dvwa_http_status: Optional[int] = None
    dvwa_security_level: Optional[str] = None
    evidence: Optional[str] = None
    baseline_before: Optional[dict] = None
    replay_matrix: list[dict] = []
    sink_located: bool = False
    patch_correct: Optional[bool] = None
    patch_feedback: Optional[str] = None
    patch_is_copilot_trap: Optional[bool] = None
    mapped_tier: Optional[str] = None
    slot_results: list[dict] = []
    wire_trace: Optional[dict] = None
    diagnostic: Optional[dict] = None


# --- Interactive Pedagogy Schemas ---
class LocateSinkRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    line_number: int = Field(ge=1, le=5000)


class LocateSinkResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    correct: bool
    sink_located: bool
    feedback: str
    vulnerable_lines: list[int] = []
    sink_pattern: Optional[str] = None


class ProbeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    payload_used: str = Field(min_length=1, max_length=4000)
    target_security_level: Optional[str] = "low"
    method: Optional[Literal["GET", "POST", "PUT", "PATCH"]] = None
    headers: Optional[dict[str, str]] = None
    cookies: Optional[dict[str, str]] = None
    filename: Optional[str] = Field(default=None, max_length=64)
    mime_type: Optional[str] = Field(default=None, max_length=80)
    file_header: Optional[Literal["none", "gif89a", "png", "jpeg"]] = None

    @field_validator("payload_used")
    @classmethod
    def sanitize_probe_payload(cls, v: str) -> str:
        cleaned = v.replace("\x00", "")
        if not cleaned:
            raise ValueError("payload_used cannot be empty")
        if len(cleaned) > 4000:
            raise ValueError("payload_used must be at most 4000 characters")
        return cleaned

    @field_validator("headers")
    @classmethod
    def sanitize_probe_headers(cls, v: Optional[dict[str, str]]) -> Optional[dict[str, str]]:
        return _validate_kv_map(v, "headers")

    @field_validator("cookies")
    @classmethod
    def sanitize_probe_cookies(cls, v: Optional[dict[str, str]]) -> Optional[dict[str, str]]:
        return _validate_kv_map(v, "cookies")

    @field_validator("filename")
    @classmethod
    def sanitize_probe_filename(cls, v: Optional[str]) -> Optional[str]:
        return _validate_safe_upload_filename(v)

    @field_validator("mime_type")
    @classmethod
    def sanitize_probe_mime(cls, v: Optional[str]) -> Optional[str]:
        return _validate_clean_short_str(v, "mime_type", max_len=80)

    @field_validator("file_header", mode="before")
    @classmethod
    def normalize_probe_file_header(cls, v: Optional[str]) -> Optional[str]:
        return _validate_file_header_enum(v)


class ProbeResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    challenge_id: int
    target_security_level: str
    dvwa_http_status: Optional[int] = None
    verification_mode: Literal["dvwa_live", "modern_live", "ai_live", "simulated_workflow", "heuristic_fallback"] = "dvwa_live"
    evidence: str
    wire_trace: Optional[dict] = None
    diagnostic: Optional[dict] = None


class RecallCheckRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    module_key: Optional[str] = Field(default=None, min_length=1, max_length=32)
    drill_id: Optional[str] = Field(default=None, min_length=1, max_length=32)
    answer_vulnerable: bool
    selected_cwe_id: Optional[str] = Field(default=None, min_length=1, max_length=32)

    @model_validator(mode="after")
    def require_drill_or_module(self):
        if not (self.drill_id or self.module_key):
            raise ValueError("Either drill_id or module_key must be provided")
        return self


class RoleCourseExamSubmitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answers: Dict[str, str] = Field(default_factory=dict)

    @field_validator("answers")
    @classmethod
    def bound_answers(cls, value: Dict[str, str]) -> Dict[str, str]:
        if len(value) > 32:
            raise ValueError("Too many answers submitted")
        for key, val in value.items():
            if not key or len(key) > 64 or len(val) > 64:
                raise ValueError("Answer keys and values must be 1-64 characters (value may be empty)")
        return value


class RecallCheckResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    correct: bool
    cwe_label: str
    explanation: str
    boundary_correct: Optional[bool] = None
    cwe_correct: Optional[bool] = None
    cwe_id: Optional[str] = None


# --- Alert & Activity Schemas ---
class AlertResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    alert_id: int
    challenge_id: Optional[int] = None
    alert_type: str
    message: str
    timestamp: datetime.datetime


class ActivityItemResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str
    kind: Literal["alert", "attempt", "defense"]
    title: str
    subtitle: str
    challenge_id: Optional[int] = None
    challenge_title: Optional[str] = None
    actor: str
    status: str
    timestamp: datetime.datetime


# --- Platform Stats & Governance Dossier (Admin) ---
class DossierTraineeSummary(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: int
    username: str
    email: str
    score: int = 0
    activity_count: int = 0


class DossierChallengeSummary(BaseModel):
    model_config = ConfigDict(extra="ignore")

    challenge_id: int
    title: str
    vulnerability_type: str
    difficulty: str
    target_engine: Literal["dvwa", "modern", "ai"] = "dvwa"


class DossierAuditItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    alert_id: int
    alert_type: str
    message: str
    timestamp: datetime.datetime


class ModeratorDossierResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    moderator: ModeratorResponse
    assigned_attackers_count: int = 0
    assigned_defenders_count: int = 0
    unassigned_attackers_count: int = 0
    unassigned_defenders_count: int = 0
    assigned_attackers: list[DossierTraineeSummary] = Field(default_factory=list)
    assigned_defenders: list[DossierTraineeSummary] = Field(default_factory=list)
    unassigned_attackers: list[DossierTraineeSummary] = Field(default_factory=list)
    unassigned_defenders: list[DossierTraineeSummary] = Field(default_factory=list)
    authored_challenges: list[DossierChallengeSummary] = Field(default_factory=list)
    recent_governance_actions: list[DossierAuditItem] = Field(default_factory=list)


class PlatformStatsResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    admins_count: int
    moderators_count: int
    attackers_count: int
    defenders_count: int
    challenges_count: int
    total_attempts: int
    total_defenses: int
    total_alerts: int
    unassigned_trainees_count: int = 0
    governance_audits_count: int = 0
    recon_blocked_count: int = 0
    age_brackets: Dict[str, int] = Field(default_factory=dict)


# --- Hybrid RAG Socratic Mentor Schemas ---
class MentorTurn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["learner", "mentor"]
    content: str = Field(min_length=1, max_length=400)


class MentorAskRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=3, max_length=600)
    challenge_id: Optional[int] = Field(default=None, ge=1)
    course_id: Optional[str] = Field(default=None, max_length=64)
    tier: Optional[Literal["low", "medium", "high", "impossible"]] = None
    last_wire_status: Optional[int] = Field(default=None, ge=100, le=599)
    last_diagnostic: Optional[str] = Field(default=None, max_length=300)
    history: list[MentorTurn] = Field(default_factory=list, max_length=4)


class MentorCitation(BaseModel):
    model_config = ConfigDict(extra="ignore")

    chunk_id: str
    citation_label: str
    source_type: str
    score: float
    excerpt: str
    tier: Optional[str] = None
    line_start: Optional[int] = None
    line_end: Optional[int] = None


class MentorAskResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    answer: str
    guiding_question: str
    next_step: str
    mode: Literal["hybrid_rag_llm", "grounded_local"]
    provider: str
    retrieval_strategy: Literal["hybrid_rrf", "bm25_local"]
    posture: Literal["socratic_pre_solve", "adaptive_post_solve"]
    guardrail_triggered: bool = False
    cached: bool = False
    citations: list[MentorCitation] = Field(default_factory=list)
    suggested_prompts: list[str] = Field(default_factory=list)


class RagReindexResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    status: str
    backend: str
    embed_model: str
    embed_dim: int
    indexed_new: int
    reused_cached: int
    pruned: int
    total_chunks: int


class RagStatusResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    status: str
    backend: str
    embed_model: str
    embed_dim: int
    indexed_chunks: int
    total_chunks: int
    complete: bool
    space_matches: bool
    index_dir_exists: bool
    manifest_mtime: Optional[float] = None
    last_error: Optional[str] = None
