import { z } from "zod";

const dateOnlySchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}, "Expected a valid YYYY-MM-DD date");

export const exportReceiptsQuerySchema = z
  .object({
    from: dateOnlySchema,
    to: dateOnlySchema,
  })
  .strict()
  .refine((range) => range.from <= range.to, {
    path: ["to"],
    message: "to must be on or after from",
  });

export type ExportReceiptsQuery = z.infer<typeof exportReceiptsQuerySchema>;
