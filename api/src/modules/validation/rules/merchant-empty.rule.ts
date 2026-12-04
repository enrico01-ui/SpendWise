import type { ValidationRule } from "../validation.types.js";

/** TODO: Warn when the merchant name is null or empty. */
export const merchantEmptyRule: ValidationRule = (
  _receipt,
  _items,
  _ocrFields,
  _now,
) => {
  void _receipt;
  void _items;
  void _ocrFields;
  void _now;
  return [];
};
