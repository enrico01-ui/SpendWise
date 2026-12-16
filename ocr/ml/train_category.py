import argparse
import csv
import json
import statistics
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Sequence

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
)
from sklearn.model_selection import (
    RepeatedStratifiedKFold,
    train_test_split,
)
from sklearn.pipeline import Pipeline


SEED = 42
DEFAULT_DATA_PATH = Path("/app/data/category_labels.csv")
DEFAULT_MODEL_PATH = Path("/app/models/category.joblib")
DEFAULT_REPORT_DIRECTORY = Path("/app/eval-results")
DEFAULT_KEYWORDS_PATH = Path(__file__).with_name("keywords.json")
REAL_SOURCES = {"merchant", "cord-item"}


def load_keywords(path: Path = DEFAULT_KEYWORDS_PATH) -> list[dict[str, object]]:
    with path.open(encoding="utf-8") as keyword_file:
        categories = json.load(keyword_file)
    if not isinstance(categories, list):
        raise ValueError("keywords.json must contain a category list")
    return categories


def keyword_category(
    text: str,
    categories: Sequence[dict[str, object]],
) -> str:
    normalized_text = text.lower()
    ordered_categories = list(categories)
    if all(isinstance(category.get("id"), int) for category in ordered_categories):
        ordered_categories.sort(key=lambda category: int(category["id"]))
    for category in ordered_categories:
        name = category.get("name")
        keywords = category.get("keywords")
        if not isinstance(name, str) or not isinstance(keywords, list):
            continue
        if any(
            isinstance(keyword, str)
            and keyword.strip()
            and keyword.strip().lower() in normalized_text
            for keyword in keywords
        ):
            return name
    return "Lainnya"


def read_dataset(path: Path) -> tuple[list[str], list[str], list[str]]:
    texts: list[str] = []
    labels: list[str] = []
    sources: list[str] = []
    with path.open(encoding="utf-8-sig", newline="") as dataset:
        reader = csv.DictReader(dataset)
        if reader.fieldnames is None or not {"text", "category"}.issubset(
            reader.fieldnames
        ):
            raise ValueError("CSV must include text and category columns")
        for row in reader:
            text = (row.get("text") or "").strip()
            category = (row.get("category") or "").strip()
            if not text or not category:
                raise ValueError("CSV rows must have non-empty text and category")
            texts.append(text)
            labels.append(category)
            sources.append((row.get("source") or "unknown").strip().lower())
    if not texts:
        raise ValueError("CSV contains no labeled rows")
    return texts, labels, sources


def make_model() -> Pipeline:
    return Pipeline(
        [
            (
                "tfidf",
                TfidfVectorizer(analyzer="char", ngram_range=(2, 4)),
            ),
            (
                "classifier",
                LogisticRegression(
                    class_weight="balanced",
                    max_iter=1000,
                    random_state=SEED,
                ),
            ),
        ]
    )


def _format_metrics_table(
    labels: Sequence[str],
    expected: Sequence[str],
    predicted: Sequence[str],
) -> list[str]:
    precision, recall, f1, _ = precision_recall_fscore_support(
        expected,
        predicted,
        labels=labels,
        zero_division=0,
    )
    lines = [
        "| Category | Precision | Recall | F1 |",
        "| --- | ---: | ---: | ---: |",
    ]
    for category, category_precision, category_recall, category_f1 in zip(
        labels, precision, recall, f1, strict=True
    ):
        lines.append(
            f"| {category} | {category_precision:.4f} | "
            f"{category_recall:.4f} | {category_f1:.4f} |"
        )
    return lines


def _format_confusion_matrix(
    labels: Sequence[str],
    expected: Sequence[str],
    predicted: Sequence[str],
) -> list[str]:
    matrix = confusion_matrix(expected, predicted, labels=labels)
    lines = [
        "| Actual \\ Predicted | "
        + " | ".join(labels)
        + " |",
        "| "
        + " | ".join(["---"] * (len(labels) + 1))
        + " |",
    ]
    for category, row in zip(labels, matrix, strict=True):
        lines.append(
            f"| {category} | " + " | ".join(str(int(value)) for value in row) + " |"
        )
    return lines


def _append_model_metrics(
    lines: list[str],
    name: str,
    labels: Sequence[str],
    expected: Sequence[str],
    predicted: Sequence[str],
) -> None:
    lines.extend(
        [
            f"### {name}",
            "",
            f"- Accuracy: {accuracy_score(expected, predicted):.4f}",
            f"- Macro-F1: "
            f"{f1_score(expected, predicted, labels=labels, average='macro', zero_division=0):.4f}",
            "",
            "Per-category metrics:",
            "",
            *_format_metrics_table(labels, expected, predicted),
            "",
            "Confusion matrix (rows are actual; columns are predicted):",
            "",
            *_format_confusion_matrix(labels, expected, predicted),
            "",
        ]
    )


def _append_cv_metrics(
    lines: list[str],
    name: str,
    labels: Sequence[str],
    expected_by_fold: Sequence[Sequence[str]],
    predictions_by_fold: Sequence[Sequence[str]],
    baseline_macro_f1: Sequence[float] | None = None,
) -> list[float]:
    macro_f1_scores: list[float] = []
    accuracy_scores: list[float] = []
    category_recalls: dict[str, list[float]] = {label: [] for label in labels}
    for expected, predicted in zip(
        expected_by_fold, predictions_by_fold, strict=True
    ):
        macro_f1_scores.append(
            f1_score(
                expected,
                predicted,
                labels=labels,
                average="macro",
                zero_division=0,
            )
        )
        accuracy_scores.append(accuracy_score(expected, predicted))
        _, recalls, _, _ = precision_recall_fscore_support(
            expected,
            predicted,
            labels=labels,
            zero_division=0,
        )
        for label, recall in zip(labels, recalls, strict=True):
            category_recalls[label].append(float(recall))

    lines.extend(
        [
            f"### {name}",
            "",
            f"- Macro-F1 mean: {statistics.mean(macro_f1_scores):.4f}",
            "- Macro-F1 standard deviation (sample): "
            f"{statistics.stdev(macro_f1_scores):.4f}",
            f"- Accuracy mean: {statistics.mean(accuracy_scores):.4f}",
            "- Accuracy standard deviation (sample): "
            f"{statistics.stdev(accuracy_scores):.4f}",
        ]
    )
    if baseline_macro_f1 is not None:
        paired_differences = [
            score - baseline
            for score, baseline in zip(
                macro_f1_scores, baseline_macro_f1, strict=True
            )
        ]
        lines.extend(
            [
                "- Mean paired macro-F1 difference vs keyword baseline: "
                f"{statistics.mean(paired_differences):.4f}",
                "- Folds beating keyword baseline: "
                f"{sum(difference > 0 for difference in paired_differences)}"
                f"/{len(paired_differences)}",
            ]
        )
    lines.extend(
        [
            "",
            "Mean per-category recall across folds:",
            "",
            "| Category | Mean recall |",
            "| --- | ---: |",
        ]
    )
    lines.extend(
        f"| {label} | {statistics.mean(recalls):.4f} |"
        for label, recalls in category_recalls.items()
    )
    lines.append("")
    return macro_f1_scores


def _build_report(
    labels: Sequence[str],
    sources: Sequence[str],
    y_test: Sequence[str],
    source_test: Sequence[str],
    baseline_predictions: Sequence[str],
    all_baseline_predictions: Sequence[str],
    model_predictions: Sequence[str],
    hybrid_predictions: Sequence[str],
    majority_category: str,
    cv_expected: Sequence[Sequence[str]],
    cv_baseline_predictions: Sequence[Sequence[str]],
    cv_model_predictions: Sequence[Sequence[str]],
    cv_hybrid_predictions: Sequence[Sequence[str]],
) -> str:
    category_counts = Counter(labels)
    source_counts = Counter(source or "unknown" for source in sources)
    categories = sorted(set(labels).union(all_baseline_predictions))
    test_majority_predictions = [majority_category] * len(y_test)
    lines = [
        "# Category classifier evaluation",
        "",
        f"- Generated (UTC): {datetime.now(timezone.utc).isoformat()}",
        f"- Total labeled rows: {len(labels)}",
        f"- Fixed random seed: {SEED}",
        "- Test split: 20%, stratified by category",
        "",
        "## Row counts by category",
        "",
        "| Category | Rows |",
        "| --- | ---: |",
    ]
    lines.extend(
        f"| {category} | {category_counts[category]} |" for category in categories
    )
    lines.extend(
        [
            "",
            "## Row counts by source",
            "",
            "| Source | Rows |",
            "| --- | ---: |",
        ]
    )
    lines.extend(
        f"| {source or 'unknown'} | {source_counts[source]} |"
        for source in sorted(source_counts)
    )
    lines.extend(
        [
            "",
            "## Repeated stratified 5-fold cross-validation "
            "(10 repeats; 50 folds)",
            "",
            "- All predictors use identical folds; the keyword baseline requires "
            "no training.",
            "- The hybrid predictor is post hoc, chosen after inspecting the "
            "initial results: use keyword rules unless they return Lainnya, "
            "then use the model.",
            "",
        ]
    )
    baseline_cv_scores = _append_cv_metrics(
        lines,
        "Keyword baseline",
        categories,
        cv_expected,
        cv_baseline_predictions,
    )
    _append_cv_metrics(
        lines,
        "TF-IDF + LogisticRegression",
        categories,
        cv_expected,
        cv_model_predictions,
        baseline_cv_scores,
    )
    _append_cv_metrics(
        lines,
        "Hybrid (post hoc; keyword unless Lainnya, then model)",
        categories,
        cv_expected,
        cv_hybrid_predictions,
        baseline_cv_scores,
    )
    lines.extend(
        [
            "",
            "## Held-out test metrics",
            "",
            "| Predictor | Rows | Accuracy | Macro-F1 |",
            "| --- | ---: | ---: | ---: |",
            f"| Always predict majority ({majority_category}) | {len(y_test)} | "
            f"{accuracy_score(y_test, test_majority_predictions):.4f} | "
            f"{f1_score(y_test, test_majority_predictions, labels=categories, average='macro', zero_division=0):.4f} |",
            f"| TF-IDF + LogisticRegression | {len(y_test)} | "
            f"{accuracy_score(y_test, model_predictions):.4f} | "
            f"{f1_score(y_test, model_predictions, labels=categories, average='macro', zero_division=0):.4f} |",
            f"| Hybrid (post hoc; keyword unless Lainnya, then model) | "
            f"{len(y_test)} | {accuracy_score(y_test, hybrid_predictions):.4f} | "
            f"{f1_score(y_test, hybrid_predictions, labels=categories, average='macro', zero_division=0):.4f} |",
            f"| Keyword baseline (all labeled rows; no training) | {len(labels)} | "
            f"{accuracy_score(labels, all_baseline_predictions):.4f} | "
            f"{f1_score(labels, all_baseline_predictions, labels=categories, average='macro', zero_division=0):.4f} |",
            "",
            "Detailed held-out metrics (model and hybrid predictions use the "
            "held-out split):",
            "",
        ]
    )
    _append_model_metrics(
        lines, "Keyword baseline", categories, y_test, baseline_predictions
    )
    _append_model_metrics(lines, "TF-IDF + LogisticRegression", categories, y_test, model_predictions)
    _append_model_metrics(
        lines,
        "Hybrid (post hoc; keyword unless Lainnya, then model)",
        categories,
        y_test,
        hybrid_predictions,
    )

    subgroup_specs = [
        ("Synthetic rows (source=synthetic)", lambda source: source == "synthetic"),
        ("Real rows (source=merchant or cord-item)", lambda source: source in REAL_SOURCES),
    ]
    lines.extend(["## Held-out metrics by source group", ""])
    for title, includes_source in subgroup_specs:
        indices = [
            index
            for index, source in enumerate(source_test)
            if includes_source(source)
        ]
        lines.extend([f"### {title}", ""])
        if not indices:
            lines.extend(["No rows in this test subgroup.", ""])
            continue
        expected = [y_test[index] for index in indices]
        for model_name, predictions in (
            ("Keyword baseline", baseline_predictions),
            ("TF-IDF + LogisticRegression", model_predictions),
            (
                "Hybrid (post hoc; keyword unless Lainnya, then model)",
                hybrid_predictions,
            ),
        ):
            subgroup_predictions = [predictions[index] for index in indices]
            lines.extend(
                [
                    f"- {model_name}: accuracy "
                    f"{accuracy_score(expected, subgroup_predictions):.4f}; "
                    f"macro-F1 "
                    f"{f1_score(expected, subgroup_predictions, labels=categories, average='macro', zero_division=0):.4f}",
                ]
            )
        lines.append("")
    lines.extend(
        [
            "## Keyword baseline by source group (all labeled rows; no training)",
            "",
        ]
    )
    for title, includes_source in subgroup_specs:
        indices = [
            index
            for index, source in enumerate(sources)
            if includes_source(source)
        ]
        lines.extend([f"### {title}", ""])
        if not indices:
            lines.extend(["No rows in this source subgroup.", ""])
            continue
        expected = [labels[index] for index in indices]
        predicted = [all_baseline_predictions[index] for index in indices]
        lines.extend(
            [
                f"- Rows: {len(indices)}",
                f"- Accuracy: {accuracy_score(expected, predicted):.4f}",
                "- Macro-F1: "
                f"{f1_score(expected, predicted, labels=categories, average='macro', zero_division=0):.4f}",
                "",
            ]
        )
    return "\n".join(lines)


def train_category(
    data_path: Path = DEFAULT_DATA_PATH,
    model_path: Path = DEFAULT_MODEL_PATH,
    report_directory: Path = DEFAULT_REPORT_DIRECTORY,
    keywords_path: Path = DEFAULT_KEYWORDS_PATH,
) -> Path:
    texts, labels, sources = read_dataset(data_path)
    categories = sorted(set(labels))
    if len(categories) < 2:
        raise ValueError("Training requires at least two categories")
    category_counts = Counter(labels)
    if min(category_counts.values()) < 5:
        raise ValueError("Each category needs at least five rows for 5-fold CV")

    (
        x_train,
        x_test,
        y_train,
        y_test,
        _,
        source_test,
    ) = train_test_split(
        texts,
        labels,
        sources,
        test_size=0.2,
        random_state=SEED,
        stratify=labels,
    )
    model = make_model()
    model.fit(x_train, y_train)
    model_predictions = model.predict(x_test).tolist()
    categories_for_baseline = load_keywords(keywords_path)
    all_baseline_predictions = [
        keyword_category(text, categories_for_baseline) for text in texts
    ]
    baseline_predictions = [
        keyword_category(text, categories_for_baseline) for text in x_test
    ]
    hybrid_predictions = [
        baseline if baseline != "Lainnya" else model_prediction
        for baseline, model_prediction in zip(
            baseline_predictions, model_predictions, strict=True
        )
    ]
    train_counts = Counter(y_train)
    majority_category = min(
        categories,
        key=lambda category: (-train_counts[category], category),
    )

    cross_validator = RepeatedStratifiedKFold(
        n_splits=5,
        n_repeats=10,
        random_state=SEED,
    )
    cv_expected: list[list[str]] = []
    cv_baseline_predictions: list[list[str]] = []
    cv_model_predictions: list[list[str]] = []
    cv_hybrid_predictions: list[list[str]] = []
    for train_indices, test_indices in cross_validator.split(texts, labels):
        fold_model = make_model().fit(
            [texts[index] for index in train_indices],
            [labels[index] for index in train_indices],
        )
        fold_model_predictions = fold_model.predict(
            [texts[index] for index in test_indices]
        ).tolist()
        fold_baseline_predictions = [
            all_baseline_predictions[index] for index in test_indices
        ]
        cv_expected.append([labels[index] for index in test_indices])
        cv_baseline_predictions.append(fold_baseline_predictions)
        cv_model_predictions.append(fold_model_predictions)
        cv_hybrid_predictions.append(
            [
                baseline if baseline != "Lainnya" else model_prediction
                for baseline, model_prediction in zip(
                    fold_baseline_predictions,
                    fold_model_predictions,
                    strict=True,
                )
            ]
        )
    report = _build_report(
        labels,
        sources,
        y_test,
        source_test,
        baseline_predictions,
        all_baseline_predictions,
        model_predictions,
        hybrid_predictions,
        majority_category,
        cv_expected,
        cv_baseline_predictions,
        cv_model_predictions,
        cv_hybrid_predictions,
    )

    model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(make_model().fit(texts, labels), model_path)
    report_directory.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")
    report_path = report_directory / f"{timestamp}-category-model.md"
    report_path.write_text(report, encoding="utf-8")
    print(report)
    print(f"\nSaved model to {model_path}")
    print(f"Saved evaluation report to {report_path}")
    return report_path


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Train and evaluate the category model")
    parser.add_argument("--input", type=Path, default=DEFAULT_DATA_PATH)
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL_PATH)
    parser.add_argument("--report-dir", type=Path, default=DEFAULT_REPORT_DIRECTORY)
    parser.add_argument("--keywords", type=Path, default=DEFAULT_KEYWORDS_PATH)
    arguments = parser.parse_args(argv)
    train_category(
        arguments.input,
        arguments.model,
        arguments.report_dir,
        arguments.keywords,
    )


if __name__ == "__main__":
    main()
