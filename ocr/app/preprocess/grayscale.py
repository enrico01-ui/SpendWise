import numpy as np

from app.preprocess.config import GrayscaleConfig


def step(image: np.ndarray, params: GrayscaleConfig) -> np.ndarray:
    """Convert the image to grayscale."""
    # TODO: Implement grayscale conversion.
    del params
    return image
