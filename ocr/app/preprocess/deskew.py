import cv2
import numpy as np

from app.preprocess._utils import to_gray
from app.preprocess.config import DeskewConfig

_COARSE_STEP = 1.0
_FINE_STEP = 0.1
_WORK_WIDTH = 600
# Rotations smaller than this are not worth the interpolation blur.
_MIN_ANGLE = 0.3
# The best angle must beat "no rotation" by at least this factor.
_MIN_GAIN = 1.05
# The best score must stand out from the median score over all angles.
# Real text lines give 10-20, random noise gives about 1.
_MIN_PEAK = 3.0


def _rotate(
    image: np.ndarray,
    angle: float,
    expand: bool,
    border,
    interpolation: int,
    border_mode=cv2.BORDER_CONSTANT
) -> np.ndarray:
    """Rotate by `angle` degrees (positive = counter-clockwise)."""
    height, width = image.shape[:2]
    center = (width / 2.0, height / 2.0)
    matrix = cv2.getRotationMatrix2D(center, angle, 1.0)
    size = (width, height)
    if expand:
        cos, sin = abs(matrix[0, 0]), abs(matrix[0, 1])
        size = (
            int(height * sin + width * cos),
            int(height * cos + width * sin),
        )
        matrix[0, 2] += size[0] / 2.0 - center[0]
        matrix[1, 2] += size[1] / 2.0 - center[1]
    return cv2.warpAffine(
        image,
        matrix,
        size,
        flags=interpolation,
        borderMode=border_mode,
        borderValue=border,
    )


def estimate_skew(
    gray: np.ndarray, max_angle: float
) -> tuple[float, float, float, float]:
    """Find the rotation that makes the text lines horizontal.

    Projection profile: for each candidate angle the binarized text is
    rotated and summed per row. When the lines are horizontal the profile
    alternates sharply between text rows and gaps, so the sum of squared
    differences between neighbouring rows is largest. The search is coarse
    (1 degree) then fine (0.1 degree).

    Returns (best_angle, best_score, score_at_zero, median_score). The best
    angle is the correction to apply directly.
    """
    height, width = gray.shape
    if width > _WORK_WIDTH:
        scale = _WORK_WIDTH / float(width)
        gray = cv2.resize(
            gray,
            (_WORK_WIDTH, max(1, int(round(height * scale)))),
            interpolation=cv2.INTER_AREA,
        )
    blurred = cv2.GaussianBlur(gray, (3, 3), 0)
    # Adaptive, so uneven lighting does not corrupt the score.
    binary = cv2.adaptiveThreshold(
        blurred,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV,
        31,
        15,
    )

    def score(angle: float) -> float:
        rotated = _rotate(binary, angle, False, 0, cv2.INTER_NEAREST)
        profile = rotated.sum(axis=1, dtype=np.float64)
        return float(np.sum(np.diff(profile) ** 2))

    coarse = np.arange(-max_angle, max_angle + 1e-9, _COARSE_STEP)
    coarse_scores = [score(a) for a in coarse]
    best = float(coarse[int(np.argmax(coarse_scores))])

    fine = np.arange(best - _COARSE_STEP, best + _COARSE_STEP + 1e-9, _FINE_STEP)
    fine = fine[np.abs(fine) <= max_angle + 1e-9]
    fine_scores = [score(a) for a in fine]
    index = int(np.argmax(fine_scores))
    return (
        float(fine[index]),
        float(fine_scores[index]),
        score(0.0),
        float(np.median(coarse_scores)),
    )


def step(image: np.ndarray, params: DeskewConfig) -> np.ndarray:
    """Straighten the receipt within the configured maximum angle.

    Returns the original image when `max_angle` is 0, when the angle is
    below 0.3 degrees, when the rotation does not clearly beat leaving the
    image alone, or when no text-line pattern is found (blank, noise,
    faded or crumpled receipts). "Rotate to level the text. The canvas grows to fit the rotation and the
    new corners are filled by replicating edge pixels (not white), because white
    corners confuse Tesseract's internal binarization.
    """
    if params.max_angle <= 0:
        return image

    angle, best_score, zero_score, median_score = estimate_skew(
        to_gray(image), params.max_angle
    )
    if best_score <= 0:
        return image
    if best_score < max(median_score, 1e-9) * _MIN_PEAK:
        return image
    if abs(angle) < _MIN_ANGLE:
        return image
    if zero_score > 0 and best_score < zero_score * _MIN_GAIN:
        return image

    border = 255 if image.ndim == 2 else (255,) * image.shape[2]
    return _rotate(image, angle, True, border, cv2.INTER_CUBIC, cv2.BORDER_REPLICATE)
