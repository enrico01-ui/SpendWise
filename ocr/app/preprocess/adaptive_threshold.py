import cv2
import numpy as np

from app.preprocess._utils import to_gray
from app.preprocess.config import AdaptiveThresholdConfig


def step(image: np.ndarray, params: AdaptiveThresholdConfig) -> np.ndarray:
    """Apply adaptive thresholding with the configured neighborhood and offset.

    Each pixel is compared with the gaussian-weighted mean of the
    `block_size` x `block_size` area around it minus `c`, so a shadow that
    darkens one side of the receipt does not swallow the text.

    block_size: too small gives noisy output and hollow thick strokes; too
    large approaches a global threshold and the shadow wins.
    c: too small turns paper speckle black; too large erases faded
    (thermal) text.

    Returns a 2D uint8 image containing only 0 and 255.
    """
    return cv2.adaptiveThreshold(
        to_gray(image),
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        params.block_size,
        params.c,
    )
