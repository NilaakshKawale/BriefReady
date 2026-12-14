"""Run BriefReady against the labeled dataset to measure extraction & citation accuracy."""

import json
import sys
from pathlib import Path
from dotenv import load_dotenv

from analyzer import analyze_request

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env")


def _recall(expected_items: list[str], actual_items: list[str]) -> float:
    if not expected_items:
        return 1.0
    actual_joined = " | ".join(actual_items).lower()
    hits = sum(1 for item in expected_items if item.lower() in actual_joined)
    return hits / len(expected_items)


def main():
    provider = sys.argv[1] if len(sys.argv) > 1 else "auto"
    samples_path = Path(__file__).resolve().parent / "sample_requests.json"
    samples = json.loads(samples_path.read_text(encoding="utf-8"))

    passed = 0
    scores: list[float] = []
    citation_rates: list[float] = []

    for item in samples:
        req_id = item["id"]
        raw = item["raw_request"]
        project_type = item.get("project_type", "general")
        expected = item.get("expected", {})
        try:
            result, used = analyze_request(raw, provider=provider, project_type=project_type)
            valid_citations = sum(
                1 for c in result.confirmed if c.source_quote.lower() in raw.lower()
            )
            citation_score = (valid_citations / len(result.confirmed)) if result.confirmed else 1.0
            citation_rates.append(citation_score)

            confirmed_recall = _recall(
                expected.get("confirmed_quotes", []),
                [c.source_quote for c in result.confirmed],
            )
            unclear_recall = _recall(
                expected.get("unclear_phrases", []),
                [u.phrase for u in result.unclear],
            )
            missing_recall = _recall(
                expected.get("missing_fields", []),
                [m.field for m in result.missing],
            )
            item_accuracy = (
                0.35 * citation_score
                + 0.25 * confirmed_recall
                + 0.20 * unclear_recall
                + 0.20 * missing_recall
            ) * 100
            scores.append(item_accuracy)

            citation_str = f"{valid_citations}/{len(result.confirmed)}" if result.confirmed else "0/0"
            print(
                f"[PASS] {req_id} ({used}, {project_type}): "
                f"accuracy={item_accuracy:.1f}% | quotes={citation_str} | "
                f"confirmed={len(result.confirmed)} unclear={len(result.unclear)} "
                f"missing={len(result.missing)} questions={len(result.questions)}"
            )
            passed += 1
        except Exception as exc:  # noqa: BLE001
            scores.append(0.0)
            print(f"[FAIL] {req_id}: {exc}")

    schema_rate = (passed / len(samples)) * 100
    avg_accuracy = sum(scores) / len(scores) if scores else 0.0
    avg_citation = (sum(citation_rates) / len(citation_rates) * 100) if citation_rates else 0.0
    print(
        f"\nCompleted {passed}/{len(samples)} requests ({schema_rate:.1f}% schema pass rate).\n"
        f"Average Verbatim Citation Accuracy: {avg_citation:.1f}%\n"
        f"Overall Extraction & Citation Accuracy: {avg_accuracy:.1f}% "
        f"({'MEETS >80% BENCHMARK' if avg_accuracy >= 80.0 else 'BELOW 80% TARGET'})"
    )


if __name__ == "__main__":
    main()
