import json
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app.pipeline import ExtractResult
from app.preprocess import PreprocessConfig, apply_pipeline
from app.preprocess.config import ResizeConfig
from app.preprocess.pipeline import StepSpec
import app.preprocess.pipeline as preprocess_pipeline


client = TestClient(app)
STEP_ORDER = (
    "resize",
    "grayscale",
    "denoise",
    "perspective_crop",
    "deskew",
    "adaptive_threshold",
)


def test_preprocess_config_defaults_disabled_and_validates_parameters() -> None:
    config = PreprocessConfig.model_validate({})

    assert all(not getattr(config, name).enabled for name in STEP_ORDER)
    assert PreprocessConfig.model_validate(
        {"resize": {"enabled": True, "width": 800}}
    ).resize.width == 800
    with pytest.raises(ValidationError):
        PreprocessConfig.model_validate({"resize": {"width": 0}})
    with pytest.raises(ValidationError):
        PreprocessConfig.model_validate(
            {"adaptive_threshold": {"block_size": 30}}
        )
    with pytest.raises(ValidationError):
        PreprocessConfig.model_validate({"unknown": {"enabled": True}})


def test_pipeline_runs_enabled_steps_in_fixed_order_and_preserves_identity(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    image = np.zeros((8, 8, 3), dtype=np.uint8)
    calls: list[str] = []

    def make_spy(name: str):
        def spy(source: np.ndarray, _params) -> np.ndarray:
            calls.append(name)
            return source

        return spy

    # The real steps now change the image, so the plumbing (order, skipping,
    # debug output) is tested with pass-through spies.
    monkeypatch.setattr(
        preprocess_pipeline,
        "STEP_REGISTRY",
        tuple(
            StepSpec(
                name,
                lambda config, name=name: getattr(config, name),
                make_spy(name),
            )
            for name in STEP_ORDER
        ),
    )
    config = PreprocessConfig.model_validate(
        {name: {"enabled": True} for name in STEP_ORDER}
    )

    processed, debug = apply_pipeline(image, config)

    assert processed is image
    assert calls == list(STEP_ORDER)
    assert [entry["step"] for entry in debug] == list(STEP_ORDER)
    assert all(isinstance(entry["durationMs"], float) for entry in debug)


def test_disabled_steps_are_skipped(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    image = np.zeros((8, 8, 3), dtype=np.uint8)

    def fail_if_called(source: np.ndarray, _params: ResizeConfig) -> np.ndarray:
        raise AssertionError("disabled preprocessing step was called")

    monkeypatch.setattr(
        preprocess_pipeline,
        "STEP_REGISTRY",
        (
            StepSpec(
                "resize",
                lambda config: config.resize,
                fail_if_called,
            ),
        ),
    )
    untouched, skipped_debug = apply_pipeline(
        image,
        PreprocessConfig(),
    )
    monkeypatch.undo()
    processed, debug = apply_pipeline(
        image,
        PreprocessConfig.model_validate({"deskew": {"enabled": True}}),
    )

    assert untouched is image
    assert skipped_debug == []
    assert np.array_equal(processed, image)
    assert [entry["step"] for entry in debug] == ["deskew"]


def test_preprocess_debug_endpoint_returns_png() -> None:
    image = np.full((8, 8, 3), 255, dtype=np.uint8)
    encoded_ok, encoded = cv2.imencode(".png", image)
    assert encoded_ok

    response = client.post(
        "/ocr/preprocess",
        data={"preprocess": json.dumps({"grayscale": {"enabled": True}})},
        files={"image": ("receipt.png", encoded.tobytes(), "image/png")},
    )

    decoded = cv2.imdecode(
        np.frombuffer(response.content, dtype=np.uint8),
        cv2.IMREAD_COLOR,
    )
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/png"
    assert decoded is not None
    assert np.array_equal(decoded, image)


def test_extract_saves_processed_png_next_to_original(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    uploads = tmp_path / "uploads"
    receipt_dir = uploads / "user-1"
    receipt_dir.mkdir(parents=True)
    image = np.full((16, 16, 3), 255, dtype=np.uint8)
    encoded_ok, encoded = cv2.imencode(".png", image)
    assert encoded_ok
    (receipt_dir / "receipt.png").write_bytes(encoded.tobytes())
    monkeypatch.setattr("app.main.UPLOADS_DIR", uploads)
    monkeypatch.setattr(
        "app.main.run_pipeline",
        lambda source, engine, _config: ExtractResult(
            engine=engine,
            duration_ms=1,
            confidence=0.9,
            raw_text="",
            processed_image=source,
        ),
    )

    response = client.post(
        "/ocr/extract",
        data={
            "engine": "tesseract",
            "preprocess": json.dumps({}),
            "save_processed": "true",
            "image_path": "uploads/user-1/receipt.png",
        },
        files={"image": ("receipt.png", encoded.tobytes(), "image/png")},
    )

    processed_path = receipt_dir / "receipt.png.processed.png"
    assert response.status_code == 200
    assert processed_path.is_file()
    decoded = cv2.imdecode(
        np.frombuffer(processed_path.read_bytes(), dtype=np.uint8),
        cv2.IMREAD_COLOR,
    )
    assert decoded is not None
    assert np.array_equal(decoded, image)
