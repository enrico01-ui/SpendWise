export type ReceiptStatus =
  "UPLOADED" | "PROCESSING" | "NEEDS_REVIEW" | "CONFIRMED" | "FAILED";

export type Receipt = {
  id: string;
  status: ReceiptStatus;
  merchantName?: string | null;
  purchaseDate?: string | null;
  totalAmount?: number | null;
  categoryId?: number | null;
  rawText?: string | null;
  createdAt: string;
  updatedAt: string;
  items?: ReceiptItem[];
  [key: string]: unknown;
};

export type ReceiptItem = {
  id: string;
  name: string;
  qty: number;
  unitPrice?: number | null;
  lineTotal: number;
  categoryId?: number | null;
};

export type ReceiptWarning = {
  code: string;
  field: string;
  message: string;
  severity: "error" | "warning";
};

export type OcrConfidenceField = {
  value: string | number | null;
  confidence: number | null;
};

export type ReceiptReview = Receipt & {
  categoryId: number | null;
  items: ReceiptItem[];
  warnings: ReceiptWarning[];
  duplicateOf: {
    id: string;
    merchantName: string | null;
    purchaseDate: string | null;
    totalAmount: number | null;
    reason: "image" | "fields" | null;
  } | null;
  latestOcr: {
    engine: string;
    fields: {
      merchant?: OcrConfidenceField;
      date?: OcrConfidenceField;
      total?: OcrConfidenceField;
      items?: Array<{ confidence: number }>;
    };
    durationMs: number;
  } | null;
};

export type Category = {
  id: number;
  name: string;
};
