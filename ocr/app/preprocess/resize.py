import cv2
import numpy as np

from app.preprocess.config import ResizeConfig


def step(image: np.ndarray, params: ResizeConfig) -> np.ndarray:
    """Resize the image to fit inside the configured width x height box.

    The aspect ratio is always preserved (receipt text must not be
    stretched), so the image is scaled by min(width / w, height / h). It is
    shrunk with INTER_AREA and enlarged with INTER_CUBIC. Set a very large
    height to effectively fix only the width. An image that already has the
    target size is returned unchanged.
    """
    height, width = image.shape[:2]
    if width == 0 or height == 0:
        return image

    scale = min(params.width / width, params.height / height)
    new_width = max(1, int(round(width * scale)))
    new_height = max(1, int(round(height * scale)))
    if (new_width, new_height) == (width, height):
        return image

    interpolation = cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC
    return cv2.resize(image, (new_width, new_height), interpolation=interpolation)
