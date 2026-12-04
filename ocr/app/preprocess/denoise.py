import cv2
import numpy as np

from app.preprocess.config import DenoiseConfig

_TEMPLATE_WINDOW_SIZE = 7
_SEARCH_WINDOW_SIZE = 21


def step(image: np.ndarray, params: DenoiseConfig) -> np.ndarray:
    """Reduce camera grain with Non-Local Means using `params.strength`.

    `strength` is the filter strength `h`: higher removes more noise but
    blurs thin strokes, and too high makes small characters merge. A
    strength of 0 leaves the image unchanged. Works on grayscale and color
    images. This is the slowest step (about a second per receipt).
    """
    if params.strength <= 0:
        return image

    if image.ndim == 2:
        return cv2.fastNlMeansDenoising(
            image,
            None,
            params.strength,
            _TEMPLATE_WINDOW_SIZE,
            _SEARCH_WINDOW_SIZE,
        )
    return cv2.fastNlMeansDenoisingColored(
        image,
        None,
        params.strength,
        params.strength,
        _TEMPLATE_WINDOW_SIZE,
        _SEARCH_WINDOW_SIZE,
    )
