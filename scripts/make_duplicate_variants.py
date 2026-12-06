"""Create simulated duplicate photos for the F3.4 duplicate evaluation.

Reads the originals from data/receipts/ and writes one altered copy per
receipt next to them (dup_<name>.jpg). Run from the project root:

    .venv\\Scripts\\python scripts\\make_duplicate_variants.py

The variants are synthetic (crop, rotation, brightness, compression, padding),
not real retakes. Say so when you report the duplicate precision and recall.
Replace any of them with a real retake if you have one.
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RECEIPTS = ROOT / "data" / "receipts"


def brightness(img: np.ndarray, alpha: float = 0.8, beta: int = -25) -> np.ndarray:
    return cv2.convertScaleAbs(img, alpha=alpha, beta=beta)


def crop(img: np.ndarray, left=0.0, right=0.0, top=0.0, bottom=0.0) -> np.ndarray:
    h, w = img.shape[:2]
    return img[int(h * top) : h - int(h * bottom), int(w * left) : w - int(w * right)]


def rotate(img: np.ndarray, angle: float) -> np.ndarray:
    h, w = img.shape[:2]
    matrix = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    return cv2.warpAffine(
        img, matrix, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE
    )


def downscale(img: np.ndarray, factor: float) -> np.ndarray:
    h, w = img.shape[:2]
    return cv2.resize(img, (int(w * factor), int(h * factor)), interpolation=cv2.INTER_AREA)


def blur(img: np.ndarray, k: int = 5) -> np.ndarray:
    return cv2.GaussianBlur(img, (k, k), 0)


def grayscale(img: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)


def pad(img: np.ndarray, top: int, bottom: int, color=(245, 245, 245)) -> np.ndarray:
    return cv2.copyMakeBorder(img, top, bottom, 0, 0, cv2.BORDER_CONSTANT, value=color)


# name -> (description, transform, jpeg quality)
VARIANTS = {
    "r001": ("lighting change", lambda i: brightness(i, 0.8, -25), 85),
    "r002": ("different crop", lambda i: crop(i, 0.08, 0.08, 0.05, 0.05), 90),
    "r003": ("tilted photo", lambda i: rotate(i, 3.0), 90),
    "r006": ("low resolution", lambda i: downscale(i, 0.5), 80),
    "r007": ("crop + lighting", lambda i: brightness(crop(i, 0.05, 0.05, 0.1, 0.0), 1.1, 15), 85),
    "r008": ("messaging app compression", lambda i: blur(downscale(i, 0.7), 3), 40),
    "r009": ("tilt + crop", lambda i: crop(rotate(i, -5.0), 0.04, 0.04, 0.04, 0.04), 90),
    "r010": ("grayscale + resize", lambda i: grayscale(downscale(i, 0.7)), 85),
    "r011": ("screenshot with bars", lambda i: pad(i, 90, 140), 95),
    "r012": ("heavy crop + lighting", lambda i: brightness(crop(i, 0.0, 0.2, 0.0, 0.1), 0.85, -15), 85),
}


def main() -> None:
    for name, (description, transform, quality) in VARIANTS.items():
        source = RECEIPTS / f"{name}.jpg"
        image = cv2.imread(str(source))
        if image is None:
            print(f"skip {source.name}: not found or unreadable")
            continue
        output = RECEIPTS / f"dup_{name}.jpg"
        cv2.imwrite(str(output), transform(image), [cv2.IMWRITE_JPEG_QUALITY, quality])
        print(f"{output.name}: {description}")


if __name__ == "__main__":
    main()
