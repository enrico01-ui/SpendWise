import pytest

from app.parser import ParsedItem, parse_items


def test_payment_and_total_lines_are_never_items() -> None:
    raw = "TOTAL 47.500\nTUNAI 50.000\nKEMBALI 2.500\nCASH 50,000\nCHANGE 2,500"
    assert parse_items(raw) == []


def test_tax_and_discount_lines_are_not_items() -> None:
    raw = "PPN 10% 4.500\nSERVICE 2 5.000\nDISKON 1 2.000\nPEMBULATAN 1 1.000"
    assert parse_items(raw) == []


def test_name_qty_total_with_unit_price_uses_last_amount_as_line_total() -> None:
    assert parse_items("GRNIER M.COOL FOAM5O 2 19900 39,800") == [
        ParsedItem(name="GRNIER M.COOL FOAM5O", qty=2, line_total=39800)
    ]


def test_qty_first_restaurant_rows() -> None:
    raw = "1 CHICKEN KATSU CURRY DON 55,000\n2 CHUKA TIDAKO 100,000"
    assert parse_items(raw) == [
        ParsedItem(name="CHICKEN KATSU CURRY DON", qty=1, line_total=55000),
        ParsedItem(name="CHUKA TIDAKO", qty=2, line_total=100000),
    ]


def test_name_on_the_line_above_the_quantity() -> None:
    raw = "FISH N CHIP\n2 x 58,000 116,000\nGRILLED CHICKEN\n1 X 70,000 70,000"
    assert parse_items(raw) == [
        ParsedItem(name="FISH N CHIP", qty=2, line_total=116000),
        ParsedItem(name="GRILLED CHICKEN", qty=1, line_total=70000),
    ]


def test_quantity_times_price_when_no_total_is_printed() -> None:
    assert parse_items("ICED LATTE 2 x 32.000") == [
        ParsedItem(name="ICED LATTE", qty=2, line_total=64000)
    ]


def test_ocr_spaces_inside_thousands_are_joined() -> None:
    assert parse_items("NUGGET 1 12. 000") == [
        ParsedItem(name="NUGGET", qty=1, line_total=12000)
    ]


def test_fuel_quantity_with_unit_price_on_next_line() -> None:
    raw = "SHELL SUPER 15.50 L\nHARGA 15.000/L\nTOTAL BAYAR 232.500"
    assert parse_items(raw) == [
        ParsedItem(name="SHELL SUPER", qty=15.5, line_total=232500)
    ]


@pytest.mark.parametrize(
    "raw",
    [
        "",
        "Jalan Raya 12\nTelp 021-555",
        "Atribut: Normal ice normal Sugar",
        "Total item: 15 Total Qty: 20",
        "12 3 4",
    ],
)
def test_text_without_item_rows_gives_empty_list(raw: str) -> None:
    assert parse_items(raw) == []


def test_unreadable_amount_skips_the_line_instead_of_guessing() -> None:
    assert parse_items("AYAM GORENG 1 12.34.567") == []
