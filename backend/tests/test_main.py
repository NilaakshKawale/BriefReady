"""Unit and endpoint tests for BriefReady backend (runs offline without real API calls)."""

from unittest.mock import patch
from fastapi.testclient import TestClient

from main import app
from schemas import (
    BriefAnalysis,
    ConfirmedItem,
    EditableBrief,
    MissingItem,
    PrioritizedQuestion,
    UnclearItem,
)

client = TestClient(app)


def _sample_analysis() -> BriefAnalysis:
    return BriefAnalysis(
        confirmed=[
            ConfirmedItem(
                category="Deliverable",
                detail="Website for a dental clinic",
                source_quote="website for our dental clinic",
            )
        ],
        unclear=[
            UnclearItem(
                phrase="modern website",
                reason="Subjective style preference with no visual reference.",
                suggested_clarification="Ask for 2-3 reference websites they like.",
            ),
            UnclearItem(
                phrase="quickly",
                reason="No concrete launch date or deadline provided.",
                suggested_clarification="Ask for a target launch date.",
            ),
        ],
        missing=[
            MissingItem(
                field="Page Count",
                impact="Effort depends heavily on whether it is 1 landing page or 8+ pages.",
            ),
            MissingItem(
                field="Budget",
                impact="Determines design scope and third-party integrations.",
            ),
        ],
        brief=EditableBrief(
            project_summary="Design and build a dental clinic website with patient contact capability.",
            confirmed_scope=["Dental clinic website", "Patient contact mechanism"],
            deliverables=["Responsive website", "Contact form or inquiry flow"],
            timeline="Not specified — needs client confirmation",
            budget="Not specified — needs client confirmation",
            content_and_responsibilities="Not specified — confirm who supplies copy and clinic photos.",
            assumptions=["Assumes standard 4-5 page brochure site unless otherwise stated."],
        ),
        questions=[
            PrioritizedQuestion(priority=1, question="What is your target launch date?", maps_to="quickly"),
            PrioritizedQuestion(priority=2, question="How many pages do you need?", maps_to="Page Count"),
            PrioritizedQuestion(priority=3, question="What budget range are you targeting?", maps_to="Budget"),
            PrioritizedQuestion(priority=4, question="Can you share 2-3 modern websites you like?", maps_to="modern website"),
            PrioritizedQuestion(priority=5, question="Will you provide clinic photos and copy?", maps_to="Content Ownership"),
        ],
    )


def test_root_and_health_endpoints():
    root_res = client.get("/")
    assert root_res.status_code == 200
    if "application/json" in root_res.headers.get("content-type", ""):
        assert root_res.json()["docs"] == "/docs"
    else:
        assert "BriefReady" in root_res.text

    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert "gemini" in body["providers"]
    assert "adaption" in body["providers"]


def test_analyze_rejects_too_short_input():
    response = client.post("/api/analyze", json={"raw_request": "hi"})
    assert response.status_code == 422


def test_analyze_endpoint_with_mocked_provider():
    mock_result = _sample_analysis()
    with patch("main.analyze_request", return_value=(mock_result, "gemini")):
        response = client.post(
            "/api/analyze",
            json={
                "raw_request": "Build a modern website for our dental clinic quickly.",
                "provider": "auto",
            },
        )
    assert response.status_code == 200
    data = response.json()
    assert data["provider_used"] == "gemini"
    assert data["analysis"]["confirmed"][0]["source_quote"] == "website for our dental clinic"
    assert 5 <= len(data["analysis"]["questions"]) <= 7


def test_adaption_analyzer_parses_fenced_json_and_disables_storage(monkeypatch):
    from types import SimpleNamespace
    import analyzer

    monkeypatch.setenv("ADAPTION_API_KEY", "test-key")
    sample_json = _sample_analysis().model_dump_json()
    captured_kwargs = {}

    class FakeResponses:
        def create(self, **kwargs):
            captured_kwargs.update(kwargs)
            return SimpleNamespace(output_text=f"```json\n{sample_json}\n```")

    class FakeAdaption:
        def __init__(self, api_key: str):
            self.responses = FakeResponses()

    monkeypatch.setattr(analyzer, "Adaption", FakeAdaption)
    result = analyzer.analyze_with_adaption("Build a modern website for our dental clinic quickly.")
    assert captured_kwargs["store"] is False
    assert result.unclear[0].phrase == "modern website"


def test_offline_demo_works_without_keys_on_all_samples():
    import json
    from pathlib import Path

    samples_path = Path(__file__).resolve().parent.parent / "sample_requests.json"
    samples = json.loads(samples_path.read_text(encoding="utf-8"))

    for sample in samples:
        response = client.post(
            "/api/analyze",
            json={"raw_request": sample["raw_request"], "provider": "demo"},
        )
        assert response.status_code == 200
        body = response.json()
        assert body["provider_used"] == "demo (offline)"
        assert 5 <= len(body["analysis"]["questions"]) <= 7
        for item in body["analysis"]["confirmed"]:
            assert item["source_quote"].lower() in sample["raw_request"].lower()
