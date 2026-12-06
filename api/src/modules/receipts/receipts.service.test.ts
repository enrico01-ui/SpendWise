import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  receipt: {
    findFirst: vi.fn(),
    update: vi.fn(),
  },
  correction: {
    createMany: vi.fn(),
  },
  receiptItem: {
    deleteMany: vi.fn(),
    create: vi.fn(),
  },
  $transaction: vi.fn(),
}));

const validation = vi.hoisted(() => ({
  validateReceipt: vi.fn(),
}));

vi.mock("../../database/prisma.js", () => ({ prisma }));
vi.mock("../validation/validation.service.js", () => validation);

import {
  confirmReceipt,
  getReceipt,
  reprocessReceipt,
  replaceReceiptItems,
  updateReceipt,
} from "./receipts.service.js";

describe("getReceipt validation warnings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(
      (operation: (transaction: typeof prisma) => Promise<unknown>) =>
        operation(prisma),
    );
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
      ocrRuns: [{ engine: "tesseract", fields: ocrFields, durationMs: 120 }],
    });
    validation.validateReceipt.mockReturnValue(warnings);

    const receipt = await getReceipt("user-1", "receipt-1");

    expect(receipt.warnings).toEqual(warnings);
    expect(receipt).not.toHaveProperty("ocrRuns");
    expect(receipt.latestOcr).toEqual({
      engine: "tesseract",
      fields: ocrFields,
      durationMs: 120,
    });
    expect(receipt.duplicateOf).toBeNull();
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
        duplicateOf: {
          select: {
            id: true,
            imageHash: true,
            merchantName: true,
            purchaseDate: true,
            totalAmount: true,
          },
        },
        corrections: true,
        ocrRuns: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { engine: true, fields: true, durationMs: true },
        },
      },
    });
  });

  it("returns duplicate details and computes the reason on read", async () => {
    const duplicateOf = {
      id: "receipt-duplicate",
      imageHash: "0",
      merchantName: "SHOP",
      purchaseDate: new Date("2026-01-01T00:00:00.000Z"),
      totalAmount: 100,
    };
    prisma.receipt.findFirst.mockResolvedValue({
      id: "receipt-1",
      userId: "user-1",
      imageHash: "1",
      merchantName: "SHOP",
      purchaseDate: duplicateOf.purchaseDate,
      totalAmount: 100,
      items: [],
      duplicateOf,
      corrections: [],
      ocrRuns: [],
    });
    validation.validateReceipt.mockReturnValue([]);

    const receipt = await getReceipt("user-1", "receipt-1");

    expect(receipt.duplicateOf).toEqual({
      id: "receipt-duplicate",
      merchantName: "SHOP",
      purchaseDate: duplicateOf.purchaseDate,
      totalAmount: 100,
      reason: "image",
    });
  });

  it("records corrections using the latest OCR values or the previous values", async () => {
    prisma.receipt.findFirst.mockResolvedValue({
      id: "receipt-1",
      userId: "user-1",
      status: "NEEDS_REVIEW",
      merchantName: "Previous shop",
      purchaseDate: null,
      totalAmount: 1000,
      categoryId: 7,
      ocrRuns: [
        {
          fields: {
            merchant: { value: "OCR shop", confidence: 0.9 },
            total: { value: 900, confidence: 0.8 },
          },
        },
      ],
    });
    prisma.receipt.update.mockResolvedValue({
      id: "receipt-1",
      merchantName: "Corrected shop",
      totalAmount: 1200,
      categoryId: 2,
    });
    prisma.correction.createMany.mockResolvedValue({ count: 3 });

    await updateReceipt("user-1", "receipt-1", {
      merchantName: "Corrected shop",
      totalAmount: 1200,
      categoryId: 2,
    });

    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(prisma.receipt.update).toHaveBeenCalledWith({
      where: { id: "receipt-1" },
      data: {
        merchantName: "Corrected shop",
        totalAmount: 1200,
        categoryId: 2,
      },
    });
    expect(prisma.correction.createMany).toHaveBeenCalledWith({
      data: [
        {
          receiptId: "receipt-1",
          field: "merchantName",
          ocrValue: "OCR shop",
          correctedValue: "Corrected shop",
        },
        {
          receiptId: "receipt-1",
          field: "totalAmount",
          ocrValue: "900",
          correctedValue: "1200",
        },
        {
          receiptId: "receipt-1",
          field: "categoryId",
          ocrValue: "7",
          correctedValue: "2",
        },
      ],
    });
  });

  it("rejects edits to a confirmed receipt", async () => {
    prisma.receipt.findFirst.mockResolvedValue({
      status: "CONFIRMED",
      ocrRuns: [],
    });

    await expect(
      updateReceipt("user-1", "receipt-1", { merchantName: "New shop" }),
    ).rejects.toMatchObject({ status: 409, code: "RECEIPT_NOT_EDITABLE" });
    expect(prisma.receipt.update).not.toHaveBeenCalled();
  });

  it("performs item deletion and recreation within the same transaction", async () => {
    prisma.receipt.findFirst.mockResolvedValue({
      status: "NEEDS_REVIEW",
      ocrRuns: [],
    });
    prisma.receiptItem.deleteMany.mockResolvedValue({ count: 1 });
    prisma.receiptItem.create.mockResolvedValue({
      id: "new-item",
      name: "Coffee",
      lineTotal: 5000,
    });

    const result = await replaceReceiptItems("user-1", "receipt-1", {
      items: [{ name: "Coffee", qty: 1, lineTotal: 5000 }],
    });

    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(prisma.receiptItem.deleteMany).toHaveBeenCalledWith({
      where: { receiptId: "receipt-1" },
    });
    expect(prisma.receiptItem.create).toHaveBeenCalledWith({
      data: {
        name: "Coffee",
        qty: 1,
        lineTotal: 5000,
        receiptId: "receipt-1",
      },
    });
    expect(result.items).toHaveLength(1);
  });

  it("does not confirm when validation contains an error", async () => {
    prisma.receipt.findFirst.mockResolvedValue({
      status: "NEEDS_REVIEW",
      merchantName: "Shop",
      purchaseDate: null,
      totalAmount: 1000,
      items: [],
      ocrRuns: [],
    });
    const errors = [
      {
        code: "TOTAL_NON_POSITIVE",
        field: "totalAmount",
        message: "Invalid total",
        severity: "error",
      },
    ];
    validation.validateReceipt.mockReturnValue(errors);

    await expect(confirmReceipt("user-1", "receipt-1")).rejects.toMatchObject({
      status: 422,
      details: { warnings: errors },
    });
    expect(prisma.receipt.update).not.toHaveBeenCalled();
  });

  it("confirms when validation contains warnings only", async () => {
    prisma.receipt.findFirst.mockResolvedValue({
      status: "NEEDS_REVIEW",
      merchantName: "Shop",
      purchaseDate: null,
      totalAmount: 1000,
      items: [],
      ocrRuns: [],
    });
    validation.validateReceipt.mockReturnValue([
      {
        code: "MERCHANT_EMPTY",
        field: "merchantName",
        message: "Merchant not verified",
        severity: "warning",
      },
    ]);
    prisma.receipt.update.mockResolvedValue({
      id: "receipt-1",
      status: "CONFIRMED",
    });

    await confirmReceipt("user-1", "receipt-1");

    expect(prisma.receipt.update).toHaveBeenCalledOnce();
    expect(prisma.receipt.update.mock.calls[0]?.[0]).toMatchObject({
      where: { id: "receipt-1" },
      data: { status: "CONFIRMED" },
    });
  });

  it("resets processing state and stores reprocess overrides", async () => {
    prisma.receipt.findFirst.mockResolvedValue({
      id: "receipt-1",
      status: "FAILED",
    });
    prisma.receipt.update.mockResolvedValue({
      id: "receipt-1",
      status: "UPLOADED",
    });

    await reprocessReceipt("user-1", "receipt-1", {
      engine: "tesseract",
      preprocess: { grayscale: { enabled: true } },
    });

    expect(prisma.receipt.update).toHaveBeenCalledWith({
      where: { id: "receipt-1" },
      data: {
        status: "UPLOADED",
        processingAttempts: 0,
        nextAttemptAt: null,
        lastError: null,
        processingOverride: {
          engine: "tesseract",
          preprocess: { grayscale: { enabled: true } },
        },
      },
      select: { id: true, status: true },
    });
  });
});

describe("user scoping", () => {
  const notFound = { status: 404, code: "RECEIPT_NOT_FOUND" };
  const scopedWhere = {
    id: "receipt-1",
    userId: "user-1",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(
      (operation: (transaction: typeof prisma) => Promise<unknown>) =>
        operation(prisma),
    );
    prisma.receipt.findFirst.mockResolvedValue(null);
  });

  it("looks a receipt up by id and user and returns 404 when nothing matches", async () => {
    await expect(getReceipt("user-1", "receipt-1")).rejects.toMatchObject(
      notFound,
    );
    expect(prisma.receipt.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: scopedWhere,
      }),
    );
  });

  it("does not change a receipt that is not found for the user", async () => {
    await expect(
      updateReceipt("user-1", "receipt-1", { merchantName: "Other shop" }),
    ).rejects.toMatchObject(notFound);
    await expect(
      replaceReceiptItems("user-1", "receipt-1", { items: [] }),
    ).rejects.toMatchObject(notFound);
    await expect(confirmReceipt("user-1", "receipt-1")).rejects.toMatchObject(
      notFound,
    );
    await expect(
      reprocessReceipt("user-1", "receipt-1", {}),
    ).rejects.toMatchObject(notFound);

    expect(prisma.receipt.findFirst).toHaveBeenCalledTimes(4);
    for (const call of prisma.receipt.findFirst.mock.calls) {
      expect(call[0]).toMatchObject({
        where: scopedWhere,
      });
    }
    expect(prisma.receipt.update).not.toHaveBeenCalled();
    expect(prisma.correction.createMany).not.toHaveBeenCalled();
    expect(prisma.receiptItem.deleteMany).not.toHaveBeenCalled();
  });
});
