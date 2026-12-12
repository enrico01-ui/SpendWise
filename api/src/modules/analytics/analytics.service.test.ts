import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

type SeededReceipt = {
  userId: string;
  status: "CONFIRMED" | "NEEDS_REVIEW";
  purchaseDate: string;
  totalAmount: number;
  categoryId: number;
  categoryName: string;
  merchantName: string;
};

const seededReceipts: SeededReceipt[] = [
  {
    userId: "user-1",
    status: "CONFIRMED",
    purchaseDate: "2026-01-31",
    totalAmount: 1000,
    categoryId: 1,
    categoryName: "Groceries",
    merchantName: "Market A",
  },
  {
    userId: "user-1",
    status: "CONFIRMED",
    purchaseDate: "2026-02-02",
    totalAmount: 1000,
    categoryId: 1,
    categoryName: "Groceries",
    merchantName: "Market A",
  },
  {
    userId: "user-1",
    status: "CONFIRMED",
    purchaseDate: "2026-02-08",
    totalAmount: 3000,
    categoryId: 2,
    categoryName: "Dining",
    merchantName: "Cafe B",
  },
  {
    userId: "user-1",
    status: "CONFIRMED",
    purchaseDate: "2026-03-02",
    totalAmount: 5000,
    categoryId: 2,
    categoryName: "Dining",
    merchantName: "Cafe B",
  },
  {
    userId: "user-1",
    status: "NEEDS_REVIEW",
    purchaseDate: "2026-02-03",
    totalAmount: 90000,
    categoryId: 1,
    categoryName: "Groceries",
    merchantName: "Market A",
  },
  {
    userId: "user-2",
    status: "CONFIRMED",
    purchaseDate: "2026-02-02",
    totalAmount: 80000,
    categoryId: 1,
    categoryName: "Groceries",
    merchantName: "Market A",
  },
];

const prisma = vi.hoisted(() => ({ $queryRaw: vi.fn() }));
vi.mock("../../database/prisma.js", () => ({ prisma }));

import {
  getByCategory,
  getSummary,
  getTopMerchants,
  getTrend,
} from "./analytics.service.js";

const asDate = (value: unknown): value is Date => value instanceof Date;
const dateKey = (date: Date): string => date.toISOString().slice(0, 10);
const userFrom = (query: Prisma.Sql): string =>
  String(
    query.values.find((value) => value === "user-1" || value === "user-2"),
  );
const datesFrom = (query: Prisma.Sql): Date[] =>
  [
    ...new Map(
      query.values
        .filter(asDate)
        .map((date) => [date.getTime(), date] as const),
    ).values(),
  ].sort((left, right) => left.getTime() - right.getTime());
const receiptsFor = (userId: string, from: string, to: string) =>
  seededReceipts.filter(
    (receipt) =>
      receipt.userId === userId &&
      receipt.status === "CONFIRMED" &&
      receipt.purchaseDate >= from &&
      receipt.purchaseDate < to,
  );
const sum = (receipts: SeededReceipt[]) =>
  receipts.reduce((total, receipt) => total + receipt.totalAmount, 0);

const seededDatabaseQuery = (query: Prisma.Sql): unknown[] => {
  const userId = userFrom(query);
  const dates = datesFrom(query);

  if (query.sql.includes('AS "currentTotal"')) {
    const [previousStart, currentStart, nextStart] = dates.map(dateKey);
    const current = receiptsFor(userId, currentStart, nextStart);
    const previous = receiptsFor(userId, previousStart, currentStart);
    return [
      {
        currentTotal: BigInt(sum(current)),
        currentCount: BigInt(current.length),
        previousTotal: BigInt(sum(previous)),
      },
    ];
  }

  const from = dateKey(dates[0]);
  const toExclusive = dateKey(dates[dates.length - 1]);
  const matching = receiptsFor(userId, from, toExclusive);

  if (query.sql.includes('GROUP BY receipt."categoryId"')) {
    const groups = new Map<number, SeededReceipt[]>();
    for (const receipt of matching) {
      const group = groups.get(receipt.categoryId) ?? [];
      group.push(receipt);
      groups.set(receipt.categoryId, group);
    }
    return [...groups.entries()]
      .map(([categoryId, receipts]) => ({
        categoryId,
        categoryName: receipts[0].categoryName,
        totalAmount: BigInt(sum(receipts)),
        receiptCount: BigInt(receipts.length),
      }))
      .sort((left, right) => Number(right.totalAmount - left.totalAmount));
  }

  if (query.sql.includes("WITH periods AS")) {
    const granularity = query.values.find(
      (value) => value === "week" || value === "month",
    );
    const start = new Date(`${from}T00:00:00.000Z`);
    const end = new Date(`${dateKey(dates[dates.length - 2])}T00:00:00.000Z`);
    const alignPeriod = (date: Date): Date => {
      const aligned = new Date(date);
      if (granularity === "week") {
        aligned.setUTCDate(
          aligned.getUTCDate() - ((aligned.getUTCDay() + 6) % 7),
        );
      } else {
        aligned.setUTCDate(1);
      }
      return aligned;
    };
    const period = alignPeriod(start);
    const lastPeriod = alignPeriod(end);
    const rows: unknown[] = [];
    while (period <= lastPeriod) {
      const periodStart = dateKey(period);
      const next = new Date(period);
      if (granularity === "week") next.setUTCDate(next.getUTCDate() + 7);
      else next.setUTCMonth(next.getUTCMonth() + 1);
      const bucket = matching.filter(
        (receipt) =>
          receipt.purchaseDate >= periodStart &&
          receipt.purchaseDate < dateKey(next),
      );
      rows.push({
        period: new Date(period),
        totalAmount: BigInt(sum(bucket)),
        receiptCount: BigInt(bucket.length),
      });
      if (granularity === "week") period.setUTCDate(period.getUTCDate() + 7);
      else period.setUTCMonth(period.getUTCMonth() + 1);
    }
    return rows;
  }

  const groups = new Map<string, SeededReceipt[]>();
  for (const receipt of matching) {
    const group = groups.get(receipt.merchantName) ?? [];
    group.push(receipt);
    groups.set(receipt.merchantName, group);
  }
  return [...groups.entries()]
    .map(([merchantName, receipts]) => ({
      merchantName,
      totalAmount: BigInt(sum(receipts)),
      receiptCount: BigInt(receipts.length),
    }))
    .sort((left, right) => Number(right.totalAmount - left.totalAmount));
};

describe("analytics service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$queryRaw.mockImplementation((query: Prisma.Sql) =>
      Promise.resolve(seededDatabaseQuery(query)),
    );
  });

  it("summarizes the selected month and its previous month", async () => {
    await expect(getSummary("user-1", { month: "2026-02" })).resolves.toEqual({
      month: "2026-02",
      totalAmount: 4000,
      receiptCount: 2,
      averageAmount: 2000,
      change: { amount: 3000, percentage: 300 },
    });

    const query = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
    expect(query.sql).toContain('"userId" =');
    expect(query.sql).toContain("\"status\" = 'CONFIRMED'");
    expect(query.sql).toContain('"purchaseDate"');
    expect(query.values).toContain("user-1");
  });

  it("returns zeros for an empty month", async () => {
    await expect(getSummary("user-1", { month: "2026-06" })).resolves.toEqual({
      month: "2026-06",
      totalAmount: 0,
      receiptCount: 0,
      averageAmount: 0,
      change: { amount: 0, percentage: null },
    });
  });

  it("groups date-range spending by category and excludes other users", async () => {
    await expect(
      getByCategory("user-1", { from: "2026-02-01", to: "2026-02-28" }),
    ).resolves.toEqual([
      {
        categoryId: 2,
        categoryName: "Dining",
        totalAmount: 3000,
        receiptCount: 1,
      },
      {
        categoryId: 1,
        categoryName: "Groceries",
        totalAmount: 1000,
        receiptCount: 1,
      },
    ]);

    const query = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
    expect(query.sql).toContain('receipt."userId" =');
    expect(query.values).toContain("user-1");
    expect(query.values).not.toContain("user-2");
  });

  it("zero-fills weekly periods beginning on Monday", async () => {
    await expect(
      getTrend("user-1", {
        granularity: "week",
        from: "2026-02-01",
        to: "2026-02-15",
      }),
    ).resolves.toEqual({
      granularity: "week",
      periods: [
        { period: "2026-01-26", totalAmount: 0, receiptCount: 0 },
        { period: "2026-02-02", totalAmount: 4000, receiptCount: 2 },
        { period: "2026-02-09", totalAmount: 0, receiptCount: 0 },
      ],
    });

    const query = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
    expect(query.sql).toContain("generate_series");
    expect(query.sql).toContain("date_trunc");
    expect(query.values).toContain("week");
    expect(query.values).toContain("user-1");
  });

  it("zero-fills monthly periods", async () => {
    await expect(
      getTrend("user-1", {
        granularity: "month",
        from: "2026-02-01",
        to: "2026-04-30",
      }),
    ).resolves.toEqual({
      granularity: "month",
      periods: [
        { period: "2026-02-01", totalAmount: 4000, receiptCount: 2 },
        { period: "2026-03-01", totalAmount: 5000, receiptCount: 1 },
        { period: "2026-04-01", totalAmount: 0, receiptCount: 0 },
      ],
    });

    const query = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
    expect(query.values).toContain("month");
    expect(query.values).toContain("1 month");
  });

  it("returns merchant totals for only the authenticated user's receipts", async () => {
    await expect(
      getTopMerchants("user-2", {
        from: "2026-02-01",
        to: "2026-02-28",
        limit: 10,
      }),
    ).resolves.toEqual([
      {
        merchantName: "Market A",
        totalAmount: 80000,
        receiptCount: 1,
      },
    ]);

    const query = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
    expect(query.sql).toContain('"userId" =');
    expect(query.sql).toContain("\"status\" = 'CONFIRMED'");
    expect(query.sql).toContain("LIMIT");
    expect(query.values).toContain("user-2");
    expect(query.values).not.toContain("user-1");
  });
});
