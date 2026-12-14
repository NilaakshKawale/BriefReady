"""Optional SQLite persistence for shareable client links and opt-in workspace history.

Stateless /api/analyze requests never touch this module unless the user explicitly
creates a shareable clarification link or opts in to saving workspace history.
"""

import hashlib
import json
import os
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

from schemas import (
    BriefAnalysis,
    EditableBrief,
    HistoryEntryDetail,
    HistoryEntrySummary,
    HistorySaveRequest,
    PrioritizedQuestion,
    ShareCreateRequest,
    ShareCreateResponse,
    SharePublicView,
    ShareQuestion,
    ShareReplyRequest,
    ShareStatusResponse,
)

DEFAULT_DB_PATH = Path(__file__).resolve().parent / "briefready_state.db"


class ShareExpiredError(RuntimeError):
    """Raised when attempting to reply to an expired clarification link."""


def _db_path() -> Path:
    configured = os.environ.get("BRIEFREADY_DB_PATH", "").strip()
    return Path(configured) if configured else DEFAULT_DB_PATH


def _connect() -> sqlite3.Connection:
    path = _db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS share_links (
            token TEXT PRIMARY KEY,
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            freelancer_name TEXT NOT NULL,
            brief_json TEXT NOT NULL,
            updated_brief_json TEXT NOT NULL,
            questions_json TEXT NOT NULL,
            answers_json TEXT NOT NULL,
            client_name TEXT NOT NULL,
            submitted_at TEXT
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS workspace_history (
            id TEXT PRIMARY KEY,
            workspace_hash TEXT NOT NULL,
            title TEXT NOT NULL,
            project_type TEXT NOT NULL,
            version INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            provider_used TEXT NOT NULL,
            raw_request TEXT NOT NULL,
            analysis_json TEXT NOT NULL,
            brief_json TEXT NOT NULL
        )
        """
    )
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_workspace_hash ON workspace_history (workspace_hash, updated_at DESC)"
    )
    conn.commit()
    return conn


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _hash_workspace_key(workspace_key: str) -> str:
    return hashlib.sha256(workspace_key.strip().encode("utf-8")).hexdigest()


def _merge_answers_into_brief(
    brief: EditableBrief,
    questions: list[PrioritizedQuestion],
    answers: dict[int, str],
    client_name: str,
) -> EditableBrief:
    """Apply client answers to the freelancer's brief fields automatically."""
    updated = brief.model_copy(deep=True)
    question_map = {q.priority: q for q in questions}
    clarified_notes: list[str] = []

    for priority, raw_answer in sorted(answers.items()):
        answer = raw_answer.strip()
        if not answer:
            continue
        q = question_map.get(priority)
        topic = (q.maps_to if q else f"Question #{priority}").strip()
        topic_lower = topic.lower()

        if any(k in topic_lower for k in ("timeline", "deadline", "quickly", "asap", "soon", "month", "summer", "smoothly")):
            updated.timeline = answer
        elif any(k in topic_lower for k in ("budget", "flexible", "quote")):
            updated.budget = answer
        elif any(k in topic_lower for k in ("content", "ownership", "brand", "photo", "copy")):
            updated.content_and_responsibilities = answer

        clarified_notes.append(f"Clarified ({topic}): {answer}")

    if clarified_notes:
        existing = set(updated.confirmed_scope)
        for note in clarified_notes:
            if note not in existing:
                updated.confirmed_scope.append(note)
        responder = client_name.strip() or "Client"
        ack = f"Updated with {responder}'s answers via clarification link."
        if ack not in updated.assumptions:
            updated.assumptions.append(ack)

    return updated


def create_share_link(req: ShareCreateRequest) -> ShareCreateResponse:
    """Create a new expiring shareable client clarification link."""
    token = secrets.token_urlsafe(12)
    now = _utc_now()
    expires_at = now + timedelta(hours=req.expires_in_hours)

    selected = set(req.selected_question_ids)
    filtered_questions = [
        q for q in sorted(req.questions, key=lambda item: item.priority)
        if not selected or q.priority in selected
    ]
    if not filtered_questions:
        filtered_questions = sorted(req.questions, key=lambda item: item.priority)

    with _connect() as conn:
        conn.execute(
            """
            INSERT INTO share_links (
                token, created_at, expires_at, freelancer_name,
                brief_json, updated_brief_json, questions_json,
                answers_json, client_name, submitted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
            """,
            (
                token,
                now.isoformat(),
                expires_at.isoformat(),
                req.freelancer_name.strip(),
                req.brief.model_dump_json(),
                req.brief.model_dump_json(),
                json.dumps([q.model_dump() for q in filtered_questions]),
                json.dumps({}),
                "",
            ),
        )
        conn.commit()

    return ShareCreateResponse(
        token=token,
        expires_at=expires_at.isoformat(),
        share_path=f"/share/{token}",
    )


def get_share_link(token: str) -> SharePublicView | None:
    """Fetch a shareable link's public read/reply view."""
    with _connect() as conn:
        row = conn.execute("SELECT * FROM share_links WHERE token = ?", (token,)).fetchone()
    if row is None:
        return None

    expires_dt = datetime.fromisoformat(row["expires_at"])
    is_expired = _utc_now() > expires_dt
    brief = EditableBrief.model_validate_json(row["updated_brief_json"])
    raw_questions = [PrioritizedQuestion.model_validate(q) for q in json.loads(row["questions_json"])]
    answers = {int(k): v for k, v in json.loads(row["answers_json"]).items()}

    questions = [
        ShareQuestion(
            priority=q.priority,
            question=q.question,
            maps_to=q.maps_to,
            answer=answers.get(q.priority, ""),
        )
        for q in raw_questions
    ]

    return SharePublicView(
        token=row["token"],
        expires_at=row["expires_at"],
        is_expired=is_expired,
        freelancer_name=row["freelancer_name"],
        brief=brief,
        questions=questions,
        submitted_at=row["submitted_at"],
        client_name=row["client_name"],
    )


def submit_share_reply(token: str, reply: ShareReplyRequest) -> ShareStatusResponse | None:
    """Save client answers and automatically merge them into the freelancer's brief."""
    with _connect() as conn:
        row = conn.execute("SELECT * FROM share_links WHERE token = ?", (token,)).fetchone()
        if row is None:
            return None

        expires_dt = datetime.fromisoformat(row["expires_at"])
        if _utc_now() > expires_dt:
            raise ShareExpiredError("This clarification link has expired.")

        base_brief = EditableBrief.model_validate_json(row["brief_json"])
        questions = [PrioritizedQuestion.model_validate(q) for q in json.loads(row["questions_json"])]
        clean_answers = {int(k): v.strip() for k, v in reply.answers.items() if v.strip()}
        updated_brief = _merge_answers_into_brief(
            base_brief, questions, clean_answers, reply.client_name
        )
        submitted_at = _utc_now().isoformat()

        conn.execute(
            """
            UPDATE share_links
            SET answers_json = ?, client_name = ?, submitted_at = ?, updated_brief_json = ?
            WHERE token = ?
            """,
            (
                json.dumps({str(k): v for k, v in clean_answers.items()}),
                reply.client_name.strip(),
                submitted_at,
                updated_brief.model_dump_json(),
                token,
            ),
        )
        conn.commit()

    return ShareStatusResponse(
        token=token,
        expires_at=row["expires_at"],
        submitted_at=submitted_at,
        client_name=reply.client_name.strip(),
        answers=clean_answers,
        updated_brief=updated_brief,
    )


def get_share_status(token: str) -> ShareStatusResponse | None:
    """Return current answers and auto-merged brief for a shareable link."""
    with _connect() as conn:
        row = conn.execute("SELECT * FROM share_links WHERE token = ?", (token,)).fetchone()
    if row is None:
        return None
    answers = {int(k): v for k, v in json.loads(row["answers_json"]).items()}
    updated_brief = EditableBrief.model_validate_json(row["updated_brief_json"])
    return ShareStatusResponse(
        token=row["token"],
        expires_at=row["expires_at"],
        submitted_at=row["submitted_at"],
        client_name=row["client_name"],
        answers=answers,
        updated_brief=updated_brief,
    )


def save_history_entry(req: HistorySaveRequest) -> HistoryEntrySummary:
    """Persist a new versioned brief entry for an opted-in workspace."""
    workspace_hash = _hash_workspace_key(req.workspace_key)
    now = _utc_now().isoformat()
    entry_id = secrets.token_hex(8)
    title = req.title.strip()

    with _connect() as conn:
        row = conn.execute(
            "SELECT MAX(version) AS max_ver FROM workspace_history WHERE workspace_hash = ? AND title = ?",
            (workspace_hash, title),
        ).fetchone()
        next_version = (row["max_ver"] or 0) + 1
        conn.execute(
            """
            INSERT INTO workspace_history (
                id, workspace_hash, title, project_type, version,
                created_at, updated_at, provider_used, raw_request,
                analysis_json, brief_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                entry_id,
                workspace_hash,
                title,
                req.project_type,
                next_version,
                now,
                now,
                req.provider_used,
                req.raw_request,
                req.analysis.model_dump_json(),
                req.brief.model_dump_json(),
            ),
        )
        conn.commit()

    return HistoryEntrySummary(
        id=entry_id,
        title=title,
        project_type=req.project_type,
        version=next_version,
        created_at=now,
        updated_at=now,
        provider_used=req.provider_used,
    )


def list_history_entries(workspace_key: str) -> list[HistoryEntrySummary]:
    """List saved brief versions for a workspace key."""
    workspace_hash = _hash_workspace_key(workspace_key)
    with _connect() as conn:
        rows = conn.execute(
            """
            SELECT id, title, project_type, version, created_at, updated_at, provider_used
            FROM workspace_history
            WHERE workspace_hash = ?
            ORDER BY updated_at DESC
            LIMIT 50
            """,
            (workspace_hash,),
        ).fetchall()

    return [
        HistoryEntrySummary(
            id=row["id"],
            title=row["title"],
            project_type=row["project_type"],
            version=row["version"],
            created_at=row["created_at"],
            updated_at=row["updated_at"],
            provider_used=row["provider_used"],
        )
        for row in rows
    ]


def get_history_entry(workspace_key: str, entry_id: str) -> HistoryEntryDetail | None:
    """Fetch a single saved brief version if it belongs to the workspace."""
    workspace_hash = _hash_workspace_key(workspace_key)
    with _connect() as conn:
        row = conn.execute(
            "SELECT * FROM workspace_history WHERE id = ? AND workspace_hash = ?",
            (entry_id, workspace_hash),
        ).fetchone()
    if row is None:
        return None
    return HistoryEntryDetail(
        id=row["id"],
        title=row["title"],
        project_type=row["project_type"],
        version=row["version"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        provider_used=row["provider_used"],
        raw_request=row["raw_request"],
        analysis=BriefAnalysis.model_validate_json(row["analysis_json"]),
        brief=EditableBrief.model_validate_json(row["brief_json"]),
    )


def delete_history_entry(workspace_key: str, entry_id: str) -> bool:
    """Delete a saved brief version from the workspace."""
    workspace_hash = _hash_workspace_key(workspace_key)
    with _connect() as conn:
        cur = conn.execute(
            "DELETE FROM workspace_history WHERE id = ? AND workspace_hash = ?",
            (entry_id, workspace_hash),
        )
        conn.commit()
    return cur.rowcount > 0
