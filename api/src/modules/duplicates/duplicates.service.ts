import { Prisma } from "@prisma/client";
import {
  NotFoundError,
} from "../../common/errors/app-error.js";
import { prisma } from "../../database/prisma.js";
import { deleteReceipt } from "../receipts/receipts.service.js";
import { isDuplicate, type DuplicateRecord } from "./duplicates.js";
import type { ResolveDuplicateBody } from "./duplicates.schemas.js";

export type ReceiptForMatching = DuplicateRecord & {
  id: string;
  userId: string;
};

type DuplicateCandidate = DuplicateRecord & { id: string };

export const findDuplicate = async (receipt: ReceiptForMatching) => {
  const conditions: Prisma.Sql[] = [];
  if (receipt.imageHash !== null) {
    conditions.push(Prisma.sql`candidate."imageHash" IS NOT NULL`);
  }
  if (receipt.purchaseDate !== null) {
    conditions.push(
      Prisma.sql`candidate."purchaseDate" = ${receipt.purchaseDate}::date`,
    );
  }
  if (receipt.merchantName?.trim()) {
    conditions.push(
      Prisma.sql`candidate."merchantName" % ${receipt.merchantName}`,
    );
  }
  if (conditions.length === 0) return null;

  const candidates = await prisma.$queryRaw<DuplicateCandidate[]>(
    Prisma.sql`
      SELECT candidate."id", candidate."imageHash", candidate."merchantName",
        candidate."purchaseDate", candidate."totalAmount"
      FROM "Receipt" AS candidate
      WHERE candidate."userId" = ${receipt.userId}
        AND candidate."id" <> ${receipt.id}
        AND (${Prisma.join(conditions, " OR ")})
    `,
  );
  for (const candidate of candidates) {
    const match = isDuplicate(receipt, candidate);
    if (match.isDuplicate) {
      return { id: candidate.id, reason: match.reason };
    }
  }
  return null;
};

export const resolveDuplicate = async (
  userId: string,
  id: string,
  body: ResolveDuplicateBody,
) => {
  if (body.action === "discard") {
    await deleteReceipt(userId, id);
    return { id, action: body.action };
  }

  const result = await prisma.receipt.updateMany({
    where: { id, userId },
    data: { duplicateOfId: null, duplicateReviewedAt: new Date() },
  });
  if (result.count === 0) {
    throw new NotFoundError("Receipt not found", "RECEIPT_NOT_FOUND");
  }
  return { id, action: body.action };
};
