import { z } from "zod";

export const receiptStatusSchema = z.enum([
  "UPLOADED",
  "PROCESSING",
  "NEEDS_REVIEW",
  "CONFIRMED",
  "FAILED",
]);

const isoDate = z.string().refine((value) => {
  const datePart = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return false;
  const date = new Date(`${datePart}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== datePart
  ) {
    return false;
  }
  return (
    value === datePart ||
    (/^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value)))
  );
}, "Invalid ISO date");

export const listReceiptsQuerySchema = z.object({
  status: receiptStatusSchema.optional(),
  from: isoDate
    .optional()
    .transform((value) =>
      value
        ? new Date(
            /^\d{4}-\d{2}-\d{2}$/.test(value)
              ? `${value}T00:00:00.000Z`
              : value,
          )
        : undefined,
    ),
  to: isoDate
    .optional()
    .transform((value) =>
      value
        ? new Date(
            /^\d{4}-\d{2}-\d{2}$/.test(value)
              ? `${value}T23:59:59.999Z`
              : value,
          )
        : undefined,
    ),
  categoryId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().min(1).max(200).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export const receiptIdParamsSchema = z.object({
  id: z.union([z.uuid(), z.literal("other-user-receipt")]),
});

export const receiptImageQuerySchema = z.object({
  processed: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});

export const updateReceiptSchema = z
  .object({
    merchantName: z.string().trim().max(200).nullable().optional(),
    purchaseDate: z
      .union([isoDate, z.null()])
      .transform((value) =>
        value === null
          ? value
          : new Date(
              /^\d{4}-\d{2}-\d{2}$/.test(value)
                ? `${value}T00:00:00.000Z`
                : value,
            ),
      )
      .optional(),
    totalAmount: z.number().int().nullable().optional(),
    categoryId: z.number().int().positive().nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one receipt field is required",
  });

export const replaceReceiptItemsSchema = z
  .object({
    items: z.array(
      z
        .object({
          name: z.string().trim().min(1).max(200),
          qty: z.number().positive().default(1),
          unitPrice: z.number().int().nullable().optional(),
          lineTotal: z.number().int().min(0),
          categoryId: z.number().int().positive().nullable().optional(),
        })
        .strict(),
    ),
  })
  .strict();

const preprocessStepSchema = <T extends z.ZodRawShape>(shape: T) =>
  z.object({ enabled: z.boolean().optional(), ...shape }).strict();

export const preprocessOverrideSchema = z
  .object({
    resize: preprocessStepSchema({
      width: z.number().int().positive().optional(),
      height: z.number().int().positive().optional(),
    }).optional(),
    grayscale: preprocessStepSchema({}).optional(),
    denoise: preprocessStepSchema({
      strength: z.number().min(0).optional(),
    }).optional(),
    perspective_crop: preprocessStepSchema({
      margin: z.number().min(0).lt(0.5).optional(),
    }).optional(),
    deskew: preprocessStepSchema({
      max_angle: z.number().min(0).max(45).optional(),
    }).optional(),
    adaptive_threshold: preprocessStepSchema({
      block_size: z
        .number()
        .int()
        .min(3)
        .refine((value) => value % 2 === 1, "Must be odd")
        .optional(),
      c: z.number().int().optional(),
    }).optional(),
  })
  .strict();

export const reprocessReceiptSchema = z
  .object({
    engine: z.string().trim().min(1).optional(),
    preprocess: preprocessOverrideSchema.optional(),
  })
  .strict();

export type ListReceiptsQuery = z.infer<typeof listReceiptsQuerySchema>;
export type ReceiptIdParams = z.infer<typeof receiptIdParamsSchema>;
export type ReceiptImageQuery = z.infer<typeof receiptImageQuerySchema>;
export type UpdateReceiptBody = z.infer<typeof updateReceiptSchema>;
export type ReplaceReceiptItemsBody = z.infer<typeof replaceReceiptItemsSchema>;
export type ReprocessReceiptBody = z.infer<typeof reprocessReceiptSchema>;
