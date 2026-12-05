import { Router } from "express";
import { requireAuth } from "../../common/middleware/require-auth.js";
import {
  uploadReceiptFile,
  validateReceiptMagicBytes,
} from "../../common/middleware/upload.js";
import { validate } from "../../common/middleware/validate.js";
import {
  confirmReceipt,
  deleteReceipt,
  getReceipt,
  getReceiptImage,
  listReceipts,
  reprocessReceipt,
  replaceReceiptItems,
  updateReceipt,
  uploadReceipt,
} from "./receipts.controller.js";
import {
  listReceiptsQuerySchema,
  reprocessReceiptSchema,
  replaceReceiptItemsSchema,
  receiptIdParamsSchema,
  receiptImageQuerySchema,
  updateReceiptSchema,
} from "./receipts.schemas.js";

export const receiptRouter = Router();

receiptRouter.use(requireAuth);
receiptRouter.post(
  "/",
  uploadReceiptFile,
  validateReceiptMagicBytes,
  uploadReceipt,
);
receiptRouter.get(
  "/",
  validate({ query: listReceiptsQuerySchema }),
  listReceipts,
);
receiptRouter.get(
  "/:id",
  validate({ params: receiptIdParamsSchema }),
  getReceipt,
);
receiptRouter.get(
  "/:id/image",
  validate({ params: receiptIdParamsSchema, query: receiptImageQuerySchema }),
  getReceiptImage,
);
receiptRouter.patch(
  "/:id",
  validate({ params: receiptIdParamsSchema, body: updateReceiptSchema }),
  updateReceipt,
);
receiptRouter.put(
  "/:id/items",
  validate({ params: receiptIdParamsSchema, body: replaceReceiptItemsSchema }),
  replaceReceiptItems,
);
receiptRouter.post(
  "/:id/confirm",
  validate({ params: receiptIdParamsSchema }),
  confirmReceipt,
);
receiptRouter.post(
  "/:id/reprocess",
  validate({ params: receiptIdParamsSchema, body: reprocessReceiptSchema }),
  reprocessReceipt,
);
receiptRouter.delete(
  "/:id",
  validate({ params: receiptIdParamsSchema }),
  deleteReceipt,
);
