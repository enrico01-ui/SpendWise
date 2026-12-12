import { Router } from "express";
import { requireAuth } from "../../common/middleware/require-auth.js";
import { validate } from "../../common/middleware/validate.js";
import {
  getByCategory,
  getSummary,
  getTopMerchants,
  getTrend,
} from "./analytics.controller.js";
import {
  dateRangeQuerySchema,
  summaryQuerySchema,
  topMerchantsQuerySchema,
  trendQuerySchema,
} from "./analytics.schemas.js";

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth);
analyticsRouter.get(
  "/summary",
  validate({ query: summaryQuerySchema }, 422),
  getSummary,
);
analyticsRouter.get(
  "/by-category",
  validate({ query: dateRangeQuerySchema }, 422),
  getByCategory,
);
analyticsRouter.get(
  "/trend",
  validate({ query: trendQuerySchema }, 422),
  getTrend,
);
analyticsRouter.get(
  "/top-merchants",
  validate({ query: topMerchantsQuerySchema }, 422),
  getTopMerchants,
);
