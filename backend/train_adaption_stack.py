"""Export labeled BriefReady requests and train/register a custom Adaption Labs stack:<slug>."""

import argparse
import json
import os
from pathlib import Path
from dotenv import load_dotenv
from adaption import Adaption

from analyzer import SYSTEM_PROMPT, analyze_offline_demo

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env")


def build_training_jsonl(samples_path: Path, output_path: Path) -> int:
    """Convert labeled sample_requests.json into instruction-tuning JSONL."""
    samples = json.loads(samples_path.read_text(encoding="utf-8"))
    rows: list[str] = []
    for item in samples:
        project_type = item.get("project_type", "general")
        analysis = analyze_offline_demo(item["raw_request"], project_type=project_type)
        record = {
            "instruction": (
                f"{SYSTEM_PROMPT}\n\n"
                f"Project template: {project_type}\n"
                f"Client project request:\n{item['raw_request']}"
            ),
            "response": analysis.model_dump_json(),
        }
        rows.append(json.dumps(record, ensure_ascii=False))

    output_path.write_text("\n".join(rows) + "\n", encoding="utf-8")
    return len(rows)


def main():
    parser = argparse.ArgumentParser(description="Build & train BriefReady Adaption Labs custom stack.")
    parser.add_argument(
        "--train",
        action="store_true",
        help="Upload dataset, launch AutoScientist run, and create a stack:<slug> on Adaption Labs.",
    )
    parser.add_argument(
        "--stack-name",
        default="briefready-extractor",
        help="Slug/name for the Adaption Labs custom stack.",
    )
    parser.add_argument(
        "--base-model",
        default=os.environ.get("ADAPTION_MODEL", "gemma-4-31b-it"),
        help="Base model for AutoScientist and stack creation.",
    )
    args = parser.parse_args()

    backend_dir = Path(__file__).resolve().parent
    samples_path = backend_dir / "sample_requests.json"
    dataset_path = backend_dir / "adaption_dataset.jsonl"

    count = build_training_jsonl(samples_path, dataset_path)
    print(f"Exported {count} labeled training rows to {dataset_path.name}.")

    if not args.train:
        print("Dry-run complete. Re-run with --train (and ADAPTION_API_KEY configured) to launch AutoScientist & create stack.")
        return

    api_key = os.environ.get("ADAPTION_API_KEY", "").strip()
    if not api_key or api_key.startswith("your_"):
        raise SystemExit("ADAPTION_API_KEY is not configured in backend/.env.")

    client = Adaption(api_key=api_key)
    print("Uploading dataset to Adaption Labs...")
    with dataset_path.open("rb") as fh:
        uploaded = client.datasets.upload_file(file=fh)
    dataset_id = getattr(uploaded, "dataset_id", None) or getattr(uploaded, "id", None)
    print(f"Dataset uploaded: {dataset_id}")

    print(f"Starting AutoScientist run on base model '{args.base_model}'...")
    run = client.autoscientist.create(
        dataset_id=dataset_id,
        model=args.base_model,
        training_method="instruction",
        data_format="instruction",
        max_iterations=3,
    )
    print(f"AutoScientist run started: {run.id}. Waiting for completion...")
    completed = client.autoscientist.wait_for_completion(run.id)
    trained_model = getattr(completed, "model", None) or args.base_model

    stack = client.stacks.create(
        name=args.stack_name,
        model=trained_model,
        status="active",
    )
    slug = getattr(stack, "slug", None) or getattr(stack, "name", args.stack_name)
    print(f"\nCustom stack ready! Set in backend/.env:\nADAPTION_MODEL=stack:{slug}")


if __name__ == "__main__":
    main()
