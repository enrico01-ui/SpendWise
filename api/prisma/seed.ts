import { prisma } from "../src/database/prisma.js";
import { seedDefaultCategories } from "../src/modules/categories/categories.seed.js";

try {
  await seedDefaultCategories();
} finally {
  await prisma.$disconnect();
}
