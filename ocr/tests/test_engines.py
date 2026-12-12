import importlib
from types import SimpleNamespace

import numpy as np
import pytest

from app import engines


def test_registry_distinguishes_supported_and_available_engines(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(engines, "_paddleocr_is_installed", lambda: False)

    assert engines.supported_engines() == ["paddleocr", "tesseract"]
    assert engines.available_engines() == ["tesseract"]
    assert isinstance(engines.get_engine("paddleocr"), engines.PaddleOcrEngine)


def test_paddle_engine_loads_lazily_and_orders_lines_top_to_bottom(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[tuple[str, tuple[object, ...]]] = []

    class FakePaddleOCR:
        def __init__(self, *, lang: str, use_angle_cls: bool) -> None:
            calls.append(("init", (lang, use_angle_cls)))

        def ocr(self, image: np.ndarray, cls: bool = True) -> object:
            calls.append(("ocr", (image, cls)))
            return [[
                [
                    [(0, 20), (10, 20), (10, 30), (0, 30)],
                    ("BOTTOM LINE", 0.6),
                ],
                [
                    [(5, 1), (15, 1), (15, 10), (5, 10)],
                    ("TOP LINE", 0.9),
                ],
            ]]

    monkeypatch.setattr(engines, "_paddleocr_is_installed", lambda: True)
    def fake_import(name: str) -> SimpleNamespace:
        assert name == "paddleocr"
        return SimpleNamespace(PaddleOCR=FakePaddleOCR)

    monkeypatch.setattr(engines.importlib, "import_module", fake_import)
    engine = engines.PaddleOcrEngine()
    image = np.zeros((32, 32, 3), dtype=np.uint8)

    assert calls == []
    result = engine.extract(image)

    assert calls[0] == ("init", ("en", True))
    assert calls[1][0] == "ocr"
    assert calls[1][1][0] is image
    assert calls[1][1][1] is True
    assert result.raw_text == "TOP LINE\nBOTTOM LINE"
    assert result.confidence == pytest.approx(0.75)
    assert [line.text for line in result.lines] == ["TOP LINE", "BOTTOM LINE"]
    assert [line.words[0].confidence for line in result.lines] == [0.9, 0.6]
    assert [[word.text for word in line.words] for line in result.lines] == [
        ["TOP", "LINE"],
        ["BOTTOM", "LINE"],
    ]


def test_failed_paddle_import_marks_engine_unavailable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    engine = engines.PaddleOcrEngine()
    monkeypatch.setattr(engines, "_paddleocr_is_installed", lambda: True)

    def fail_import(name: str) -> object:
        assert name == "paddleocr"
        raise ImportError("paddle runtime missing")

    monkeypatch.setattr(engines.importlib, "import_module", fail_import)

    with pytest.raises(
        engines.OcrEngineUnavailableError,
        match="PaddleOCR could not be loaded",
    ):
        engine.extract(np.zeros((1, 1, 3), dtype=np.uint8))

    assert engine.available is False


@pytest.mark.skipif(
    importlib.util.find_spec("paddleocr") is None,
    reason="Optional PaddleOCR dependency is not installed",
)
def test_optional_paddleocr_dependency_imports() -> None:
    assert getattr(importlib.import_module("paddleocr"), "PaddleOCR")
