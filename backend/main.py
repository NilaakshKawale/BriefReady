"""FastAPI server for BriefReady (stateless by default; opt-in shares and workspace history)."""

import os
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from analyzer import (
    PROJECT_TYPE_TEMPLATES,
    ProviderConfigurationError,
    analyze_request,
    get_active_models,
    get_provider_status,
)
from schemas import (
    AnalyzeRequest,
    BriefAnalysis,
    HistoryEntryDetail,
    HistoryEntrySummary,
    HistorySaveRequest,
    ShareCreateRequest,
    ShareCreateResponse,
    SharePublicView,
    ShareReplyRequest,
    ShareStatusResponse,
)
from storage import (
    ShareExpiredError,
    create_share_link,
    delete_history_entry,
    get_history_entry,
    get_share_link,
    get_share_status,
    list_history_entries,
    save_history_entry,
    submit_share_reply,
)

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env")

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
DEFAULT_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
extra_origins = [
    origin.strip()
    for origin in os.environ.get("CORS_ALLOW_ORIGINS", "").split(",")
    if origin.strip()
]

app = FastAPI(
    title="BriefReady API",
    description="Turn unclear project requests into structured, editable briefs.",
    version="0.3.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=DEFAULT_ORIGINS + extra_origins,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)

if (FRONTEND_DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


class AnalyzeResponse(BaseModel):
    """API response wrapper including which AI provider served the result."""

    provider_used: str
    analysis: BriefAnalysis


@app.get("/")
def root():
    """Serve built React frontend in production, or API status JSON in dev."""
    index_file = FRONTEND_DIST / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    return {
        "service": "BriefReady API",
        "docs": "/docs",
        "health": "/api/health",
        "frontend_dev_url": "http://localhost:5173",
    }


@app.get("/share/{token}")
def share_spa_route(token: str):
    """Serve built React frontend for direct client clarification link URLs."""
    index_file = FRONTEND_DIST / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    return {"share_api": f"/api/shares/{token}"}


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    """Avoid noisy 404 logs when opening the API in a browser."""
    return Response(status_code=204)


@app.get("/api/health")
def health_check():
    """Report server readiness, configured AI providers, and active models."""
    return {
        "status": "ok",
        "providers": get_provider_status(),
        "models": get_active_models(),
    }


@app.get("/api/templates")
def list_templates():
    """Return available project-type templates and their tailored missing-field checklists."""
    return {
        key: {
            "id": key,
            "label": val["label"],
            "checklist": [item[0] for item in val["checklist"]],
        }
        for key, val in PROJECT_TYPE_TEMPLATES.items()
    }


@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze_endpoint(payload: AnalyzeRequest):
    """Analyze a pasted project request in memory (stateless by default)."""
    try:
        analysis, provider_used = analyze_request(
            raw_request=payload.raw_request,
            provider=payload.provider,
            project_type=payload.project_type,
        )
        return AnalyzeResponse(provider_used=provider_used, analysis=analysis)
    except ProviderConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {exc}") from exc


@app.post("/api/shares", response_model=ShareCreateResponse)
def create_share_endpoint(payload: ShareCreateRequest):
    """Generate an expiring read/reply clarification link for a client."""
    return create_share_link(payload)


@app.get("/api/shares/{token}", response_model=SharePublicView)
def get_share_endpoint(token: str):
    """Fetch public read/reply view for a client clarification link."""
    view = get_share_link(token)
    if view is None:
        raise HTTPException(status_code=404, detail="Clarification link not found.")
    return view


@app.post("/api/shares/{token}/reply", response_model=ShareStatusResponse)
def reply_share_endpoint(token: str, payload: ShareReplyRequest):
    """Submit client answers and automatically update the freelancer's brief."""
    try:
        status = submit_share_reply(token, payload)
    except ShareExpiredError as exc:
        raise HTTPException(status_code=410, detail=str(exc)) from exc
    if status is None:
        raise HTTPException(status_code=404, detail="Clarification link not found.")
    return status


@app.get("/api/shares/{token}/status", response_model=ShareStatusResponse)
def status_share_endpoint(token: str):
    """Check whether a client has replied and fetch the auto-merged brief."""
    status = get_share_status(token)
    if status is None:
        raise HTTPException(status_code=404, detail="Clarification link not found.")
    return status


def _require_workspace_key(x_workspace_key: str | None) -> str:
    key = (x_workspace_key or "").strip()
    if len(key) < 3:
        raise HTTPException(
            status_code=401,
            detail="Provide an X-Workspace-Key header (at least 3 characters) to access opt-in history.",
        )
    return key


@app.post("/api/history", response_model=HistoryEntrySummary)
def save_history_endpoint(payload: HistorySaveRequest):
    """Opt-in endpoint to save a versioned brief to workspace history."""
    return save_history_entry(payload)


@app.get("/api/history", response_model=list[HistoryEntrySummary])
def list_history_endpoint(x_workspace_key: str | None = Header(default=None)):
    """List saved brief versions for an opted-in workspace."""
    key = _require_workspace_key(x_workspace_key)
    return list_history_entries(key)


@app.get("/api/history/{entry_id}", response_model=HistoryEntryDetail)
def get_history_endpoint(entry_id: str, x_workspace_key: str | None = Header(default=None)):
    """Load a specific saved brief version from workspace history."""
    key = _require_workspace_key(x_workspace_key)
    entry = get_history_entry(key, entry_id)
    if entry is None:
        raise HTTPException(status_code=404, detail="History entry not found.")
    return entry


@app.delete("/api/history/{entry_id}")
def delete_history_endpoint(entry_id: str, x_workspace_key: str | None = Header(default=None)):
    """Delete a saved brief version from workspace history."""
    key = _require_workspace_key(x_workspace_key)
    deleted = delete_history_entry(key, entry_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="History entry not found.")
    return {"deleted": True}
