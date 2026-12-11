"""FastAPI server for BriefReady (stateless MVP; does not persist client requests)."""

import os
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from analyzer import ProviderConfigurationError, analyze_request, get_provider_status
from schemas import AnalyzeRequest, BriefAnalysis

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
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=DEFAULT_ORIGINS + extra_origins,
    allow_methods=["GET", "POST"],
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


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    """Avoid noisy 404 logs when opening the API in a browser."""
    return Response(status_code=204)


@app.get("/api/health")
def health_check():
    """Report server readiness and configured AI providers."""
    return {
        "status": "ok",
        "providers": get_provider_status(),
    }


@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze_endpoint(payload: AnalyzeRequest):
    """Analyze a pasted project request without storing it."""
    try:
        analysis, provider_used = analyze_request(
            raw_request=payload.raw_request,
            provider=payload.provider,
        )
        return AnalyzeResponse(provider_used=provider_used, analysis=analysis)
    except ProviderConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {exc}") from exc
