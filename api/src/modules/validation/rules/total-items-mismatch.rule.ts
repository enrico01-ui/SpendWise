import { TOTAL_ITEMS_ROUNDING_TOLERANCE } from "../validation.config.js";
import type { ValidationRule } from "../validation.types.js";

/**
 * Error when the item sum differs from the receipt total by more than the
 * rounding tolerance. Skipped when there are no items (the parser often misses
 * lines) or the total is null (reported by TOTAL_NON_POSITIVE).
 */
export const totalItemsMismatchRule: ValidationRule = (
  receipt,
  items,
  _ocrFields,
  _now,
) => {
  void _ocrFields;
  void _now;
  if (receipt.totalAmount === null || items.length === 0) return [];
  const itemSum = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const difference = Math.abs(itemSum - receipt.totalAmount);
  if (difference <= TOTAL_ITEMS_ROUNDING_TOLERANCE) return [];
  return [
    {
      code: "TOTAL_ITEMS_MISMATCH",
      field: "totalAmount",
      message: `Item total ${itemSum} does not match receipt total ${receipt.totalAmount}`,
      severity: "error",
    },
  ];
};
