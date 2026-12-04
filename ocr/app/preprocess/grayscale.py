import numpy as np

from app.preprocess._utils import to_gray
from app.preprocess.config import GrayscaleConfig


def step(image: np.ndarray, params: GrayscaleConfig) -> np.ndarray:
    """Drop the color channels and return a 2D uint8 image.

    OCR only needs light vs dark. An image that is already grayscale is
    returned unchanged, so the step is safe to apply more than once.
    """
    del params
    return to_gray(image)
