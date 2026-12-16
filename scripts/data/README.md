# CORD data import

This folder contains local scripts for importing the CORD v2 evaluation subset.
These dependencies are not used by the API or OCR container.

## Windows PowerShell setup

From the repository root:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r scripts/data/requirements.txt
python -m pip install -r scripts/data/requirements-dev.txt
```

Run the importer:

```powershell
python scripts/data/import_cord.py --count 25 --dev 15 --test 10 --seed 42 --out data
```

`--dev` plus `--test` must equal `--count`. The first run downloads CORD into
`data/.hf-cache`; check the download size on a metered connection.

To create a second batch, use `--force-new-batch`. The importer excludes rows already
listed in `data/cord_provenance.csv` and continues Cord image numbering.

Always verify imported totals against the source receipt image. CORD attribution
must remain in `docs/DATASETS.md`.

## Category labels (F4.5)

`export_category_candidates.py` prepares `data/category_labels.csv` for the category
classifier. It does not label anything for you.

```powershell
# 1. Write unlabeled candidates (CORD item names plus your merchant names).
#    Uses the cache in data/.hf-cache and never downloads. Refuses to overwrite.
python scripts/data/export_category_candidates.py draft --items 300 --seed 42

# 2. Open data/category_labels_draft.csv, fill the category column yourself
#    (exact names, see the list the script prints), delete rows you cannot label,
#    add typed rows for thin categories with source = typed, and save the result
#    as data/category_labels.csv (CSV UTF-8, comma delimited).

# 3. Validate before training.
python scripts/data/export_category_candidates.py check
```

Do not label by running the keyword categorizer, and do not edit the keyword lists
after you have seen baseline or model results. Report rows with `source = typed` in
the evaluation, because typed text tends to contain the keywords you wrote.
