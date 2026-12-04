"""Receipt field parsing scaffold and result types."""

import datetime
import re
from collections.abc import Iterator
from dataclasses import dataclass, field

from app.parser.items import ParsedItem, parse_items, parse_items_with_sources
from app.parser.merchant import parse_merchant, parse_merchant_with_source
from app.parser.source import FieldSource, LocatedValue, word_span_for_chars
from app.parser.text import normalize_idr, normalize_text, split_lines


MONEY = re.compile(r"\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{4,}")
SPACED_MONEY = re.compile(
    r"\d{1,3}(?:[.,]\s*\d{3})+(?:[.,]\s*\d{2})?|\d{4,}"
)
SPACED_THOUSANDS = re.compile(r"(?<=\d)([.,])\s+(?=\d{3}(?!\d))")
SKIP_WORDS = ("SUBTOTAL", "ITEM", "QTY")
PAY_WORD = re.compile(r"\bBAYAR\b")

# Dates. Years outside this window are rejected, which stops false positives
# such as a cash register version "2.1.10" being read as the date 2010-01-02.
MIN_YEAR = 2015
MAX_YEAR = 2035
ISO_DATE = re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b")
NUMERIC_DATE = re.compile(r"\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4}|\d{2})\b")
DAY_MONTH_NAME = re.compile(r"\b(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b")
MONTH_NAME_DAY = re.compile(r"\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b")
# Keys are the first three letters of the month name, in Indonesian or English.
MONTHS = {
    "JAN": 1,
    "FEB": 2,
    "MAR": 3,
    "APR": 4,
    "MEI": 5,
    "MAY": 5,
    "JUN": 6,
    "JUL": 7,
    "AGU": 8,
    "AUG": 8,
    "SEP": 9,
    "OKT": 10,
    "OCT": 10,
    "NOV": 11,
    "NOP": 11,
    "DES": 12,
    "DEC": 12,
}


@dataclass(frozen=True)
class ParsedFields:
    merchant: str | None = None
    date: str | None = None
    total: int | None = None
    items: list[ParsedItem] = field(default_factory=list)


@dataclass(frozen=True)
class ParsedFieldsWithSources:
    fields: ParsedFields
    merchant_source: FieldSource | None
    date_source: FieldSource | None
    total_source: FieldSource | None
    item_sources: list[FieldSource]


def _month_number(name: str) -> int | None:
    return MONTHS.get(name[:3].upper())


def _line_dates(line: str) -> Iterator[tuple[int, int, int]]:
    """Yield every (year, month, day) candidate found in one line."""
    for match in ISO_DATE.finditer(line):
        year, month, day = (int(part) for part in match.groups())
        yield year, month, day
    for match in NUMERIC_DATE.finditer(line):
        day, month, year = (int(part) for part in match.groups())
        if year < 100:
            year += 2000
        yield year, month, day
    for match in DAY_MONTH_NAME.finditer(line):
        month_number = _month_number(match.group(2))
        if month_number:
            yield int(match.group(3)), month_number, int(match.group(1))
    for match in MONTH_NAME_DAY.finditer(line):
        month_number = _month_number(match.group(1))
        if month_number:
            yield int(match.group(3)), month_number, int(match.group(2))


def parse_date(raw_text: str) -> str | None:
    """Extract the transaction date as YYYY-MM-DD, reading dates day-first.

    Prefer the transaction date over print time; interpret two-digit years as
    20xx, as required by the labeling convention and SPEC purchase-date field.
    The first valid date in reading order wins. Impossible dates (day 43) and
    years outside MIN_YEAR..MAX_YEAR are ignored, so an unreadable date gives
    None instead of an invented one.
    """
    for line in split_lines(raw_text):
        for year, month, day in _line_dates(line):
            if not MIN_YEAR <= year <= MAX_YEAR:
                continue
            try:
                return datetime.date(year, month, day).isoformat()
            except ValueError:
                continue
    return None


def _date_matches_with_spans(
    line: str,
) -> Iterator[tuple[int, int, int, int, int]]:
    for match in ISO_DATE.finditer(line):
        year, month, day = (int(part) for part in match.groups())
        yield year, month, day, match.start(), match.end()
    for match in NUMERIC_DATE.finditer(line):
        day, month, year = (int(part) for part in match.groups())
        if year < 100:
            year += 2000
        yield year, month, day, match.start(), match.end()
    for match in DAY_MONTH_NAME.finditer(line):
        month_number = _month_number(match.group(2))
        if month_number:
            yield (
                int(match.group(3)),
                month_number,
                int(match.group(1)),
                match.start(),
                match.end(),
            )
    for match in MONTH_NAME_DAY.finditer(line):
        month_number = _month_number(match.group(1))
        if month_number:
            yield (
                int(match.group(3)),
                month_number,
                int(match.group(2)),
                match.start(),
                match.end(),
            )


def parse_date_with_source(raw_text: str) -> LocatedValue[str]:
    invalid_source: FieldSource | None = None
    for line_index, line in enumerate(split_lines(raw_text)):
        for year, month, day, start, end in _date_matches_with_spans(line):
            source = FieldSource(
                spans=(
                    word_span_for_chars(line_index, line, start, end),
                ),
                format_valid=False,
            )
            if not MIN_YEAR <= year <= MAX_YEAR:
                if invalid_source is None:
                    invalid_source = source
                continue
            try:
                value = datetime.date(year, month, day).isoformat()
            except ValueError:
                if invalid_source is None:
                    invalid_source = source
                continue
            return LocatedValue(
                value,
                FieldSource(spans=source.spans),
            )
    return LocatedValue(None, invalid_source)


def parse_total(raw_text: str) -> int | None:
    """Extract the final amount payable as integer rupiah."""
    candidates = []
    for line in split_lines(raw_text):
        line = SPACED_THOUSANDS.sub(r"\1", line)
        upper = line.upper()
        if "TOTAL" not in upper and not PAY_WORD.search(upper):
            continue
        if any(word in upper for word in SKIP_WORDS):
            continue
        amounts = MONEY.findall(line)
        if not amounts:
            continue
        try:
            value = normalize_idr(amounts[-1])
        except ValueError:
            continue
        candidates.append(("GRAND" in upper, value))
    if not candidates:
        return None
    for is_grand, value in candidates:
        if is_grand:
            return value
    return candidates[-1][1]


def parse_receipt(raw_text: str) -> ParsedFields:
    """Parse receipt text into the merchant, date, total, and item fields."""
    return ParsedFields(
        merchant=parse_merchant(raw_text),
        date=parse_date(raw_text),
        total=parse_total(raw_text),
        items=parse_items(raw_text),
    )


def parse_total_with_source(raw_text: str) -> LocatedValue[int]:
    candidates: list[tuple[bool, int, FieldSource]] = []
    for line_index, line in enumerate(split_lines(raw_text)):
        upper = line.upper()
        if "TOTAL" not in upper and not PAY_WORD.search(upper):
            continue
        if any(word in upper for word in SKIP_WORDS):
            continue
        amounts = list(SPACED_MONEY.finditer(line))
        if not amounts:
            continue
        match = amounts[-1]
        try:
            value = normalize_idr(SPACED_THOUSANDS.sub(r"\1", match.group()))
        except ValueError:
            continue
        source = FieldSource(
            spans=(
                word_span_for_chars(
                    line_index,
                    line,
                    match.start(),
                    match.end(),
                ),
            ),
            format_valid=value > 0,
        )
        candidates.append(("GRAND" in upper, value, source))
    if not candidates:
        return LocatedValue(None, None)
    selected = next(
        (candidate for candidate in candidates if candidate[0]),
        candidates[-1],
    )
    return LocatedValue(selected[1], selected[2])


def parse_receipt_with_sources(raw_text: str) -> ParsedFieldsWithSources:
    merchant = parse_merchant_with_source(raw_text)
    date = parse_date_with_source(raw_text)
    total = parse_total_with_source(raw_text)
    items, item_sources = parse_items_with_sources(raw_text)
    return ParsedFieldsWithSources(
        fields=ParsedFields(
            merchant=merchant.value,
            date=date.value,
            total=total.value,
            items=items,
        ),
        merchant_source=merchant.source,
        date_source=date.source,
        total_source=total.source,
        item_sources=item_sources,
    )


__all__ = [
    "ParsedFields",
    "ParsedFieldsWithSources",
    "ParsedItem",
    "normalize_idr",
    "normalize_text",
    "parse_date",
    "parse_items",
    "parse_merchant",
    "parse_receipt",
    "parse_receipt_with_sources",
    "parse_total",
    "parse_date_with_source",
    "parse_total_with_source",
    "split_lines",
]


