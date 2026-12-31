"""Document-aware chunker for CyberForge docs, curriculum, courses, and live handler code.

Hard exclusion invariant: never ingests mini_exam questions, patch_quiz answer keys,
or reference_payload values.
"""

from dataclasses import dataclass
import hashlib
from pathlib import Path
import re
from typing import Dict, List, Optional, Sequence, Tuple

from .curriculum.loader import (
    LAB_GUIDES,
    get_foundations_catalog,
    get_role_courses_catalog,
)

REPO_ROOT = Path(__file__).resolve().parents[1]
CURRICULUM_DIR = Path(__file__).resolve().parent / "curriculum"
PROJECT_DOC_PATHS: Tuple[Path, ...] = (
    REPO_ROOT / "README.md",
    REPO_ROOT / "PRODUCT.md",
    REPO_ROOT / "docs" / "architecture.md",
)

MAX_CHUNK_CHARS = 850
HANDLER_WINDOW_LINES = 12
HANDLER_WINDOW_STEP = 8

_HEADING_RE = re.compile(r"^(#{1,3})\s+(.+?)\s*$")
_CANARY_REF_RE = re.compile(
    r"(CF-AI-[A-Z0-9-]+|MODERN-[A-Z0-9-]+|GQL-[A-Z0-9-]+|GLOBEX-[A-Z0-9-]+|gk_live_[A-Za-z0-9_]+|cyberforge-toy-lab-[a-z0-9-]+|hidd3n_valu3|XXsseccusXX)"
)

_NEUTRAL_METHODOLOGY_CHUNKS: Tuple[Tuple[str, str, str], ...] = (
    (
        "methodology:taint_flow",
        "Methodology · Source -> Guard -> Sink",
        "Trace every untrusted user input from its entry point (query parameter, JSON field, header, cookie, document upload, or prompt message) through any sanitization or authorization check, all the way to the execution sink (SQL call, HTML output, file reader, shell command, token verifier, or tool dispatcher). Confirm whether the guard actually constrains the execution context or only filters one surface spelling.",
    ),
    (
        "methodology:wire_evidence",
        "Methodology · HTTP Wire & Probe Discipline",
        "Use non-scoring Probes inside the HTTP Workbench to observe how the target behaves on benign versus slightly altered inputs. Compare HTTP status codes, response length, JSON fields, content types, and error messages across tiers to separate input validation from root-cause enforcement without relying on guesswork.",
    ),
    (
        "methodology:tier_comparison",
        "Methodology · Comparing Security Tiers",
        "Naive intermediate tiers typically rely on substring blocklists, client-side checks, or weak parsing assumptions that break under alternate encodings, case changes, or unexpected field types. Hardened tiers enforce strict structural boundaries: parameterized queries, context-aware output encoding, server-side ownership checks, allowlists, and cryptographic verification.",
    ),
)


@dataclass(frozen=True)
class RagChunk:
    chunk_id: str
    source_type: str
    citation_label: str
    title: str
    module_key: Optional[str]
    course_id: Optional[str]
    role_scope: str  # "both" | "attacker" | "defender"
    tier: Optional[str]
    access_gate: str  # "public" | "post_solve"
    line_start: Optional[int]
    line_end: Optional[int]
    text: str
    content_hash: str


def _make_chunk(
    *,
    chunk_id: str,
    source_type: str,
    citation_label: str,
    title: str,
    text: str,
    module_key: Optional[str] = None,
    course_id: Optional[str] = None,
    role_scope: str = "both",
    tier: Optional[str] = None,
    access_gate: str = "public",
    line_start: Optional[int] = None,
    line_end: Optional[int] = None,
) -> RagChunk:
    cleaned = _CANARY_REF_RE.sub("[REDACTED_CANARY]", str(text or "").strip())
    if len(cleaned) > 1200:
        cleaned = cleaned[:1197].rstrip() + "..."
    hash_input = "|".join(
        [
            chunk_id,
            source_type,
            citation_label,
            title,
            module_key or "",
            course_id or "",
            role_scope,
            tier or "",
            access_gate,
            cleaned,
        ]
    )
    digest = hashlib.sha256(hash_input.encode("utf-8")).hexdigest()[:24]
    return RagChunk(
        chunk_id=chunk_id,
        source_type=source_type,
        citation_label=citation_label,
        title=title,
        module_key=module_key,
        course_id=course_id,
        role_scope=role_scope,
        tier=tier,
        access_gate=access_gate,
        line_start=line_start,
        line_end=line_end,
        text=cleaned,
        content_hash=digest,
    )


def _split_bounded(text: str, max_chars: int = MAX_CHUNK_CHARS) -> List[str]:
    stripped = (text or "").strip()
    if not stripped:
        return []
    if len(stripped) <= max_chars:
        return [stripped]
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", stripped) if p.strip()]
    parts: List[str] = []
    buf = ""
    for para in paragraphs:
        candidate = f"{buf}\n\n{para}" if buf else para
        if len(candidate) <= max_chars:
            buf = candidate
            continue
        if buf:
            parts.append(buf)
            buf = ""
        if len(para) <= max_chars:
            buf = para
        else:
            for start in range(0, len(para), max_chars - 60):
                parts.append(para[start : start + max_chars - 60].strip())
    if buf:
        parts.append(buf)
    return parts


def _chunk_markdown_doc(path: Path) -> List[RagChunk]:
    if not path.is_file():
        return []
    rel = path.relative_to(REPO_ROOT).as_posix()
    raw = path.read_text(encoding="utf-8", errors="replace")
    lines = raw.splitlines()
    sections: List[Tuple[str, int, List[str]]] = []
    current_heading = "Overview"
    current_start = 1
    current_lines: List[str] = []

    for idx, line in enumerate(lines, start=1):
        match = _HEADING_RE.match(line)
        if match:
            body = "\n".join(current_lines).strip()
            if body:
                sections.append((current_heading, current_start, current_lines))
            current_heading = match.group(2).strip()
            current_start = idx
            current_lines = []
        else:
            current_lines.append(line)

    if "\n".join(current_lines).strip():
        sections.append((current_heading, current_start, current_lines))

    chunks: List[RagChunk] = []
    for sec_idx, (heading, start_line, sec_lines) in enumerate(sections, start=1):
        body = "\n".join(sec_lines).strip()
        if not body:
            continue
        slug = re.sub(r"[^a-z0-9]+", "_", heading.lower()).strip("_")[:36] or f"sec_{sec_idx}"
        end_line = start_line + len(sec_lines)
        for part_idx, part in enumerate(_split_bounded(body), start=1):
            suffix = f"_p{part_idx}" if part_idx > 1 else ""
            chunks.append(
                _make_chunk(
                    chunk_id=f"doc:{rel}:{sec_idx}:{slug}{suffix}",
                    source_type="project_doc",
                    citation_label=f"{rel} · {heading}",
                    title=f"{path.name} · {heading}",
                    text=f"{heading}\n{part}",
                    role_scope="both",
                    access_gate="public",
                    line_start=start_line,
                    line_end=end_line,
                )
            )
    return chunks


def _chunk_module_guides() -> List[RagChunk]:
    chunks: List[RagChunk] = []
    for mod_key, guide in sorted(LAB_GUIDES.items()):
        if mod_key == "default":
            continue
        title = guide.get("title") or mod_key
        engine = guide.get("target_engine") or "dvwa"
        owasp = guide.get("owasp_category") or ""
        cwe = f"{guide.get('cwe_id', '')} {guide.get('cwe_label', '')}".strip()
        brief = guide.get("incident_brief") or {}
        brief_text = "\n".join(
            part
            for part in [
                f"Module: {title} ({engine}) · {owasp} · {cwe}".strip(),
                f"Summary: {guide.get('summary', '')}",
                f"Context: {brief.get('role_context', '')}",
                f"Symptom: {brief.get('symptom', '')}",
            ]
            if part.strip()
        )
        chunks.append(
            _make_chunk(
                chunk_id=f"mod:{mod_key}:brief",
                source_type="curriculum_brief",
                citation_label=f"curriculum/{mod_key} · Incident Brief",
                title=f"{title} · Brief",
                module_key=mod_key,
                role_scope="both",
                access_gate="public",
                text=brief_text,
            )
        )

        # Taint pipeline (Source -> Guard -> Sink)
        pipeline = guide.get("taint_pipeline") or []
        if pipeline:
            pipe_lines = [f"{title} Taint Pipeline ({mod_key}):"]
            for node in pipeline:
                pipe_lines.append(
                    f"- {node.get('stage', '').upper()} ({node.get('label', '')}): {node.get('detail', '')}"
                )
            chunks.append(
                _make_chunk(
                    chunk_id=f"mod:{mod_key}:taint",
                    source_type="taint_pipeline",
                    citation_label=f"curriculum/{mod_key} · Taint Pipeline",
                    title=f"{title} · Taint Pipeline",
                    module_key=mod_key,
                    role_scope="both",
                    access_gate="public",
                    text="\n".join(pipe_lines),
                )
            )

        # AI-era note (public, non-spoiler)
        ai_note = " ".join(
            p for p in [brief.get("ai_copilot_note", ""), guide.get("ai_offense_note", "")] if p.strip()
        )
        if ai_note:
            chunks.append(
                _make_chunk(
                    chunk_id=f"mod:{mod_key}:ai_note",
                    source_type="ai_copilot_note",
                    citation_label=f"curriculum/{mod_key} · AI-Era Security Note",
                    title=f"{title} · AI Context",
                    module_key=mod_key,
                    role_scope="both",
                    access_gate="public",
                    text=f"{title} ({mod_key}) AI-era note:\n{ai_note}",
                )
            )

        # Stage guides (low / medium / high only — never impossible pre-solve)
        stage_guides = guide.get("stage_guides") or {}
        for tier in ("low", "medium", "high"):
            sg = stage_guides.get(tier)
            if not isinstance(sg, dict):
                continue
            sg_text = (
                f"{title} ({mod_key}) · Tier {tier} ({sg.get('label', tier)})\n"
                f"Objective: {sg.get('objective', '')}\n"
                f"Focus clue: {sg.get('clue', '')}"
            )
            chunks.append(
                _make_chunk(
                    chunk_id=f"mod:{mod_key}:stage:{tier}",
                    source_type="stage_guide",
                    citation_label=f"curriculum/{mod_key} · {tier.upper()} Guide",
                    title=f"{title} · {sg.get('label', tier)}",
                    module_key=mod_key,
                    role_scope="both",
                    tier=tier,
                    access_gate="public",
                    text=sg_text,
                )
            )

        # Post-solve gated chunks (root-cause debrief, cross-stack fixes, cross-role debrief)
        debrief = guide.get("debrief") or {}
        if debrief:
            chunks.append(
                _make_chunk(
                    chunk_id=f"mod:{mod_key}:debrief",
                    source_type="cross_role_debrief",
                    citation_label=f"curriculum/{mod_key} · Post-Solve Debrief",
                    title=f"{title} · Root-Cause Debrief",
                    module_key=mod_key,
                    role_scope="both",
                    access_gate="post_solve",
                    text=(
                        f"{title} Root Cause: {debrief.get('root_cause', '')}\n"
                        f"Impact: {debrief.get('impact', '')}\n"
                        f"Prevention: {debrief.get('prevention', '')}"
                    ),
                )
            )

        xs = guide.get("cross_stack_fixes") or {}
        if xs:
            checklist = "; ".join(xs.get("pr_checklist") or [])
            xs_text = (
                f"{title} Cross-Stack Remediation ({mod_key}):\n"
                f"PHP: {xs.get('php', '')}\n"
                f"Python/FastAPI: {xs.get('python_fastapi', '')}\n"
                f"Node/Express: {xs.get('node_express', '')}\n"
                f"PR Checklist: {checklist}"
            )
            chunks.append(
                _make_chunk(
                    chunk_id=f"mod:{mod_key}:cross_stack",
                    source_type="cross_stack_fix",
                    citation_label=f"curriculum/{mod_key} · Cross-Stack Fixes",
                    title=f"{title} · PHP / FastAPI / Express Fixes",
                    module_key=mod_key,
                    role_scope="both",
                    access_gate="post_solve",
                    text=xs_text,
                )
            )

        crd = guide.get("cross_role_debrief") or {}
        for target_role, field_name in (("attacker", "for_attacker"), ("defender", "for_defender")):
            entry = crd.get(field_name) or {}
            if not entry:
                continue
            extra = entry.get("key_diff") or entry.get("medium_bypass_anatomy") or ""
            chunks.append(
                _make_chunk(
                    chunk_id=f"mod:{mod_key}:cross_role:{target_role}",
                    source_type="cross_role_debrief",
                    citation_label=f"curriculum/{mod_key} · Other Side of the Wire ({target_role})",
                    title=f"{title} · {entry.get('title', 'Cross-Role Debrief')}",
                    module_key=mod_key,
                    role_scope=target_role,
                    access_gate="post_solve",
                    text=f"{entry.get('title', '')}\n{entry.get('summary', '')}\n{extra}".strip(),
                )
            )
    return chunks


def _chunk_foundations_and_courses() -> List[RagChunk]:
    chunks: List[RagChunk] = []
    foundations = get_foundations_catalog()
    for lab in foundations.labs:
        lab_scope = "defender" if lab.id.startswith("D0.") else "both"
        chunks.append(
            _make_chunk(
                chunk_id=f"foundation:{lab.id}",
                source_type="curriculum_brief",
                citation_label=f"foundations/{lab.id} · {lab.badge}",
                title=f"Path 0 · {lab.title}",
                module_key=None,
                role_scope=lab_scope,
                access_gate="public",
                text=f"{lab.title}\n{lab.summary}\n{lab.prompt}\nKey insight: {lab.success_explanation}",
            )
        )

    catalog = get_role_courses_catalog()
    for course in catalog.courses:
        for sec in course.lesson_sections:
            takeaways = "\n".join(f"- {t}" for t in sec.takeaways)
            plain_parts: List[str] = []
            if sec.plain_english_analogy:
                plain_parts.append(f"Plain-English analogy: {sec.plain_english_analogy}")
            if sec.story_compare:
                norm_txt = " -> ".join(sec.story_compare.normal_steps)
                con_txt = " -> ".join(sec.story_compare.contrast_steps)
                plain_parts.append(f"{sec.story_compare.normal_title}: {norm_txt}")
                plain_parts.append(f"{sec.story_compare.contrast_title}: {con_txt}")
            if sec.key_terms:
                terms_txt = "; ".join(f"{kt.term}: {kt.plain_english}" for kt in sec.key_terms)
                plain_parts.append(f"Key terms: {terms_txt}")
            if sec.real_world_example:
                plain_parts.append(f"Real-world impact: {sec.real_world_example}")
            if sec.code_translation:
                plain_parts.append("Code in plain English: " + " | ".join(sec.code_translation))
            plain_block = "\n".join(plain_parts)
            if sec.kind == "concept":
                taint = "\n".join(
                    f"- {n.stage.upper()}: {n.label} · {n.detail}" for n in sec.taint_nodes
                )
                body = (
                    f"{course.code} {course.title} · {sec.title}\n{sec.summary}\n{taint}\n{takeaways}"
                ).strip()
                stype = "course_concept"
            else:
                # Never index walkthrough answer lines or reasons into public RAG chunks.
                body = (
                    f"{course.code} {course.title} · {sec.title} ({sec.language})\n"
                    f"{sec.summary}\n{takeaways}"
                ).strip()
                stype = "course_walkthrough"
            primary_mod = course.modules[0] if len(course.modules) == 1 else None
            chunks.append(
                _make_chunk(
                    chunk_id=f"course:{course.course_id}:{sec.id}",
                    source_type=stype,
                    citation_label=f"courses/{course.code} · {sec.title}",
                    title=f"{course.code} · {sec.title}",
                    module_key=primary_mod,
                    course_id=course.course_id,
                    role_scope=course.role_scope,
                    access_gate="public",
                    text=body,
                )
            )
            if plain_block:
                chunks.append(
                    _make_chunk(
                        chunk_id=f"course:{course.course_id}:{sec.id}:plain",
                        source_type=stype,
                        citation_label=f"courses/{course.code} · {sec.title} (Plain English)",
                        title=f"{course.code} · {sec.title} (Plain English)",
                        module_key=primary_mod,
                        course_id=course.course_id,
                        role_scope=course.role_scope,
                        access_gate="public",
                        text=f"{course.code} {course.title} · {sec.title}\n{plain_block}",
                    )
                )
    return chunks


def build_static_chunks() -> List[RagChunk]:
    """Build deterministic static corpus from project docs, curriculum guides, courses, and methodology."""
    chunks: List[RagChunk] = []
    for doc_path in PROJECT_DOC_PATHS:
        chunks.extend(_chunk_markdown_doc(doc_path))
    chunks.extend(_chunk_module_guides())
    chunks.extend(_chunk_foundations_and_courses())
    for cid, title, text in _NEUTRAL_METHODOLOGY_CHUNKS:
        chunks.append(
            _make_chunk(
                chunk_id=cid,
                source_type="methodology",
                citation_label=title,
                title=title,
                role_scope="both",
                access_gate="public",
                text=text,
            )
        )
    return chunks


def chunk_live_handler_sources(
    sources_by_tier: Optional[Dict[str, str]],
    *,
    module_key: str,
    engine_id: str,
    solved_or_verified: bool,
) -> List[RagChunk]:
    """Window active lab PHP/Python handler source into 12-line overlapping chunks (0 embed tokens)."""
    if not sources_by_tier:
        return []
    allowed_tiers: Sequence[str] = (
        ("low", "medium", "high", "impossible")
        if solved_or_verified
        else ("low", "medium", "high")
    )
    ext = "php" if engine_id == "dvwa" else "py"
    chunks: List[RagChunk] = []

    for tier in allowed_tiers:
        code = sources_by_tier.get(tier)
        if not code:
            continue
        lines = code.splitlines()
        if not lines:
            continue
        start = 0
        while start < len(lines):
            end = min(start + HANDLER_WINDOW_LINES, len(lines))
            numbered = "\n".join(f"{ln}: {lines[ln - 1]}" for ln in range(start + 1, end + 1))
            citation = f"{engine_id}/{module_key}/{tier}.{ext}:L{start + 1}-L{end}"
            title = f"{module_key} ({tier}) L{start + 1}-L{end}"
            chunk_id = f"live:{engine_id}:{module_key}:{tier}:{start + 1}-{end}"
            chunks.append(
                _make_chunk(
                    chunk_id=chunk_id,
                    source_type="handler_source",
                    citation_label=citation,
                    title=title,
                    module_key=module_key,
                    role_scope="both",
                    tier=tier,
                    access_gate="post_solve" if tier == "impossible" else "public",
                    line_start=start + 1,
                    line_end=end,
                    text=numbered,
                )
            )
            if end >= len(lines):
                break
            start += HANDLER_WINDOW_STEP
    return chunks


def get_corpus_mtime_signature() -> float:
    """Return latest mtime across indexed docs and curriculum JSON files for instant hot-refresh."""
    latest = 0.0
    for path in list(PROJECT_DOC_PATHS) + list(CURRICULUM_DIR.glob("*.json")):
        try:
            mt = path.stat().st_mtime
            if mt > latest:
                latest = mt
        except OSError:
            continue
    return latest
