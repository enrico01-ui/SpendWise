import cv2
import numpy as np

from app.preprocess._utils import to_gray
from app.preprocess.config import PerspectiveCropConfig

# The receipt must cover at least this share of the photo, otherwise the
# detected shape is probably a shadow or another object.
_MIN_AREA_RATIO = 0.25
# If the receipt already fills the frame there is nothing to crop.
_MAX_AREA_RATIO = 0.97
_MIN_OUTPUT_SIDE = 50
# Pixels dropped at each edge of the warped receipt: the detected outline can
# include a thin dark rim of table or shadow.
_RIM = 2


def _order_points(points: np.ndarray) -> np.ndarray:
    """Order 4 points as top-left, top-right, bottom-right, bottom-left."""
    pts = points.reshape(4, 2).astype("float32")
    sums = pts.sum(axis=1)
    diffs = np.diff(pts, axis=1).ravel()  # y - x
    return np.array(
        [
            pts[np.argmin(sums)],
            pts[np.argmin(diffs)],
            pts[np.argmax(sums)],
            pts[np.argmax(diffs)],
        ],
        dtype="float32",
    )


def _find_quad(gray: np.ndarray) -> np.ndarray | None:
    """Find the four corners of the receipt paper, or None if unsure."""
    height, width = gray.shape
    blurred = cv2.GaussianBlur(gray, (7, 7), 0)
    # Paper is brighter than the table, so Otsu separates the two.
    _, mask = cv2.threshold(
        blurred, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU
    )
    side = max(5, int(0.02 * min(height, width)))
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (side, side))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)

    contours, _ = cv2.findContours(
        mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
    )
    if not contours:
        return None
    contour = max(contours, key=cv2.contourArea)
    if cv2.contourArea(contour) / float(height * width) < _MIN_AREA_RATIO:
        return None

    hull = cv2.convexHull(contour)
    perimeter = cv2.arcLength(hull, True)
    for epsilon in (0.02, 0.03, 0.04, 0.05, 0.06):
        approx = cv2.approxPolyDP(hull, epsilon * perimeter, True)
        if len(approx) == 4:
            return _order_points(approx)

    # Fallback: a nearly rectangular hull is well described by its min box.
    rect = cv2.minAreaRect(hull)
    rect_area = rect[1][0] * rect[1][1]
    if rect_area > 0 and cv2.contourArea(hull) / rect_area > 0.90:
        return _order_points(cv2.boxPoints(rect))
    return None


def step(image: np.ndarray, params: PerspectiveCropConfig) -> np.ndarray:
    """Correct perspective and crop the receipt with the configured margin.

    Finds the 4 corners of the paper, warps them to an upright rectangle and
    adds `params.margin` (a fraction of the receipt width/height) on every
    side. The margin continues the paper's own edge color instead of using
    pure white: a white border brighter than a shadowed receipt makes the
    OCR engine's own binarization treat the paper as ink.

    Gives up and returns the original image when no convincing quadrilateral
    is found, when it covers less than 25% of the photo, when it already
    fills the frame, or when the result would be tiny. A wrong crop is worse
    than no crop.
    """
    quad = _find_quad(to_gray(image))
    if quad is None:
        return image

    height, width = image.shape[:2]
    quad_area = cv2.contourArea(quad.reshape(-1, 1, 2))
    if quad_area / float(height * width) >= _MAX_AREA_RATIO:
        return image

    top_left, top_right, bottom_right, bottom_left = quad
    receipt_w = int(round(max(
        np.linalg.norm(top_right - top_left),
        np.linalg.norm(bottom_right - bottom_left),
    )))
    receipt_h = int(round(max(
        np.linalg.norm(bottom_left - top_left),
        np.linalg.norm(bottom_right - top_right),
    )))
    if receipt_w < _MIN_OUTPUT_SIDE or receipt_h < _MIN_OUTPUT_SIDE:
        return image

    destination = np.array(
        [
            [0, 0],
            [receipt_w - 1, 0],
            [receipt_w - 1, receipt_h - 1],
            [0, receipt_h - 1],
        ],
        dtype="float32",
    )
    matrix = cv2.getPerspectiveTransform(quad, destination)
    warped = cv2.warpPerspective(
        image,
        matrix,
        (receipt_w, receipt_h),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REPLICATE,
    )

    pad_x = int(round(receipt_w * params.margin)) + _RIM
    pad_y = int(round(receipt_h * params.margin)) + _RIM
    core = warped[_RIM:-_RIM, _RIM:-_RIM]
    return cv2.copyMakeBorder(
        core, pad_y, pad_y, pad_x, pad_x, cv2.BORDER_REPLICATE
    )
