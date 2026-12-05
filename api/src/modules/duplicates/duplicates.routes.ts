import { Router } from "express";
import { requireAuth } from "../../common/middleware/require-auth.js";
import { validate } from "../../common/middleware/validate.js";
import { resolveDuplicate } from "./duplicates.controller.js";
import {
  duplicateIdParamsSchema,
  resolveDuplicateBodySchema,
} from "./duplicates.schemas.js";

export const duplicateRouter = Router();

duplicateRouter.use(requireAuth);
duplicateRouter.post(
  "/:id/resolve-duplicate",
  validate({
    params: duplicateIdParamsSchema,
    body: resolveDuplicateBodySchema,
  }),
  resolveDuplicate,
);
