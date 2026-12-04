"""Purchased item extraction from raw OCR text."""

import re
from dataclasses import dataclass

from app.parser.source import FieldSource, WordSpan
from app.parser.text import normalize_idr, split_lines

# Same money shape as parse_total: grouped thousands or a plain 4+ digit number.
AMOUNT = r"\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{4,}"
QTY = r"\d{1,3}(?:[.,]\d{1,3})?"
UNIT = r"(?:\s*(?:L|LTR|LITER|KG|GR|PCS))?"
MIN_NAME_LETTERS = 3
MIN_NAME_RATIO = 0.6
EDGE_PUNCTUATION = " |_=.,:;!#*~`'\"()[]{}<>@-"

SPACED_THOUSANDS = re.compile(r"(?<=\d)([.,])\s+(?=\d{3}(?!\d))")

# Lines that carry an amount but are never a purchased item (TUNAI, KEMBALI,
# TOTAL, tax, discount, payment method and header or footer data).
SKIP_LINE = re.compile(
    r"\b(?:TOTAL|SUBTOTAL|SUB|TUNAI|CASH|KEMBALI|KEMBALIAN|CHANGE|PPN|PB1|PAJAK"
    r"|TAX|SERVICE|DISKON|DISCOUNT|BAYAR|PEMBULATAN|ROUNDING|DPP|NON|GOPAY|OVO"
    r"|DANA|QRIS|DEBIT|KREDIT|CARD|VOUCHER|ITEM|ITEMS|QTY|HARGA|ADMIN|BIAYA"
    r"|NPWP|TELP|KASIR|CASHIER|TABLE|GUEST|CHECK|DATE|TANGGAL|WAKTU|TIME"
    r"|ALAMAT|TERIMA|SMS|CALL|EMAIL|TOKEN|STROOM|METER)\b",
    re.IGNORECASE,
)

# NAME QTY x PRICE, with an optional unit such as "20.00 L x 13.000".
NAME_QTY_X_PRICE = re.compile(
    rf"^(?P<name>.+?)\s+(?P<qty>{QTY}){UNIT}\s*[xX]\s*(?P<price>{AMOUNT})$"
)
# NAME PRICE QTY TOTAL.
NAME_PRICE_QTY_TOTAL = re.compile(
    rf"^(?P<name>.+?)\s+(?P<price>{AMOUNT})\s+(?P<qty>\d{{1,3}})\s+(?P<total>{AMOUNT})$"
)
# NAME QTY [PRICE] TOTAL. The last amount is the line total.
NAME_QTY_TOTAL = re.compile(
    rf"^(?P<name>.+?)\s+(?P<qty>\d{{1,3}})\s+(?:(?P<price>{AMOUNT})\s+)?(?P<total>{AMOUNT})$"
)
# QTY NAME TOTAL, as printed by some restaurant systems.
QTY_NAME_TOTAL = re.compile(
    rf"^(?P<qty>\d{{1,3}})\s+(?P<name>.+?)\s+(?P<total>{AMOUNT})$"
)
# "1 X 132,000 132,000": the name sits on the line above.
QTY_X_PRICE_ONLY = re.compile(
    rf"^(?P<qty>\d{{1,3}})\s*[xX]\s*(?P<price>{AMOUNT})(?:\s+(?P<total>{AMOUNT}))?$"
)
# Fuel on two lines: "SHELL SUPER 15.50 L" then "HARGA 15.000/L".
FUEL_QUANTITY = re.compile(
    r"^(?P<name>.+?)\s+(?P<qty>\d+[.,]\d+)\s*(?:L|LTR|LITER)$", re.IGNORECASE
)
FUEL_UNIT_PRICE = re.compile(
    rf"^HARGA\s+(?P<price>{AMOUNT})\s*/\s*(?:L|LTR|LITER)$", re.IGNORECASE
)


@dataclass(frozen=True)
class ParsedItem:
    name: str
    qty: float
    line_total: int


def _letters(text: str) -> int:
    return sum(ch.isascii() and ch.isalpha() for ch in text)


def _clean_name(name: str) -> str | None:
    cleaned = " ".join(name.split()).strip(EDGE_PUNCTUATION)
    compact = cleaned.replace(" ", "")
    if (
        _letters(cleaned) < MIN_NAME_LETTERS
        or _letters(cleaned) < MIN_NAME_RATIO * len(compact)
        or SKIP_LINE.search(cleaned)
    ):
        return None
    return cleaned


def _amount(value: str) -> int | None:
    try:
        return normalize_idr(value)
    except ValueError:
        return None


def _qty(value: str) -> float | None:
    qty = float(value.replace(",", "."))
    return qty if qty > 0 else None


def _build(name: str, qty: str, line_total: int | None) -> ParsedItem | None:
    cleaned = _clean_name(name)
    quantity = _qty(qty)
    if cleaned is None or quantity is None or line_total is None:
        return None
    return ParsedItem(name=cleaned, qty=quantity, line_total=line_total)


def _parse_line(line: str) -> ParsedItem | None:
    match = NAME_QTY_X_PRICE.match(line)
    if match:
        price = _amount(match["price"])
        quantity = _qty(match["qty"])
        if price is None or quantity is None:
            return None
        return _build(match["name"], match["qty"], round(quantity * price))
    match = NAME_PRICE_QTY_TOTAL.match(line)
    if match:
        return _build(match["name"], match["qty"], _amount(match["total"]))
    match = NAME_QTY_TOTAL.match(line)
    if match:
        return _build(match["name"], match["qty"], _amount(match["total"]))
    match = QTY_NAME_TOTAL.match(line)
    if match:
        return _build(match["name"], match["qty"], _amount(match["total"]))
    return None


def _parse_name_above(name: str, line: str) -> ParsedItem | None:
    match = QTY_X_PRICE_ONLY.match(line)
    if not match:
        return None
    price = _amount(match["price"])
    quantity = _qty(match["qty"])
    if match["total"]:
        line_total = _amount(match["total"])
    elif price is not None and quantity is not None:
        line_total = round(quantity * price)
    else:
        line_total = None
    return _build(name, match["qty"], line_total)


def parse_items(raw_text: str) -> list[ParsedItem]:
    items, _sources = parse_items_with_sources(raw_text)
    return items


def parse_items_with_sources(
    raw_text: str,
) -> tuple[list[ParsedItem], list[FieldSource]]:
    """Extract purchased item rows with name, quantity, and line total.

    Handles NAME QTY TOTAL, NAME QTY x PRICE, NAME PRICE QTY TOTAL, QTY NAME
    TOTAL, a name followed by a '1 X 132,000' line, and two-line fuel entries.
    Lines about totals, tax, discount, payment, TUNAI, CASH, KEMBALI or CHANGE
    are never items. A line that does not match a known shape is skipped rather
    than guessed, so the result may be shorter than the real list.
    """
    items: list[ParsedItem] = []
    lines = [SPACED_THOUSANDS.sub(r"\1", line) for line in split_lines(raw_text)]
    previous_name: str | None = None
    previous_name_index: int | None = None
    sources: list[FieldSource] = []
    index = 0
    while index < len(lines):
        line_index = index
        line = lines[index]
        index += 1
        if SKIP_LINE.search(line):
            previous_name = None
            previous_name_index = None
            continue
        fuel = FUEL_QUANTITY.match(line)
        if fuel and index < len(lines):
            unit_price = FUEL_UNIT_PRICE.match(lines[index])
            price = _amount(unit_price["price"]) if unit_price else None
            quantity = _qty(fuel["qty"])
            if price is not None and quantity is not None:
                item = _build(fuel["name"], fuel["qty"], round(quantity * price))
                index += 1
                if item:
                    items.append(item)
                    sources.append(
                        FieldSource(
                            spans=(
                                WordSpan(line_index, 0, None),
                                WordSpan(line_index + 1, 0, None),
                            )
                        )
                    )
                previous_name = None
                previous_name_index = None
                continue
        item = _parse_line(line)
        source_line_indices = (line_index,)
        if item is None and previous_name is not None:
            item = _parse_name_above(previous_name, line)
            if item is not None and previous_name_index is not None:
                source_line_indices = (previous_name_index, line_index)
        if item:
            items.append(item)
            sources.append(
                FieldSource(
                    spans=tuple(
                        WordSpan(
                            source_line_index,
                            0,
                            None,
                        )
                        for source_line_index in source_line_indices
                    )
                )
            )
            previous_name = None
            previous_name_index = None
        else:
            previous_name = _clean_name(line)
            previous_name_index = line_index if previous_name is not None else None
    return items, sources
