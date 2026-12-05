import { MAXIMUM_TOTAL } from "../validation.config.js";
import type { ValidationRule } from "../validation.types.js";

/** Warning when a non-null total exceeds the configured maximum. */
export const totalTooLargeRule: ValidationRule = (
  receipt,
  _items,
  _ocrFields,
  _now,
) => {
  void _items;
  void _ocrFields;
  void _now;
  if (receipt.totalAmount === null || receipt.totalAmount <= MAXIMUM_TOTAL) {
    return [];
  }
  return [
    {
      code: "TOTAL_TOO_LARGE",
      field: "totalAmount",
      message: `Total is above the maximum of ${MAXIMUM_TOTAL}`,
      severity: "warning",
    },
  ];
};
