import argparse
import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Sequence


ROOT_DIR = Path(__file__).resolve().parents[2]
BEGIN_MARKER = "<!-- BEGIN:tables -->"
END_MARKER = "<!-- END:tables -->"


@dataclass(frozen=True)
class EvaluationReport:
    label: str
    data: dict[str, object]
    path: Path


def load_reports(labels: Sequence[str], results_dir: Path) -> list[EvaluationReport]:
    if not results_dir.is_dir():
        raise FileNotFoundError(f"Report directory does not exist: {results_dir}")

    documents: list[EvaluationReport] = []
    for path in sorted(results_dir.glob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as error:
            raise ValueError(f"Invalid JSON report {path}: {error}") from error
        if not isinstance(data, dict):
            raise ValueError(f"JSON report must contain an object: {path}")
        report_label = data.get("label")
        documents.append(
            EvaluationReport(
                label=report_label if isinstance(report_label, str) else path.stem,
                data=data,
                path=path,
            )
        )

    selected: list[EvaluationReport] = []
    for label in labels:
        matches = [
            report
            for report in documents
            if report.label == label or report.path.stem == label
        ]
        if not matches:
            raise FileNotFoundError(
                f"No JSON report found for label {label!r} in {results_dir}"
            )
        exact_filename_matches = [
            report for report in matches if report.path.stem == label
        ]
        selected.append(max(exact_filename_matches or matches, key=lambda r: r.path.name))
    return selected


def _is_ocr_report(report: EvaluationReport) -> bool:
    data = report.data
    return (
        isinstance(data.get("engine"), str)
        and isinstance(data.get("split"), str)
        and isinstance(data.get("metrics"), dict)
        and isinstance(data.get("preprocess"), str)
    )


def _metric(report: EvaluationReport, name: str, value_key: str = "accuracy") -> object:
    metrics = report.data.get("metrics")
    if not isinstance(metrics, dict):
        return None
    metric = metrics.get(name)
    if isinstance(metric, dict):
        return metric.get(value_key)
    return metric


def _percent(value: object) -> str:
    if not isinstance(value, (int, float)):
        return "N/A"
    return f"{value:.1%}"


def _number(value: object, digits: int = 3) -> str:
    if not isinstance(value, (int, float)):
        return "N/A"
    return f"{value:.{digits}f}"


def _cell(value: object) -> str:
    return str(value).replace("|", r"\|").replace("\r", " ").replace("\n", " ")


def _table(
    headings: Sequence[str], rows: Sequence[Sequence[object]], empty_message: str
) -> str:
    lines = [
        "| " + " | ".join(headings) + " |",
        "| " + " | ".join("---" for _ in headings) + " |",
    ]
    if rows:
        lines.extend("| " + " | ".join(_cell(value) for value in row) + " |" for row in rows)
    else:
        empty_row = [empty_message] + ["-"] * (len(headings) - 1)
        lines.append("| " + " | ".join(empty_row) + " |")
    return "\n".join(lines)


def _preset_sort_key(report: EvaluationReport) -> tuple[int, int, str]:
    preset = Path(str(report.data["preprocess"])).stem
    if preset == "none":
        return (0, 0, preset)
    match = re.match(r"p(\d+)", preset)
    if match:
        return (1, int(match.group(1)), preset)
    match = re.match(r"x(\d+)", preset)
    if match:
        return (2, int(match.group(1)), preset)
    return (3, 0, preset)


def _parser_report(report: EvaluationReport) -> bool:
    return report.label.lower().startswith(("parser-", "parser_"))


def _ocr_row(report: EvaluationReport) -> tuple[object, ...]:
    metrics = report.data.get("metrics")
    if not isinstance(metrics, dict):
        metrics = {}
    return (
        report.label,
        Path(str(report.data.get("preprocess", ""))).stem,
        report.data.get("engine", "N/A"),
        report.data.get("split", "N/A"),
        report.data.get("receipts", "N/A"),
        _percent(_metric(report, "total_accuracy")),
        _percent(_metric(report, "date_accuracy")),
        _percent(_metric(report, "merchant_accuracy")),
        _number(metrics.get("median_seconds_per_receipt")),
    )


def _duplicate_rows(reports: Sequence[EvaluationReport]) -> list[tuple[object, ...]]:
    rows = []
    for report in reports:
        metrics = report.data.get("metrics")
        counts = report.data.get("confusionMatrix")
        if not isinstance(metrics, dict) or not isinstance(counts, dict):
            continue
        rows.append(
            (
                report.label,
                len(report.data.get("results", []))
                if isinstance(report.data.get("results"), list)
                else "N/A",
                _percent(metrics.get("precision")),
                _percent(metrics.get("recall")),
                _percent(metrics.get("f1")),
                counts.get("truePositive", "N/A"),
                counts.get("falsePositive", "N/A"),
                counts.get("trueNegative", "N/A"),
                counts.get("falseNegative", "N/A"),
            )
        )
    return rows


def _category_rows(reports: Sequence[EvaluationReport]) -> list[tuple[object, ...]]:
    rows: list[tuple[object, ...]] = []
    for report in reports:
        methods = report.data.get("methods")
        if isinstance(methods, list):
            method_reports = [item for item in methods if isinstance(item, dict)]
        elif isinstance(report.data.get("method"), str):
            method_reports = [report.data]
        else:
            continue

        for method in method_reports:
            metrics = method.get("metrics")
            if not isinstance(metrics, dict):
                metrics = {}
            name = method.get("name", method.get("method", "N/A"))
            rows.append(
                (
                    report.label,
                    name,
                    method.get("split", report.data.get("split", "N/A")),
                    method.get("rows", report.data.get("rows", "N/A")),
                    _percent(method.get("accuracy", metrics.get("accuracy"))),
                    _number(method.get("macro_f1", metrics.get("macro_f1")), 4),
                )
            )
    return rows


def _final_configuration_rows(
    reports: Sequence[EvaluationReport],
) -> list[tuple[object, ...]]:
    ocr_reports = [report for report in reports if _is_ocr_report(report)]
    dev_reports = [report for report in ocr_reports if report.data.get("split") == "dev"]
    test_reports = [
        report
        for report in ocr_reports
        if report.data.get("split") == "test"
        and report.label.lower().startswith("final-test")
    ]
    rows = []
    for test_report in test_reports:
        matching_dev = [
            report
            for report in dev_reports
            if report.data.get("engine") == test_report.data.get("engine")
            and report.data.get("preprocess") == test_report.data.get("preprocess")
            and not _parser_report(report)
        ]
        dev_report = max(matching_dev, key=lambda r: r.path.name) if matching_dev else None
        preset = Path(str(test_report.data["preprocess"])).stem
        rows.append(
            (
                preset,
                test_report.data.get("engine", "N/A"),
                dev_report.label if dev_report else "N/A",
                test_report.label,
                _percent(_metric(dev_report, "total_accuracy")) if dev_report else "N/A",
                _percent(_metric(test_report, "total_accuracy")),
                _percent(_metric(dev_report, "date_accuracy")) if dev_report else "N/A",
                _percent(_metric(test_report, "date_accuracy")),
                _percent(_metric(dev_report, "merchant_accuracy")) if dev_report else "N/A",
                _percent(_metric(test_report, "merchant_accuracy")),
            )
        )
    return rows


def render_tables(reports: Sequence[EvaluationReport]) -> str:
    ocr_reports = [report for report in reports if _is_ocr_report(report)]
    ablation_reports = sorted(
        [
            report
            for report in ocr_reports
            if report.data.get("split") == "dev" and not _parser_report(report)
        ],
        key=_preset_sort_key,
    )
    parser_reports = [
        report for report in ocr_reports if _parser_report(report)
    ]
    duplicate_reports = [
        report
        for report in reports
        if isinstance(report.data.get("confusionMatrix"), dict)
    ]

    sections = [
        "### Preprocessing ablation (dev)",
        "",
        _table(
            (
                "Label",
                "Preset",
                "Engine",
                "Split",
                "Receipts",
                "Total accuracy",
                "Date accuracy",
                "Merchant accuracy",
                "Median seconds/receipt",
            ),
            [_ocr_row(report) for report in ablation_reports],
            "No preprocessing reports supplied",
        ),
        "",
        "### Engine comparison",
        "",
        _table(
            (
                "Label",
                "Preset",
                "Engine",
                "Split",
                "Receipts",
                "Total accuracy",
                "Date accuracy",
                "Merchant accuracy",
                "Median seconds/receipt",
            ),
            [_ocr_row(report) for report in ocr_reports if not _parser_report(report)],
            "No OCR reports supplied",
        ),
        "",
        "### Parser results",
        "",
        _table(
            (
                "Label",
                "Engine",
                "Split",
                "Receipts",
                "Total accuracy",
                "Date accuracy",
                "Merchant accuracy",
            ),
            [
                (
                    report.label,
                    report.data.get("engine", "N/A"),
                    report.data.get("split", "N/A"),
                    report.data.get("receipts", "N/A"),
                    _percent(_metric(report, "total_accuracy")),
                    _percent(_metric(report, "date_accuracy")),
                    _percent(_metric(report, "merchant_accuracy")),
                )
                for report in parser_reports
            ],
            "No parser reports supplied",
        ),
        "",
        "### Duplicate detection",
        "",
        _table(
            (
                "Label",
                "Pairs",
                "Precision",
                "Recall",
                "F1",
                "TP",
                "FP",
                "TN",
                "FN",
            ),
            _duplicate_rows(duplicate_reports),
            "No duplicate reports supplied",
        ),
        "",
        "### Category methods",
        "",
        _table(
            ("Report", "Method", "Split", "Rows", "Accuracy", "Macro-F1"),
            _category_rows(reports),
            "No category JSON reports supplied",
        ),
        "",
        "### Final configuration: dev and test",
        "",
        _table(
            (
                "Preset",
                "Engine",
                "Dev report",
                "Test report",
                "Total dev",
                "Total test",
                "Date dev",
                "Date test",
                "Merchant dev",
                "Merchant test",
            ),
            _final_configuration_rows(reports),
            "No final-test reports supplied",
        ),
    ]
    return "\n".join(sections)


def replace_marked_tables(document: str, tables: str) -> str:
    if document.count(BEGIN_MARKER) != 1 or document.count(END_MARKER) != 1:
        raise ValueError("Document must contain each table marker exactly once")
    start = document.index(BEGIN_MARKER) + len(BEGIN_MARKER)
    end = document.index(END_MARKER)
    if start >= end:
        raise ValueError("Table markers are out of order")

    newline = "\r\n" if "\r\n" in document else "\n"
    content = tables.strip("\r\n").replace("\r\n", "\n").replace("\n", newline)
    return document[:start] + newline + content + newline + document[end:]


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate evaluation tables from labeled JSON reports"
    )
    parser.add_argument("labels", nargs="+", help="JSON report labels or filename stems")
    parser.add_argument(
        "--results-dir",
        type=Path,
        default=ROOT_DIR / "eval-results",
    )
    parser.add_argument(
        "--document",
        type=Path,
        default=ROOT_DIR / "docs" / "EVALUATION.md",
    )
    return parser.parse_args(argv)


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        reports = load_reports(args.labels, args.results_dir)
        original = args.document.open("r", encoding="utf-8", newline="").read()
        updated = replace_marked_tables(original, render_tables(reports))
        with args.document.open("w", encoding="utf-8", newline="") as handle:
            handle.write(updated)
    except (OSError, ValueError) as error:
        raise SystemExit(str(error)) from error
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
