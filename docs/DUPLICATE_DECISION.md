# Duplicate detection: evaluation and decision

## Data

- 23 labeled pairs in `data/duplicate_pairs.csv` (10 duplicates, 13 not).
- Originals are real receipts from `data/receipts/` (dev split only).
- Duplicate photos (`dup_*.jpg`) are **simulated** from the originals with
  `scripts/make_duplicate_variants.py` (lighting, crop, tilt, compression,
  screenshot bars). They are not real retakes.
- Hardest negatives (`hn01` to `hn03`) are **synthetic** receipts rendered by
  `scripts/make_hard_negatives.py`: same merchant and date, same or almost the
  same total, different items, time and receipt number.
- Merchant, date and total in the CSV are clean labels, not OCR output. Three
  duplicates have a hand-edited merchant (`INDOMAR3T`, `MIE GACOAM`,
  `RAZZ C0FFEE NONGKI`) to imitate OCR misreads.

## Known limitations

1. `hn01` (same merchant, date and total, different receipt) matches every
   stage like a true duplicate. No rule that catches all duplicates can avoid
   flagging it; the cost is one Keep click because duplicates are flagged, not
   blocked.
2. The image stage is weak against crops (`r012`: distance 34, above every real
   non-duplicate, whose minimum is 26). The gap between the largest accepted
   duplicate and the smallest real non-duplicate is only a few bits, and it
   depends on the simulated variants.
3. Fields are clean labels, so the fields stage looks better here than it will
   with OCR output. The image stage does not depend on OCR, but this evaluation
   cannot show that advantage.
4. Date and total are always exactly equal for duplicates in this data, so
   tolerances for them cannot be learned from it.
5. Synthetic receipts share one layout, so their hashes are close together;
   this probably overstates image-stage false positives.
6. 23 pairs with a 10/13 split: one pair moves a metric by 4 to 10 points, and
   real duplicates are far rarer than 10/23, so real precision will be lower.
7. A receipt that was never kept is checked again every time it is reprocessed,
   so it can be flagged against a receipt that was uploaded after it, and two
   receipts can end up pointing at each other. Pressing Keep sets
   `duplicateReviewedAt` and stops this; it was verified manually across 9
   reprocesses of a kept receipt.

## Rules compared

Produced by `docker compose exec -T api npx tsx scripts/compare-duplicate-rules.ts`
from the saved scores of `scripts/eval-duplicates.ts` (merchant similarity
threshold 0.4 where fields are used).

| Rule | TP | FP | FN | TN | Precision | Recall | F1 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| image only, distance <= 24 | 9 | 3 | 1 | 10 | 75% | 90% | 82% |
| image only, distance <= 8 | 5 | 3 | 5 | 10 | 63% | 50% | 56% |
| image only, distance <= 1 | 3 | 0 | 7 | 13 | 100% | 30% | 46% |
| fields only | 10 | 1 | 0 | 12 | 91% | 100% | 95% |
| **fields OR image <= 1 (chosen)** | 10 | 1 | 0 | 12 | 91% | 100% | 95% |
| fields OR image <= 8 | 10 | 3 | 0 | 10 | 77% | 100% | 87% |
| fields AND image <= 24 | 9 | 1 | 1 | 12 | 90% | 90% | 90% |

## Chosen rule

**Fields OR strict image.** A receipt is flagged as a potential duplicate of
an existing one when at least one stage matches:

1. **Strict image match:** the pHash Hamming distance is at most **1**.
2. **Fields match:** merchant trigram similarity is at least **0.4**, the
   purchase dates differ by at most **0 days**, and the totals differ by at
   most **0**.

Thresholds live in `api/src/modules/duplicates/duplicates.config.ts` and the
rule is `decideDuplicate` in `duplicates.ts`. A missing score (no hash, or a
merchant, date or total that OCR could not read) means that stage cannot vote.
When both stages match, the reported reason is `image`, the stronger evidence.

Result on the 23 labeled pairs: 10 TP, 1 FP, 0 FN (precision 91%, recall
100%). The remaining false positive is `hn01`, which no rule that catches
every duplicate can avoid.

## Why

False negatives (duplicates passing as new transactions) cost more than false
positives in SpendWise. A missed duplicate silently inflates recorded expenses
and degrades every report built on them. A false flag costs the user one click
(Keep), because duplicates are flagged, not blocked or deleted. False positives
still matter: too many false banners teach users to press Keep without reading,
and then real duplicates get through anyway.

### Image stage

Image similarity is a high-confidence signal. At a distance of 0 to 1 it
produced no false positives in this data, but it found only 3 of 10 duplicates
(30% recall), so it cannot be the only stage. Looser distances trade precision
away quickly: at 8 the three synthetic look-alike receipts are flagged.

### Fields stage

Matching merchant, date and total found all 10 duplicates. This used clean
labels. Production fields come from OCR and rule-based parsing, which can
misread any of them, so this result must not be read as expected production
performance. The merchant threshold of 0.4 sits between the nearest data
points: misread duplicates score at least 0.54 and non-duplicates from other
merchants score at most 0.2. Date and total require an exact match because
the data cannot teach any tolerance.

### Why combine them

The two stages fail in different ways: fields depend on OCR, the image does
not. In this data the strict image stage adds nothing over fields alone (same
10 TP, 1 FP), so its value is **not proven here**. It is kept as a safety net
for receipts whose fields OCR cannot read, and that case is not measured yet.

### Accepted cost

`hn01` (two different receipts with the same merchant, date and total) is
flagged. The user sees the banner, compares both images, and presses Keep.

## Next steps

- Re-evaluate with fields extracted by the real OCR pipeline instead of clean
  labels, and with real retakes instead of simulated ones.
- Add real hard negatives (two genuine purchases at the same merchant on the
  same day with the same total).
- Revisit the date and total tolerances once OCR errors are measured.
