import csv
import json
from pathlib import Path

import joblib
import pytest
from fastapi.testclient import TestClient

from app import category_model
from app.main import app
from ml.train_category import keyword_category, make_model, train_category


client = TestClient(app)


def test_training_uses_supplied_synthetic_csv_and_writes_model_and_report(
    tmp_path: Path,
) -> None:
    dataset_path = tmp_path / "category_labels.csv"
    keywords_path = tmp_path / "keywords.json"
    model_path = tmp_path / "models" / "category.joblib"
    report_directory = tmp_path / "reports"
    categories = [
        {"name": "Food", "keywords": ["rice", "noodle"]},
        {"name": "Transport", "keywords": ["fuel", "bus"]},
        {"name": "Lainnya", "keywords": []},
    ]
    keywords_path.write_text(json.dumps(categories), encoding="utf-8")
    with dataset_path.open("w", encoding="utf-8-sig", newline="") as dataset:
        writer = csv.DictWriter(
            dataset,
            fieldnames=["text", "category", "source", "extra"],
        )
        writer.writeheader()
        for index in range(10):
            writer.writerow(
                {
                    "text": f"rice meal {index}",
                    "category": "Food",
                    "source": "synthetic" if index % 2 == 0 else "merchant",
                    "extra": "ignored",
                }
            )
            writer.writerow(
                {
                    "text": f"city bus {index}",
                    "category": "Transport",
                    "source": "cord-item" if index % 2 == 0 else "synthetic",
                    "extra": "ignored",
                }
            )

    report_path = train_category(
        dataset_path,
        model_path,
        report_directory,
        keywords_path,
    )

    report = report_path.read_text(encoding="utf-8")
    assert model_path.is_file()
    assert report_path.parent == report_directory
    assert "Row counts by category" in report
    assert "Row counts by source" in report
    assert "Repeated stratified 5-fold cross-validation (10 repeats; 50 folds)" in report
    assert "Always predict majority" in report
    assert "Keyword baseline (all labeled rows; no training)" in report
    assert "| Keyword baseline (all labeled rows; no training) | 20 |" in report
    assert "Macro-F1 standard deviation" in report
    assert "Accuracy standard deviation (sample)" in report
    assert "Mean paired macro-F1 difference vs keyword baseline" in report
    assert "Folds beating keyword baseline" in report
    assert "/50" in report
    assert "Mean per-category recall across folds" in report
    assert "Hybrid (post hoc; keyword unless Lainnya, then model)" in report
    assert "Keyword baseline by source group (all labeled rows; no training)" in report
    assert "Synthetic rows (source=synthetic)" in report
    assert "Real rows (source=merchant or cord-item)" in report
    assert "Confusion matrix" in report


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Indomie Goreng", "Makanan & Minuman"),
        ("Sabun Mandi", "Belanja Harian"),
        ("Tisu Wajah", "Belanja Harian"),
        ("Nasi Ayam", "Makanan & Minuman"),
        ("Es Teh", "Makanan & Minuman"),
        ("Indomie Sabun Tisu", "Makanan & Minuman"),
        ("PERTAMINA", "Transportasi"),
        ("Fuel purchase", "Lainnya"),
        ("Unrecognized product", "Lainnya"),
    ],
)
def test_keyword_baseline_matches_categorizer_test_cases(
    text: str,
    expected: str,
) -> None:
    categories = [
        {"id": 7, "name": "Lainnya", "keywords": []},
        {
            "id": 3,
            "name": "Belanja Harian",
            "keywords": ["sabun", "deterjen", "tisu"],
        },
        {
            "id": 2,
            "name": "Transportasi",
            "keywords": ["pertamina", "bensin", "pertamax"],
        },
        {
            "id": 1,
            "name": "Makanan & Minuman",
            "keywords": ["indomie", "mie", "ayam", "kopi", "teh"],
        },
    ]

    assert keyword_category(text, categories) == expected


def test_predict_returns_503_with_standard_error_when_model_is_missing(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    monkeypatch.setattr(category_model, "MODEL_PATH", tmp_path / "missing.joblib")

    response = client.post("/category/predict", json={"text": "city bus"})

    assert response.status_code == 503
    assert response.json()["error"] == {
        "code": "HTTP_ERROR",
        "message": "Category model is not available",
        "details": None,
    }


def test_predict_returns_model_category_and_confidence(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    model_path = tmp_path / "category.joblib"
    model = make_model().fit(
        ["city bus", "bus ride", "rice meal", "noodle bowl"],
        ["Transport", "Transport", "Food", "Food"],
    )
    joblib.dump(model, model_path)
    monkeypatch.setattr(category_model, "MODEL_PATH", model_path)

    response = client.post("/category/predict", json={"text": "city bus"})

    assert response.status_code == 200
    assert response.json()["category"] == "Transport"
    assert 0 < response.json()["score"] <= 1
