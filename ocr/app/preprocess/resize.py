import numpy as np

from app.preprocess.config import ResizeConfig


def step(image: np.ndarray, params: ResizeConfig) -> np.ndarray:
    """Resize the image to the configured width and height."""
    # TODO: Implement image resizing.
    del params
    return image
