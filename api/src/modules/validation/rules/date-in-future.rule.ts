import type { ValidationRule } from "../validation.types.js";

/** TODO: Warn when a non-null purchase date is later than `now`. */
export const dateInFutureRule: ValidationRule = (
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
