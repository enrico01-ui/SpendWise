import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { logger } from "./common/logger.js";
import { requestId } from "./common/middleware/request-id.js";
import { errorHandler } from "./common/middleware/error-handler.js";
import { notFound } from "./common/middleware/not-found.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { receiptRouter } from "./modules/receipts/receipts.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import cors from "cors";
import { env } from "./config/env.js";
import { duplicateRouter } from "./modules/duplicates/duplicates.routes.js";
import { categoriesRouter } from "./modules/categories/categories.routes.js";
import { analyticsRouter } from "./modules/analytics/analytics.routes.js";
import { budgetsRouter } from "./modules/budgets/budgets.routes.js";
import { exportRouter } from "./modules/export/export.routes.js";

export const createApp = () => {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      customProps: (_request, response) => ({
        requestId: response.locals.requestId,
      }),
    }),
  );
  app.use(
    cors({
      origin: env.APP_ORIGIN,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    }),
  );
  app.use(express.json({ limit: "100kb" }));

  app.use("/health", healthRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/categories", categoriesRouter);
  app.use("/api/v1/analytics", analyticsRouter);
  app.use("/api/v1/budgets", budgetsRouter);
  app.use("/api/v1/export", exportRouter);
  app.use("/api/v1/receipts", duplicateRouter);
  app.use("/api/v1/receipts", receiptRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
};
