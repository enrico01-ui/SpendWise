import type { ValidationRule } from "../validation.types.js";

/**
 * Error when the total is missing (null) or not greater than zero. The total
 * is required, so a null total counts as missing.
 */
export const totalNonPositiveRule: ValidationRule = (
  receipt,
  _items,
  _ocrFields,
  _now,
) => {
  void _items;
  void _ocrFields;
  void _now;
  if (receipt.totalAmount === null) {
    return [
      {
        code: "TOTAL_NON_POSITIVE",
        field: "totalAmount",
        message: "Total is missing",
        severity: "error",
      },
    ];
  }
  if (receipt.totalAmount > 0) return [];
  return [
    {
      code: "TOTAL_NON_POSITIVE",
      field: "totalAmount",
      message: "Total must be greater than zero",
      severity: "error",
    },
  ];
};
