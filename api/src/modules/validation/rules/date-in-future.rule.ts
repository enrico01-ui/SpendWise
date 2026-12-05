import { FUTURE_TOLERANCE_HOURS } from "../validation.config.js";
import type { ValidationRule } from "../validation.types.js";

const HOUR_MS = 3_600_000;

/**
 * Error when the purchase date is later than `now` plus a time-zone margin.
 * Dates are stored as midnight UTC, so the margin stops a receipt dated today
 * in Indonesia from being flagged. A null date is not checked.
 */
export const dateInFutureRule: ValidationRule = (
  receipt,
  _items,
  _ocrFields,
  now,
) => {
  void _items;
  void _ocrFields;
  if (receipt.purchaseDate === null) return [];
  const limit = now.getTime() + FUTURE_TOLERANCE_HOURS * HOUR_MS;
  if (receipt.purchaseDate.getTime() <= limit) return [];
  return [
    {
      code: "DATE_IN_FUTURE",
      field: "purchaseDate",
      message: "Purchase date is in the future",
      severity: "error",
    },
  ];
};
