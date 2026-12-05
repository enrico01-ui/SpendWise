import { MAXIMUM_AGE_DAYS } from "../validation.config.js";
import type { ValidationRule } from "../validation.types.js";

const DAY_MS = 86_400_000;

/**
 * Warning when the purchase date is older than the maximum age. The boundary
 * is computed in milliseconds, so a date exactly at the boundary is allowed.
 * A null date is not checked.
 */
export const dateTooOldRule: ValidationRule = (
  receipt,
  _items,
  _ocrFields,
  now,
) => {
  void _items;
  void _ocrFields;
  if (receipt.purchaseDate === null) return [];
  const boundary = now.getTime() - MAXIMUM_AGE_DAYS * DAY_MS;
  if (receipt.purchaseDate.getTime() >= boundary) return [];
  return [
    {
      code: "DATE_TOO_OLD",
      field: "purchaseDate",
      message: `Purchase date is more than ${MAXIMUM_AGE_DAYS} days old`,
      severity: "warning",
    },
  ];
};
