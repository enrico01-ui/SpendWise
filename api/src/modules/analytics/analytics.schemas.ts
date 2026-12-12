import { z } from "zod";

const dateOnlySchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}, "Expected a valid YYYY-MM-DD date");

const dateRangeSchema = z.object({
  from: dateOnlySchema,
  to: dateOnlySchema,
});

export const summaryQuerySchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Expected a YYYY-MM month")
      .optional(),
  })
  .strict();

export const dateRangeQuerySchema = dateRangeSchema
  .strict()
  .refine((range) => range.from <= range.to, {
    path: ["to"],
    message: "to must be on or after from",
  });

export const trendQuerySchema = dateRangeSchema
  .extend({
    granularity: z.enum(["week", "month"]),
  })
  .strict()
  .refine((range) => range.from <= range.to, {
    path: ["to"],
    message: "to must be on or after from",
  });

export const topMerchantsQuerySchema = dateRangeSchema
  .extend({
    limit: z.coerce.number().int().positive().default(10),
  })
  .strict()
  .refine((range) => range.from <= range.to, {
    path: ["to"],
    message: "to must be on or after from",
  });

export type SummaryQuery = z.infer<typeof summaryQuerySchema>;
export type DateRangeQuery = z.infer<typeof dateRangeQuerySchema>;
export type TrendQuery = z.infer<typeof trendQuerySchema>;
export type TopMerchantsQuery = z.infer<typeof topMerchantsQuerySchema>;
