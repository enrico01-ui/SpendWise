import type { ValidationRule } from "../validation.types.js";

/** TODO: Error for a non-positive or missing receipt total. */
export const totalNonPositiveRule: ValidationRule = (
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
