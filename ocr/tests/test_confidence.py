import numpy as np
import pytest

from app.engines import OcrLine, OcrResult, OcrWord, TesseractEngine
from app.pipeline import ExtractResult, run_pipeline


def make_line(text: str, confidences: list[float]) -> OcrLine:
    words = tuple(
        OcrWord(token, confidence)
        for token, confidence in zip(text.split(), confidences)
    )
    return OcrLine(text=text, words=words)


def run_with_text(
    monkeypatch: pytest.MonkeyPatch,
    lines: tuple[OcrLine, ...],
) -> ExtractResult:
    class FakeEngine:
        def extract(self, _image: np.ndarray) -> OcrResult:
            return OcrResult(
                raw_text="\n".join(line.text for line in lines),
                confidence=0.9,
                lines=lines,
            )

    monkeypatch.setattr("app.pipeline.get_engine", lambda _name: FakeEngine())
    return run_pipeline(np.zeros((1, 1, 3)), "tesseract", {})


def test_tesseract_returns_grouped_lines_and_ignores_negative_confidence(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    data = {
        "text": ["", "SHOP", "", "TOTAL", "47.500", ""],
        "conf": ["-1", "90", "-1", "98", "15", "-1"],
        "block_num": ["1", "1", "1", "1", "1", "1"],
        "par_num": ["1", "1", "1", "1", "1", "1"],
        "line_num": ["1", "1", "1", "2", "2", "2"],
    }
    monkeypatch.setattr(
        "app.engines.pytesseract.image_to_data",
        lambda *_args, **_kwargs: data,
    )

    result = TesseractEngine().extract(np.zeros((1, 1, 3)))

    assert result.raw_text == "SHOP\nTOTAL 47.500"
    assert result.raw_text == "\n".join(line.text for line in result.lines)
    assert [word.confidence for line in result.lines for word in line.words] == [
        0.9,
        0.98,
        0.15,
    ]


def test_total_confidence_uses_only_amount_tokens(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    lines = (make_line("TOTAL 47.500", [0.99, 0.12]),)

    result = run_with_text(monkeypatch, lines)

    assert result.total == 47500
    assert result.total_confidence == 0.12


def test_invalid_calendar_date_confidence_is_capped(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    lines = (make_line("DATE 31/02/2026", [0.98, 0.95]),)

    result = run_with_text(monkeypatch, lines)

    assert result.date is None
    assert result.date_confidence == 0.3


def test_fuel_item_confidence_uses_both_contributing_lines(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    lines = (
        make_line("SHELL SUPER 15.50 L", [0.9, 0.9, 0.9, 0.9]),
        make_line("HARGA 15.000/L", [0.9, 0.2]),
        make_line("TOTAL BAYAR 232.500", [0.9, 0.9, 0.9]),
    )

    result = run_with_text(monkeypatch, lines)

    assert len(result.items) == 1
    assert result.item_confidences == [0.2]


def test_merchant_fallback_confidence_is_capped(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    lines = (make_line("KOPI KITA", [0.95, 0.9]),)

    result = run_with_text(monkeypatch, lines)

    assert result.merchant == "KOPI KITA"
    assert result.merchant_confidence == 0.3


def test_nonpositive_total_confidence_is_capped(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    lines = (make_line("TOTAL 0000", [0.98, 0.9]),)

    result = run_with_text(monkeypatch, lines)

    assert result.total == 0
    assert result.total_confidence == 0.3
