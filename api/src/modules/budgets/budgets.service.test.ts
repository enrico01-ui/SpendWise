import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  budget: {
    findMany: vi.fn(),
    upsert: vi.fn(),
  },
  category: { findMany: vi.fn() },
  receipt: { groupBy: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("../../database/prisma.js", () => ({ prisma }));

import { NotFoundError } from "../../common/errors/app-error.js";
import { getBudgets, upsertBudgets } from "./budgets.service.js";

describe("budgets service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calculates confirmed spending for the month and isolates users", async () => {
    prisma.budget.findMany
      .mockResolvedValueOnce([
        {
          categoryId: 1,
          month: new Date("2026-02-01T00:00:00.000Z"),
          limitAmount: 10_000,
          category: { name: "Groceries" },
        },
      ])
      .mockResolvedValueOnce([]);
    prisma.receipt.groupBy.mockResolvedValueOnce([
      { categoryId: 1, _sum: { totalAmount: 4_000 } },
    ]);

    await expect(
      getBudgets("user-1", { month: "2026-02" }),
    ).resolves.toEqual([
      {
        categoryId: 1,
        categoryName: "Groceries",
        month: "2026-02",
        limitAmount: 10_000,
        spent: 4_000,
        remaining: 6_000,
      },
    ]);
    await expect(
      getBudgets("user-2", { month: "2026-02" }),
    ).resolves.toEqual([]);

    expect(prisma.budget.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          userId: "user-1",
          month: new Date("2026-02-01T00:00:00.000Z"),
        },
      }),
    );
    expect(prisma.budget.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: {
          userId: "user-2",
          month: new Date("2026-02-01T00:00:00.000Z"),
        },
      }),
    );
    expect(prisma.receipt.groupBy).toHaveBeenCalledWith(
      {
        by: ["categoryId"],
        where: {
          userId: "user-1",
          status: "CONFIRMED",
          purchaseDate: {
            gte: new Date("2026-02-01T00:00:00.000Z"),
            lt: new Date("2026-03-01T00:00:00.000Z"),
          },
          categoryId: { in: [1] },
        },
        _sum: { totalAmount: true },
      },
    );
  });

  it("uses the unique user/category/month key for repeatable upserts", async () => {
    const savedBudget = {
      categoryId: 1,
      month: new Date("2026-02-01T00:00:00.000Z"),
      limitAmount: 12_000,
      category: { name: "Groceries" },
    };
    prisma.category.findMany.mockResolvedValue([{ id: 1 }]);
    prisma.budget.upsert.mockResolvedValue(savedBudget);
    prisma.$transaction.mockResolvedValue([savedBudget]);
    const entries = [
      { categoryId: 1, month: "2026-02", limitAmount: 12_000 },
    ];

    await upsertBudgets("user-1", entries);
    await upsertBudgets("user-1", entries);

    expect(prisma.budget.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.budget.upsert).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          userId_categoryId_month: {
            userId: "user-1",
            categoryId: 1,
            month: new Date("2026-02-01T00:00:00.000Z"),
          },
        },
        create: {
          userId: "user-1",
          categoryId: 1,
          month: new Date("2026-02-01T00:00:00.000Z"),
          limitAmount: 12_000,
        },
        update: { limitAmount: 12_000 },
      }),
    );
  });

  it("does not allow budgets for another user's category", async () => {
    prisma.category.findMany.mockResolvedValue([]);

    await expect(
      upsertBudgets("user-1", [
        { categoryId: 9, month: "2026-02", limitAmount: 20_000 },
      ]),
    ).rejects.toBeInstanceOf(NotFoundError);

    expect(prisma.category.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: { in: [9] },
          OR: [{ userId: null }, { userId: "user-1" }],
        },
      }),
    );
    expect(prisma.budget.upsert).not.toHaveBeenCalled();
  });
});
