import numpy as np

from app.preprocess.config import PerspectiveCropConfig


def step(image: np.ndarray, params: PerspectiveCropConfig) -> np.ndarray:
    """Correct perspective and crop the receipt with the configured margin."""
    # TODO: Implement perspective correction and cropping.
    del params
    return image
