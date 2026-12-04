import type {
  OcrFields,
  ValidationItem,
  ValidationReceipt,
  ValidationRule,
} from "./validation.types.js";
import { dateInFutureRule } from "./rules/date-in-future.rule.js";
import { dateTooOldRule } from "./rules/date-too-old.rule.js";
import { lowConfidenceFieldRule } from "./rules/low-confidence-field.rule.js";
import { merchantEmptyRule } from "./rules/merchant-empty.rule.js";
import { totalItemsMismatchRule } from "./rules/total-items-mismatch.rule.js";
import { totalNonPositiveRule } from "./rules/total-non-positive.rule.js";
import { totalTooLargeRule } from "./rules/total-too-large.rule.js";

export type Warning = {
  code: string;
  field: string;
  message: string;
  severity: "error" | "warning";
};

const RULES: readonly ValidationRule[] = [
  totalItemsMismatchRule,
  dateInFutureRule,
  dateTooOldRule,
  totalNonPositiveRule,
  totalTooLargeRule,
  merchantEmptyRule,
  lowConfidenceFieldRule,
];

export const validateReceipt = (
  receipt: ValidationReceipt,
  items: readonly ValidationItem[],
  ocrFields?: OcrFields,
): Warning[] => {
  const now = new Date();
  return RULES.flatMap((rule) => rule(receipt, items, ocrFields, now));
};
