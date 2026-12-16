import { z } from "zod";

const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Expected a YYYY-MM month");

const budgetEntrySchema = z
  .object({
    categoryId: z.number().int().positive(),
    month: monthSchema,
    limitAmount: z.number().int().nonnegative(),
  })
  .strict();

export const budgetMonthQuerySchema = z
  .object({ month: monthSchema })
  .strict();

export const upsertBudgetsSchema = z
  .object({
    budgets: z.array(budgetEntrySchema).min(1),
  })
  .strict()
  .refine(
    ({ budgets }) =>
      new Set(
        budgets.map(({ categoryId, month }) => `${categoryId}:${month}`),
      ).size === budgets.length,
    {
      path: ["budgets"],
      message: "Each category and month pair must be unique",
    },
  );

export type BudgetMonthQuery = z.infer<typeof budgetMonthQuerySchema>;
export type BudgetEntry = z.infer<typeof budgetEntrySchema>;
export type UpsertBudgetsBody = z.infer<typeof upsertBudgetsSchema>;
