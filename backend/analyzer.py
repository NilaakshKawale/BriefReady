"""AI analysis engine supporting Google GenAI (primary), Adaption Labs (fallback/stack), and project-type templates."""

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
    ProjectType,
    UnclearItem,
)

PROJECT_TYPE_TEMPLATES: dict[ProjectType, dict] = {
    "general": {
        "label": "General Project",
        "checklist": [
            ("Page / Screen Count", r"\b\d+[-\s]?(?:page|screen|project)s?\b", "Effort scales directly with the number of unique views."),
            ("Budget Range", r"\$\s?\d|\bbudget\b", "Determines design depth, custom build vs. template, and integrations."),
            ("Specific Deadline", r"\b(?:by\s+[a-z]+\s+\d+|in\s+\d+\s+(?:day|week|month))", "Required to plan sprint milestones and availability."),
            ("Content & Asset Ownership", r"\b(?:brand\s+guidelines|we\s+will\s+provide|content\s+(?:will\s+be\s+)?ready|photos\s+ready)\b", "Delays often happen when copy, photos, or branding are not ready."),
            ("Acceptance Criteria", r"\bacceptance\s+criteria\b", "Defines what counts as a completed project before final handoff."),
        ],
    },
    "marketing_site": {
        "label": "Marketing Website",
        "checklist": [
            ("Page / Screen Count", r"\b\d+[-\s]?(?:page|project)s?\b", "Effort scales directly with the number of unique pages and templates."),
            ("Budget Range", r"\$\s?\d|\bbudget\b", "Determines custom design depth, animations, and CMS setup."),
            ("Specific Deadline", r"\b(?:by\s+[a-z]+\s+\d+|in\s+\d+\s+(?:day|week|month))", "Required to schedule design review and launch milestones."),
            ("Content & Asset Ownership", r"\b(?:brand\s+guidelines|we\s+will\s+provide|content\s+(?:will\s+be\s+)?ready|photos\s+ready)\b", "Copywriting and photography readiness is the #1 cause of site delays."),
            ("SEO & Analytics", r"\b(?:seo|analytics|ga4|search\s+console)\b", "Clarifies metadata, redirects, and tracking setup at launch."),
            ("Acceptance Criteria", r"\bacceptance\s+criteria\b", "Defines browser support, performance targets, and sign-off."),
        ],
    },
    "ecommerce": {
        "label": "E-commerce Store",
        "checklist": [
            ("Product Catalog & SKUs", r"\b\d+\s+(?:products?|skus?|items?)\b", "Catalog size and variants determine import, filtering, and template effort."),
            ("Payment & Tax Rules", r"\b(?:stripe|apple\s+pay|paypal|tax|vat)\b", "Payment gateways, currencies, and tax rules affect checkout scope."),
            ("Shipping & Fulfillment", r"\b(?:shipping|delivery|fulfillment|zip-code)\b", "Shipping zones, local delivery rules, and carrier rates must be scoped."),
            ("Budget Range", r"\$\s?\d|\bbudget\b", "Determines theme customization vs. bespoke storefront engineering."),
            ("Specific Deadline", r"\b(?:by\s+[a-z]+\s+\d+|in\s+\d+\s+(?:day|week|month))", "Critical when launching ahead of seasonal sales or migrations."),
        ],
    },
    "saas_mvp": {
        "label": "SaaS / Web App MVP",
        "checklist": [
            ("Auth & User Roles", r"\b(?:role-based|rbac|permissions|admin\s+role)\b", "Multi-role permissions and tenant isolation significantly affect backend scope."),
            ("Data Model & Integrations", r"\b(?:schema|data\s+model|api\s+docs|webhook)\b", "Core entities and third-party API contracts drive architecture effort."),
            ("Budget Range", r"\$\s?\d|\bbudget\b", "Determines MVP feature depth, testing, and infrastructure tier."),
            ("Specific Deadline", r"\b(?:by\s+[a-z]+\s+\d+|in\s+\d+\s+(?:day|week|month))", "Needed to prioritize must-have MVP workflows vs. phase-2 backlog."),
            ("Acceptance Criteria", r"\bacceptance\s+criteria\b", "Defines core user flows, security baseline, and MVP sign-off."),
        ],
    },
    "mobile_app": {
        "label": "Mobile App",
        "checklist": [
            ("App Store & Publishing", r"\b(?:app\s+store|play\s+store|testflight|developer\s+account)\b", "Apple/Google developer accounts and store review timelines affect launch."),
            ("Offline & Push Needs", r"\b(?:offline\s+mode|sync\s+conflict)\b", "Offline caching and push notification infrastructure add complexity."),
            ("Budget Range", r"\$\s?\d|\bbudget\b", "Determines cross-platform (React Native/Flutter) vs. native scope."),
            ("Specific Deadline", r"\b(?:by\s+[a-z]+\s+\d+|in\s+\d+\s+(?:day|week|month))", "Needed to plan beta testing and store submission buffer."),
            ("Acceptance Criteria", r"\bacceptance\s+criteria\b", "Defines supported OS versions, device sizes, and release sign-off."),
        ],
    },
}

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


def get_active_models() -> dict[str, str]:
    """Return configured model identifiers for display in health/status."""
    return {
        "gemini": os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash",
        "adaption": os.environ.get("ADAPTION_MODEL", "gemma-4-31b-it").strip() or "gemma-4-31b-it",
    }


def _strip_code_fences(raw_text: str) -> str:
    """Remove surrounding Markdown JSON fences if a model emits them."""
    cleaned = raw_text.strip()
    match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, flags=re.DOTALL | re.IGNORECASE)
    return match.group(1).strip() if match else cleaned


def _build_template_guidance(project_type: ProjectType) -> str:
    template = PROJECT_TYPE_TEMPLATES.get(project_type, PROJECT_TYPE_TEMPLATES["general"])
    checklist_names = ", ".join(item[0] for item in template["checklist"])
    return (
        f"Project template selected: {template['label']} ({project_type}). "
        f"Pay special attention to checking these template-specific missing fields if absent: {checklist_names}."
    )


def analyze_with_gemini(raw_request: str, project_type: ProjectType = "general") -> BriefAnalysis:
    """Analyze a client request using Google GenAI structured outputs."""
    if not _is_configured("GEMINI_API_KEY"):
        raise ProviderConfigurationError("GEMINI_API_KEY is not configured in backend/.env.")

    model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"].strip())
    guidance = _build_template_guidance(project_type)
    response = client.models.generate_content(
        model=model,
        contents=f"{guidance}\n\nAnalyze this client project request:\n\n{raw_request}",
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=BriefAnalysis,
            temperature=0.2,
        ),
    )
    if response.parsed is None:
        parsed = BriefAnalysis.model_validate_json(_strip_code_fences(response.text or ""))
    else:
        parsed = response.parsed
    parsed.project_type = project_type
    return parsed


def analyze_with_adaption(raw_request: str, project_type: ProjectType = "general") -> BriefAnalysis:
    """Analyze a client request using Adaption Labs Responses API or custom stack:<slug>."""
    if not _is_configured("ADAPTION_API_KEY"):
        raise ProviderConfigurationError("ADAPTION_API_KEY is not configured in backend/.env.")

    model = os.environ.get("ADAPTION_MODEL", "gemma-4-31b-it").strip() or "gemma-4-31b-it"
    client = Adaption(api_key=os.environ["ADAPTION_API_KEY"].strip())
    schema_str = json.dumps(BriefAnalysis.model_json_schema(), indent=2)
    guidance = _build_template_guidance(project_type)
    prompt = (
        f"{guidance}\n\n"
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
    parsed = BriefAnalysis.model_validate_json(_strip_code_fences(response.output_text or ""))
    parsed.project_type = project_type
    return parsed


_CONFIRMED_PATTERNS: list[tuple[str, str, str]] = [
    (r"\b\d+[-\s]?(?:page|project|week)s?\b", "Scope", "Specific quantity or duration mentioned"),
    (r"\b(?:dental\s+clinic|website|web\s*app|landing\s*page|mobile\s*app|portal|microsite|store|platform|site|app)\b", "Deliverable", "Primary digital product or domain requested"),
    (r"\b(?:iOS|Android|Shopify|Stripe|HubSpot|CSV|Klaviyo|Slack|Apple\s+Pay)\b", "Platform / Integration", "Explicit platform or third-party integration"),
    (r"\$\s?\d[\d,]*(?:\.\d{2})?", "Budget", "Budget figure stated"),
    (r"\b(?:by\s+[A-Z][a-z]+\s+\d{1,2}|in\s+\d+\s+(?:days?|weeks?|months?)|\d+[-\s]?weeks?)\b", "Timeline", "Timeframe or target date stated"),
    (
        r"\b(?:brand\s+guidelines|contact\s+form|reach\s+out|mobile\s+optimization|online\s+ordering|table\s+booking|video\s+lessons|student\s+login|recurring\s+donations|volunteer\s+signup|content\s+will\s+be\s+ready)\b",
        "Feature",
        "Explicit feature or existing asset mentioned",
    ),
]

_VAGUE_RULES: list[tuple[str, str, str]] = [
    (r"\bmodern\b", "Subjective visual style with no design references.", "Ask for 2–3 reference sites or a brand moodboard."),
    (r"\b(?:clean|professional|aesthetic)\b", "Subjective look-and-feel term open to interpretation.", "Ask for concrete visual examples and existing brand guidelines."),
    (r"\b(?:simple|nothing\s+too\s+complicated|easy\s+to\s+use)\b", "Relative complexity term that hides hidden workflow requirements.", "List exact screens, user roles, and edge cases to agree on scope."),
    (r"\b(?:quickly|asap|soon|before\s+summer|next\s+month|smoothly)\b", "Imprecise schedule target without a firm launch date.", "Confirm an exact target launch date and review milestones."),
    (r"\bflexible\b", "Budget flexibility without a range prevents accurate tiering.", "Ask for an approximate budget range (minimum–maximum)."),
    (r"\b(?:better\s+ux|faster\s+checkout|scalable|secure|outdated)\b", "Broad quality goal lacking measurable acceptance criteria.", "Define concrete metrics, bottlenecks, or compliance needs."),
    (r"\blike\s+[A-Z][A-Za-z0-9]+\b", "Comparing to an established product implies a huge feature surface.", "Ask which 2–3 specific features from that product are actually in scope."),
]


def analyze_offline_demo(raw_request: str, project_type: ProjectType = "general") -> BriefAnalysis:
    """Rule-based offline analyzer with project-type checklists for key-free demos and tests."""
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
        for match in re.finditer(pattern, raw_request, flags=re.IGNORECASE):
            phrase = match.group(0)
            if phrase.lower() not in seen_phrases:
                seen_phrases.add(phrase.lower())
                unclear.append(
                    UnclearItem(phrase=phrase, reason=reason, suggested_clarification=clarification)
                )

    lower = raw_request.lower()
    template = PROJECT_TYPE_TEMPLATES.get(project_type, PROJECT_TYPE_TEMPLATES["general"])
    missing: list[MissingItem] = []
    for field_name, satisfied_pattern, impact in template["checklist"]:
        if not re.search(satisfied_pattern, lower):
            missing.append(MissingItem(field=field_name, impact=impact))

    timeline_match = re.search(r"\b(?:by\s+[A-Z][a-z]+\s+\d{1,2}|in\s+\d+\s+(?:days?|weeks?|months?))\b", raw_request)
    budget_match = re.search(r"\$\s?\d[\d,]*(?:\.\d{2})?", raw_request)
    first_sentence = raw_request.strip().split("\n")[0][:180]

    brief = EditableBrief(
        project_summary=f"Provisional {template['label']} brief based on request: \"{first_sentence}\"",
        confirmed_scope=[c.detail for c in confirmed] or ["Core product type needs confirmation"],
        deliverables=[c.detail for c in confirmed if c.category in ("Deliverable", "Feature")] or ["Primary deliverable to be scoped"],
        timeline=timeline_match.group(0) if timeline_match else "Not specified — needs client confirmation",
        budget=budget_match.group(0) if budget_match else "Not specified — needs client confirmation",
        content_and_responsibilities="Not specified — confirm whether client provides copy, images, and brand assets.",
        assumptions=[
            f"Template applied: {template['label']}.",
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
        project_type=project_type,
    )


def analyze_request(
    raw_request: str,
    provider: str = "auto",
    project_type: ProjectType = "general",
) -> tuple[BriefAnalysis, str]:
    """Run analysis with explicit provider selection or automatic Gemini -> Adaption fallback."""
    if provider == "demo":
        return analyze_offline_demo(raw_request, project_type=project_type), "demo (offline)"
    if provider == "gemini":
        return analyze_with_gemini(raw_request, project_type=project_type), "gemini"
    if provider == "adaption":
        return analyze_with_adaption(raw_request, project_type=project_type), "adaption"

    status = get_provider_status()
    errors: list[str] = []

    if status["gemini"]:
        try:
            return analyze_with_gemini(raw_request, project_type=project_type), "gemini"
        except Exception as exc:  # noqa: BLE001 - fall back to Adaption if Gemini fails
            errors.append(f"Gemini error: {exc}")

    if status["adaption"]:
        try:
            return analyze_with_adaption(raw_request, project_type=project_type), "adaption"
        except Exception as exc:  # noqa: BLE001
            errors.append(f"Adaption error: {exc}")

    if errors:
        raise RuntimeError(" ; ".join(errors))
    raise ProviderConfigurationError(
        "No AI provider API key is configured. Add GEMINI_API_KEY or ADAPTION_API_KEY to backend/.env."
    )
