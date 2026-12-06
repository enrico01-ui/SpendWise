import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../../common/errors/app-error.js";

const auth = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  register: vi.fn(),
  login: vi.fn(),
  refresh: vi.fn(),
  getUser: vi.fn(),
}));

const receipts = vi.hoisted(() => ({
  uploadReceipt: vi.fn(),
  listReceipts: vi.fn(),
  getReceipt: vi.fn(),
  getReceiptImage: vi.fn(),
  deleteReceipt: vi.fn(),
  updateReceipt: vi.fn(),
  replaceReceiptItems: vi.fn(),
  confirmReceipt: vi.fn(),
  reprocessReceipt: vi.fn(),
}));
const duplicates = vi.hoisted(() => ({
  resolveDuplicate: vi.fn(),
}));

vi.mock("../auth/auth.service.js", () => auth);
vi.mock("./receipts.service.js", () => receipts);
vi.mock("../duplicates/duplicates.service.js", () => duplicates);

import { createApp } from "../../app.js";

const app = createApp();

type ErrorBody = {
  error: {
    code: string;
    details: {
      warnings: unknown[];
    };
  };
};
type ConfirmBody = { status: string };

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const receiptId = "00000000-0000-4000-8000-000000000001";

describe("receipt routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.verifyAccessToken.mockReturnValue({ id: "user-1", role: "USER" });
  });

  it("uploads a valid JPEG and returns 202", async () => {
    receipts.uploadReceipt.mockResolvedValue({
      id: "receipt-1",
      status: "UPLOADED",
    });

    const response = await request(app)
      .post("/api/v1/receipts")
      .set("Authorization", "Bearer valid")
      .attach("file", jpeg, {
        filename: "receipt.jpg",
        contentType: "image/jpeg",
      });

    expect(response.status).toBe(202);
    expect(response.body).toEqual({ id: "receipt-1", status: "UPLOADED" });
  });

  it("rejects a wrong MIME type", async () => {
    const response = await request(app)
      .post("/api/v1/receipts")
      .set("Authorization", "Bearer valid")
      .attach("file", Buffer.from("not an image"), {
        filename: "receipt.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(415);
  });

  it("rejects text renamed to .jpg", async () => {
    const response = await request(app)
      .post("/api/v1/receipts")
      .set("Authorization", "Bearer valid")
      .attach("file", Buffer.from("plain text"), {
        filename: "receipt.jpg",
        contentType: "image/jpeg",
      });

    expect(response.status).toBe(415);
  });

  it("rejects files larger than 10 MB", async () => {
    const response = await request(app)
      .post("/api/v1/receipts")
      .set("Authorization", "Bearer valid")
      .attach("file", Buffer.alloc(10 * 1024 * 1024 + 1), {
        filename: "large.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(413);
  });

  it("lists receipts with filters and pagination", async () => {
    receipts.listReceipts.mockResolvedValue({
      items: [{ id: "receipt-1" }],
      page: 2,
      pageSize: 10,
      total: 11,
    });

    const response = await request(app)
      .get("/api/v1/receipts")
      .query({
        status: "NEEDS_REVIEW",
        from: "2026-01-01",
        to: "2026-01-31",
        categoryId: 3,
        q: "Market",
        page: 2,
        pageSize: 10,
      })
      .set("Authorization", "Bearer valid");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      items: [{ id: "receipt-1" }],
      page: 2,
      pageSize: 10,
      total: 11,
    });
    expect(receipts.listReceipts).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({
        status: "NEEDS_REVIEW",
        categoryId: 3,
        q: "Market",
        page: 2,
        pageSize: 10,
      }),
    );
  });

  it("maps a not-found error from the service to a 404 response", async () => {
    receipts.getReceipt.mockRejectedValue(
      new AppError(404, "RECEIPT_NOT_FOUND", "Receipt not found"),
    );

    const response = await request(app)
      .get(`/api/v1/receipts/${receiptId}`)
      .set("Authorization", "Bearer valid");

    expect(response.status).toBe(404);
    expect((response.body as unknown as ErrorBody).error.code).toBe(
      "RECEIPT_NOT_FOUND",
    );
  });

  it("patches only whitelisted receipt fields", async () => {
    receipts.updateReceipt.mockResolvedValue({
      id: "receipt-1",
      merchantName: "Corrected shop",
    });

    const response = await request(app)
      .patch(`/api/v1/receipts/${receiptId}`)
      .set("Authorization", "Bearer valid")
      .send({ merchantName: "Corrected shop", status: "CONFIRMED" });

    expect(response.status).toBe(400);
    expect(receipts.updateReceipt).not.toHaveBeenCalled();
  });

  it("accepts receipt corrections and passes the validated fields to the service", async () => {
    receipts.updateReceipt.mockResolvedValue({
      id: receiptId,
      merchantName: "Corrected shop",
    });

    const response = await request(app)
      .patch(`/api/v1/receipts/${receiptId}`)
      .set("Authorization", "Bearer valid")
      .send({ merchantName: "  Corrected shop  ", totalAmount: 1200 });

    expect(response.status).toBe(200);
    expect(receipts.updateReceipt).toHaveBeenCalledWith("user-1", receiptId, {
      merchantName: "Corrected shop",
      totalAmount: 1200,
    });
  });

  it("rejects impossible receipt dates", async () => {
    const response = await request(app)
      .patch(`/api/v1/receipts/${receiptId}`)
      .set("Authorization", "Bearer valid")
      .send({ purchaseDate: "2026-02-31" });

    expect(response.status).toBe(400);
    expect(receipts.updateReceipt).not.toHaveBeenCalled();
  });

  it("returns 409 when an edit targets a confirmed receipt", async () => {
    receipts.updateReceipt.mockRejectedValue(
      new AppError(409, "RECEIPT_NOT_EDITABLE", "Receipt cannot be changed"),
    );

    const response = await request(app)
      .patch(`/api/v1/receipts/${receiptId}`)
      .set("Authorization", "Bearer valid")
      .send({ merchantName: "Corrected shop" });

    expect(response.status).toBe(409);
  });

  it("replaces receipt items through the review endpoint", async () => {
    receipts.replaceReceiptItems.mockResolvedValue({
      items: [{ id: "item-1", name: "Coffee", lineTotal: 5000 }],
    });

    const response = await request(app)
      .put(`/api/v1/receipts/${receiptId}/items`)
      .set("Authorization", "Bearer valid")
      .send({ items: [{ name: "Coffee", qty: 1, lineTotal: 5000 }] });

    expect(response.status).toBe(200);
    expect(receipts.replaceReceiptItems).toHaveBeenCalledWith(
      "user-1",
      receiptId,
      { items: [{ name: "Coffee", qty: 1, lineTotal: 5000 }] },
    );
  });

  it("rejects negative item line totals", async () => {
    const response = await request(app)
      .put(`/api/v1/receipts/${receiptId}/items`)
      .set("Authorization", "Bearer valid")
      .send({ items: [{ name: "Coffee", lineTotal: -1 }] });

    expect(response.status).toBe(400);
    expect(receipts.replaceReceiptItems).not.toHaveBeenCalled();
  });

  it("blocks confirmation when validation returns an error warning", async () => {
    receipts.confirmReceipt.mockRejectedValue(
      new AppError(422, "RECEIPT_VALIDATION_FAILED", "Receipt has errors", {
        warnings: [{ severity: "error", code: "TOTAL_NON_POSITIVE" }],
      }),
    );

    const response = await request(app)
      .post(`/api/v1/receipts/${receiptId}/confirm`)
      .set("Authorization", "Bearer valid");

    expect(response.status).toBe(422);
    expect((response.body as ErrorBody).error.details.warnings).toEqual([
      { severity: "error", code: "TOTAL_NON_POSITIVE" },
    ]);
  });

  it("confirms a receipt when only warning-severity findings remain", async () => {
    receipts.confirmReceipt.mockResolvedValue({
      id: "receipt-1",
      status: "CONFIRMED",
      confirmedAt: "2026-12-05T00:00:00.000Z",
    });

    const response = await request(app)
      .post(`/api/v1/receipts/${receiptId}/confirm`)
      .set("Authorization", "Bearer valid");

    expect(response.status).toBe(200);
    expect((response.body as ConfirmBody).status).toBe("CONFIRMED");
  });

  it("reprocesses a receipt and returns 202", async () => {
    receipts.reprocessReceipt.mockResolvedValue({
      id: "receipt-1",
      status: "UPLOADED",
    });
    const response = await request(app)
      .post(`/api/v1/receipts/${receiptId}/reprocess`)
      .set("Authorization", "Bearer valid")
      .send({
        engine: "tesseract",
        preprocess: { grayscale: { enabled: true } },
      });

    expect(response.status).toBe(202);
    expect(receipts.reprocessReceipt).toHaveBeenCalledWith(
      "user-1",
      receiptId,
      {
        engine: "tesseract",
        preprocess: { grayscale: { enabled: true } },
      },
    );
  });

  it("keeps a duplicate receipt through the scoped resolve endpoint", async () => {
    duplicates.resolveDuplicate.mockResolvedValue({
      id: receiptId,
      action: "keep",
    });

    const response = await request(app)
      .post(`/api/v1/receipts/${receiptId}/resolve-duplicate`)
      .set("Authorization", "Bearer valid")
      .send({ action: "keep" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: receiptId, action: "keep" });
    expect(duplicates.resolveDuplicate).toHaveBeenCalledWith(
      "user-1",
      receiptId,
      {
        action: "keep",
      },
    );
  });

  it("discards a duplicate receipt through the resolve endpoint", async () => {
    duplicates.resolveDuplicate.mockResolvedValue({
      id: receiptId,
      action: "discard",
    });

    const response = await request(app)
      .post(`/api/v1/receipts/${receiptId}/resolve-duplicate`)
      .set("Authorization", "Bearer valid")
      .send({ action: "discard" });

    expect(response.status).toBe(200);
    expect(duplicates.resolveDuplicate).toHaveBeenCalledWith(
      "user-1",
      receiptId,
      {
        action: "discard",
      },
    );
  });

  it("returns 404 for a duplicate receipt outside the authenticated user's scope", async () => {
    duplicates.resolveDuplicate.mockRejectedValue(
      new AppError(404, "RECEIPT_NOT_FOUND", "Receipt not found"),
    );

    const response = await request(app)
      .post(`/api/v1/receipts/${receiptId}/resolve-duplicate`)
      .set("Authorization", "Bearer valid")
      .send({ action: "keep" });

    expect(response.status).toBe(404);
    expect(duplicates.resolveDuplicate).toHaveBeenCalledWith(
      "user-1",
      receiptId,
      {
        action: "keep",
      },
    );
  });

  it("accepts valid PNG magic bytes", async () => {
    receipts.uploadReceipt.mockResolvedValue({
      id: "receipt-png",
      status: "UPLOADED",
    });
    const response = await request(app)
      .post("/api/v1/receipts")
      .set("Authorization", "Bearer valid")
      .attach("file", png, {
        filename: "receipt.png",
        contentType: "image/png",
      });
    expect(response.status).toBe(202);
  });
});
