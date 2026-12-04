import type { ValidationRule } from "../validation.types.js";

/** TODO: Warn when a purchase date is older than the configured maximum age. */
export const dateTooOldRule: ValidationRule = (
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
