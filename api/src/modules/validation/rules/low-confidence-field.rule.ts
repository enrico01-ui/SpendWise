import { CONFIDENCE_THRESHOLD } from "../validation.config.js";
import type { ValidationRule } from "../validation.types.js";
import type { Warning } from "../validation.service.js";

const FIELDS = [
  ["merchant", "merchantName"],
  ["date", "purchaseDate"],
  ["total", "totalAmount"],
] as const satisfies readonly (readonly [
  "merchant" | "date" | "total",
  string,
])[];

/**
 * Warning for each of merchant, date and total that has a value and an OCR
 * confidence below the threshold. Fields without a value or without a
 * confidence are skipped; item confidence is not calibrated and is not used.
 */
export const lowConfidenceFieldRule: ValidationRule = (
  _receipt,
  _items,
  ocrFields,
  _now,
) => {
  void _receipt;
  void _items;
  void _now;
  if (!ocrFields) return [];
  const warnings: Warning[] = [];
  for (const [ocrName, receiptField] of FIELDS) {
    const field = ocrFields[ocrName];
    if (!field || field.value === null || field.value === "") continue;
    if (field.confidence === null) continue;
    if (field.confidence >= CONFIDENCE_THRESHOLD) continue;
    warnings.push({
      code: "LOW_CONFIDENCE_FIELD",
      field: receiptField,
      message: `OCR confidence for ${receiptField} is low; please check it`,
      severity: "warning",
    });
  }
  return warnings;
};
