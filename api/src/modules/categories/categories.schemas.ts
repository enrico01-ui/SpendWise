import { z } from "zod";

const categoryNameSchema = z.string().trim().min(1).max(100);
const categoryKeywordsSchema = z
  .array(z.string().trim().min(1).max(100))
  .max(100);

export const categoryIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const createCategorySchema = z
  .object({
    name: categoryNameSchema,
    keywords: categoryKeywordsSchema.default([]),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: categoryNameSchema.optional(),
    keywords: categoryKeywordsSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one category field is required",
  });

export type CategoryIdParams = z.infer<typeof categoryIdParamsSchema>;
export type CreateCategoryBody = z.infer<typeof createCategorySchema>;
export type UpdateCategoryBody = z.infer<typeof updateCategorySchema>;
