import { randomUUID } from "node:crypto";
import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Prisma, type ReceiptStatus } from "@prisma/client";
import { env } from "../../config/env.js";
import { prisma } from "../../database/prisma.js";
import {
  AppError,
  ConflictError,
  NotFoundError,
} from "../../common/errors/app-error.js";
import { validateReceipt } from "../validation/validation.service.js";
import type { OcrFields } from "../validation/validation.types.js";
import type {
  ListReceiptsQuery,
  ReprocessReceiptBody,
  ReplaceReceiptItemsBody,
  UpdateReceiptBody,
} from "./receipts.schemas.js";
import { isDuplicate } from "../duplicates/duplicates.js";

export type UploadedImage = { buffer: Buffer; extension: "jpg" | "png" };

const uploadsRoot = (): string => path.resolve(process.cwd(), env.UPLOAD_DIR);
const resolveReceiptFile = (imagePath: string): string =>
  path.resolve(process.cwd(), imagePath);

const isJsonObject = (value: Prisma.JsonValue): value is Prisma.JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const readOcrFields = (
  value: Prisma.JsonValue | undefined,
): OcrFields | undefined => {
  if (value === undefined || !isJsonObject(value)) return undefined;
  const result: OcrFields = {};
  for (const name of ["merchant", "date", "total"] as const) {
    const storedField = value[name];
    if (!storedField || !isJsonObject(storedField)) continue;
    const fieldValue = storedField.value;
    const confidence = storedField.confidence;
    if (
      (typeof fieldValue !== "string" &&
        typeof fieldValue !== "number" &&
        fieldValue !== null) ||
      (typeof confidence !== "number" && confidence !== null)
    ) {
      continue;
    }
    result[name] = { value: fieldValue, confidence };
  }
  return result;
};

const getOcrFieldValue = (
  value: Prisma.JsonValue | undefined,
  name: "merchant" | "date" | "total",
): { found: boolean; value?: string | number | null } => {
  if (!value || !isJsonObject(value)) {
    return { found: false };
  }
  const storedField = value[name];
  if (!storedField || !isJsonObject(storedField)) return { found: false };
  const fieldValue = storedField.value;
  return typeof fieldValue === "string" ||
    typeof fieldValue === "number" ||
    fieldValue === null
    ? { found: true, value: fieldValue }
    : { found: false };
};

const correctionValue = (value: string | number | Date | null): string => {
  if (value === null) return "null";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
};

const assertReviewable = (status: ReceiptStatus): void => {
  if (status !== "NEEDS_REVIEW" && status !== "FAILED") {
    throw new ConflictError(
      "Receipt cannot be changed in its current status",
      "RECEIPT_NOT_EDITABLE",
    );
  }
};

const findReviewableReceipt = async (
  transaction: Prisma.TransactionClient,
  userId: string,
  id: string,
) => {
  const receipt = await transaction.receipt.findFirst({
    where: { id, userId },
    include: {
      ocrRuns: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { fields: true },
      },
    },
  });
  if (!receipt)
    throw new NotFoundError("Receipt not found", "RECEIPT_NOT_FOUND");
  assertReviewable(receipt.status);
  return receipt;
};

export const uploadReceipt = async (
  userId: string,
  image: UploadedImage,
): Promise<{ id: string; status: ReceiptStatus }> => {
  const id = randomUUID();
  const directory = path.join(uploadsRoot(), userId);
  await mkdir(directory, { recursive: true });
  const imagePath = path.join(directory, `${id}.${image.extension}`);
  await writeFile(imagePath, image.buffer);
  try {
    const receipt = await prisma.receipt.create({
      data: {
        id,
        userId,
        imagePath: path
          .relative(process.cwd(), imagePath)
          .replaceAll("\\", "/"),
        status: "UPLOADED",
      },
    });
    return { id: receipt.id, status: receipt.status };
  } catch (error) {
    await unlink(imagePath).catch(() => undefined);
    throw error;
  }
};

export const listReceipts = async (
  userId: string,
  filters: ListReceiptsQuery,
) => {
  const where = {
    userId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.categoryId !== undefined
      ? { categoryId: filters.categoryId }
      : {}),
    ...(filters.q
      ? { merchantName: { contains: filters.q, mode: "insensitive" as const } }
      : {}),
    ...(filters.from || filters.to
      ? {
          createdAt: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lte: filters.to } : {}),
          },
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.receipt.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.receipt.count({ where }),
  ]);
  return { items, page: filters.page, pageSize: filters.pageSize, total };
};

export const getReceipt = async (userId: string, id: string) => {
  const receipt = await prisma.receipt.findFirst({
    where: { id, userId },
    include: {
      items: true,
      duplicateOf: {
        select: {
          id: true,
          imageHash: true,
          merchantName: true,
          purchaseDate: true,
          totalAmount: true,
        },
      },
      corrections: true,
      ocrRuns: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { engine: true, fields: true, durationMs: true },
      },
    },
  });
  if (!receipt)
    throw new NotFoundError("Receipt not found", "RECEIPT_NOT_FOUND");
  const { ocrRuns, ...receiptData } = receipt;
  const duplicateOf = receiptData.duplicateOf
    ? {
        id: receiptData.duplicateOf.id,
        merchantName: receiptData.duplicateOf.merchantName,
        purchaseDate: receiptData.duplicateOf.purchaseDate,
        totalAmount: receiptData.duplicateOf.totalAmount,
        reason: isDuplicate(receiptData, receiptData.duplicateOf).reason,
      }
    : null;
  return {
    ...receiptData,
    warnings: validateReceipt(
      {
        merchantName: receiptData.merchantName,
        purchaseDate: receiptData.purchaseDate,
        totalAmount: receiptData.totalAmount,
      },
      receiptData.items,
      readOcrFields(ocrRuns[0]?.fields),
    ),
    latestOcr: ocrRuns[0]
      ? {
          engine: ocrRuns[0].engine,
          fields: ocrRuns[0].fields,
          durationMs: ocrRuns[0].durationMs,
        }
      : null,
    duplicateOf,
  };
};

export const updateReceipt = async (
  userId: string,
  id: string,
  changes: UpdateReceiptBody,
) =>
  prisma.$transaction(async (transaction) => {
    const receipt = await findReviewableReceipt(transaction, userId, id);
    const updateData: Prisma.ReceiptUncheckedUpdateInput = {};
    const corrections: Prisma.CorrectionCreateManyInput[] = [];
    const ocrFields = receipt.ocrRuns[0]?.fields;
    const fields = [
      "merchantName",
      "purchaseDate",
      "totalAmount",
      "categoryId",
    ] as const;

    for (const field of fields) {
      if (!(field in changes)) continue;
      const newValue = changes[field];
      if (newValue === undefined) continue;
      const previousValue = receipt[field];
      const valuesEqual =
        previousValue instanceof Date && newValue instanceof Date
          ? previousValue.getTime() === newValue.getTime()
          : previousValue === newValue;
      if (valuesEqual) continue;

      updateData[field] = newValue;
      const ocrField =
        field === "merchantName"
          ? "merchant"
          : field === "purchaseDate"
            ? "date"
            : field === "totalAmount"
              ? "total"
              : undefined;
      const ocrValue = ocrField
        ? getOcrFieldValue(ocrFields, ocrField)
        : { found: false as const };
      const originalValue = ocrValue.found ? ocrValue.value : previousValue;
      corrections.push({
        receiptId: id,
        field,
        ocrValue:
          originalValue === null || originalValue === undefined
            ? null
            : correctionValue(originalValue),
        correctedValue: correctionValue(newValue),
      });
    }

    const updated = await transaction.receipt.update({
      where: { id },
      data: updateData,
    });
    if (corrections.length > 0) {
      await transaction.correction.createMany({ data: corrections });
    }
    return updated;
  });

export const replaceReceiptItems = async (
  userId: string,
  id: string,
  body: ReplaceReceiptItemsBody,
) =>
  prisma.$transaction(async (transaction) => {
    await findReviewableReceipt(transaction, userId, id);
    await transaction.receiptItem.deleteMany({ where: { receiptId: id } });
    const items = [];
    for (const item of body.items) {
      items.push(
        await transaction.receiptItem.create({
          data: { ...item, receiptId: id },
        }),
      );
    }
    return { items };
  });

export const confirmReceipt = async (userId: string, id: string) =>
  prisma.$transaction(async (transaction) => {
    const receipt = await transaction.receipt.findFirst({
      where: { id, userId },
      include: {
        items: true,
        ocrRuns: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { fields: true },
        },
      },
    });
    if (!receipt)
      throw new NotFoundError("Receipt not found", "RECEIPT_NOT_FOUND");
    assertReviewable(receipt.status);

    const warnings = validateReceipt(
      {
        merchantName: receipt.merchantName,
        purchaseDate: receipt.purchaseDate,
        totalAmount: receipt.totalAmount,
      },
      receipt.items,
      readOcrFields(receipt.ocrRuns[0]?.fields),
    );
    if (warnings.some((warning) => warning.severity === "error")) {
      throw new AppError(
        422,
        "RECEIPT_VALIDATION_FAILED",
        "Receipt has errors",
        {
          warnings,
        },
      );
    }

    return transaction.receipt.update({
      where: { id },
      data: { status: "CONFIRMED", confirmedAt: new Date() },
    });
  });

export const reprocessReceipt = async (
  userId: string,
  id: string,
  overrides: ReprocessReceiptBody,
) =>
  prisma.$transaction(async (transaction) => {
    const receipt = await transaction.receipt.findFirst({
      where: { id, userId },
      select: { id: true, status: true },
    });
    if (!receipt)
      throw new NotFoundError("Receipt not found", "RECEIPT_NOT_FOUND");
    assertReviewable(receipt.status);

    const hasOverrides =
      overrides.engine !== undefined || overrides.preprocess !== undefined;
    const processingOverride = hasOverrides ? overrides : Prisma.DbNull;
    return transaction.receipt.update({
      where: { id },
      data: {
        status: "UPLOADED",
        processingAttempts: 0,
        nextAttemptAt: null,
        lastError: null,
        processingOverride,
      },
      select: { id: true, status: true },
    });
  });

export const getReceiptImage = async (
  userId: string,
  id: string,
  processed: boolean,
): Promise<string> => {
  const receipt = await prisma.receipt.findFirst({ where: { id, userId } });
  if (!receipt)
    throw new NotFoundError("Receipt not found", "RECEIPT_NOT_FOUND");
  const originalPath = resolveReceiptFile(receipt.imagePath);
  const imagePath = processed
    ? path.join(
        path.dirname(originalPath),
        `${path.basename(originalPath, path.extname(originalPath))}.processed.png`,
      )
    : originalPath;
  try {
    await stat(imagePath);
  } catch {
    throw new NotFoundError(
      "Receipt image not found",
      "RECEIPT_IMAGE_NOT_FOUND",
    );
  }
  return imagePath;
};

export const deleteReceipt = async (
  userId: string,
  id: string,
): Promise<void> => {
  const receipt = await prisma.receipt.findFirst({ where: { id, userId } });
  if (!receipt)
    throw new NotFoundError("Receipt not found", "RECEIPT_NOT_FOUND");
  await prisma.receipt.delete({ where: { id } });
  const originalPath = resolveReceiptFile(receipt.imagePath);
  const processedPath = path.join(
    path.dirname(originalPath),
    `${path.basename(originalPath, path.extname(originalPath))}.processed.png`,
  );
  await Promise.all(
    [originalPath, processedPath].map((filePath) =>
      unlink(filePath).catch(() => undefined),
    ),
  );
};
