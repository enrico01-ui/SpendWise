"""Prepare and check the hand-labeled category data for F4.5.

Two modes:

  draft  Write data/category_labels_draft.csv with unlabeled candidate texts:
         item names sampled from the cached CORD dataset (no network needed)
         plus the merchant names in data/ground_truth.csv. The category column
         is left empty on purpose: you label the rows yourself.

  check  Validate data/category_labels.csv before training: exact category
         names, duplicates, conflicting labels, and rows per category.

Run from the repository root with the scripts/data virtual environment.
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import random
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Iterable, Mapping, Sequence

CORD_DATASET = "naver-clova-ix/cord-v2"
DRAFT_HEADER = ["text", "category", "source"]

# Keep in sync with the default categories in api/prisma/seed/categories.ts.
CATEGORIES = (
    "Makanan & Minuman",
    "Transportasi",
    "Belanja Harian",
    "Kesehatan",
    "Hiburan",
    "Tagihan",
    "Lainnya",
)
MIN_ROWS_PER_CATEGORY = 2
THIN_ROWS_PER_CATEGORY = 15


def normalize_text(value: object) -> str | None:
    """Collapse whitespace; drop values that are not a readable name."""
    if not isinstance(value, str):
        return None
    text = re.sub(r"\s+", " ", value).strip()
    if len(text) < 3 or not re.search(r"[A-Za-z]", text):
        return None
    return text


def parse_json_object(value: object) -> object:
    if isinstance(value, str):
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return None
    return value


def menu_names(ground_truth: object) -> list[str]:
    """Item names (menu[].nm) from one CORD ground_truth value."""
    ground_truth = parse_json_object(ground_truth)
    if not isinstance(ground_truth, Mapping):
        return []
    gt_parse = parse_json_object(ground_truth.get("gt_parse"))
    if not isinstance(gt_parse, Mapping):
        return []
    menu = gt_parse.get("menu")
    if isinstance(menu, Mapping):
        menu = [menu]
    if not isinstance(menu, list):
        return []
    names: list[str] = []
    for entry in menu:
        if not isinstance(entry, Mapping):
            continue
        name = normalize_text(entry.get("nm"))
        if name:
            names.append(name)
    return names


def dedupe(texts: Iterable[str]) -> list[str]:
    seen: set[str] = set()
    unique: list[str] = []
    for text in texts:
        key = text.lower()
        if key in seen:
            continue
        seen.add(key)
        unique.append(text)
    return unique


def merchant_names(ground_truth_csv: Path) -> list[str]:
    if not ground_truth_csv.exists():
        return []
    with ground_truth_csv.open("r", encoding="utf-8-sig", newline="") as handle:
        names = (normalize_text(row.get("merchant")) for row in csv.DictReader(handle))
        return dedupe(name for name in names if name)


def sample_items(names: Sequence[str], count: int, seed: int) -> list[str]:
    unique = sorted(dedupe(names), key=str.lower)
    random.Random(seed).shuffle(unique)
    return unique[:count]


def build_draft_rows(
    items: Sequence[str], merchants: Sequence[str]
) -> list[list[str]]:
    rows: list[list[str]] = []
    seen: set[str] = set()
    for source, texts in (("merchant", merchants), ("cord-item", items)):
        for text in texts:
            if text.lower() in seen:
                continue
            seen.add(text.lower())
            rows.append([text, "", source])
    return rows


def load_cord_ground_truth(cache_dir: Path) -> list[object]:
    # Never download 2 GB by accident: use the cache made by import_cord.py.
    os.environ.setdefault("HF_DATASETS_OFFLINE", "1")
    try:
        from datasets import load_dataset
    except ImportError as error:
        raise RuntimeError(
            "Missing dependency 'datasets'. Install scripts/data/requirements.txt."
        ) from error
    dataset = load_dataset(CORD_DATASET, cache_dir=str(cache_dir))
    values: list[object] = []
    for split_name in sorted(dataset.keys()):
        column = dataset[split_name].select_columns(["ground_truth"])
        values.extend(column["ground_truth"])
    return values


def write_draft(path: Path, rows: Sequence[Sequence[str]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(DRAFT_HEADER)
        writer.writerows(rows)


def run_draft(args: argparse.Namespace) -> int:
    output = args.out / "category_labels_draft.csv"
    if output.exists() and not args.force:
        print(f"Refusing to overwrite {output}: it may hold your labels.")
        print("Pass --force to replace it.")
        return 2
    try:
        values = load_cord_ground_truth(args.out / ".hf-cache")
    except Exception as error:  # datasets raises several error types offline
        print(f"Could not read the cached CORD dataset: {error}")
        print("Run scripts/data/import_cord.py first, or set HF_DATASETS_OFFLINE=0.")
        return 3
    names = [name for value in values for name in menu_names(value)]
    items = sample_items(names, args.items, args.seed)
    merchants = merchant_names(args.out / "ground_truth.csv")
    rows = build_draft_rows(items, merchants)
    write_draft(output, rows)
    print(f"CORD receipts read: {len(values)}; unique item names: {len(dedupe(names))}")
    print(f"Wrote {len(rows)} rows to {output} "
          f"({len(items)} items, {len(merchants)} merchants)")
    print("Next: fill the category column yourself (exact names below),")
    print("add typed rows for thin categories (source = typed), then save as")
    print(f"{args.out / 'category_labels.csv'} and run the check command.")
    for name in CATEGORIES:
        print(f"  {name}")
    return 0


def check_labels(path: Path) -> int:
    if not path.exists():
        print(f"{path} does not exist.")
        return 2
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        header_line = handle.readline()
        if ";" in header_line and "," not in header_line:
            print("The file uses ';' as separator (a regional Excel setting).")
            print("Save it as 'CSV UTF-8 (comma delimited)' and run check again.")
            return 1
        handle.seek(0)
        reader = csv.DictReader(handle)
        fields = reader.fieldnames or []
        missing = [name for name in ("text", "category") if name not in fields]
        if missing:
            print(f"Missing column(s): {', '.join(missing)}")
            return 1
        rows = list(reader)

    problems: list[str] = []
    counts: Counter[str] = Counter()
    seen: dict[str, tuple[int, str]] = {}
    for line_number, row in enumerate(rows, start=2):
        text = re.sub(r"\s+", " ", row.get("text") or "").strip()
        category = (row.get("category") or "").strip()
        if not text:
            problems.append(f"line {line_number}: empty text")
            continue
        if not category:
            problems.append(f"line {line_number}: no category for {text!r}")
            continue
        if category not in CATEGORIES:
            problems.append(f"line {line_number}: unknown category {category!r}")
            continue
        key = text.lower()
        if key in seen:
            first_line, first_category = seen[key]
            kind = "conflicting labels" if first_category != category else "duplicate"
            problems.append(f"line {line_number}: {kind} for {text!r} (first on line {first_line})")
            continue
        seen[key] = (line_number, category)
        counts[category] += 1

    total = sum(counts.values())
    print(f"Valid rows: {total}")
    thin: list[str] = []
    too_few: list[str] = []
    for name in CATEGORIES:
        count = counts[name]
        print(f"  {name:<20} {count:>4}")
        if count < MIN_ROWS_PER_CATEGORY:
            too_few.append(name)
        elif count < THIN_ROWS_PER_CATEGORY:
            thin.append(name)
    if total:
        print(f"Test split at 20%: about {round(total * 0.2)} rows "
              f"(one row is about {100 / max(round(total * 0.2), 1):.1f} points)")
    for problem in problems:
        print(f"PROBLEM {problem}")
    for name in too_few:
        print(f"PROBLEM {name} has fewer than {MIN_ROWS_PER_CATEGORY} rows: a stratified split fails")
    for name in thin:
        print(f"WARNING {name} has fewer than {THIN_ROWS_PER_CATEGORY} rows: its F1 will be noisy")
    return 1 if problems or too_few else 0


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = parser.add_subparsers(dest="mode", required=True)
    draft = sub.add_parser("draft", help="write unlabeled candidate rows")
    draft.add_argument("--items", type=int, default=300)
    draft.add_argument("--seed", type=int, default=42)
    draft.add_argument("--out", type=Path, default=Path("data"))
    draft.add_argument("--force", action="store_true")
    check = sub.add_parser("check", help="validate the labeled file")
    check.add_argument("--file", type=Path, default=Path("data/category_labels.csv"))
    args = parser.parse_args(argv)
    if args.mode == "draft" and args.items < 0:
        parser.error("--items must be non-negative")
    return args


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    if args.mode == "draft":
        return run_draft(args)
    return check_labels(args.file)


if __name__ == "__main__":
    sys.exit(main())
