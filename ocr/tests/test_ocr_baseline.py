import cv2
import numpy as np
import pytesseract
import pytest
from fastapi.testclient import TestClient

from app import engines
from app.engines import available_engines
from app.main import app
from app.parser import ParsedItem
from app.pipeline import ExtractResult
from app.preprocess import PreprocessConfig


client = TestClient(app)


def png_bytes(image: np.ndarray) -> bytes:
    success, encoded = cv2.imencode(".png", image)
    assert success
    return encoded.tobytes()


def test_health_lists_available_engines() -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "engines": available_engines(),
    }


def test_extract_recognizes_synthetic_text_when_tesseract_is_available() -> None:
    try:
        pytesseract.get_tesseract_version()
    except (pytesseract.TesseractNotFoundError, RuntimeError):
        return

    image = np.full((160, 640, 3), 255, dtype=np.uint8)
    cv2.putText(
        image,
        "SPENDWISE",
        (55, 100),
        cv2.FONT_HERSHEY_SIMPLEX,
        2.0,
        (0, 0, 0),
        3,
        cv2.LINE_AA,
    )

    response = client.post(
        "/ocr/extract",
        data={"engine": "tesseract", "preprocess": "{}"},
        files={"image": ("receipt.png", png_bytes(image), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert "SPENDWISE" in body["rawText"].upper()
    assert body["engine"] == "tesseract"
    assert isinstance(body["durationMs"], int)
    assert 0 <= body["confidence"] <= 1
    assert body["fields"]["merchant"]["value"] is None
    assert body["fields"]["merchant"]["confidence"] == 0.0
    assert body["fields"]["date"]["value"] is None
    assert body["fields"]["date"]["confidence"] == 0.0
    assert body["fields"]["total"]["value"] is None
    assert body["fields"]["total"]["confidence"] == 0.0
    assert body["fields"]["items"] == []
    assert body["warnings"] == []


def test_unknown_engine_returns_standard_422_error() -> None:
    image = np.full((100, 100, 3), 255, dtype=np.uint8)

    response = client.post(
        "/ocr/extract",
        data={"engine": "unknown", "preprocess": "{}"},
        files={"image": ("image.png", png_bytes(image), "image/png")},
    )

    assert response.status_code == 422
    error = response.json()["error"]
    assert set(error) == {"code", "message", "details"}
    assert error["code"] == "VALIDATION_ERROR"


def test_unavailable_paddle_engine_returns_standard_503_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        "app.engines._paddleocr_is_installed",
        lambda: False,
    )
    image = np.full((100, 100, 3), 255, dtype=np.uint8)

    response = client.post(
        "/ocr/extract",
        data={"engine": "paddleocr", "preprocess": "{}"},
        files={"image": ("image.png", png_bytes(image), "image/png")},
    )

    assert response.status_code == 503
    error = response.json()["error"]
    assert set(error) == {"code", "message", "details"}
    assert error["code"] == "HTTP_ERROR"
    assert "INSTALL_PADDLE=true" in error["message"]
    assert client.get("/health").json()["engines"] == ["tesseract"]


def test_paddle_import_failure_returns_503_and_removes_engine_from_health(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    paddle_engine = engines._PADDLEOCR_ENGINE
    monkeypatch.setattr(engines, "_paddleocr_is_installed", lambda: True)
    monkeypatch.setattr(paddle_engine, "_model", None)
    monkeypatch.setattr(paddle_engine, "_load_failed", False)

    def fail_import(name: str) -> object:
        assert name == "paddleocr"
        raise ImportError("paddle runtime missing")

    monkeypatch.setattr(engines.importlib, "import_module", fail_import)
    image = np.full((100, 100, 3), 255, dtype=np.uint8)
    response = client.post(
        "/ocr/extract",
        data={"engine": "paddleocr", "preprocess": "{}"},
        files={"image": ("image.png", png_bytes(image), "image/png")},
    )

    assert response.status_code == 503
    error = response.json()["error"]
    assert set(error) == {"code", "message", "details"}
    assert "PaddleOCR could not be loaded" in error["message"]
    assert client.get("/health").json()["engines"] == ["tesseract"]


def test_extract_uses_shared_pipeline_with_preprocess_config(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    received: dict[str, object] = {}

    def fake_pipeline(
        image: np.ndarray,
        engine_name: str,
        preprocess_config: object,
    ) -> ExtractResult:
        received["image"] = image
        received["engine"] = engine_name
        received["preprocess"] = preprocess_config
        return ExtractResult(
            engine=engine_name,
            duration_ms=12,
            confidence=0.9,
            raw_text="SHOP",
            merchant="SHOP",
            date="2026-01-02",
            total=1000,
            items=[ParsedItem(name="TEA", qty=1, line_total=1000)],
            item_confidences=[0.6],
        )

    monkeypatch.setattr("app.main.run_pipeline", fake_pipeline)
    image = np.full((32, 32, 3), 255, dtype=np.uint8)
    response = client.post(
        "/ocr/extract",
        data={
            "engine": "tesseract",
            "preprocess": '{"resize":{"enabled":true,"width":120}}',
        },
        files={"image": ("receipt.png", png_bytes(image), "image/png")},
    )

    assert response.status_code == 200
    assert received["engine"] == "tesseract"
    assert isinstance(received["preprocess"], PreprocessConfig)
    assert received["preprocess"].resize.width == 120
    assert response.json()["fields"]["merchant"]["value"] == "SHOP"
    assert response.json()["fields"]["merchant"]["confidence"] == 0.0
    assert response.json()["fields"]["date"]["value"] == "2026-01-02"
    assert response.json()["fields"]["total"]["value"] == 1000
    assert response.json()["fields"]["items"] == [
        {
            "name": "TEA",
            "qty": 1.0,
            "lineTotal": 1000,
            "confidence": 0.6,
            "confidenceCalibrated": False,
        }
    ]


def test_phash_is_stable_and_blur_has_small_hamming_distance() -> None:
    image = np.full((128, 128, 3), 255, dtype=np.uint8)
    cv2.circle(image, (64, 64), 32, (20, 20, 20), -1)
    cv2.putText(
        image,
        "TEST",
        (38, 72),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.8,
        (255, 255, 255),
        2,
        cv2.LINE_AA,
    )

    def phash(source: np.ndarray) -> str:
        response = client.post(
            "/image/phash",
            files={"image": ("image.png", png_bytes(source), "image/png")},
        )
        assert response.status_code == 200
        return response.json()["phash"]

    original = phash(image)
    identical = phash(image)
    blurred = phash(cv2.GaussianBlur(image, (5, 5), 1.0))

    assert original == identical
    assert len(original) == 16
    distance = (int(original, 16) ^ int(blurred, 16)).bit_count()
    assert distance < 10
