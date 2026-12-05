import type { ValidationRule } from "../validation.types.js";

/** Warning when the merchant name is null, empty, or only whitespace. */
export const merchantEmptyRule: ValidationRule = (
  receipt,
  _items,
  _ocrFields,
  _now,
) => {
  void _items;
  void _ocrFields;
  void _now;
  if (receipt.merchantName !== null && receipt.merchantName.trim() !== "") {
    return [];
  }
  return [
    {
      code: "MERCHANT_EMPTY",
      field: "merchantName",
      message: "Merchant name is empty",
      severity: "warning",
    },
  ];
};
