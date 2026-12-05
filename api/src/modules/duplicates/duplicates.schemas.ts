import { z } from "zod";

export const duplicateIdParamsSchema = z.object({ id: z.uuid() });

export const resolveDuplicateBodySchema = z
  .object({ action: z.enum(["keep", "discard"]) })
  .strict();

export type DuplicateIdParams = z.infer<typeof duplicateIdParamsSchema>;
export type ResolveDuplicateBody = z.infer<
  typeof resolveDuplicateBodySchema
>;
