import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../database/prisma.js";
import { defaultCategories } from "../../../prisma/seed/categories.js";

type CategorySeedDatabase = Pick<PrismaClient, "category">;

export const seedDefaultCategories = async (
  database: CategorySeedDatabase = prisma,
): Promise<void> => {
  for (const category of defaultCategories) {
    const existing = await database.category.findFirst({
      where: { userId: null, name: category.name },
      select: { id: true },
    });
    if (existing) {
      await database.category.update({
        where: { id: existing.id },
        data: { keywords: category.keywords },
      });
    } else {
      await database.category.create({
        data: {
          userId: null,
          name: category.name,
          keywords: category.keywords,
        },
      });
    }
  }
};
