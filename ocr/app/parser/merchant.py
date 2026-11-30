"""Merchant name extraction from raw OCR text."""

import re
from collections.abc import Iterator
from itertools import islice

from app.parser.text import split_lines

HEADER_LINES = 12
FOOTER_LINES = 12
MIN_LETTERS = 4
MIN_LETTER_RATIO = 0.6
# A first candidate that starts with a single-letter word is usually a logo
# fragment ("J BANGOR"), so the next candidate is preferred when it is longer.

# Well-known chains. A brand printed in the header or footer wins over header
# guessing, because many receipts print only a branch code at the top
# (see docs/LABELING.md). INDOMARET, MIXUE and MIE GACOAN also occur in the dev
# labels, so a dev gain from this list overstates generalization (docs/NOTES.md).
KNOWN_BRANDS = (
    "INDOMARET", "ALFAMART", "ALFAMIDI", "LAWSON", "FAMILYMART", "CIRCLE K",
    "HYPERMART", "TRANSMART", "SUPERINDO", "LOTTE MART", "CARREFOUR",
    "GUARDIAN", "WATSONS", "KIMIA FARMA", "PERTAMINA", "SHELL", "VIVO ENERGY",
    "STARBUCKS", "KFC", "BURGER KING", "PIZZA HUT", "MIXUE", "MIE GACOAN",
)
BRAND = re.compile(
    r"\b("
    + "|".join(re.escape(b) for b in sorted(KNOWN_BRANDS, key=len, reverse=True))
    + r")\b"
)

# Lines about address, contact, cashier or the mall, never the merchant name.
NON_NAME = re.compile(
    r"\b(?:JL|JLN|JALAN|NPWP|TELP|TLP|PHONE|WA|WHATSAPP|KASIR|CASHIER|STRUK"
    r"|MALL|PLAZA|DATE|TANGGAL)\b"
)
# The header ends at the first line with a time, a numeric date or an amount.
HEADER_END = re.compile(
    r"\d{1,2}:\d{2}"
    r"|\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}"
    r"|\d{1,3}(?:[.,]\d{3})+"
)
# Words that start an outlet or location suffix: "RAMEN1 OP SEMARANG".
OUTLET_MARKERS = frozenset({"OP", "CABANG", "CAB", "BRANCH", "OUTLET"})
CITIES = frozenset({
    "JAKARTA", "BANDUNG", "SURABAYA", "SEMARANG", "YOGYAKARTA", "JOGJA", "MEDAN",
    "PALEMBANG", "MAKASSAR", "DENPASAR", "MALANG", "BEKASI", "TANGERANG", "DEPOK",
    "BOGOR", "BATAM", "PONTIANAK", "SOLO", "SURAKARTA", "BALIKPAPAN",
})
EDGE_PUNCTUATION = " |_=.,:;!#*~`'\"()[]{}<>-"


def _letters(text: str) -> int:
    """Count ASCII letters only, so OCR mojibake such as 'ΓÇö' is not a letter."""
    return sum(ch.isascii() and ch.isalpha() for ch in text)


def _strip_outlet(name: str) -> str:
    words = name.split()
    for index, word in enumerate(words):
        if index >= 1 and word in OUTLET_MARKERS:
            return " ".join(words[:index])
        if index >= 2 and word in CITIES:
            return " ".join(words[:index])
    return name


def _clean(line: str) -> str:
    name = re.split(r"\s+[-|]\s+", line.upper())[0]
    words = name.split()
    while words and not any(ch.isalpha() for ch in words[0]):
        words.pop(0)
    return _strip_outlet(" ".join(words).strip(EDGE_PUNCTUATION))


def _looks_like_name(name: str) -> bool:
    compact = name.replace(" ", "")
    return (
        _letters(name) >= MIN_LETTERS
        and _letters(name) >= MIN_LETTER_RATIO * len(compact)
        and re.search(r"[A-Z]{4,}", name) is not None
    )


def _find_brand(lines: list[str]) -> str | None:
    for line in lines[:HEADER_LINES] + lines[-FOOTER_LINES:]:
        match = BRAND.search(line.upper())
        if match:
            return match.group(1)
    return None


def _header_candidates(lines: list[str]) -> Iterator[str]:
    for line in lines[:HEADER_LINES]:
        if NON_NAME.search(line.upper()):
            continue
        if HEADER_END.search(line):
            return
        name = _clean(line)
        if _looks_like_name(name):
            yield name


def parse_merchant(raw_text: str) -> str | None:
    """Extract the merchant name in uppercase, without branch or address.

    A known brand in the header or footer wins. Otherwise the name is the first
    plausible line of the header (the lines before the first date, time or
    amount), skipping address, phone, NPWP and cashier lines, and cutting a
    branch after ' - ' or an outlet marker such as OP or CABANG. A longer second
    candidate replaces a first one that starts with a lone letter (a logo
    fragment). Returns None when the header holds no readable name.
    """
    lines = split_lines(raw_text)
    brand = _find_brand(lines)
    if brand:
        return brand
    candidates = list(islice(_header_candidates(lines), 2))
    if not candidates:
        return None
    first = candidates[0]
    if (
        len(candidates) == 2
        and len(first.split()[0]) == 1
        and _letters(candidates[1]) > _letters(first)
    ):
        return candidates[1]
    return first
