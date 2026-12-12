import { Prisma } from "@prisma/client";
import { prisma } from "../../database/prisma.js";
import type {
  DateRangeQuery,
  SummaryQuery,
  TopMerchantsQuery,
  TrendQuery,
} from "./analytics.schemas.js";

type SummaryAggregate = {
  currentTotal: bigint;
  currentCount: bigint;
  previousTotal: bigint;
};

type CategoryAggregate = {
  categoryId: number | null;
  categoryName: string | null;
  totalAmount: bigint;
  receiptCount: bigint;
};

type TrendAggregate = {
  period: Date;
  totalAmount: bigint;
  receiptCount: bigint;
};

type MerchantAggregate = {
  merchantName: string;
  totalAmount: bigint;
  receiptCount: bigint;
};

const toNumber = (value: bigint | number): number => Number(value);
const utcDate = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const dayAfter = (value: string): Date => {
  const date = utcDate(value);
  date.setUTCDate(date.getUTCDate() + 1);
  return date;
};

const asDateRange = (range: DateRangeQuery) => ({
  from: utcDate(range.from),
  toExclusive: dayAfter(range.to),
});

export const getSummary = async (userId: string, query: SummaryQuery) => {
  const month = query.month ?? new Date().toISOString().slice(0, 7);
  const currentStart = utcDate(`${month}-01`);
  const nextStart = new Date(currentStart);
  nextStart.setUTCMonth(nextStart.getUTCMonth() + 1);
  const previousStart = new Date(currentStart);
  previousStart.setUTCMonth(previousStart.getUTCMonth() - 1);

  const [aggregate] = await prisma.$queryRaw<SummaryAggregate[]>(
    Prisma.sql`
      SELECT
        COALESCE(SUM("totalAmount") FILTER (
          WHERE "purchaseDate" >= ${currentStart}::date
            AND "purchaseDate" < ${nextStart}::date
        ), 0)::bigint AS "currentTotal",
        COUNT(*) FILTER (
          WHERE "purchaseDate" >= ${currentStart}::date
            AND "purchaseDate" < ${nextStart}::date
        )::bigint AS "currentCount",
        COALESCE(SUM("totalAmount") FILTER (
          WHERE "purchaseDate" >= ${previousStart}::date
            AND "purchaseDate" < ${currentStart}::date
        ), 0)::bigint AS "previousTotal"
      FROM "Receipt"
      WHERE "userId" = ${userId}
        AND "status" = 'CONFIRMED'
        AND "purchaseDate" >= ${previousStart}::date
        AND "purchaseDate" < ${nextStart}::date
    `,
  );
  const totalAmount = toNumber(aggregate.currentTotal);
  const receiptCount = toNumber(aggregate.currentCount);
  const previousTotal = toNumber(aggregate.previousTotal);
  const changeAmount = totalAmount - previousTotal;

  return {
    month,
    totalAmount,
    receiptCount,
    averageAmount:
      receiptCount === 0 ? 0 : Math.round(totalAmount / receiptCount),
    change: {
      amount: changeAmount,
      percentage:
        previousTotal === 0
          ? null
          : Math.round((changeAmount / previousTotal) * 10000) / 100,
    },
  };
};

export const getByCategory = async (userId: string, query: DateRangeQuery) => {
  const { from, toExclusive } = asDateRange(query);
  const aggregates = await prisma.$queryRaw<CategoryAggregate[]>(
    Prisma.sql`
      SELECT receipt."categoryId",
        category."name" AS "categoryName",
        SUM(receipt."totalAmount")::bigint AS "totalAmount",
        COUNT(*)::bigint AS "receiptCount"
      FROM "Receipt" AS receipt
      LEFT JOIN "Category" AS category
        ON category."id" = receipt."categoryId"
        AND (category."userId" IS NULL OR category."userId" = receipt."userId")
      WHERE receipt."userId" = ${userId}
        AND receipt."status" = 'CONFIRMED'
        AND receipt."purchaseDate" >= ${from}::date
        AND receipt."purchaseDate" < ${toExclusive}::date
      GROUP BY receipt."categoryId", category."name"
      ORDER BY SUM(receipt."totalAmount") DESC, category."name" ASC
    `,
  );

  return aggregates.map((row) => ({
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    totalAmount: toNumber(row.totalAmount),
    receiptCount: toNumber(row.receiptCount),
  }));
};

export const getTrend = async (userId: string, query: TrendQuery) => {
  const { from, toExclusive } = asDateRange(query);
  const step = query.granularity === "week" ? "1 week" : "1 month";
  const aggregates = await prisma.$queryRaw<TrendAggregate[]>(
    Prisma.sql`
      WITH periods AS (
        SELECT generated.period::date AS period
        FROM generate_series(
          date_trunc(${query.granularity}, ${from}::timestamp),
          date_trunc(${query.granularity}, ${utcDate(query.to)}::timestamp),
          ${step}::interval
        ) AS generated(period)
      )
      SELECT periods.period,
        COALESCE(SUM(receipt."totalAmount"), 0)::bigint AS "totalAmount",
        COUNT(receipt."id")::bigint AS "receiptCount"
      FROM periods
      LEFT JOIN "Receipt" AS receipt
        ON receipt."userId" = ${userId}
        AND receipt."status" = 'CONFIRMED'
        AND receipt."purchaseDate" >= ${from}::date
        AND receipt."purchaseDate" < ${toExclusive}::date
        AND date_trunc(
          ${query.granularity},
          receipt."purchaseDate"::timestamp
        ) = periods.period::timestamp
      GROUP BY periods.period
      ORDER BY periods.period
    `,
  );

  return {
    granularity: query.granularity,
    periods: aggregates.map((row) => ({
      period: row.period.toISOString().slice(0, 10),
      totalAmount: toNumber(row.totalAmount),
      receiptCount: toNumber(row.receiptCount),
    })),
  };
};

export const getTopMerchants = async (
  userId: string,
  query: TopMerchantsQuery,
) => {
  const { from, toExclusive } = asDateRange(query);
  const aggregates = await prisma.$queryRaw<MerchantAggregate[]>(
    Prisma.sql`
      SELECT "merchantName",
        SUM("totalAmount")::bigint AS "totalAmount",
        COUNT(*)::bigint AS "receiptCount"
      FROM "Receipt"
      WHERE "userId" = ${userId}
        AND "status" = 'CONFIRMED'
        AND "purchaseDate" >= ${from}::date
        AND "purchaseDate" < ${toExclusive}::date
        AND "merchantName" IS NOT NULL
        AND BTRIM("merchantName") <> ''
      GROUP BY "merchantName"
      ORDER BY SUM("totalAmount") DESC, "merchantName" ASC
      LIMIT ${query.limit}
    `,
  );

  return aggregates.map((row) => ({
    merchantName: row.merchantName,
    totalAmount: toNumber(row.totalAmount),
    receiptCount: toNumber(row.receiptCount),
  }));
};
