import { Prisma } from "@prisma/client";
import { ConflictError, NotFoundError } from "../../common/errors/app-error.js";
import { prisma } from "../../database/prisma.js";
import type {
  CreateCategoryBody,
  UpdateCategoryBody,
} from "./categories.schemas.js";

const categoryNotFound = (): NotFoundError =>
  new NotFoundError("Category not found", "CATEGORY_NOT_FOUND");

export const listCategories = (userId: string) =>
  prisma.category.findMany({
    where: { OR: [{ userId: null }, { userId }] },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });

export const createCategory = (userId: string, input: CreateCategoryBody) =>
  prisma.category.create({
    data: { ...input, userId },
  });

export const updateCategory = async (
  userId: string,
  id: number,
  input: UpdateCategoryBody,
) => {
  const category = await prisma.category.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!category) throw categoryNotFound();

  return prisma.category.update({
    where: { id },
    data: input,
  });
};

export const deleteCategory = async (userId: string, id: number) => {
  try {
    await prisma.$transaction(async (transaction) => {
      const category = await transaction.category.findFirst({
        where: { id, userId },
        select: { id: true },
      });
      if (!category) throw categoryNotFound();

      const budgetCount = await transaction.budget.count({
        where: { categoryId: id },
      });
      if (budgetCount > 0) {
        throw new ConflictError(
          "Category is used by one or more budgets",
          "CATEGORY_IN_USE",
        );
      }

      await transaction.receipt.updateMany({
        where: { categoryId: id },
        data: { categoryId: null },
      });
      await transaction.receiptItem.updateMany({
        where: { categoryId: id },
        data: { categoryId: null },
      });
      await transaction.category.delete({ where: { id } });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      throw new ConflictError(
        "Category is used by one or more budgets",
        "CATEGORY_IN_USE",
      );
    }
    throw error;
  }
};
