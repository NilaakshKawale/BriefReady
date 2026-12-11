"""Pydantic schemas defining the BriefReady analysis output contract."""

from typing import Literal
from pydantic import BaseModel, Field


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


class AnalyzeRequest(BaseModel):
    """Incoming request payload from the BriefReady frontend."""

    raw_request: str = Field(min_length=10, max_length=10000)
    provider: Literal["gemini", "adaption", "auto", "demo"] = "auto"
