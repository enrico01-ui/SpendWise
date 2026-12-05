import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

type ReceiptUpdateManyArgs = {
  where: { id: string; userId: string };
  data: { duplicateOfId: null; duplicateReviewedAt: Date };
};

const prisma = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  receipt: {
    updateMany: vi.fn<
      (args: ReceiptUpdateManyArgs) => Promise<{ count: number }>
    >(),
  },
}));
const receipts = vi.hoisted(() => ({
  deleteReceipt: vi.fn(),
}));

vi.mock("../../database/prisma.js", () => ({ prisma }));
vi.mock("../receipts/receipts.service.js", () => receipts);

import { findDuplicate, resolveDuplicate } from "./duplicates.service.js";

describe("findDuplicate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("queries same-user candidates by hash, date, and indexed merchant similarity", async () => {
    prisma.$queryRaw.mockResolvedValue([]);

    await expect(
      findDuplicate({
        id: "receipt-current",
        userId: "user-1",
        imageHash: "abcd",
        merchantName: "SHOP",
        purchaseDate: new Date("2026-01-01T00:00:00.000Z"),
        totalAmount: 100,
      }),
    ).resolves.toBeNull();

    const query = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
    expect(query.sql).toContain('candidate."userId" =');
    expect(query.sql).toContain('candidate."id" <>');
    expect(query.sql).toContain('candidate."imageHash" IS NOT NULL');
    expect(query.sql).toContain('candidate."purchaseDate" =');
    expect(query.sql).toContain('candidate."merchantName" %');
    expect(query.values).toEqual(
      expect.arrayContaining([
        "user-1",
        "receipt-current",
        new Date("2026-01-01T00:00:00.000Z"),
        "SHOP",
      ]),
    );
  });

  it("does not query when no candidate fields are available", async () => {
    await expect(
      findDuplicate({
        id: "receipt-current",
        userId: "user-1",
        imageHash: null,
        merchantName: null,
        purchaseDate: null,
        totalAmount: null,
      }),
    ).resolves.toBeNull();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});

describe("resolveDuplicate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps a receipt by clearing the duplicate link and marking it reviewed", async () => {
    prisma.receipt.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      resolveDuplicate("user-1", "receipt-1", { action: "keep" }),
    ).resolves.toEqual({ id: "receipt-1", action: "keep" });

    expect(prisma.receipt.updateMany).toHaveBeenCalledOnce();
    expect(prisma.receipt.updateMany.mock.calls[0]?.[0]).toMatchObject({
      where: { id: "receipt-1", userId: "user-1" },
      data: { duplicateOfId: null },
    });
    expect(
      prisma.receipt.updateMany.mock.calls[0]?.[0].data.duplicateReviewedAt,
    ).toBeInstanceOf(Date);
  });

  it("returns 404 when keep cannot find the user's receipt", async () => {
    prisma.receipt.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      resolveDuplicate("user-1", "receipt-1", { action: "keep" }),
    ).rejects.toMatchObject({ status: 404, code: "RECEIPT_NOT_FOUND" });
    expect(prisma.receipt.updateMany).toHaveBeenCalledOnce();
    expect(prisma.receipt.updateMany.mock.calls[0]?.[0].where).toEqual({
      id: "receipt-1",
      userId: "user-1",
    });
  });

  it("discards through the existing user-scoped receipt deletion service", async () => {
    receipts.deleteReceipt.mockResolvedValue(undefined);

    await expect(
      resolveDuplicate("user-1", "receipt-1", { action: "discard" }),
    ).resolves.toEqual({ id: "receipt-1", action: "discard" });

    expect(receipts.deleteReceipt).toHaveBeenCalledWith("user-1", "receipt-1");
    expect(prisma.receipt.updateMany).not.toHaveBeenCalled();
  });
});
