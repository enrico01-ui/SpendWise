import numpy as np

from app.preprocess.config import DenoiseConfig


def step(image: np.ndarray, params: DenoiseConfig) -> np.ndarray:
    """Reduce image noise using the configured strength."""
    # TODO: Implement image denoising.
    del params
    return image
