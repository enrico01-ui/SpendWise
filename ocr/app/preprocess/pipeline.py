import time
from dataclasses import dataclass
from typing import Callable, Generic, TypeVar

import numpy as np

from app.preprocess import adaptive_threshold, denoise, deskew, grayscale
from app.preprocess import perspective_crop, resize
from app.preprocess.config import (
    AdaptiveThresholdConfig,
    DenoiseConfig,
    DeskewConfig,
    GrayscaleConfig,
    PerspectiveCropConfig,
    PreprocessConfig,
    ResizeConfig,
    StepConfig,
)


Params = TypeVar("Params", bound=StepConfig)


@dataclass(frozen=True)
class StepSpec(Generic[Params]):
    name: str
    config: Callable[[PreprocessConfig], Params]
    function: Callable[[np.ndarray, Params], np.ndarray]

    def apply(self, image: np.ndarray, params: Params) -> np.ndarray:
        return self.function(image, params)


STEP_REGISTRY = (
    StepSpec("resize", lambda config: config.resize, resize.step),
    StepSpec("grayscale", lambda config: config.grayscale, grayscale.step),
    StepSpec("denoise", lambda config: config.denoise, denoise.step),
    StepSpec(
        "perspective_crop",
        lambda config: config.perspective_crop,
        perspective_crop.step,
    ),
    StepSpec("deskew", lambda config: config.deskew, deskew.step),
    StepSpec(
        "adaptive_threshold",
        lambda config: config.adaptive_threshold,
        adaptive_threshold.step,
    ),
)


def apply_pipeline(
    image: np.ndarray,
    config: PreprocessConfig,
) -> tuple[np.ndarray, list[dict[str, float | str]]]:
    debug: list[dict[str, float | str]] = []
    processed = image

    for spec in STEP_REGISTRY:
        step_config = spec.config(config)
        if not step_config.enabled:
            continue
        started = time.perf_counter()
        processed = spec.apply(processed, step_config)
        debug.append(
            {
                "step": spec.name,
                "durationMs": (time.perf_counter() - started) * 1000,
            }
        )

    return processed, debug
