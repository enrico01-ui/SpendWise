import type { ValidationRule } from "../validation.types.js";

/** TODO: Warn for populated merchant, date, or total fields below threshold. */
export const lowConfidenceFieldRule: ValidationRule = (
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
