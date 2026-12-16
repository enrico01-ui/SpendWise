import { Router } from "express";
import { requireAuth } from "../../common/middleware/require-auth.js";
import { validate } from "../../common/middleware/validate.js";
import { getBudgets, upsertBudgets } from "./budgets.controller.js";
import {
  budgetMonthQuerySchema,
  upsertBudgetsSchema,
} from "./budgets.schemas.js";

export const budgetsRouter = Router();

budgetsRouter.use(requireAuth);
budgetsRouter.get(
  "/",
  validate({ query: budgetMonthQuerySchema }, 422),
  getBudgets,
);
budgetsRouter.put("/", validate({ body: upsertBudgetsSchema }), upsertBudgets);
