# Evaluation

## Dataset

The OCR evaluation contains 50 receipt images: 25 own-receipt photos and a
deterministic 25-image subset of CORD, a public receipt
dataset licensed under CC BY 4.0. The current split has 30 development receipts
(15 from each source) and 20 test receipts (10 from each source). The own
receipts are printed Indonesian-rupiah receipts with varied lighting, angles,
creases, shadows, partial occlusion, and point-of-sale layouts; own-receipt
dates span 2017-2026. Dataset details and anonymization are recorded in
[DATASETS.md](./DATASETS.md).

Ground truth is stored in `data/ground_truth.csv` and follows
[LABELING.md](./LABELING.md): labels are taken from the receipt, not OCR output;
dates use the transaction date in ISO format; totals are the final payable
amount as integer rupiah; and merchant names use the printed brand name.
Unlabeled fields are excluded from that field's metric. All 50 receipts have a
total label, while the current reports use 25 date labels and 23 merchant
labels. No receipts currently have `full_text` labels.

## Method

The OCR metrics compare total and date by exact match. Merchant names are
uppercased and whitespace-normalized, then counted correct at a similarity
threshold of 0.8. Empty ground-truth fields are skipped. The report also records
median processing time per receipt.

The final Tesseract comparison runs `none` against `x5-no-resize-no-crop` on
the test split. The x5 preset applies grayscale, denoising, deskew with
`BORDER_REPLICATE`, and adaptive thresholding; it does not resize or crop.
Earlier preprocessing and parser comparisons use the development split. The
PaddleOCR rows labeled `*-rows` were run after grouping text boxes into visual
lines; earlier PaddleOCR runs used a different line layout.

Duplicate detection uses 23 labeled pairs (10 duplicates and 13 non-duplicates)
and reports precision, recall, F1, and confusion counts. The rule and dataset
construction are described in [DUPLICATE_DECISION.md](./DUPLICATE_DECISION.md).
The category-method table is not populated because no category JSON report was
provided.

<!-- BEGIN:tables -->
### Preprocessing ablation (dev)

| Label | Preset | Engine | Split | Receipts | Total accuracy | Date accuracy | Merchant accuracy | Median seconds/receipt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| none | none | tesseract | dev | 30 | 36.7% | 40.0% | 46.2% | 1.695 |
| tesseract-none | none | tesseract | dev | 30 | 36.7% | 40.0% | 46.2% | 1.160 |
| paddleocr-none | none | paddleocr | dev | 30 | 0.0% | 53.3% | 53.8% | 3.290 |
| paddleocr-none-rows | none | paddleocr | dev | 30 | 73.3% | 53.3% | 61.5% | 3.523 |
| p1-resize | p1-resize | tesseract | dev | 30 | 23.3% | 26.7% | 53.8% | 2.340 |
| p2-grayscale | p2-grayscale | tesseract | dev | 30 | 26.7% | 33.3% | 30.8% | 1.783 |
| p3-denoise | p3-denoise | tesseract | dev | 30 | 36.7% | 33.3% | 38.5% | 1.523 |
| p4-crop | p4-crop | tesseract | dev | 30 | 40.0% | 26.7% | 7.7% | 1.659 |
| p5-deskew | p5-deskew | tesseract | dev | 30 | 20.0% | 20.0% | 15.4% | 1.455 |
| p6-threshold | p6-threshold | tesseract | dev | 30 | 33.3% | 40.0% | 30.8% | 1.678 |
| x2-p6-no-deskew | x2-p6-no-deskew | tesseract | dev | 30 | 33.3% | 20.0% | 23.1% | 1.726 |
| x3-p6-no-crop | x3-p6-no-crop | tesseract | dev | 30 | 40.0% | 46.7% | 53.8% | 1.985 |
| x5-no-resize-no-crop | x5-no-resize-no-crop | tesseract | dev | 30 | 40.0% | 40.0% | 38.5% | 1.843 |
| tesseract-x5 | x5-no-resize-no-crop | tesseract | dev | 30 | 40.0% | 40.0% | 38.5% | 1.010 |
| paddleocr-x5 | x5-no-resize-no-crop | paddleocr | dev | 30 | 0.0% | 46.7% | 46.2% | 3.174 |
| paddleocr-x5-rows | x5-no-resize-no-crop | paddleocr | dev | 30 | 63.3% | 46.7% | 61.5% | 4.908 |

### Engine comparison

| Label | Preset | Engine | Split | Receipts | Total accuracy | Date accuracy | Merchant accuracy | Median seconds/receipt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| none | none | tesseract | dev | 30 | 36.7% | 40.0% | 46.2% | 1.695 |
| p1-resize | p1-resize | tesseract | dev | 30 | 23.3% | 26.7% | 53.8% | 2.340 |
| p2-grayscale | p2-grayscale | tesseract | dev | 30 | 26.7% | 33.3% | 30.8% | 1.783 |
| p3-denoise | p3-denoise | tesseract | dev | 30 | 36.7% | 33.3% | 38.5% | 1.523 |
| p4-crop | p4-crop | tesseract | dev | 30 | 40.0% | 26.7% | 7.7% | 1.659 |
| p5-deskew | p5-deskew | tesseract | dev | 30 | 20.0% | 20.0% | 15.4% | 1.455 |
| p6-threshold | p6-threshold | tesseract | dev | 30 | 33.3% | 40.0% | 30.8% | 1.678 |
| x2-p6-no-deskew | x2-p6-no-deskew | tesseract | dev | 30 | 33.3% | 20.0% | 23.1% | 1.726 |
| x3-p6-no-crop | x3-p6-no-crop | tesseract | dev | 30 | 40.0% | 46.7% | 53.8% | 1.985 |
| x5-no-resize-no-crop | x5-no-resize-no-crop | tesseract | dev | 30 | 40.0% | 40.0% | 38.5% | 1.843 |
| tesseract-none | none | tesseract | dev | 30 | 36.7% | 40.0% | 46.2% | 1.160 |
| tesseract-x5 | x5-no-resize-no-crop | tesseract | dev | 30 | 40.0% | 40.0% | 38.5% | 1.010 |
| paddleocr-none | none | paddleocr | dev | 30 | 0.0% | 53.3% | 53.8% | 3.290 |
| paddleocr-x5 | x5-no-resize-no-crop | paddleocr | dev | 30 | 0.0% | 46.7% | 46.2% | 3.174 |
| paddleocr-x5-rows | x5-no-resize-no-crop | paddleocr | dev | 30 | 63.3% | 46.7% | 61.5% | 4.908 |
| paddleocr-none-rows | none | paddleocr | dev | 30 | 73.3% | 53.3% | 61.5% | 3.523 |
| final-test-none | none | tesseract | test | 20 | 20.0% | 30.0% | 20.0% | 1.210 |
| final-test-x5 | x5-no-resize-no-crop | tesseract | test | 20 | 35.0% | 60.0% | 30.0% | 1.342 |

### Parser results

| Label | Engine | Split | Receipts | Total accuracy | Date accuracy | Merchant accuracy |
| --- | --- | --- | --- | --- | --- | --- |
| parser-total | tesseract | dev | 30 | 30.0% | 0.0% | 0.0% |
| parser-total-2 | tesseract | dev | 30 | 36.7% | 0.0% | 0.0% |
| parser-date | tesseract | dev | 30 | 36.7% | 40.0% | 0.0% |
| parser-merchant | tesseract | dev | 30 | 36.7% | 40.0% | 46.2% |

### Duplicate detection

| Label | Pairs | Precision | Recall | F1 | TP | FP | TN | FN |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| duplicate-evaluation-2026-12-05T17-58-44-921Z | 23 | 90.9% | 100.0% | 95.2% | 10 | 1 | 12 | 0 |

### Category methods

| Report | Method | Split | Rows | Accuracy | Macro-F1 |
| --- | --- | --- | --- | --- | --- |
| No category JSON reports supplied | - | - | - | - | - |

### Final configuration: dev and test

| Preset | Engine | Dev report | Test report | Total dev | Total test | Date dev | Date test | Merchant dev | Merchant test |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| none | tesseract | tesseract-none | final-test-none | 36.7% | 20.0% | 40.0% | 30.0% | 46.2% | 20.0% |
| x5-no-resize-no-crop | tesseract | tesseract-x5 | final-test-x5 | 40.0% | 35.0% | 40.0% | 60.0% | 38.5% | 30.0% |
<!-- END:tables -->

## Error analysis

On the final test comparison, x5 got 7/20 totals correct versus 4/20 for
`none`; date accuracy was 6/10 versus 3/10, and merchant accuracy was 3/10
versus 2/10. This is a gain of three correctly read totals, three dates, and
one merchant for x5, but substantial errors remain. In the x5 error report,
11 of 13 incorrect totals and all four incorrect dates are empty predictions;
two of seven incorrect merchants are empty. The `none` run also has many empty
predictions (15 of 16 incorrect totals and 6 of 7 incorrect dates). The
remaining errors include incorrect, non-empty readings as well as missing
fields.

For x5, total accuracy moves from 40.0% on dev to 35.0% on test, while merchant
accuracy moves from 38.5% to 30.0%. Date accuracy is 40.0% on dev and 60.0% on
test. The test date and merchant metrics each use only 10 labeled receipts,
so a single receipt changes either percentage by 10 points. These results
should be read as a small-sample comparison, not evidence of a stable
improvement.

## Limitations

- The test set contains only 20 receipts. Date and merchant metrics each use
  10 labels; small changes in the number of correct receipts produce large
  percentage-point shifts.
- Character error rate is unavailable: the current ground truth has no
  `full_text` transcriptions.
- The repository does not record completed verification of the own-receipt
  labels against the original receipts. The experiment log says those labels
  were initially produced from photos by Claude and were still awaiting
  verification. The own-receipt source and collection terms are also still
  undocumented in [DATASETS.md](./DATASETS.md).
- Test-set independence is uncertain. [NOTES.md](./NOTES.md) records an
  earlier CORD-only test run and a later split change after parser test cases
  used own receipts. This history conflicts with the labeling guide's statement
  that the split was assigned before any OCR results were seen.
- The preprocessing table combines experiments from different code states,
  including a deskew border-mode correction. The PaddleOCR comparison also
  includes runs from before and after text-box line grouping. Treat these
  tables as experiment history, not as one fully controlled comparison.
- Duplicate detection was measured on only 23 pairs. The duplicate variants
  and hard negatives are simulated, and the field labels are clean rather than
  OCR outputs; the result does not establish production performance.
- The category-method table remains empty until category results are available
  as JSON reports.
