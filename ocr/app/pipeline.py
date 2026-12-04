import time
from dataclasses import dataclass, field
from typing import Mapping

import numpy as np

from app.engines import OcrLine, get_engine
from app.parser import ParsedItem, parse_receipt_with_sources
from app.parser.source import FieldSource
from app.preprocess import PreprocessConfig, apply_pipeline


@dataclass(frozen=True)
class ExtractResult:
    engine: str
    duration_ms: int
    confidence: float
    raw_text: str
    merchant: str | None = None
    date: str | None = None
    total: int | None = None
    items: list[ParsedItem] = field(default_factory=list)
    merchant_confidence: float = 0.0
    date_confidence: float = 0.0
    total_confidence: float = 0.0
    item_confidences: list[float] = field(default_factory=list)
    processed_image: np.ndarray | None = field(default=None, repr=False)


def _field_confidence(
    source: FieldSource | None,
    lines: tuple[OcrLine, ...],
) -> float:
    if source is None:
        return 0.0

    confidences: list[float] = []
    for span in source.spans:
        if not 0 <= span.line_index < len(lines):
            continue
        words = lines[span.line_index].words
        selected_words = (
            words[span.token_start :]
            if span.token_end is None
            else words[span.token_start : span.token_end]
        )
        confidences.extend(
            word.confidence
            for word in selected_words
            if 0 <= word.confidence <= 1
        )
    if not confidences:
        return 0.0

    confidence = min(confidences)
    if not source.format_valid or source.fallback:
        confidence = min(confidence, 0.3)
    return confidence


def run_pipeline(
    image: np.ndarray,
    engine_name: str,
    preprocess_config: PreprocessConfig | Mapping[str, object],
) -> ExtractResult:
    config = (
        preprocess_config
        if isinstance(preprocess_config, PreprocessConfig)
        else PreprocessConfig.model_validate(preprocess_config)
    )
    processed_image, _debug = apply_pipeline(image, config)
    start = time.perf_counter()
    result = get_engine(engine_name).extract(processed_image)
    duration_ms = int((time.perf_counter() - start) * 1000)
    parsed = parse_receipt_with_sources(result.raw_text)
    fields = parsed.fields
    return ExtractResult(
        engine=engine_name,
        duration_ms=duration_ms,
        confidence=result.confidence,
        raw_text=result.raw_text,
        merchant=fields.merchant,
        date=fields.date,
        total=fields.total,
        items=fields.items,
        merchant_confidence=_field_confidence(
            parsed.merchant_source,
            result.lines,
        ),
        date_confidence=_field_confidence(parsed.date_source, result.lines),
        total_confidence=_field_confidence(parsed.total_source, result.lines),
        item_confidences=[
            _field_confidence(source, result.lines)
            for source in parsed.item_sources
        ],
        processed_image=processed_image,
    )
