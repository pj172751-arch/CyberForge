"""Incremental SHA-256 LlamaIndex SimpleVectorStore indexer backed by Gemini embeddings.

Run manually after curriculum edits:
    python -m backend.rag_indexer

Zero API calls are issued when chunk content hashes match manifest.json.
"""

import hashlib
import json
import logging
import math
import os
from pathlib import Path
import re
import sys
import threading
import time
from typing import Callable, Dict, List, Optional, Sequence, Tuple

from .rag_corpus import RagChunk, build_static_chunks

logger = logging.getLogger(__name__)

DEFAULT_INDEX_DIR = Path(__file__).resolve().parents[1] / "storage" / "rag_index"
DEFAULT_EMBED_MODEL = "gemini-embedding-001"
DEFAULT_EMBED_DIM = 768
EMBED_BATCH_SIZE = 25
DEFAULT_EMBED_TIMEOUT_MS = 2500
DEFAULT_INDEX_EMBED_TIMEOUT_MS = 15000
_RETRY_IN_RE = re.compile(r"retry\s+in\s+([0-9]+(?:\.[0-9]+)?)s", re.IGNORECASE)
_RETRY_DELAY_RE = re.compile(r"['\"]?retryDelay['\"]?\s*[:=]\s*['\"]?([0-9]+(?:\.[0-9]+)?)s", re.IGNORECASE)

_REINDEX_LOCK = threading.Lock()
_CLIENT_LOCK = threading.Lock()
_GENAI_CLIENTS: Dict[Tuple[str, int], object] = {}


class ReindexInProgressError(RuntimeError):
    """Raised when a RAG static reindex is already running in this process."""

EmbedFn = Callable[[List[str], bool, Optional[List[str]]], List[List[float]]]


def get_rag_index_dir(override: Optional[str] = None) -> Path:
    raw = (override or os.getenv("RAG_INDEX_DIR") or "").strip()
    if raw:
        p = Path(raw)
        return p if p.is_absolute() else (Path(__file__).resolve().parents[1] / p)
    return DEFAULT_INDEX_DIR


def get_embed_config() -> Tuple[str, int]:
    model = (os.getenv("GEMINI_EMBED_MODEL") or DEFAULT_EMBED_MODEL).strip()
    try:
        dim = int((os.getenv("GEMINI_EMBED_DIM") or str(DEFAULT_EMBED_DIM)).strip())
    except ValueError:
        dim = DEFAULT_EMBED_DIM
    dim = max(128, min(3072, dim))
    return model, dim


def _l2_normalize(vec: Sequence[float]) -> List[float]:
    norm = math.sqrt(sum(float(x) * float(x) for x in vec))
    if norm <= 0.0:
        return [float(x) for x in vec]
    return [float(x) / norm for x in vec]


def _parse_retry_delay_seconds(exc: Exception, default: float = 20.0) -> float:
    text = str(exc or "")
    match = _RETRY_IN_RE.search(text) or _RETRY_DELAY_RE.search(text)
    if match:
        try:
            raw = float(match.group(1))
        except ValueError:
            raw = default
    else:
        raw = default
    return max(5.0, min(70.0, raw)) + 2.0


def get_genai_client(api_key: str, *, timeout_ms: int = 10000):
    """Return a cached thread-safe google-genai Client keyed by SHA-256 key hash and timeout."""
    key_hash = hashlib.sha256(api_key.encode("utf-8")).hexdigest()[:16]
    cache_key = (key_hash, int(timeout_ms))
    with _CLIENT_LOCK:
        client = _GENAI_CLIENTS.get(cache_key)
        if client is not None:
            return client
        from google import genai
        from google.genai import types

        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=int(timeout_ms)),
        )
        _GENAI_CLIENTS[cache_key] = client
        return client


def embed_texts_gemini(
    texts: List[str],
    *,
    is_query: bool = False,
    titles: Optional[List[str]] = None,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
    dim: Optional[int] = None,
    timeout_ms: Optional[int] = None,
    retry_on_429: bool = False,
    max_429_retries: int = 5,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> List[List[float]]:
    """Embed texts individually via pooled google-genai Client (separate vectors guaranteed on batching)."""
    if not texts:
        return []
    key = (api_key or os.getenv("GEMINI_API_KEY") or "").strip()
    if not key:
        raise RuntimeError("GEMINI_API_KEY is not configured")

    from google.genai import types

    embed_model, embed_dim = get_embed_config()
    active_model = model or embed_model
    active_dim = int(dim or embed_dim)
    is_v2 = active_model.startswith("gemini-embedding-2")
    effective_timeout = int(
        timeout_ms
        if timeout_ms is not None
        else (DEFAULT_EMBED_TIMEOUT_MS if is_query else DEFAULT_INDEX_EMBED_TIMEOUT_MS)
    )

    client = get_genai_client(key, timeout_ms=effective_timeout)
    vectors: List[List[float]] = []

    def _call_batch(contents, config):
        attempts = 0
        while True:
            try:
                return client.models.embed_content(model=active_model, contents=contents, config=config)
            except Exception as exc:
                msg = str(exc or "").lower()
                is_quota = "429" in msg or "resource_exhausted" in msg
                is_daily = any(tok in msg for tok in ("perday", "per_day", "rpd", "daily"))
                if not retry_on_429 or not is_quota or is_daily or attempts >= max_429_retries:
                    raise
                delay = _parse_retry_delay_seconds(exc)
                attempts += 1
                print(
                    f"[rag_indexer] 429 RPM quota hit; sleeping {delay:.1f}s before retry {attempts}/{max_429_retries}...",
                    file=sys.stderr,
                    flush=True,
                )
                sleep_fn(delay)

    for start in range(0, len(texts), EMBED_BATCH_SIZE):
        batch = texts[start : start + EMBED_BATCH_SIZE]
        batch_titles = (
            titles[start : start + EMBED_BATCH_SIZE]
            if titles and len(titles) >= start + len(batch)
            else ["none"] * len(batch)
        )
        if is_v2:
            # gemini-embedding-2 uses asymmetric prompt prefixes and Content objects to prevent aggregation.
            contents = []
            for text, title in zip(batch, batch_titles):
                if is_query:
                    formatted = f"task: question answering | query: {text}"
                else:
                    safe_title = (title or "none").replace("|", " ").strip()
                    formatted = f"title: {safe_title} | text: {text}"
                contents.append(types.Content(parts=[types.Part.from_text(text=formatted)]))
            config = types.EmbedContentConfig(output_dimensionality=active_dim)
            result = _call_batch(contents, config)
            for emb in result.embeddings or []:
                vectors.append([float(v) for v in emb.values])
        else:
            task_type = "RETRIEVAL_QUERY" if is_query else "RETRIEVAL_DOCUMENT"
            config = types.EmbedContentConfig(
                task_type=task_type,
                output_dimensionality=active_dim,
            )
            result = _call_batch(batch, config)
            for emb in result.embeddings or []:
                vals = [float(v) for v in emb.values]
                vectors.append(_l2_normalize(vals) if active_dim < 3072 else vals)

    if len(vectors) != len(texts):
        raise RuntimeError(f"Embedding count mismatch: expected {len(texts)}, got {len(vectors)}")
    return vectors


def _create_vector_store(persist_path: Optional[Path] = None):
    # ponytail: SimpleVectorStore keeps RAM ~60 MB and hosting $0 for <5k chunks;
    # upgrade: switch VECTOR_STORE_BACKEND=qdrant using llama_index.vector_stores.qdrant.QdrantVectorStore.
    backend = (os.getenv("VECTOR_STORE_BACKEND") or "simple").strip().lower()
    if backend != "simple":
        raise ValueError(f"Unsupported VECTOR_STORE_BACKEND='{backend}' (expected 'simple')")
    from llama_index.core.vector_stores import SimpleVectorStore

    if persist_path and persist_path.is_file():
        return SimpleVectorStore.from_persist_path(str(persist_path))
    return SimpleVectorStore()


def _read_manifest(manifest_path: Path) -> dict:
    if not manifest_path.is_file():
        return {}
    try:
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def _replace_atomic_with_retry(src: Path, dst: Path, retries: int = 5) -> None:
    """Retry transient Windows WinError 5/file-lock collisions during atomic replace."""
    attempts = max(1, retries)
    for attempt in range(attempts):
        try:
            src.replace(dst)
            return
        except PermissionError:
            if attempt >= attempts - 1:
                src.unlink(missing_ok=True)
                raise
            time.sleep(0.05 * (2 ** attempt))


def _write_json_atomic(path: Path, payload: dict) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, indent=2, sort_keys=True), encoding="utf-8")
    _replace_atomic_with_retry(tmp, path)


def _persist_index_state(
    target_dir: Path,
    vec_path: Path,
    manifest_path: Path,
    store,
    *,
    backend: str,
    embed_model: str,
    embed_dim: int,
    hashes: Dict[str, str],
) -> None:
    target_dir.mkdir(parents=True, exist_ok=True)
    # Persist atomically via sibling temp file to prevent corrupt index reads.
    tmp_vec = vec_path.with_suffix(".json.tmp")
    store.persist(persist_path=str(tmp_vec))
    _replace_atomic_with_retry(tmp_vec, vec_path)
    _write_json_atomic(
        manifest_path,
        {
            "backend": backend,
            "embed_model": embed_model,
            "embed_dim": embed_dim,
            "total_chunks": len(hashes),
            "chunks": hashes,
        },
    )


def sync_static_index(
    *,
    force: bool = False,
    index_dir: Optional[str] = None,
    embed_fn: Optional[EmbedFn] = None,
    chunks_override: Optional[List[RagChunk]] = None,
    retry_on_429: bool = False,
    progress: bool = False,
) -> dict:
    """Incrementally embed only changed/new chunks into SimpleVectorStore using SHA-256 hashes."""
    if not _REINDEX_LOCK.acquire(blocking=False):
        raise ReindexInProgressError("A RAG index sync is already in progress; retry shortly.")
    try:
        return _sync_static_index_locked(
            force=force,
            index_dir=index_dir,
            embed_fn=embed_fn,
            chunks_override=chunks_override,
            retry_on_429=retry_on_429,
            progress=progress,
        )
    finally:
        _REINDEX_LOCK.release()


def _sync_static_index_locked(
    *,
    force: bool = False,
    index_dir: Optional[str] = None,
    embed_fn: Optional[EmbedFn] = None,
    chunks_override: Optional[List[RagChunk]] = None,
    retry_on_429: bool = False,
    progress: bool = False,
) -> dict:
    chunks = chunks_override if chunks_override is not None else build_static_chunks()
    target_dir = get_rag_index_dir(index_dir)
    vec_path = target_dir / "vector_store.json"
    manifest_path = target_dir / "manifest.json"
    embed_model, embed_dim = get_embed_config()
    backend = (os.getenv("VECTOR_STORE_BACKEND") or "simple").strip().lower()

    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if embed_fn is None and not api_key:
        return {
            "status": "bm25_only",
            "backend": backend,
            "embed_model": embed_model,
            "embed_dim": embed_dim,
            "indexed_new": 0,
            "reused_cached": 0,
            "pruned": 0,
            "total_chunks": len(chunks),
        }

    manifest = {} if force else _read_manifest(manifest_path)
    prev_model = manifest.get("embed_model")
    prev_dim = manifest.get("embed_dim")
    space_changed = bool(manifest) and (prev_model != embed_model or int(prev_dim or 0) != embed_dim)
    prev_hashes: Dict[str, str] = {} if (force or space_changed) else dict(manifest.get("chunks") or {})

    store = _create_vector_store(None if (force or space_changed) else vec_path)

    current_ids = {c.chunk_id for c in chunks}
    pruned_ids = [cid for cid in list(prev_hashes.keys()) if cid not in current_ids]
    to_embed: List[RagChunk] = []
    reused = 0
    for ch in chunks:
        if prev_hashes.get(ch.chunk_id) == ch.content_hash and ch.chunk_id in store.data.embedding_dict:
            reused += 1
        else:
            to_embed.append(ch)

    if pruned_ids:
        for cid in pruned_ids:
            store.delete(cid)
            prev_hashes.pop(cid, None)

    current_hashes: Dict[str, str] = {
        ch.chunk_id: ch.content_hash
        for ch in chunks
        if prev_hashes.get(ch.chunk_id) == ch.content_hash and ch.chunk_id in store.data.embedding_dict
    }

    if to_embed:
        from llama_index.core.schema import TextNode

        done = 0
        for start in range(0, len(to_embed), EMBED_BATCH_SIZE):
            batch_chunks = to_embed[start : start + EMBED_BATCH_SIZE]
            texts = [c.text for c in batch_chunks]
            titles = [c.title for c in batch_chunks]
            if embed_fn is not None:
                vectors = embed_fn(texts, False, titles)
            else:
                vectors = embed_texts_gemini(
                    texts,
                    is_query=False,
                    titles=titles,
                    api_key=api_key,
                    model=embed_model,
                    dim=embed_dim,
                    retry_on_429=retry_on_429,
                )
            if len(vectors) != len(batch_chunks):
                raise RuntimeError(f"embed_fn returned {len(vectors)} vectors for {len(batch_chunks)} chunks")

            nodes = []
            for ch, vec in zip(batch_chunks, vectors):
                store.delete(ch.chunk_id)
                node = TextNode(
                    id_=ch.chunk_id,
                    text=ch.text,
                    embedding=[float(v) for v in vec],
                    metadata={
                        "source_type": ch.source_type,
                        "module_key": ch.module_key or "",
                        "course_id": ch.course_id or "",
                        "role_scope": ch.role_scope,
                        "access_gate": ch.access_gate,
                    },
                )
                nodes.append(node)
                current_hashes[ch.chunk_id] = ch.content_hash
            store.add(nodes)
            done += len(batch_chunks)
            _persist_index_state(
                target_dir,
                vec_path,
                manifest_path,
                store,
                backend=backend,
                embed_model=embed_model,
                embed_dim=embed_dim,
                hashes=current_hashes,
            )
            if progress:
                print(
                    f"[rag_indexer] checkpoint {reused + done}/{len(chunks)} chunks ({done}/{len(to_embed)} new)",
                    file=sys.stderr,
                    flush=True,
                )
    elif pruned_ids or not manifest or space_changed:
        _persist_index_state(
            target_dir,
            vec_path,
            manifest_path,
            store,
            backend=backend,
            embed_model=embed_model,
            embed_dim=embed_dim,
            hashes=current_hashes,
        )

    return {
        "status": "ok",
        "backend": backend,
        "embed_model": embed_model,
        "embed_dim": embed_dim,
        "indexed_new": len(to_embed),
        "reused_cached": reused,
        "pruned": len(pruned_ids),
        "total_chunks": len(chunks),
    }


def get_rag_index_status(
    *,
    index_dir: Optional[str] = None,
    chunks_override: Optional[List[RagChunk]] = None,
) -> dict:
    """Report persisted RAG index completeness, embedding model alignment, and manifest metadata."""
    chunks = chunks_override if chunks_override is not None else build_static_chunks()
    total_chunks = len(chunks)
    target_dir = get_rag_index_dir(index_dir)
    vec_path = target_dir / "vector_store.json"
    manifest_path = target_dir / "manifest.json"
    embed_model, embed_dim = get_embed_config()
    backend = (os.getenv("VECTOR_STORE_BACKEND") or "simple").strip().lower()
    api_key_set = bool((os.getenv("GEMINI_API_KEY") or "").strip())

    index_dir_exists = target_dir.is_dir()
    if not vec_path.is_file() or not manifest_path.is_file():
        return {
            "status": "bm25_only" if not api_key_set else "missing",
            "backend": backend,
            "embed_model": embed_model,
            "embed_dim": embed_dim,
            "indexed_chunks": 0,
            "total_chunks": total_chunks,
            "complete": False,
            "space_matches": False,
            "index_dir_exists": index_dir_exists,
            "manifest_mtime": None,
            "last_error": None if not api_key_set else "Persisted vector index not built yet.",
        }

    manifest = _read_manifest(manifest_path)
    try:
        manifest_mtime: Optional[float] = manifest_path.stat().st_mtime
    except OSError:
        manifest_mtime = None
    manifest_model = manifest.get("embed_model")
    manifest_dim = int(manifest.get("embed_dim") or 0)
    space_matches = (manifest_model == embed_model) and (manifest_dim == embed_dim)
    indexed_hashes = manifest.get("chunks") or {}
    expected_ids = {c.chunk_id for c in chunks}
    indexed_chunks = sum(1 for cid in expected_ids if cid in indexed_hashes) if space_matches else len(indexed_hashes)
    complete = bool(space_matches and total_chunks > 0 and indexed_chunks >= total_chunks)

    if not space_matches:
        status_val = "mismatch"
        last_error: Optional[str] = f"Index built with {manifest_model}/{manifest_dim}, expected {embed_model}/{embed_dim}."
    elif complete:
        status_val = "ok"
        last_error = None
    else:
        status_val = "partial"
        last_error = f"Index covers {indexed_chunks}/{total_chunks} chunks; sync to enable full hybrid retrieval."

    return {
        "status": status_val,
        "backend": manifest.get("backend") or backend,
        "embed_model": str(manifest_model or embed_model),
        "embed_dim": manifest_dim or embed_dim,
        "indexed_chunks": indexed_chunks,
        "total_chunks": total_chunks,
        "complete": complete,
        "space_matches": space_matches,
        "index_dir_exists": index_dir_exists,
        "manifest_mtime": manifest_mtime,
        "last_error": last_error,
    }


def load_persisted_vector_store(index_dir: Optional[str] = None) -> Tuple[Optional[object], dict]:
    """Load persisted SimpleVectorStore and manifest if present on disk."""
    target_dir = get_rag_index_dir(index_dir)
    vec_path = target_dir / "vector_store.json"
    manifest_path = target_dir / "manifest.json"
    if not vec_path.is_file() or not manifest_path.is_file():
        return None, {}
    manifest = _read_manifest(manifest_path)
    if not manifest:
        return None, {}
    return _create_vector_store(vec_path), manifest


def main() -> None:
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parents[1] / ".env", override=False)
    stats = sync_static_index(force=False, retry_on_429=True, progress=True)
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
