"""Pydantic schemas defining the BriefReady analysis, sharing, and history contracts."""

from typing import Literal
from pydantic import BaseModel, Field

ProjectType = Literal["general", "marketing_site", "ecommerce", "saas_mvp", "mobile_app"]


class ConfirmedItem(BaseModel):
    """A concrete requirement explicitly stated in the client's request."""

    category: str = Field(
        description="Category such as Deliverable, Feature, Timeline, Platform, or Constraint."
    )
    detail: str = Field(description="Clear factual statement extracted from the request.")
    source_quote: str = Field(
        description="Exact substring copied from the original request to verify the extraction."
    )


class UnclearItem(BaseModel):
    """A subjective or ambiguous phrase that needs client clarification."""

    phrase: str = Field(description="Ambiguous wording from the request, e.g. 'modern' or 'quickly'.")
    reason: str = Field(description="Why this wording cannot be estimated or implemented reliably yet.")
    suggested_clarification: str = Field(
        description="Concrete option or example to ask the client for."
    )


class MissingItem(BaseModel):
    """Essential project information absent from the request."""

    field: str = Field(
        description="Missing area such as Page Count, Budget, Deadline, Content Ownership, or Acceptance Criteria."
    )
    impact: str = Field(description="How this gap affects effort estimation, scope, or schedule.")


class PrioritizedQuestion(BaseModel):
    """A client-facing follow-up question ordered by scope and schedule impact."""

    priority: int = Field(ge=1, description="Priority rank where 1 is highest impact.")
    question: str = Field(description="Polite, specific question ready to send to the client.")
    maps_to: str = Field(description="Which unclear phrase or missing field this question resolves.")


class EditableBrief(BaseModel):
    """Structured project brief template ready for review and editing."""

    project_summary: str = Field(description="Concise summary of the requested project.")
    confirmed_scope: list[str] = Field(description="Confirmed scope items grounded in the request.")
    deliverables: list[str] = Field(description="Explicit or provisional deliverables to confirm.")
    timeline: str = Field(description="Stated timeline or explicit note that it is unconfirmed.")
    budget: str = Field(description="Stated budget or explicit note that it is unconfirmed.")
    content_and_responsibilities: str = Field(
        description="Who provides copy, images, branding, and approvals."
    )
    assumptions: list[str] = Field(
        description="Explicit assumptions made so the user can confirm or correct them."
    )


class BriefAnalysis(BaseModel):
    """Complete BriefReady analysis payload returned by the backend."""

    confirmed: list[ConfirmedItem]
    unclear: list[UnclearItem]
    missing: list[MissingItem]
    brief: EditableBrief
    questions: list[PrioritizedQuestion] = Field(min_length=5, max_length=7)
    project_type: ProjectType = "general"


class AnalyzeRequest(BaseModel):
    """Incoming request payload from the BriefReady frontend."""

    raw_request: str = Field(min_length=10, max_length=10000)
    provider: Literal["gemini", "adaption", "auto", "demo"] = "auto"
    project_type: ProjectType = "general"


class ShareCreateRequest(BaseModel):
    """Request to create an expiring shareable client clarification link."""

    brief: EditableBrief
    questions: list[PrioritizedQuestion]
    selected_question_ids: list[int] = Field(default_factory=list)
    expires_in_hours: int = Field(default=72, ge=1, le=720)
    freelancer_name: str = Field(default="", max_length=100)


class ShareQuestion(BaseModel):
    """Question shown on a shareable client clarification page."""

    priority: int
    question: str
    maps_to: str
    answer: str = ""


class ShareCreateResponse(BaseModel):
    """Returned after creating a shareable client link."""

    token: str
    expires_at: str
    share_path: str


class SharePublicView(BaseModel):
    """Public read/reply payload for a client opening a clarification link."""

    token: str
    expires_at: str
    is_expired: bool
    freelancer_name: str
    brief: EditableBrief
    questions: list[ShareQuestion]
    submitted_at: str | None = None
    client_name: str = ""


class ShareReplyRequest(BaseModel):
    """Client answers submitted via the shareable clarification link."""

    client_name: str = Field(default="", max_length=100)
    answers: dict[int, str]


class ShareStatusResponse(BaseModel):
    """Status and merged brief returned to the freelancer polling/checking a share link."""

    token: str
    expires_at: str
    submitted_at: str | None = None
    client_name: str = ""
    answers: dict[int, str]
    updated_brief: EditableBrief


class HistorySaveRequest(BaseModel):
    """Opt-in request to save a brief version to workspace history."""

    workspace_key: str = Field(min_length=3, max_length=120)
    title: str = Field(min_length=1, max_length=160)
    project_type: ProjectType = "general"
    raw_request: str = Field(min_length=10, max_length=10000)
    provider_used: str
    analysis: BriefAnalysis
    brief: EditableBrief


class HistoryEntrySummary(BaseModel):
    """Metadata summary for a saved brief version."""

    id: str
    title: str
    project_type: ProjectType
    version: int
    created_at: str
    updated_at: str
    provider_used: str


class HistoryEntryDetail(HistoryEntrySummary):
    """Full saved brief version including raw request and analysis."""

    raw_request: str
    analysis: BriefAnalysis
    brief: EditableBrief
