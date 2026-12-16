import { NotFoundError } from "../../common/errors/app-error.js";
import { prisma } from "../../database/prisma.js";
import type { BudgetEntry, BudgetMonthQuery } from "./budgets.schemas.js";

const monthStart = (month: string): Date =>
  new Date(`${month}-01T00:00:00.000Z`);

const nextMonthStart = (start: Date): Date => {
  const next = new Date(start);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
};

const monthString = (date: Date): string => date.toISOString().slice(0, 7);

export const getBudgets = async (userId: string, query: BudgetMonthQuery) => {
  const start = monthStart(query.month);
  const end = nextMonthStart(start);
  const budgets = await prisma.budget.findMany({
    where: { userId, month: start },
    select: {
      categoryId: true,
      limitAmount: true,
      category: { select: { name: true } },
    },
    orderBy: { category: { name: "asc" } },
  });
  const categoryIds = budgets.map((budget) => budget.categoryId);
  const spending =
    categoryIds.length === 0
      ? []
      : await prisma.receipt.groupBy({
          by: ["categoryId"],
          where: {
            userId,
            status: "CONFIRMED",
            purchaseDate: { gte: start, lt: end },
            categoryId: { in: categoryIds },
          },
          _sum: { totalAmount: true },
        });
  const spentByCategory = new Map(
    spending.map((row) => [row.categoryId, Number(row._sum.totalAmount ?? 0)]),
  );

  return budgets.map((budget) => {
    const spent = spentByCategory.get(budget.categoryId) ?? 0;
    return {
      categoryId: budget.categoryId,
      categoryName: budget.category.name,
      month: query.month,
      limitAmount: budget.limitAmount,
      spent,
      remaining: budget.limitAmount - spent,
    };
  });
};

export const upsertBudgets = async (
  userId: string,
  entries: BudgetEntry[],
) => {
  const categoryIds = [...new Set(entries.map((entry) => entry.categoryId))];
  const availableCategories = await prisma.category.findMany({
    where: {
      id: { in: categoryIds },
      OR: [{ userId: null }, { userId }],
    },
    select: { id: true },
  });
  if (availableCategories.length !== categoryIds.length) {
    throw new NotFoundError(
      "One or more categories are not available",
      "CATEGORY_NOT_FOUND",
    );
  }

  const operations = entries.map((entry) => {
    const month = monthStart(entry.month);
    return prisma.budget.upsert({
      where: {
        userId_categoryId_month: {
          userId,
          categoryId: entry.categoryId,
          month,
        },
      },
      create: {
        userId,
        categoryId: entry.categoryId,
        month,
        limitAmount: entry.limitAmount,
      },
      update: { limitAmount: entry.limitAmount },
      select: {
        categoryId: true,
        month: true,
        limitAmount: true,
        category: { select: { name: true } },
      },
    });
  });
  const saved = await prisma.$transaction(operations);

  return saved.map((budget) => ({
    categoryId: budget.categoryId,
    categoryName: budget.category.name,
    month: monthString(budget.month),
    limitAmount: budget.limitAmount,
  }));
};
