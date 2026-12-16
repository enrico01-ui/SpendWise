import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  receipt: { findMany: vi.fn() },
}));

vi.mock("../../database/prisma.js", () => ({ prisma }));

import { streamReceiptsCsv } from "./export.service.js";

const dateRange = { from: "2026-02-01", to: "2026-02-28" };
const csvHeader =
  "\uFEFFReceipt ID,Date,Merchant,Category,Item,Qty,Unit Price,Line Total,Receipt Total\r\n";

async function collectCsv(userId: string): Promise<string> {
  const chunks: string[] = [];
  for await (const chunk of streamReceiptsCsv(userId, dateRange)) {
    chunks.push(chunk);
  }
  return chunks.join("");
}

describe("receipt CSV export service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("streams a BOM and header when there are no matching receipts", async () => {
    prisma.receipt.findMany.mockResolvedValue([]);

    await expect(collectCsv("user-1")).resolves.toBe(csvHeader);
    expect(prisma.receipt.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: "user-1",
          status: "CONFIRMED",
          purchaseDate: {
            gte: new Date("2026-02-01T00:00:00.000Z"),
            lt: new Date("2026-03-01T00:00:00.000Z"),
          },
        },
      }),
    );
  });

  it("isolates streamed receipt rows by authenticated user", async () => {
    const receipt = {
      id: "receipt-1",
      purchaseDate: new Date("2026-02-03T00:00:00.000Z"),
      merchantName: "User One Shop",
      totalAmount: 1250,
      category: { name: "Food" },
      items: [
        {
          name: "Rice",
          qty: 1,
          unitPrice: 1250,
          lineTotal: 1250,
          category: { name: "Groceries" },
        },
      ],
    };
    prisma.receipt.findMany.mockImplementation(
      (query: { where: { userId: string } }) =>
        Promise.resolve(query.where.userId === "user-1" ? [receipt] : []),
    );

    const userOneCsv = await collectCsv("user-1");
    const userTwoCsv = await collectCsv("user-2");

    expect(userOneCsv).toContain(
      "receipt-1,2026-02-03,User One Shop,Groceries,Rice,1,1250,1250,1250\r\n",
    );
    expect(userTwoCsv).toBe(csvHeader);
  });

  it("exports a confirmed receipt without items as one row with empty item columns", async () => {
    prisma.receipt.findMany.mockResolvedValue([
      {
        id: "receipt-no-items",
        purchaseDate: new Date("2026-02-05T00:00:00.000Z"),
        merchantName: "Kopi Kita",
        totalAmount: 32000,
        category: { name: "Food" },
        items: [],
      },
    ]);

    const csv = await collectCsv("user-1");

    expect(csv).toBe(
      `${csvHeader}receipt-no-items,2026-02-05,Kopi Kita,Food,,,,,32000\r\n`,
    );
  });

  it("continues from the last receipt when a page is full", async () => {
    const makeReceipt = (id: string) => ({
      id,
      purchaseDate: new Date("2026-02-03T00:00:00.000Z"),
      merchantName: "Shop",
      totalAmount: 1,
      category: null,
      items: [
        {
          name: "Item",
          qty: 1,
          unitPrice: 1,
          lineTotal: 1,
          category: null,
        },
      ],
    });
    const firstPage = Array.from({ length: 200 }, (_, index) =>
      makeReceipt(`receipt-${String(index).padStart(3, "0")}`),
    );
    const cursorIds: (string | undefined)[] = [];
    prisma.receipt.findMany.mockImplementation(
      (query: { where: { id?: { gt: string } } }) => {
        cursorIds.push(query.where.id?.gt);
        return Promise.resolve(
          query.where.id ? [makeReceipt("receipt-200")] : firstPage,
        );
      },
    );

    const csv = await collectCsv("user-1");

    expect(prisma.receipt.findMany).toHaveBeenCalledTimes(2);
    expect(cursorIds).toEqual([undefined, "receipt-199"]);
    expect(csv).toContain("receipt-200,2026-02-03,Shop,,Item,1,1,1,1\r\n");
  });
});
