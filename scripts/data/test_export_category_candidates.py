import csv
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))
import export_category_candidates as export


def test_menu_names_handles_list_dict_and_json_string():
    as_list = {"gt_parse": {"menu": [{"nm": " Nasi   Campur "}, {"nm": "Es Teh"}]}}
    as_dict = {"gt_parse": {"menu": {"nm": "Kopi Susu"}}}
    assert export.menu_names(as_list) == ["Nasi Campur", "Es Teh"]
    assert export.menu_names(json.dumps(as_dict)) == ["Kopi Susu"]


@pytest.mark.parametrize(
    "value",
    [None, "", "not json", {"gt_parse": None}, {"gt_parse": {"menu": "x"}}, {"gt_parse": {"menu": [{"nm": "12"}, {"nm": 5}, "x"]}}],
)
def test_menu_names_ignores_malformed_values(value):
    assert export.menu_names(value) == []


def test_dedupe_is_case_insensitive_and_keeps_first():
    assert export.dedupe(["Aqua", "AQUA", "Teh"]) == ["Aqua", "Teh"]


def test_sample_items_is_deterministic():
    names = [f"Item {chr(65 + number)}" for number in range(20)]
    assert export.sample_items(names, 5, seed=1) == export.sample_items(list(reversed(names)), 5, seed=1)
    assert len(export.sample_items(names, 5, seed=1)) == 5


def test_build_draft_rows_puts_merchants_first_without_duplicates():
    rows = export.build_draft_rows(["Nasi Goreng", "MIXUE"], ["Mixue"])
    assert rows == [["Mixue", "", "merchant"], ["Nasi Goreng", "", "cord-item"]]


def write_labels(path, rows, delimiter=","):
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle, delimiter=delimiter, lineterminator="\n")
        writer.writerow(["text", "category"])
        writer.writerows(rows)


def test_check_accepts_valid_file(tmp_path, capsys):
    path = tmp_path / "labels.csv"
    write_labels(path, [
        ["nasi", "Makanan & Minuman"], ["bensin", "Transportasi"], ["sabun", "Belanja Harian"],
        ["kopi", "Makanan & Minuman"], ["pertalite", "Transportasi"], ["tisu", "Belanja Harian"],
        ["obat", "Kesehatan"], ["obat batuk", "Kesehatan"], ["bioskop", "Hiburan"],
        ["tiket film", "Hiburan"], ["listrik", "Tagihan"], ["pulsa", "Tagihan"],
        ["lain", "Lainnya"], ["pajak", "Lainnya"],
    ])
    assert export.check_labels(path) == 0
    assert "Valid rows: 14" in capsys.readouterr().out


def test_check_reports_unknown_empty_duplicate_and_conflict(tmp_path, capsys):
    path = tmp_path / "labels.csv"
    write_labels(path, [
        ["nasi", "Makanan dan Minuman"],
        ["teh", ""],
        ["kopi", "Makanan & Minuman"],
        ["KOPI", "Makanan & Minuman"],
        ["kopi ", "Transportasi"],
    ])
    assert export.check_labels(path) == 1
    out = capsys.readouterr().out
    assert "unknown category 'Makanan dan Minuman'" in out
    assert "no category for 'teh'" in out
    assert "duplicate for 'KOPI'" in out
    assert "conflicting labels for 'kopi'" in out


def test_check_flags_categories_too_small_for_stratified_split(tmp_path, capsys):
    path = tmp_path / "labels.csv"
    write_labels(path, [["nasi", "Makanan & Minuman"], ["teh", "Makanan & Minuman"]])
    assert export.check_labels(path) == 1
    assert "Transportasi has fewer than 2 rows" in capsys.readouterr().out


def test_check_detects_semicolon_separated_excel_export(tmp_path, capsys):
    path = tmp_path / "labels.csv"
    write_labels(path, [["nasi", "Makanan & Minuman"]], delimiter=";")
    assert export.check_labels(path) == 1
    assert "';' as separator" in capsys.readouterr().out


def test_check_accepts_utf8_bom_and_extra_source_column(tmp_path):
    path = tmp_path / "labels.csv"
    rows = [["nasi", "Makanan & Minuman", "typed"]]
    for name in export.CATEGORIES[1:]:
        rows += [[f"{name} a", name, "typed"], [f"{name} b", name, "typed"]]
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(["text", "category", "source"])
        writer.writerows(rows)
        writer.writerow(["teh", "Makanan & Minuman", "typed"])
    assert export.check_labels(path) == 0


def test_draft_refuses_to_overwrite_existing_file(tmp_path):
    (tmp_path / "category_labels_draft.csv").write_text("text,category,source\n", encoding="utf-8")
    assert export.main(["draft", "--out", str(tmp_path)]) == 2
