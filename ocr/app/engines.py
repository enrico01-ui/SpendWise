import importlib
import importlib.util
import math
import sys
from dataclasses import dataclass
from typing import Callable, Protocol, cast

import numpy as np
import pytesseract


@dataclass(frozen=True)
class OcrWord:
    text: str
    confidence: float


@dataclass(frozen=True)
class OcrLine:
    text: str
    words: tuple[OcrWord, ...]


@dataclass(frozen=True)
class OcrResult:
    raw_text: str
    confidence: float
    merchant: str | None = None
    date: str | None = None
    total: int | None = None
    lines: tuple[OcrLine, ...] = ()


class OcrEngine(Protocol):
    def extract(self, image: np.ndarray) -> OcrResult:
        ...


class PaddleOcrModel(Protocol):
    def ocr(self, image: np.ndarray, cls: bool = True) -> object:
        ...


class OcrEngineUnavailableError(RuntimeError):
    pass


class TesseractEngine:
    def extract(self, image: np.ndarray) -> OcrResult:
        data = pytesseract.image_to_data(
            image,
            lang="ind+eng",
            config="--psm 6",
            output_type=pytesseract.Output.DICT,
        )
        grouped_words: dict[tuple[str, str, str], list[OcrWord]] = {}
        for index, text in enumerate(data["text"]):
            token = str(text).strip()
            confidence = float(data["conf"][index])
            if not token or confidence < 0:
                continue
            line_key = (
                str(data["block_num"][index]),
                str(data["par_num"][index]),
                str(data["line_num"][index]),
            )
            grouped_words.setdefault(line_key, []).append(
                OcrWord(text=token, confidence=confidence / 100)
            )
        lines = tuple(
            OcrLine(
                text=" ".join(word.text for word in words),
                words=tuple(words),
            )
            for words in grouped_words.values()
        )
        raw_text = "\n".join(line.text for line in lines)
        confidences = [
            word.confidence
            for line in lines
            for word in line.words
        ]
        confidence = (
            sum(confidences) / len(confidences)
            if confidences
            else 0.0
        )
        return OcrResult(
            raw_text=raw_text,
            confidence=confidence,
            lines=lines,
        )


class PaddleOcrEngine:
    def __init__(self) -> None:
        self._model: PaddleOcrModel | None = None
        self._load_failed = False

    @property
    def available(self) -> bool:
        return not self._load_failed and _paddleocr_is_installed()

    @property
    def unavailable_message(self) -> str:
        if self._load_failed:
            return (
                "PaddleOCR could not be loaded. Check that the optional "
                "PaddleOCR dependencies are installed and compatible."
            )
        return (
            "PaddleOCR is not installed. Build the OCR image with "
            "INSTALL_PADDLE=true to enable this engine."
        )

    def extract(self, image: np.ndarray) -> OcrResult:
        result = self._get_model().ocr(image, cls=True)
        detected_lines = self._parse_lines(result)
        detected_lines.sort(key=lambda line: (line[0], line[1]))
        lines = tuple(line[2] for line in detected_lines)
        word_confidences = [
            word.confidence
            for line in lines
            for word in line.words
        ]
        confidence = (
            sum(word_confidences) / len(word_confidences)
            if word_confidences
            else 0.0
        )
        return OcrResult(
            raw_text="\n".join(line.text for line in lines),
            confidence=confidence,
            lines=lines,
        )

    def _get_model(self) -> PaddleOcrModel:
        if self._model is not None:
            return self._model
        if self._load_failed:
            raise OcrEngineUnavailableError(self.unavailable_message)

        try:
            module = importlib.import_module("paddleocr")
            factory = cast(
                Callable[..., PaddleOcrModel] | None,
                getattr(module, "PaddleOCR", None),
            )
            if factory is None:
                raise ImportError("paddleocr does not expose PaddleOCR")
            self._model = factory(lang="en", use_angle_cls=True)
        except Exception as error:
            self._load_failed = True
            raise OcrEngineUnavailableError(
                self.unavailable_message
            ) from error
        return self._model

    @staticmethod
    def _parse_lines(
        result: object,
    ) -> list[tuple[float, float, OcrLine]]:
        if result is None:
            return []
        if not isinstance(result, list):
            raise RuntimeError("PaddleOCR returned an invalid result")
        if not result:
            return []
        page = result[0]
        if page is None:
            return []
        if not isinstance(page, list):
            raise RuntimeError("PaddleOCR returned an invalid page")

        detected_boxes: list[tuple[float, float, float, OcrLine]] = []
        for detection in page:
            if not isinstance(detection, (tuple, list)) or len(detection) != 2:
                raise RuntimeError("PaddleOCR returned an invalid text line")
            box, recognition = detection
            if not isinstance(recognition, (tuple, list)) or len(recognition) != 2:
                raise RuntimeError("PaddleOCR returned an invalid recognition")
            text, raw_confidence = recognition
            if not isinstance(text, str):
                raise RuntimeError("PaddleOCR returned non-text recognition")
            text = text.strip()
            if not text:
                continue

            points = np.asarray(box, dtype=np.float64)
            if points.ndim != 2 or points.shape[0] == 0 or points.shape[1] < 2:
                raise RuntimeError("PaddleOCR returned an invalid text box")
            confidence = float(raw_confidence)
            if not math.isfinite(confidence) or not 0 <= confidence <= 1:
                raise RuntimeError("PaddleOCR returned an invalid confidence")
            words = tuple(
                OcrWord(text=word, confidence=confidence)
                for word in text.split()
            )
            line = OcrLine(text=text, words=words)
            top = float(points[:, 1].min())
            bottom = float(points[:, 1].max())
            detected_boxes.append(
                (
                    (top + bottom) / 2,
                    bottom - top,
                    float(points[:, 0].min()),
                    line,
                )
            )

        if not detected_boxes:
            return []

        vertical_tolerance = float(
            np.median([box[1] for box in detected_boxes])
        ) / 2
        rows: list[list[tuple[float, float, float, OcrLine]]] = []
        for box in sorted(detected_boxes, key=lambda item: (item[0], item[2])):
            if (
                not rows
                or box[0] - rows[-1][0][0] > vertical_tolerance
            ):
                rows.append([box])
            else:
                rows[-1].append(box)

        detected_lines: list[tuple[float, float, OcrLine]] = []
        for row in rows:
            row.sort(key=lambda item: item[2])
            line = OcrLine(
                text=" ".join(box[3].text for box in row),
                words=tuple(
                    word
                    for box in row
                    for word in box[3].words
                ),
            )
            detected_lines.append((row[0][0], row[0][2], line))
        return detected_lines


def _paddleocr_is_installed() -> bool:
    if "paddleocr" in sys.modules:
        return True
    try:
        return importlib.util.find_spec("paddleocr") is not None
    except (ImportError, ValueError):
        return False


_PADDLEOCR_ENGINE = PaddleOcrEngine()
_ENGINES: dict[str, OcrEngine] = {
    "tesseract": TesseractEngine(),
    "paddleocr": _PADDLEOCR_ENGINE,
}


def get_engine(name: str) -> OcrEngine:
    if name not in _ENGINES:
        raise KeyError(name)
    return _ENGINES[name]


def supported_engines() -> list[str]:
    return sorted(_ENGINES)


def available_engines() -> list[str]:
    return sorted(
        name
        for name, engine in _ENGINES.items()
        if not isinstance(engine, PaddleOcrEngine) or engine.available
    )


def engine_unavailable_message(name: str) -> str:
    engine = get_engine(name)
    if isinstance(engine, PaddleOcrEngine):
        return engine.unavailable_message
    return f"OCR engine is unavailable: {name}"
