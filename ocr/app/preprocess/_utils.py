"""Small helpers shared by the preprocessing steps."""
import cv2
import numpy as np


def to_gray(image: np.ndarray) -> np.ndarray:
    """Return a 2D grayscale view of the image without modifying the input.

    An image that is already 2D is returned as-is (same object).
    """
    if image.ndim == 2:
        return image
    channels = image.shape[2]
    if channels == 1:
        return np.ascontiguousarray(image[:, :, 0])
    if channels == 4:
        return cv2.cvtColor(image, cv2.COLOR_BGRA2GRAY)
    return cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
