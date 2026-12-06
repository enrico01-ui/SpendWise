"""Render synthetic receipts for the hardest duplicate-detection negatives.

Each pair is two DIFFERENT receipts that look alike on paper: same merchant and
date, same or almost the same total, but different items, time and receipt
number. Run from the project root:

    .venv\\Scripts\\python scripts\\make_hard_negatives.py

Images are written to data/receipts/hn*_a.jpg and hn*_b.jpg and match the rows
at the end of data/duplicate_pairs.csv. They are synthetic: report them as such.
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RECEIPTS = ROOT / "data" / "receipts"

WIDTH, HEIGHT = 640, 900
FONT = cv2.FONT_HERSHEY_SIMPLEX


def rupiah(value: int) -> str:
    return f"{value:,}".replace(",", ".")


def render(
    merchant: str,
    address: str,
    date: str,
    time: str,
    number: str,
    items: list[tuple[str, int, int]],
    seed: int,
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    image = np.full((HEIGHT, WIDTH, 3), 246, dtype=np.uint8)
    ink = (35, 35, 35)

    def text(value: str, y: int, scale: float = 0.8, x: int | None = None) -> None:
        size = cv2.getTextSize(value, FONT, scale, 2)[0][0]
        position = x if x is not None else (WIDTH - size) // 2
        cv2.putText(image, value, (position, y), FONT, scale, ink, 2, cv2.LINE_AA)

    text(merchant, 70, 1.1)
    text(address, 110, 0.6)
    text(f"{date}  {time}", 160, 0.7)
    text(f"No: {number}", 195, 0.7)
    cv2.line(image, (30, 220), (WIDTH - 30, 220), ink, 2)

    y = 265
    total = 0
    for name, quantity, price in items:
        line_total = quantity * price
        total += line_total
        text(f"{quantity}x {name}", y, 0.7, x=40)
        amount = rupiah(line_total)
        size = cv2.getTextSize(amount, FONT, 0.7, 2)[0][0]
        text(amount, y, 0.7, x=WIDTH - 40 - size)
        y += 45
    cv2.line(image, (30, y), (WIDTH - 30, y), ink, 2)
    y += 50
    text("TOTAL", y, 0.9, x=40)
    amount = rupiah(total)
    size = cv2.getTextSize(amount, FONT, 0.9, 2)[0][0]
    text(amount, y, 0.9, x=WIDTH - 40 - size)
    text("TERIMA KASIH", y + 90, 0.7)

    noise = rng.normal(0, 3, image.shape)
    return np.clip(image.astype(np.float32) + noise, 0, 255).astype(np.uint8)


# name -> (receipt a, receipt b); every total is computed from the items
PAIRS = {
    "hn01": (  # same merchant, date and total; different items, time, number
        ("KOPI KENANGAN", "JL. KALIURANG KM 5, SLEMAN", "2026-11-22", "09:14", "A-1042",
         [("Kopi Susu", 2, 18000)]),
        ("KOPI KENANGAN", "JL. KALIURANG KM 5, SLEMAN", "2026-11-22", "15:48", "A-2217",
         [("Americano", 1, 20000), ("Roti Bakar", 1, 16000)]),
    ),
    "hn02": (  # same merchant and date; totals differ slightly
        ("INDOMARET", "JL. AFFANDI NO 12, YOGYAKARTA", "2026-11-23", "18:02", "T-88310",
         [("Air Mineral", 2, 4000), ("Mie Instan", 3, 3500), ("Susu UHT", 1, 7000)]),
        ("INDOMARET", "JL. AFFANDI NO 12, YOGYAKARTA", "2026-11-23", "19:30", "T-88477",
         [("Air Mineral", 2, 4000), ("Mie Instan", 3, 3500), ("Susu UHT", 1, 7000),
          ("Permen", 1, 2000)]),
    ),
    "hn03": (  # same date and total; different merchants
        ("ALFAMART", "JL. GEJAYAN NO 3, SLEMAN", "2026-11-24", "10:20", "B-5521",
         [("Beras 5kg", 1, 50000)]),
        ("INDOMARET", "JL. CT DITIRO NO 9, YOGYAKARTA", "2026-11-24", "11:05", "T-90012",
         [("Minyak Goreng", 2, 25000)]),
    ),
}


def main() -> None:
    RECEIPTS.mkdir(parents=True, exist_ok=True)
    for index, (name, pair) in enumerate(PAIRS.items()):
        for suffix, receipt in zip("ab", pair):
            image = render(*receipt, seed=index * 2 + (suffix == "b"))
            output = RECEIPTS / f"{name}_{suffix}.jpg"
            cv2.imwrite(str(output), image, [cv2.IMWRITE_JPEG_QUALITY, 90])
            total = sum(quantity * price for _, quantity, price in receipt[5])
            print(f"{output.name}: {receipt[0]} {receipt[2]} total {total}")


if __name__ == "__main__":
    main()
