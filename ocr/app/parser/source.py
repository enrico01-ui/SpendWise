from dataclasses import dataclass
from typing import Generic, TypeVar


T = TypeVar("T")


@dataclass(frozen=True)
class WordSpan:
    """Word-token range; a missing end selects through the end of the line."""

    line_index: int
    token_start: int
    token_end: int | None


@dataclass(frozen=True)
class FieldSource:
    spans: tuple[WordSpan, ...]
    format_valid: bool = True
    fallback: bool = False


@dataclass(frozen=True)
class LocatedValue(Generic[T]):
    value: T | None
    source: FieldSource | None


def word_span_for_chars(line_index: int, line: str, start: int, end: int) -> WordSpan:
    token_start: int | None = None
    token_end = 0
    cursor = 0
    for token_index, token in enumerate(line.split()):
        token_start_char = line.find(token, cursor)
        token_end_char = token_start_char + len(token)
        if token_start_char < end and token_end_char > start:
            if token_start is None:
                token_start = token_index
            token_end = token_index + 1
        cursor = token_end_char
    if token_start is None:
        return WordSpan(line_index, 0, 0)
    return WordSpan(line_index, token_start, token_end)
