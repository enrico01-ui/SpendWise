import type { Warning } from "./validation.service.js";

export type ValidationReceipt = {
  merchantName: string | null;
  purchaseDate: Date | null;
  totalAmount: number | null;
};

export type ValidationItem = {
  lineTotal: number;
};

export type OcrField = {
  value: string | number | null;
  confidence: number | null;
};

export type OcrFields = {
  merchant?: OcrField;
  date?: OcrField;
  total?: OcrField;
  items?: readonly { confidence: number }[];
};

export type ValidationRule = (
  receipt: ValidationReceipt,
  items: readonly ValidationItem[],
  ocrFields: OcrFields | undefined,
  now: Date,
) => Warning[];
