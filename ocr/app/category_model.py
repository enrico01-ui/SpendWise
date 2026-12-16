from functools import lru_cache
from pathlib import Path

import joblib
from fastapi import HTTPException
from sklearn.pipeline import Pipeline

from app.models import CategoryPredictionResponse


MODEL_PATH = Path("/app/models/category.joblib")


@lru_cache(maxsize=1)
def _load_model(model_path: str) -> Pipeline:
    return joblib.load(model_path)


def predict_category(text: str) -> CategoryPredictionResponse:
    if not MODEL_PATH.is_file():
        raise HTTPException(
            status_code=503,
            detail="Category model is not available",
        )

    model = _load_model(str(MODEL_PATH))
    category = str(model.predict([text])[0])
    probabilities = model.predict_proba([text])[0]
    score = next(
        float(probability)
        for label, probability in zip(model.classes_, probabilities, strict=True)
        if str(label) == category
    )
    return CategoryPredictionResponse(category=category, score=score)
