import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  $transaction: vi.fn(),
  category: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  budget: { count: vi.fn() },
  receipt: { updateMany: vi.fn() },
  receiptItem: { updateMany: vi.fn() },
}));

vi.mock("../../database/prisma.js", () => ({ prisma }));

import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "./categories.service.js";

describe("categories service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(
      (operation: (transaction: typeof prisma) => Promise<void>) =>
        operation(prisma),
    );
  });

  it("lists defaults and only the requesting user's categories", async () => {
    prisma.category.findMany.mockResolvedValue([]);

    await listCategories("user-1");

    expect(prisma.category.findMany).toHaveBeenCalledWith({
      where: { OR: [{ userId: null }, { userId: "user-1" }] },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
  });

  it("creates a category owned by the requesting user", async () => {
    prisma.category.create.mockResolvedValue({ id: 8 });

    await createCategory("user-1", {
      name: "Coffee",
      keywords: ["latte"],
    });

    expect(prisma.category.create).toHaveBeenCalledWith({
      data: { userId: "user-1", name: "Coffee", keywords: ["latte"] },
    });
  });

  it("updates only a category owned by the requesting user", async () => {
    prisma.category.findFirst.mockResolvedValue({ id: 8 });
    prisma.category.update.mockResolvedValue({ id: 8, name: "Coffee Shops" });

    await updateCategory("user-1", 8, { name: "Coffee Shops" });

    expect(prisma.category.findFirst).toHaveBeenCalledWith({
      where: { id: 8, userId: "user-1" },
      select: { id: true },
    });
    expect(prisma.category.update).toHaveBeenCalledWith({
      where: { id: 8 },
      data: { name: "Coffee Shops" },
    });
  });

  it("does not allow updating a default or another user's category", async () => {
    prisma.category.findFirst.mockResolvedValue(null);

    await expect(
      updateCategory("user-1", 8, { name: "Changed" }),
    ).rejects.toMatchObject({ status: 404, code: "CATEGORY_NOT_FOUND" });
    expect(prisma.category.update).not.toHaveBeenCalled();
  });

  it("nulls receipt and item references before deleting an owned category", async () => {
    prisma.category.findFirst.mockResolvedValue({ id: 8 });
    prisma.budget.count.mockResolvedValue(0);

    await deleteCategory("user-1", 8);

    expect(prisma.receipt.updateMany).toHaveBeenCalledWith({
      where: { categoryId: 8 },
      data: { categoryId: null },
    });
    expect(prisma.receiptItem.updateMany).toHaveBeenCalledWith({
      where: { categoryId: 8 },
      data: { categoryId: null },
    });
    expect(prisma.category.delete).toHaveBeenCalledWith({ where: { id: 8 } });
  });

  it("does not allow deleting another user's category", async () => {
    prisma.category.findFirst.mockResolvedValue(null);

    await expect(deleteCategory("user-1", 8)).rejects.toMatchObject({
      status: 404,
      code: "CATEGORY_NOT_FOUND",
    });
    expect(prisma.category.delete).not.toHaveBeenCalled();
  });

  it("preserves budgets and rejects deletion with a conflict", async () => {
    prisma.category.findFirst.mockResolvedValue({ id: 8 });
    prisma.budget.count.mockResolvedValue(1);

    await expect(deleteCategory("user-1", 8)).rejects.toMatchObject({
      status: 409,
      code: "CATEGORY_IN_USE",
    });
    expect(prisma.receipt.updateMany).not.toHaveBeenCalled();
    expect(prisma.receiptItem.updateMany).not.toHaveBeenCalled();
    expect(prisma.category.delete).not.toHaveBeenCalled();
  });
});
