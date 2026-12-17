import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcrypt";
import type { ReceiptStatus } from "@prisma/client";
import { prisma } from "../src/database/prisma.js";
import { env } from "../src/config/env.js";
import { BCRYPT_COST } from "../src/modules/auth/auth.constants.js";
import { seedDefaultCategories } from "../src/modules/categories/categories.seed.js";
import { createDemoReceiptFixtures } from "../src/modules/demo/demo-fixtures.js";

const demoEmail = "demo@spendwise.local";
const demoName = "SpendWise Demo";
const confirmedStatus: ReceiptStatus = "CONFIRMED";
const demoBudgets = [
  { categoryName: "Makanan & Minuman", limitAmount: 700000 },
  { categoryName: "Transportasi", limitAmount: 400000 },
  { categoryName: "Belanja Harian", limitAmount: 500000 },
] as const;

const escapeXml = (value: string): string =>
  value.replace(/[<>&'"]/g, (character) => {
    const entities: Record<string, string> = {
      "<": "&lt;",
      ">": "&gt;",
      "&": "&amp;",
      "'": "&apos;",
      '"': "&quot;",
    };
    return entities[character] ?? character;
  });

const createDemoImage = (
  merchantName: string,
  itemName: string,
  totalAmount: number,
): string => `
<svg xmlns="http://www.w3.org/2000/svg" width="420" height="560" viewBox="0 0 420 560">
  <rect width="100%" height="100%" fill="#f8fafc"/>
  <rect x="30" y="24" width="360" height="512" rx="8" fill="#fff" stroke="#cbd5e1"/>
  <text x="54" y="76" font-family="monospace" font-size="22" font-weight="bold">SPENDWISE DEMO</text>
  <text x="54" y="112" font-family="monospace" font-size="16">${escapeXml(merchantName)}</text>
  <text x="54" y="164" font-family="monospace" font-size="14">SYNTHETIC SAMPLE - NOT A REAL RECEIPT</text>
  <path d="M54 190h312M54 416h312" stroke="#94a3b8" stroke-dasharray="5 5"/>
  <text x="54" y="238" font-family="monospace" font-size="16">${escapeXml(itemName)}</text>
  <text x="54" y="286" font-family="monospace" font-size="16">Rp ${totalAmount.toLocaleString("id-ID")}</text>
  <text x="54" y="458" font-family="monospace" font-size="16" font-weight="bold">TOTAL: Rp ${totalAmount.toLocaleString("id-ID")}</text>
</svg>`;

const seedDemo = async (): Promise<void> => {
  const demoPassword = env.DEMO_PASSWORD;
  if (!demoPassword) {
    throw new Error("DEMO_PASSWORD is required to seed the demo account");
  }

  await seedDefaultCategories();
  const fixtures = createDemoReceiptFixtures(new Date());
  const defaultCategories = await prisma.category.findMany({
    where: { userId: null },
    select: { id: true, name: true },
  });
  const categoryIds = new Map(
    defaultCategories.map((category) => [category.name, category.id]),
  );
  const requiredCategoryNames = new Set([
    ...fixtures.map((fixture) => fixture.categoryName),
    ...demoBudgets.map((budget) => budget.categoryName),
  ]);
  for (const categoryName of requiredCategoryNames) {
    if (!categoryIds.has(categoryName)) {
      throw new Error(`Missing default category for demo seed: ${categoryName}`);
    }
  }

  const passwordHash = await bcrypt.hash(demoPassword, BCRYPT_COST);
  const demoUser = await prisma.user.upsert({
    where: { email: demoEmail },
    update: { name: demoName, passwordHash },
    create: { email: demoEmail, name: demoName, passwordHash },
    select: { id: true },
  });
  const uploadDirectory = path.resolve(process.cwd(), env.UPLOAD_DIR);
  await mkdir(uploadDirectory, { recursive: true });

  const imagePaths = await Promise.all(
    fixtures.map(async (fixture) => {
      const imagePath = path.join(uploadDirectory, fixture.imageFileName);
      await writeFile(
        imagePath,
        createDemoImage(
          fixture.merchantName,
          fixture.itemName,
          fixture.totalAmount,
        ),
        "utf8",
      );
      return path.relative(process.cwd(), imagePath);
    }),
  );

  const currentMonth = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1),
  );
  await prisma.$transaction(async (transaction) => {
    for (const [index, fixture] of fixtures.entries()) {
      const categoryId = categoryIds.get(fixture.categoryName);
      if (categoryId === undefined) {
        throw new Error(`Missing category id for ${fixture.categoryName}`);
      }

      const existing = await transaction.receipt.findUnique({
        where: { id: fixture.id },
        select: { userId: true },
      });
      if (existing && existing.userId !== demoUser.id) {
        throw new Error(`Demo receipt ${fixture.id} belongs to another user`);
      }

      const receiptFields = {
        userId: demoUser.id,
        imagePath: imagePaths[index],
        status: confirmedStatus,
        merchantName: fixture.merchantName,
        purchaseDate: fixture.purchaseDate,
        totalAmount: fixture.totalAmount,
        categoryId,
        confirmedAt: new Date(),
      };
      const item = {
        name: fixture.itemName,
        qty: 1,
        unitPrice: fixture.totalAmount,
        lineTotal: fixture.totalAmount,
        categoryId,
      };

      if (existing) {
        await transaction.receipt.update({
          where: { id: fixture.id },
          data: {
            ...receiptFields,
            items: { deleteMany: {}, create: [item] },
          },
        });
      } else {
        await transaction.receipt.create({
          data: {
            id: fixture.id,
            ...receiptFields,
            items: { create: [item] },
          },
        });
      }
    }

    for (const budget of demoBudgets) {
      const categoryId = categoryIds.get(budget.categoryName);
      if (categoryId === undefined) {
        throw new Error(`Missing category id for ${budget.categoryName}`);
      }
      await transaction.budget.upsert({
        where: {
          userId_categoryId_month: {
            userId: demoUser.id,
            categoryId,
            month: currentMonth,
          },
        },
        update: { limitAmount: budget.limitAmount },
        create: {
          userId: demoUser.id,
          categoryId,
          month: currentMonth,
          limitAmount: budget.limitAmount,
        },
      });
    }
  });

  console.log(
    `Seeded ${fixtures.length} synthetic confirmed receipts for ${demoEmail}`,
  );
};

try {
  await seedDemo();
} finally {
  await prisma.$disconnect();
}
