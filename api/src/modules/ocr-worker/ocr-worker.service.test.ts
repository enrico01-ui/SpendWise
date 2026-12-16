import type { PrismaClient } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OcrClient, OcrExtractResult } from "./ocr-client.js";
import { OcrWorkerService } from "./ocr-worker.service.js";

const validation = vi.hoisted(() => ({
  validateReceipt: vi.fn(),
}));
const duplicates = vi.hoisted(() => ({
  findDuplicate: vi.fn(),
}));

vi.mock("../validation/validation.service.js", () => validation);
vi.mock("../duplicates/duplicates.service.js", () => duplicates);

type ReceiptState = {
  id: string;
  userId: string;
  imagePath: string;
  processingAttempts: number;
  status: "UPLOADED" | "PROCESSING" | "NEEDS_REVIEW" | "FAILED";
  nextAttemptAt: Date | null;
  lastError: string | null;
  merchantName: string | null;
  purchaseDate: Date | null;
  totalAmount: number | null;
  rawText: string | null;
  ocrConfidence: number | null;
  imageHash: string | null;
  processingOverride: unknown;
  duplicateReviewedAt: Date | null;
  duplicateOfId: string | null;
  categoryId: number | null;
  updatedAt: Date;
};

const result: OcrExtractResult = {
  engine: "tesseract",
  durationMs: 12,
  confidence: 0.8,
  rawText: "SHOP\nTOTAL 100",
  fields: {
    merchant: { value: "SHOP", confidence: 0.9 },
    date: { value: "2026-11-23", confidence: 0.9 },
    total: { value: 100, confidence: 0.8 },
    items: [{ name: "ITEM", qty: 1, lineTotal: 100, confidence: 0.8 }],
  },
  warnings: [],
};

class FakeDatabase {
  public receipt: ReceiptState = {
    id: "receipt-1",
    userId: "user-1",
    imagePath: "uploads/user-1/receipt-1.png",
    processingAttempts: 0,
    status: "UPLOADED",
    nextAttemptAt: null,
    lastError: null,
    merchantName: null,
    purchaseDate: null,
    totalAmount: null,
    rawText: null,
    ocrConfidence: null,
    imageHash: null,
    processingOverride: null,
    duplicateReviewedAt: null,
    duplicateOfId: null,
    categoryId: null,
    updatedAt: new Date(),
  };
  public categories: {
    id: number;
    name: string;
    keywords: string[];
    userId?: string | null;
  }[] = [];
  public readonly category = {
    findMany: vi.fn(() => Promise.resolve(this.categories)),
  };
  public ocrRuns: unknown[] = [];
  public items: unknown[] = [];
  private claimed = false;

  public readonly $queryRaw = <T>(query: unknown): Promise<T> => {
    void query;
    if (this.claimed || this.receipt.status !== "UPLOADED") {
      return Promise.resolve([] as T);
    }
    if (
      this.receipt.nextAttemptAt &&
      this.receipt.nextAttemptAt.getTime() > Date.now()
    ) {
      return Promise.resolve([] as T);
    }
    this.claimed = true;
    this.receipt.status = "PROCESSING";
    return Promise.resolve([
      {
        id: this.receipt.id,
        userId: this.receipt.userId,
        imagePath: this.receipt.imagePath,
        processingAttempts: this.receipt.processingAttempts,
        processingOverride: this.receipt.processingOverride,
        duplicateReviewedAt: this.receipt.duplicateReviewedAt,
        categoryId: this.receipt.categoryId,
        merchantName: this.receipt.merchantName,
        purchaseDate: this.receipt.purchaseDate,
        totalAmount: this.receipt.totalAmount,
      },
    ] as T);
  };

  public readonly $transaction = async <T>(
    callback: (database: FakeDatabase) => Promise<T>,
  ): Promise<T> => {
    const transactionDatabase = Object.assign(
      Object.create(this) as FakeDatabase,
      { receipt: this.receiptUpdate },
    );
    return callback(transactionDatabase);
  };

  public readonly ocrRun = {
    create: (args: { data: unknown }): Promise<void> => {
      this.ocrRuns.push(args.data);
      return Promise.resolve();
    },
  };

  public readonly receiptItem = {
    deleteMany: (): Promise<void> => {
      this.items = [];
      return Promise.resolve();
    },
    createMany: (args: { data: unknown[] }): Promise<void> => {
      this.items = args.data;
      return Promise.resolve();
    },
  };

  public readonly updateReceipt = (
    data: Partial<ReceiptState>,
  ): Promise<void> => {
    this.receipt = { ...this.receipt, ...data, updatedAt: new Date() };
    if (this.receipt.status !== "PROCESSING") this.claimed = false;
    return Promise.resolve();
  };

  public readonly receiptUpdate = {
    update: (args: { data: Partial<ReceiptState> }) =>
      this.updateReceipt(args.data),
    updateMany: (args: {
      where: {
        id?: string;
        categoryId?: number | null;
        status?: ReceiptState["status"];
        updatedAt?: { lt: Date };
      };
      data: Partial<ReceiptState>;
    }): Promise<{ count: number }> => {
      if (args.where.id) {
        if (
          this.receipt.id !== args.where.id ||
          this.receipt.categoryId !== args.where.categoryId
        ) {
          return Promise.resolve({ count: 0 });
        }
        return this.updateReceipt(args.data).then(() => ({ count: 1 }));
      }
      if (
        this.receipt.status !== args.where.status ||
        !args.where.updatedAt ||
        this.receipt.updatedAt >= args.where.updatedAt.lt
      ) {
        return Promise.resolve({ count: 0 });
      }
      return this.updateReceipt(args.data).then(() => ({ count: 1 }));
    },
  };

  public get database(): PrismaClient {
    return {
      $queryRaw: this.$queryRaw,
      $transaction: this.$transaction,
      receipt: this.receiptUpdate,
      ocrRun: this.ocrRun,
      receiptItem: this.receiptItem,
      category: this.category,
    } as unknown as PrismaClient;
  }
}

const fakeClient = (
  extract = vi.fn(() => Promise.resolve(result)),
): OcrClient => ({
  extract,
  phash: vi.fn(() => Promise.resolve("0123456789abcdef")),
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  vi.clearAllMocks();
  duplicates.findDuplicate.mockResolvedValue(null);
});

describe("OcrWorkerService", () => {
  it("persists OCR output and advances a receipt to NEEDS_REVIEW", async () => {
    const database = new FakeDatabase();
    const config = '{"resize":{"enabled":true,"width":800}}';
    const extract = vi.fn(() => Promise.resolve(result));
    const service = new OcrWorkerService(
      database.database,
      fakeClient(extract),
      undefined,
      config,
    );

    expect(await service.processNext()).toBe(true);
    expect(database.receipt.status).toBe("NEEDS_REVIEW");
    expect(database.receipt.merchantName).toBe("SHOP");
    expect(duplicates.findDuplicate).toHaveBeenCalledWith({
      id: "receipt-1",
      userId: "user-1",
      imageHash: "0123456789abcdef",
      merchantName: "SHOP",
      purchaseDate: new Date("2026-11-23T00:00:00.000Z"),
      totalAmount: 100,
    });

    expect(database.ocrRuns).toHaveLength(1);
    expect(extract).toHaveBeenCalledWith(
      database.receipt.imagePath,
      "tesseract",
      config,
    );
    expect(database.ocrRuns[0]).toMatchObject({
      preprocessConfig: { resize: { enabled: true, width: 800 } },
    });
    expect(database.items).toHaveLength(1);
    expect(validation.validateReceipt).toHaveBeenCalledWith(
      {
        merchantName: "SHOP",
        purchaseDate: new Date("2026-11-23T00:00:00.000Z"),
        totalAmount: 100,
      },
      result.fields.items,
      result.fields,
    );
  });

  it("categorizes matching OCR items when the receipt has no chosen category", async () => {
    const database = new FakeDatabase();
    database.categories = [
      { id: 2, name: "Belanja Harian", keywords: ["sabun"] },
      { id: 1, name: "Makanan & Minuman", keywords: ["indomie"] },
      { id: 7, name: "Lainnya", keywords: [] },
    ];
    const extracted: OcrExtractResult = {
      ...result,
      fields: {
        ...result.fields,
        items: [
          { name: "Indomie Goreng", qty: 1, lineTotal: 10_000, confidence: 1 },
          { name: "Sabun Mandi", qty: 1, lineTotal: 20_000, confidence: 1 },
        ],
      },
    };
    const service = new OcrWorkerService(
      database.database,
      fakeClient(vi.fn(() => Promise.resolve(extracted))),
    );

    await service.processNext();

    expect(database.receipt.categoryId).toBe(2);
    expect(database.items).toMatchObject([
      { name: "Indomie Goreng", categoryId: 1 },
      { name: "Sabun Mandi", categoryId: 2 },
    ]);
  });

  it("falls back to rule categorization when model prediction is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(null, { status: 503 }))),
    );
    const database = new FakeDatabase();
    database.categories = [
      { id: 3, name: "Belanja Harian", keywords: ["item"], userId: null },
      { id: 7, name: "Lainnya", keywords: [], userId: null },
    ];
    const service = new OcrWorkerService(database.database, fakeClient(), {
      engine: "tesseract",
      categoryStrategy: "model",
      maxAttempts: 3,
      retryBaseMs: 5000,
      retryFactor: 4,
    });

    await service.processNext();

    expect(fetch).toHaveBeenCalledWith(
      "http://ocr:8000/category/predict",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ text: "ITEM" }),
      }),
    );
    expect(database.receipt.categoryId).toBe(3);
    expect(database.items).toMatchObject([{ categoryId: 3 }]);
  });

  it("falls back to the rule result when model prediction times out", async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return Promise.reject(
        new DOMException("Request timed out", "TimeoutError"),
      );
    });
    vi.stubGlobal(
      "fetch",
      fetchMock,
    );
    const database = new FakeDatabase();
    database.categories = [
      { id: 3, name: "Belanja Harian", keywords: ["item"], userId: null },
      { id: 7, name: "Lainnya", keywords: [], userId: null },
    ];
    const service = new OcrWorkerService(database.database, fakeClient(), {
      engine: "tesseract",
      categoryStrategy: "model",
      maxAttempts: 3,
      retryBaseMs: 5000,
      retryFactor: 4,
    });

    await service.processNext();

    expect(fetchMock).toHaveBeenCalledWith(
      "http://ocr:8000/category/predict",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ text: "ITEM" }),
      }),
    );
    expect(database.receipt.categoryId).toBe(3);
    expect(database.items).toMatchObject([{ categoryId: 3 }]);
  });

  it("uses mapped model categories and preserves summed line-total aggregation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        expect(url).toBe("http://ocr:8000/category/predict");
        if (typeof init?.body !== "string") {
          throw new Error("Expected JSON request body");
        }
        const requestBody = JSON.parse(init.body) as { text: string };
        const category = requestBody.text.startsWith("FOOD")
          ? "Makanan"
          : "Transportasi";
        return Promise.resolve(new Response(
          JSON.stringify({ category, score: 0.9 }),
          { status: 200 },
        ));
      }),
    );
    const database = new FakeDatabase();
    database.categories = [
      { id: 1, name: "Makanan", keywords: [], userId: null },
      { id: 2, name: "Transportasi", keywords: [], userId: null },
      { id: 7, name: "Lainnya", keywords: [], userId: null },
    ];
    const extracted: OcrExtractResult = {
      ...result,
      fields: {
        ...result.fields,
        items: [
          { name: "FOOD-1", qty: 1, lineTotal: 3_000, confidence: 1 },
          { name: "TRANSIT", qty: 1, lineTotal: 9_000, confidence: 1 },
          { name: "FOOD-2", qty: 1, lineTotal: 8_000, confidence: 1 },
        ],
      },
    };
    const service = new OcrWorkerService(
      database.database,
      fakeClient(vi.fn(() => Promise.resolve(extracted))),
      {
        engine: "tesseract",
        categoryStrategy: "model",
        maxAttempts: 3,
        retryBaseMs: 5000,
        retryFactor: 4,
      },
    );

    await service.processNext();

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(database.receipt.categoryId).toBe(1);
    expect(database.items).toMatchObject([
      { name: "FOOD-1", categoryId: 1 },
      { name: "TRANSIT", categoryId: 2 },
      { name: "FOOD-2", categoryId: 1 },
    ]);
  });

  it("uses keyword rules first in hybrid mode without calling the model", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const database = new FakeDatabase();
    database.categories = [
      { id: 3, name: "Belanja Harian", keywords: ["item"], userId: null },
      { id: 7, name: "Lainnya", keywords: [], userId: null },
    ];
    const service = new OcrWorkerService(database.database, fakeClient(), {
      engine: "tesseract",
      categoryStrategy: "hybrid",
      maxAttempts: 3,
      retryBaseMs: 5000,
      retryFactor: 4,
    });

    await service.processNext();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(database.receipt.categoryId).toBe(3);
    expect(database.items).toMatchObject([{ categoryId: 3 }]);
  });

  it("uses the model for unclassified text in hybrid mode", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        if (typeof init?.body !== "string") {
          throw new Error("Expected JSON request body");
        }
        expect(JSON.parse(init.body)).toEqual({ text: "UNKNOWN ITEM" });
        return Promise.resolve(
          new Response(JSON.stringify({ category: "Transportasi", score: 0.9 }), {
            status: 200,
          }),
        );
      }),
    );
    const database = new FakeDatabase();
    database.categories = [
      { id: 2, name: "Transportasi", keywords: [], userId: null },
      { id: 7, name: "Lainnya", keywords: [], userId: null },
    ];
    const extracted: OcrExtractResult = {
      ...result,
      fields: {
        ...result.fields,
        merchant: { value: null, confidence: 0 },
        items: [
          { name: "UNKNOWN ITEM", qty: 1, lineTotal: 100, confidence: 1 },
        ],
      },
    };
    const service = new OcrWorkerService(
      database.database,
      fakeClient(vi.fn(() => Promise.resolve(extracted))),
      {
        engine: "tesseract",
        categoryStrategy: "hybrid",
        maxAttempts: 3,
        retryBaseMs: 5000,
        retryFactor: 4,
      },
    );

    await service.processNext();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(database.receipt.categoryId).toBe(2);
    expect(database.items).toMatchObject([{ categoryId: 2 }]);
  });

  it.each([
    [
      "HTTP 503",
      () => Promise.resolve(new Response(null, { status: 503 })),
    ],
    [
      "an unmapped category",
      () =>
        Promise.resolve(
          new Response(
            JSON.stringify({ category: "Unmapped", score: 0.9 }),
            { status: 200 },
          ),
        ),
    ],
    ["a failed request", () => Promise.reject(new Error("network error"))],
  ])("falls back to rules in hybrid mode for %s", async (_case, fetchCall) => {
    vi.stubGlobal("fetch", vi.fn(fetchCall));
    const database = new FakeDatabase();
    database.categories = [
      { id: 7, name: "Lainnya", keywords: [], userId: null },
    ];
    const extracted: OcrExtractResult = {
      ...result,
      fields: {
        ...result.fields,
        merchant: { value: null, confidence: 0 },
        items: [
          { name: "UNMATCHED ITEM", qty: 1, lineTotal: 100, confidence: 1 },
        ],
      },
    };
    const service = new OcrWorkerService(
      database.database,
      fakeClient(vi.fn(() => Promise.resolve(extracted))),
      {
        engine: "tesseract",
        categoryStrategy: "hybrid",
        maxAttempts: 3,
        retryBaseMs: 5000,
        retryFactor: 4,
      },
    );

    await service.processNext();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(database.receipt.categoryId).toBe(7);
    expect(database.items).toMatchObject([{ categoryId: null }]);
  });

  it("never maps a model prediction to a user-created category", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({ category: "Custom", score: 0.99 }),
            { status: 200 },
          ),
        ),
      ),
    );
    const database = new FakeDatabase();
    database.categories = [
      { id: 7, name: "Lainnya", keywords: [], userId: null },
      { id: 8, name: "Custom", keywords: ["SPECIAL"], userId: "user-1" },
    ];
    const service = new OcrWorkerService(database.database, fakeClient(), {
      engine: "tesseract",
      categoryStrategy: "model",
      maxAttempts: 3,
      retryBaseMs: 5000,
      retryFactor: 4,
    });

    await service.processNext();

    expect(database.receipt.categoryId).toBe(7);
    expect(database.items).toMatchObject([{ categoryId: null }]);
  });

  it("uses the model for the merchant only after item fallback finds no category", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        if (typeof init?.body !== "string") {
          throw new Error("Expected JSON request body");
        }
        const requestBody = JSON.parse(init.body) as { text: string };
        const category =
          requestBody.text === "SHOP" ? "Transportasi" : "Unmapped";
        return Promise.resolve(
          new Response(JSON.stringify({ category, score: 0.9 }), {
            status: 200,
          }),
        );
      }),
    );
    const database = new FakeDatabase();
    database.categories = [
      { id: 2, name: "Transportasi", keywords: [], userId: null },
      { id: 7, name: "Lainnya", keywords: [], userId: null },
    ];
    const service = new OcrWorkerService(database.database, fakeClient(), {
      engine: "tesseract",
      categoryStrategy: "model",
      maxAttempts: 3,
      retryBaseMs: 5000,
      retryFactor: 4,
    });

    await service.processNext();

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(database.receipt.categoryId).toBe(2);
    expect(database.items).toMatchObject([{ categoryId: null }]);
  });

  it("does not overwrite a category already chosen by the user", async () => {
    const database = new FakeDatabase();
    database.receipt.categoryId = 42;
    const service = new OcrWorkerService(database.database, fakeClient());

    await service.processNext();

    expect(database.receipt.categoryId).toBe(42);
    expect(database.category.findMany).not.toHaveBeenCalled();
    expect(database.items).toMatchObject([{ categoryId: null }]);
  });

  it("uses a receipt's engine and preprocessing overrides", async () => {
    const database = new FakeDatabase();
    database.receipt.processingOverride = {
      engine: "custom-engine",
      preprocess: { grayscale: { enabled: true } },
    };
    const extract = vi.fn(() => Promise.resolve(result));
    const service = new OcrWorkerService(
      database.database,
      fakeClient(extract),
      undefined,
      '{"resize":{"enabled":true,"width":800}}',
    );

    await service.processNext();

    expect(extract).toHaveBeenCalledWith(
      database.receipt.imagePath,
      "custom-engine",
      '{"grayscale":{"enabled":true}}',
    );
    expect(database.ocrRuns[0]).toMatchObject({
      preprocessConfig: { grayscale: { enabled: true } },
    });
  });

  it("sets the duplicate link from an unreviewed candidate", async () => {
    duplicates.findDuplicate.mockResolvedValue({
      id: "receipt-duplicate",
      reason: "image",
    });
    const database = new FakeDatabase();
    const service = new OcrWorkerService(database.database, fakeClient());

    await service.processNext();

    expect(database.receipt.duplicateOfId).toBe("receipt-duplicate");
  });

  it("does not replace a previously reviewed duplicate decision", async () => {
    const database = new FakeDatabase();
    database.receipt.duplicateReviewedAt = new Date();
    database.receipt.duplicateOfId = "receipt-kept";
    const service = new OcrWorkerService(database.database, fakeClient());

    await service.processNext();

    expect(duplicates.findDuplicate).not.toHaveBeenCalled();
    expect(database.receipt.duplicateOfId).toBe("receipt-kept");
  });

  it("retries with 5s, 20s, 80s backoff and then fails", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-23T00:00:00.000Z"));
    const database = new FakeDatabase();
    const service = new OcrWorkerService(
      database.database,
      {
        extract: vi.fn(() => {
          throw new Error("OCR unavailable");
        }),
        phash: vi.fn(() => Promise.resolve("hash")),
      },
      {
        engine: "tesseract",
        categoryStrategy: "rules",
        maxAttempts: 3,
        retryBaseMs: 5000,
        retryFactor: 4,
      },
    );

    await service.processNext();
    expect(database.receipt.nextAttemptAt?.getTime()).toBe(Date.now() + 5000);
    vi.setSystemTime(database.receipt.nextAttemptAt!);
    await service.processNext();
    expect(database.receipt.nextAttemptAt?.getTime()).toBe(Date.now() + 20000);
    vi.setSystemTime(database.receipt.nextAttemptAt!);
    await service.processNext();

    expect(database.receipt.status).toBe("FAILED");
    expect(database.receipt.processingAttempts).toBe(3);
    expect(database.receipt.lastError).toBe("OCR unavailable");
  });

  it("allows concurrent workers to claim only one receipt", async () => {
    const database = new FakeDatabase();
    const extract = vi.fn(() => Promise.resolve(result));
    const first = new OcrWorkerService(database.database, fakeClient(extract));
    const second = new OcrWorkerService(database.database, fakeClient(extract));

    const claimed = await Promise.all([
      first.processNext(),
      second.processNext(),
    ]);

    expect(claimed.filter(Boolean)).toHaveLength(1);
    expect(extract).toHaveBeenCalledTimes(1);
  });

  it("returns stale PROCESSING receipts to UPLOADED", async () => {
    const database = new FakeDatabase();
    database.receipt.status = "PROCESSING";
    database.receipt.updatedAt = new Date(Date.now() - 301_000);
    const service = new OcrWorkerService(database.database, fakeClient());

    expect(await service.recoverStuckReceipts(300_000)).toBe(1);
    expect(database.receipt.status).toBe("UPLOADED");
    expect(database.receipt.nextAttemptAt).toBeNull();
  });
});
