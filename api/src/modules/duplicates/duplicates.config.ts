/**
 * Thresholds for the "fields OR strict image" duplicate rule.
 * See docs/DUPLICATE_DECISION.md for how they were chosen.
 */
export const duplicateThresholds = {
  /** Strict image stage: flag when the pHash Hamming distance is at most this. */
  imageHammingDistance: 1,
  /**
   * Fields stage: merchant trigram similarity must be at least this. On the 23
   * labeled pairs any value in (0.2, 0.538] gives the same result; 0.4 sits
   * between the nearest data points on both sides.
   */
  merchantSimilarity: 0.4,
  /** Fields stage: purchase dates may differ by at most this many days. */
  purchaseDateDifferenceDays: 0,
  /** Fields stage: totals may differ by at most this amount (IDR). */
  totalAmountDifference: 0,
};
