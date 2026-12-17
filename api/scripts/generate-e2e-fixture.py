from pathlib import Path

import cv2
import numpy as np


FIXTURE_PATH = (
    Path(__file__).resolve().parents[1]
    / "tests"
    / "fixtures"
    / "synthetic-receipt.png"
)

LINES = (
    "SPENDWISE E2E TEST",
    "SYNTHETIC TEST MARKET",
    "DATE 2026-06-15",
    "COFFEE 1 15.000",
    "TOTAL 15.000",
    "NO REAL RECEIPT DATA",
)


def main() -> None:
    image = np.full((1000, 1500, 3), 255, dtype=np.uint8)
    for index, line in enumerate(LINES):
        cv2.putText(
            image,
            line,
            (100, 140 + index * 130),
            cv2.FONT_HERSHEY_SIMPLEX,
            1.6,
            (0, 0, 0),
            3,
            cv2.LINE_AA,
        )

    FIXTURE_PATH.parent.mkdir(parents=True, exist_ok=True)
    if not cv2.imwrite(str(FIXTURE_PATH), image):
        raise RuntimeError(f"Unable to write synthetic fixture: {FIXTURE_PATH}")


if __name__ == "__main__":
    main()
