import { prisma } from "../../database/prisma.js";
import { csvHeaders, formatCsvRow } from "./export.csv.js";
import type { ExportReceiptsQuery } from "./export.schemas.js";

const PAGE_SIZE = 200;

const utcDate = (value: string): Date =>
  new Date(`${value}T00:00:00.000Z`);

const dayAfter = (value: string): Date => {
  const date = utcDate(value);
  date.setUTCDate(date.getUTCDate() + 1);
  return date;
};

const findReceiptPage = (
  userId: string,
  range: ExportReceiptsQuery,
  afterId?: string,
) =>
  prisma.receipt.findMany({
    where: {
      userId,
      status: "CONFIRMED",
      purchaseDate: {
        gte: utcDate(range.from),
        lt: dayAfter(range.to),
      },
      ...(afterId ? { id: { gt: afterId } } : {}),
    },
    orderBy: { id: "asc" },
    take: PAGE_SIZE,
    select: {
      id: true,
      purchaseDate: true,
      merchantName: true,
      totalAmount: true,
      category: { select: { name: true } },
      items: {
        orderBy: { id: "asc" },
        select: {
          name: true,
          qty: true,
          unitPrice: true,
          lineTotal: true,
          category: { select: { name: true } },
        },
      },
    },
  });

export async function* streamReceiptsCsv(
  userId: string,
  range: ExportReceiptsQuery,
): AsyncGenerator<string> {
  let receipts = await findReceiptPage(userId, range);

  yield `\uFEFF${formatCsvRow(csvHeaders)}`;
  while (receipts.length > 0) {
    for (const receipt of receipts) {
      const rows = receipt.items.length > 0 ? receipt.items : [null];
      for (const item of rows) {
        yield formatCsvRow([
          receipt.id,
          receipt.purchaseDate?.toISOString().slice(0, 10) ?? null,
          receipt.merchantName,
          item?.category?.name ?? receipt.category?.name ?? null,
          item?.name ?? null,
          item?.qty ?? null,
          item?.unitPrice ?? null,
          item?.lineTotal ?? null,
          receipt.totalAmount,
        ]);
      }
    }

    const lastReceipt = receipts.at(-1);
    if (receipts.length < PAGE_SIZE || !lastReceipt) return;
    receipts = await findReceiptPage(userId, range, lastReceipt.id);
  }
}
