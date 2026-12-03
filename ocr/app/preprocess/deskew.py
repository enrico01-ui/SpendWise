import numpy as np

from app.preprocess.config import DeskewConfig


def step(image: np.ndarray, params: DeskewConfig) -> np.ndarray:
    """Straighten the receipt within the configured maximum angle."""
    # TODO: Implement image deskewing.
    del params
    return image
