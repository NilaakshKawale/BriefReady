"""Unit and endpoint tests for BriefReady backend (runs offline without real API calls)."""

from datetime import datetime, timedelta, timezone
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
import storage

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
    assert "models" in body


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
            json={
                "raw_request": sample["raw_request"],
                "provider": "demo",
                "project_type": sample.get("project_type", "general"),
            },
        )
        assert response.status_code == 200
        body = response.json()
        assert body["provider_used"] == "demo (offline)"
        assert 5 <= len(body["analysis"]["questions"]) <= 7
        for item in body["analysis"]["confirmed"]:
            assert item["source_quote"].lower() in sample["raw_request"].lower()


def test_project_type_templates_tailor_missing_fields():
    templates_res = client.get("/api/templates")
    assert templates_res.status_code == 200
    templates = templates_res.json()
    assert "ecommerce" in templates
    assert "saas_mvp" in templates

    ecom_res = client.post(
        "/api/analyze",
        json={
            "raw_request": "We want to revamp our Shopify store next month with better UX.",
            "provider": "demo",
            "project_type": "ecommerce",
        },
    )
    assert ecom_res.status_code == 200
    missing_fields = [m["field"] for m in ecom_res.json()["analysis"]["missing"]]
    assert "Product Catalog & SKUs" in missing_fields
    assert "Shipping & Fulfillment" in missing_fields


def test_shareable_client_link_lifecycle_and_auto_brief_update(tmp_path, monkeypatch):
    monkeypatch.setenv("BRIEFREADY_DB_PATH", str(tmp_path / "test_state.db"))
    sample = _sample_analysis()

    create_res = client.post(
        "/api/shares",
        json={
            "brief": sample.brief.model_dump(),
            "questions": [q.model_dump() for q in sample.questions],
            "selected_question_ids": [1, 3],
            "expires_in_hours": 24,
            "freelancer_name": "Nilaaksh",
        },
    )
    assert create_res.status_code == 200
    token = create_res.json()["token"]

    public_res = client.get(f"/api/shares/{token}")
    assert public_res.status_code == 200
    assert len(public_res.json()["questions"]) == 2
    assert public_res.json()["is_expired"] is False

    reply_res = client.post(
        f"/api/shares/{token}/reply",
        json={
            "client_name": "Dr. Patel",
            "answers": {
                "1": "May 20, 2026",
                "3": "$4,000 - $5,000",
            },
        },
    )
    assert reply_res.status_code == 200
    updated_brief = reply_res.json()["updated_brief"]
    assert updated_brief["timeline"] == "May 20, 2026"
    assert updated_brief["budget"] == "$4,000 - $5,000"
    assert any("Clarified" in item for item in updated_brief["confirmed_scope"])

    # Simulate expiration -> 410 Gone
    past = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    with storage._connect() as conn:
        conn.execute("UPDATE share_links SET expires_at = ? WHERE token = ?", (past, token))
        conn.commit()
    expired_res = client.post(
        f"/api/shares/{token}/reply",
        json={"client_name": "Dr. Patel", "answers": {"1": "June 1"}},
    )
    assert expired_res.status_code == 410


def test_opt_in_workspace_history_versioning(tmp_path, monkeypatch):
    monkeypatch.setenv("BRIEFREADY_DB_PATH", str(tmp_path / "test_history.db"))
    sample = _sample_analysis()

    # Requires workspace key
    unauth = client.get("/api/history")
    assert unauth.status_code == 401

    payload = {
        "workspace_key": "my-secret-workspace",
        "title": "Dental Clinic Site",
        "project_type": "marketing_site",
        "raw_request": "Build a modern website for our dental clinic quickly.",
        "provider_used": "demo (offline)",
        "analysis": sample.model_dump(),
        "brief": sample.brief.model_dump(),
    }
    v1 = client.post("/api/history", json=payload)
    assert v1.status_code == 200
    assert v1.json()["version"] == 1

    v2 = client.post("/api/history", json=payload)
    assert v2.status_code == 200
    assert v2.json()["version"] == 2
    entry_id = v2.json()["id"]

    listing = client.get("/api/history", headers={"X-Workspace-Key": "my-secret-workspace"})
    assert listing.status_code == 200
    assert len(listing.json()) == 2

    detail = client.get(
        f"/api/history/{entry_id}",
        headers={"X-Workspace-Key": "my-secret-workspace"},
    )
    assert detail.status_code == 200
    assert detail.json()["title"] == "Dental Clinic Site"

    deleted = client.delete(
        f"/api/history/{entry_id}",
        headers={"X-Workspace-Key": "my-secret-workspace"},
    )
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
