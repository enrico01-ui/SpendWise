import { Router } from "express";
import { requireAuth } from "../../common/middleware/require-auth.js";
import { validate } from "../../common/middleware/validate.js";
import { exportReceiptsCsv } from "./export.controller.js";
import { exportReceiptsQuerySchema } from "./export.schemas.js";

export const exportRouter = Router();

exportRouter.use(requireAuth);
exportRouter.get(
  "/receipts.csv",
  validate({ query: exportReceiptsQuerySchema }, 422),
  exportReceiptsCsv,
);
