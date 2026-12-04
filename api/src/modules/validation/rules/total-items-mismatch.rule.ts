import type { ValidationRule } from "../validation.types.js";

/** TODO: Compare the item total with the receipt total within the tolerance. */
export const totalItemsMismatchRule: ValidationRule = (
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
