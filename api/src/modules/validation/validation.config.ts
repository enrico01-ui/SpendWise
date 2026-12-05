// Accepted difference (rupiah) between the item sum and the receipt total.
// Covers rounding to the nearest 100 (at most 50 off). Discounts, PPN and
// service charges are deliberately not tolerated in v1; see docs/NOTES.md.
export const TOTAL_ITEMS_ROUNDING_TOLERANCE = 100;

// Receipts older than this many days get a warning (SPEC default: two years).
export const MAXIMUM_AGE_DAYS = 730;

// Totals above this many rupiah get a warning.
export const MAXIMUM_TOTAL = 50_000_000;

// A purchase date is stored as midnight UTC. Without a margin, a receipt dated
// "today" in Indonesia (UTC+7 to UTC+9) looks like the future for up to nine
// hours. A date must be later than now plus this margin to count as future.
export const FUTURE_TOLERANCE_HOURS = 9;

// Fields with OCR confidence below this get a warning. Configurable; 0.5 is
// provisional and not yet shown to be well calibrated (docs/NOTES.md).
export const CONFIDENCE_THRESHOLD = 0.5;
