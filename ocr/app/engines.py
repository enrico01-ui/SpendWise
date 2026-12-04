from dataclasses import dataclass
from typing import Protocol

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


_ENGINES: dict[str, OcrEngine] = {
    "tesseract": TesseractEngine(),
}


def get_engine(name: str) -> OcrEngine:
    if name not in _ENGINES:
        raise KeyError(name)
    return _ENGINES[name]


def available_engines() -> list[str]:
    return sorted(_ENGINES)
