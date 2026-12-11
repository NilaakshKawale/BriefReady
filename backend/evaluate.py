"""Run BriefReady against the 10 sample requests to measure extraction & citation reliability."""

import json
import sys
from pathlib import Path
from dotenv import load_dotenv

from analyzer import analyze_request

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env")


def main():
    provider = sys.argv[1] if len(sys.argv) > 1 else "auto"
    samples_path = Path(__file__).resolve().parent / "sample_requests.json"
    samples = json.loads(samples_path.read_text(encoding="utf-8"))

    passed = 0
    for item in samples:
        req_id = item["id"]
        raw = item["raw_request"]
        try:
            result, used = analyze_request(raw, provider=provider)
            valid_citations = sum(
                1 for c in result.confirmed if c.source_quote.lower() in raw.lower()
            )
            citation_rate = (
                f"{valid_citations}/{len(result.confirmed)}" if result.confirmed else "0/0"
            )
            print(
                f"[PASS] {req_id} ({used}): "
                f"confirmed={len(result.confirmed)} (quotes={citation_rate}), "
                f"unclear={len(result.unclear)}, missing={len(result.missing)}, "
                f"questions={len(result.questions)}"
            )
            passed += 1
        except Exception as exc:  # noqa: BLE001
            print(f"[FAIL] {req_id}: {exc}")

    accuracy = (passed / len(samples)) * 100
    print(f"\nCompleted {passed}/{len(samples)} requests ({accuracy:.1f}% success rate).")


if __name__ == "__main__":
    main()
