"""AI analysis engine supporting Google GenAI (primary) and Adaption Labs (fallback/stack)."""

import json
import os
import re
from google import genai
from google.genai import types
from adaption import Adaption

from schemas import (
    BriefAnalysis,
    ConfirmedItem,
    EditableBrief,
    MissingItem,
    PrioritizedQuestion,
    UnclearItem,
)

SYSTEM_PROMPT = """
You are BriefReady, a requirement-clarification assistant for freelancers, small agencies, and project managers.
Analyze the pasted project request and return structured findings without inventing commitments.

Strict rules:
1. CONFIRMED: Include only facts explicitly stated in the request. Every confirmed item MUST include an exact verbatim 'source_quote' copied from the input text.
2. UNCLEAR: Flag subjective, relative, or ambiguous words/phrases (such as "modern", "clean", "simple", "quickly", "ASAP", "affordable", "user-friendly", "like X") and explain why they block accurate estimation.
3. MISSING: Identify essential gaps across scope/page count, deliverables, timeline/deadline, budget, content/asset ownership, technical integrations, and acceptance criteria.
4. BRIEF: Build a clear, editable template summarizing the project. Whenever timeline, budget, or ownership is not stated, write "Not specified — needs client confirmation". List any provisional assumptions explicitly under 'assumptions'.
5. QUESTIONS: Generate 5 to 7 prioritized questions for the client, ordered from highest impact on scope and schedule (priority 1) to lowest. Each question must map to an unclear phrase or missing field.
""".strip()


class ProviderConfigurationError(RuntimeError):
    """Raised when no configured AI provider key is available."""


def _is_configured(env_name: str) -> bool:
    value = os.environ.get(env_name, "").strip()
    return bool(value) and not value.startswith("your_")


def get_provider_status() -> dict[str, bool]:
    """Return which AI providers have non-placeholder API keys configured."""
    return {
        "gemini": _is_configured("GEMINI_API_KEY"),
        "adaption": _is_configured("ADAPTION_API_KEY"),
    }


def _strip_code_fences(raw_text: str) -> str:
    """Remove surrounding Markdown JSON fences if a model emits them."""
    cleaned = raw_text.strip()
    match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, flags=re.DOTALL | re.IGNORECASE)
    return match.group(1).strip() if match else cleaned


def analyze_with_gemini(raw_request: str) -> BriefAnalysis:
    """Analyze a client request using Google GenAI structured outputs."""
    if not _is_configured("GEMINI_API_KEY"):
        raise ProviderConfigurationError("GEMINI_API_KEY is not configured in backend/.env.")

    model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"].strip())
    response = client.models.generate_content(
        model=model,
        contents=f"Analyze this client project request:\n\n{raw_request}",
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=BriefAnalysis,
            temperature=0.2,
        ),
    )
    if response.parsed is None:
        return BriefAnalysis.model_validate_json(_strip_code_fences(response.text or ""))
    return response.parsed


def analyze_with_adaption(raw_request: str) -> BriefAnalysis:
    """Analyze a client request using Adaption Labs Responses API or custom stack."""
    if not _is_configured("ADAPTION_API_KEY"):
        raise ProviderConfigurationError("ADAPTION_API_KEY is not configured in backend/.env.")

    model = os.environ.get("ADAPTION_MODEL", "gemma-4-31b-it").strip() or "gemma-4-31b-it"
    client = Adaption(api_key=os.environ["ADAPTION_API_KEY"].strip())
    schema_str = json.dumps(BriefAnalysis.model_json_schema(), indent=2)
    prompt = (
        f"Return ONLY valid JSON matching this JSON Schema (no extra prose):\n{schema_str}\n\n"
        f"Client project request:\n{raw_request}"
    )
    response = client.responses.create(
        model=model,
        instructions=SYSTEM_PROMPT,
        input=prompt,
        temperature=0.2,
        store=False,
    )
    return BriefAnalysis.model_validate_json(_strip_code_fences(response.output_text or ""))


_CONFIRMED_PATTERNS: list[tuple[str, str, str]] = [
    (r"\b\d+[-\s]?page[s]?\b", "Scope", "Specific page count mentioned"),
    (r"\b(?:website|web\s*app|landing\s*page|mobile\s*app|portal|microsite|store|platform)\b", "Deliverable", "Primary digital product requested"),
    (r"\b(?:iOS|Android|Shopify|Stripe|HubSpot|CSV)\b", "Platform / Integration", "Explicit platform or third-party integration"),
    (r"\$\s?\d[\d,]*(?:\.\d{2})?", "Budget", "Budget figure stated"),
    (r"\b(?:by\s+[A-Z][a-z]+\s+\d{1,2}|in\s+\d+\s+(?:days?|weeks?|months?)|\d+[-\s]?weeks?)\b", "Timeline", "Timeframe or target date stated"),
    (r"\b(?:brand\s+guidelines|contact\s+form|online\s+ordering|table\s+booking|video\s+lessons|student\s+login|recurring\s+donations|volunteer\s+signup)\b", "Feature", "Explicit feature or existing asset mentioned"),
]

_VAGUE_RULES: list[tuple[str, str, str]] = [
    (r"\bmodern\b(?:\s+website)?", "Subjective visual style with no design references.", "Ask for 2–3 reference sites or a brand moodboard."),
    (r"\b(?:clean|professional|aesthetic)\b", "Subjective look-and-feel term open to interpretation.", "Ask for concrete visual examples and existing brand guidelines."),
    (r"\b(?:simple|nothing\s+too\s+complicated|easy\s+to\s+use)\b", "Relative complexity term that hides hidden workflow requirements.", "List exact screens, user roles, and edge cases to agree on scope."),
    (r"\b(?:quickly|asap|soon|before\s+summer|next\s+month|smoothly)\b", "Imprecise schedule target without a firm launch date.", "Confirm an exact target launch date and review milestones."),
    (r"\bflexible\b", "Budget flexibility without a range prevents accurate tiering.", "Ask for an approximate budget range (minimum–maximum)."),
    (r"\b(?:better\s+ux|faster\s+checkout|scalable|secure|outdated)\b", "Broad quality goal lacking measurable acceptance criteria.", "Define concrete metrics, bottlenecks, or compliance needs."),
    (r"\blike\s+[A-Z][A-Za-z0-9]+\b", "Comparing to an established product implies a huge feature surface.", "Ask which 2–3 specific features from that product are actually in scope."),
]


def analyze_offline_demo(raw_request: str) -> BriefAnalysis:
    """Rule-based offline analyzer for UI testing and demos without API keys."""
    confirmed: list[ConfirmedItem] = []
    seen_quotes: set[str] = set()
    for pattern, category, label in _CONFIRMED_PATTERNS:
        for match in re.finditer(pattern, raw_request, flags=re.IGNORECASE):
            quote = match.group(0)
            if quote.lower() in seen_quotes:
                continue
            seen_quotes.add(quote.lower())
            confirmed.append(ConfirmedItem(category=category, detail=f"{label}: {quote}", source_quote=quote))

    unclear: list[UnclearItem] = []
    seen_phrases: set[str] = set()
    for pattern, reason, clarification in _VAGUE_RULES:
        match = re.search(pattern, raw_request, flags=re.IGNORECASE)
        if match:
            phrase = match.group(0)
            if phrase.lower() not in seen_phrases:
                seen_phrases.add(phrase.lower())
                unclear.append(
                    UnclearItem(phrase=phrase, reason=reason, suggested_clarification=clarification)
                )

    lower = raw_request.lower()
    missing: list[MissingItem] = []
    if not re.search(r"\b\d+[-\s]?(?:page|screen|project)s?\b", lower):
        missing.append(MissingItem(field="Page / Screen Count", impact="Effort scales directly with the number of unique views."))
    if not re.search(r"\$\s?\d|\bbudget\b", lower):
        missing.append(MissingItem(field="Budget Range", impact="Determines design depth, custom build vs. template, and integrations."))
    if not re.search(r"\b(?:by\s+[a-z]+\s+\d+|in\s+\d+\s+(?:day|week|month))", lower):
        missing.append(MissingItem(field="Specific Deadline", impact="Required to plan sprint milestones and availability."))
    if not re.search(r"\b(?:brand\s+guidelines|we\s+will\s+provide|content\s+ready)\b", lower):
        missing.append(MissingItem(field="Content & Asset Ownership", impact="Delays often happen when copy, photos, or branding are not ready."))
    missing.append(MissingItem(field="Acceptance Criteria", impact="Defines what counts as a completed project before final handoff."))

    timeline_match = re.search(r"\b(?:by\s+[A-Z][a-z]+\s+\d{1,2}|in\s+\d+\s+(?:days?|weeks?|months?))\b", raw_request)
    budget_match = re.search(r"\$\s?\d[\d,]*(?:\.\d{2})?", raw_request)
    first_sentence = raw_request.strip().split("\n")[0][:180]

    brief = EditableBrief(
        project_summary=f"Provisional brief based on request: \"{first_sentence}\"",
        confirmed_scope=[c.detail for c in confirmed] or ["Core product type needs confirmation"],
        deliverables=[c.detail for c in confirmed if c.category in ("Deliverable", "Feature")] or ["Primary deliverable to be scoped"],
        timeline=timeline_match.group(0) if timeline_match else "Not specified — needs client confirmation",
        budget=budget_match.group(0) if budget_match else "Not specified — needs client confirmation",
        content_and_responsibilities="Not specified — confirm whether client provides copy, images, and brand assets.",
        assumptions=[
            "Offline demo mode used (rule-based preview; connect Gemini or Adaption API keys for full AI analysis).",
            "Assumes standard responsive design and one round of revisions unless otherwise agreed.",
        ],
    )

    questions: list[PrioritizedQuestion] = []
    for item in unclear:
        questions.append(PrioritizedQuestion(priority=len(questions) + 1, question=item.suggested_clarification, maps_to=item.phrase))
    for gap in missing:
        if len(questions) >= 7:
            break
        questions.append(PrioritizedQuestion(priority=len(questions) + 1, question=f"Could you clarify your requirements for {gap.field.lower()}?", maps_to=gap.field))

    fallback_questions = [
        ("Who will be the main point of contact for feedback and final sign-off?", "Project Responsibilities"),
        ("Are there any third-party tools, logins, or payment providers we must integrate with?", "Technical Integrations"),
        ("What does a successful launch look like to you?", "Acceptance Criteria"),
        ("Do you already have a domain, hosting account, or existing site we should migrate from?", "Infrastructure"),
        ("Will you provide all copy and images before development starts?", "Content Ownership"),
    ]
    for q_text, topic in fallback_questions:
        if len(questions) >= 5:
            break
        questions.append(PrioritizedQuestion(priority=len(questions) + 1, question=q_text, maps_to=topic))

    return BriefAnalysis(
        confirmed=confirmed,
        unclear=unclear,
        missing=missing,
        brief=brief,
        questions=questions[:7],
    )


def analyze_request(raw_request: str, provider: str = "auto") -> tuple[BriefAnalysis, str]:
    """Run analysis with explicit provider selection or automatic Gemini -> Adaption fallback."""
    if provider == "demo":
        return analyze_offline_demo(raw_request), "demo (offline)"
    if provider == "gemini":
        return analyze_with_gemini(raw_request), "gemini"
    if provider == "adaption":
        return analyze_with_adaption(raw_request), "adaption"

    status = get_provider_status()
    errors: list[str] = []

    if status["gemini"]:
        try:
            return analyze_with_gemini(raw_request), "gemini"
        except Exception as exc:  # noqa: BLE001 - fall back to Adaption if Gemini fails
            errors.append(f"Gemini error: {exc}")

    if status["adaption"]:
        try:
            return analyze_with_adaption(raw_request), "adaption"
        except Exception as exc:  # noqa: BLE001
            errors.append(f"Adaption error: {exc}")

    if errors:
        raise RuntimeError(" ; ".join(errors))
    raise ProviderConfigurationError(
        "No AI provider API key is configured. Add GEMINI_API_KEY or ADAPTION_API_KEY to backend/.env."
    )
