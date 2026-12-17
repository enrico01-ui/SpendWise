import json
from pathlib import Path

from eval.report import (
    EvaluationReport,
    main,
    render_tables,
    replace_marked_tables,
)


def make_report(label: str, data: dict[str, object], name: str | None = None) -> EvaluationReport:
    return EvaluationReport(label, data, Path(name or f"{label}.json"))


def ocr_report(
    label: str,
    split: str,
    preprocess: str,
    total_accuracy: float,
) -> EvaluationReport:
    return make_report(
        label,
        {
            "label": label,
            "engine": "tesseract",
            "split": split,
            "preprocess": f"configs/{preprocess}.json",
            "receipts": 20,
            "metrics": {
                "total_accuracy": {"accuracy": total_accuracy, "used": 20},
                "date_accuracy": {"accuracy": 0.5, "used": 10},
                "merchant_accuracy": {"accuracy": 0.4, "used": 10},
                "median_seconds_per_receipt": 1.25,
            },
        },
    )


def test_render_tables_includes_comparisons_and_report_groups() -> None:
    reports = [
        ocr_report("tesseract-x5", "dev", "x5-no-resize-no-crop", 0.4),
        ocr_report("tesseract-none", "dev", "none", 0.35),
        ocr_report("final-test-x5", "test", "x5-no-resize-no-crop", 0.3),
        ocr_report("final-test-none", "test", "none", 0.2),
        make_report(
            "parser-total",
            ocr_report("parser-total", "dev", "none", 0.5).data,
            "z-parser-total.json",
        ),
        make_report(
            "dupes",
            {
                "metrics": {"precision": 0.9, "recall": 1.0, "f1": 0.947},
                "confusionMatrix": {
                    "truePositive": 9,
                    "falsePositive": 1,
                    "trueNegative": 10,
                    "falseNegative": 0,
                },
                "results": [{}, {}],
            },
        ),
        make_report(
            "category-run",
            {
                "methods": [
                    {
                        "name": "Keyword baseline",
                        "split": "test",
                        "rows": 40,
                        "accuracy": 0.6,
                        "macro_f1": 0.45,
                    }
                ]
            },
        ),
    ]

    tables = render_tables(reports)

    assert "### Preprocessing ablation (dev)" in tables
    assert "| tesseract-none | none |" in tables
    assert "| tesseract-x5 | x5-no-resize-no-crop |" in tables
    assert "### Engine comparison" in tables
    assert "### Parser results" in tables
    assert "| parser-total | tesseract | dev | 20 | 50.0% |" in tables
    assert "### Duplicate detection" in tables
    assert "| dupes | 2 | 90.0% | 100.0% | 94.7% |" in tables
    assert "### Category methods" in tables
    assert "| category-run | Keyword baseline | test | 40 | 60.0% | 0.4500 |" in tables
    assert "### Final configuration: dev and test" in tables
    assert "| x5-no-resize-no-crop | tesseract | tesseract-x5 | final-test-x5 |" in tables
    assert "| none | tesseract | tesseract-none | final-test-none |" in tables


def test_replace_marked_tables_preserves_document_outside_markers() -> None:
    original = (
        "# Evaluation\r\n\r\n## Method\r\n"
        "<!-- BEGIN:tables -->\r\nold tables\r\n<!-- END:tables -->"
        "\r\n\r\n## Limitations\r\n"
    )

    updated = replace_marked_tables(original, "### New table\n\n| A | B |\n| --- | --- |")

    assert updated.startswith("# Evaluation\r\n\r\n## Method\r\n")
    assert updated.endswith("\r\n\r\n## Limitations\r\n")
    assert "old tables" not in updated
    assert "### New table\r\n\r\n| A | B |\r\n| --- | --- |" in updated


def test_main_loads_labels_and_replaces_only_the_marked_region(tmp_path: Path) -> None:
    results_dir = tmp_path / "eval-results"
    results_dir.mkdir()
    report_path = results_dir / "20261217-final-test-none.json"
    report_path.write_text(
        json.dumps(
            {
                "label": "final-test-none",
                "engine": "tesseract",
                "split": "test",
                "preprocess": "configs/none.json",
                "receipts": 20,
                "metrics": {
                    "total_accuracy": {"accuracy": 0.2, "used": 20},
                    "date_accuracy": {"accuracy": 0.3, "used": 10},
                    "merchant_accuracy": {"accuracy": 0.2, "used": 10},
                    "median_seconds_per_receipt": 1.2,
                },
            }
        ),
        encoding="utf-8",
    )
    document = tmp_path / "EVALUATION.md"
    document.write_text(
        "Keep this intro.\n<!-- BEGIN:tables -->\n<!-- END:tables -->\nKeep this ending.\n",
        encoding="utf-8",
    )

    assert (
        main(
            [
                "final-test-none",
                "--results-dir",
                str(results_dir),
                "--document",
                str(document),
            ]
        )
        == 0
    )

    updated = document.read_text(encoding="utf-8")
    assert updated.startswith("Keep this intro.\n<!-- BEGIN:tables -->\n")
    assert updated.endswith("\n<!-- END:tables -->\nKeep this ending.\n")
    assert "20.0%" in updated
