import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  receipt: {
    findFirst: vi.fn(),
  },
}));

const validation = vi.hoisted(() => ({
  validateReceipt: vi.fn(),
}));

vi.mock("../../database/prisma.js", () => ({ prisma }));
vi.mock("../validation/validation.service.js", () => validation);

import { getReceipt } from "./receipts.service.js";

describe("getReceipt validation warnings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calculates warnings from the receipt, its items, and latest OCR fields", async () => {
    const purchaseDate = new Date("2026-01-08T00:00:00.000Z");
    const items = [{ id: "item-1", lineTotal: 1_000 }];
    const ocrFields = {
      merchant: { value: "SHOP", confidence: 0.9 },
      date: { value: "2026-01-08", confidence: 0.8 },
      total: { value: 1_000, confidence: 0.7 },
      items: [],
    };
    const warnings = [
      {
        code: "TOTAL_ITEMS_MISMATCH",
        field: "totalAmount",
        message: "Test warning",
        severity: "error",
      },
    ];
    prisma.receipt.findFirst.mockResolvedValue({
      id: "receipt-1",
      userId: "user-1",
      merchantName: "SHOP",
      purchaseDate,
      totalAmount: 1_000,
      items,
      duplicateOf: null,
      corrections: [],
      ocrRuns: [{ fields: ocrFields }],
    });
    validation.validateReceipt.mockReturnValue(warnings);

    const receipt = await getReceipt("user-1", "receipt-1");

    expect(receipt.warnings).toEqual(warnings);
    expect(receipt).not.toHaveProperty("ocrRuns");
    expect(validation.validateReceipt).toHaveBeenCalledWith(
      { merchantName: "SHOP", purchaseDate, totalAmount: 1_000 },
      items,
      {
        merchant: ocrFields.merchant,
        date: ocrFields.date,
        total: ocrFields.total,
      },
    );
    expect(prisma.receipt.findFirst).toHaveBeenCalledWith({
      where: { id: "receipt-1", userId: "user-1" },
      include: {
        items: true,
        duplicateOf: true,
        corrections: true,
        ocrRuns: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { fields: true },
        },
      },
    });
  });
});
