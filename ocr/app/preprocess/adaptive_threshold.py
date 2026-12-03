import numpy as np

from app.preprocess.config import AdaptiveThresholdConfig


def step(image: np.ndarray, params: AdaptiveThresholdConfig) -> np.ndarray:
    """Apply adaptive thresholding with the configured neighborhood and offset."""
    # TODO: Implement adaptive thresholding.
    del params
    return image
