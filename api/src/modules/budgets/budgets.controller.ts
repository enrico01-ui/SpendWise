import type { RequestHandler } from "express";
import { getAuthUser } from "../../common/middleware/require-auth.js";
import {
  getValidatedBody,
  getValidatedQuery,
} from "../../common/middleware/validate.js";
import type {
  BudgetMonthQuery,
  UpsertBudgetsBody,
} from "./budgets.schemas.js";
import * as budgetsService from "./budgets.service.js";

export const getBudgets: RequestHandler = async (request, response) => {
  const user = getAuthUser(request);
  const query = getValidatedQuery<BudgetMonthQuery>(response);
  response.json(await budgetsService.getBudgets(user.id, query));
};

export const upsertBudgets: RequestHandler = async (request, response) => {
  const user = getAuthUser(request);
  const body = getValidatedBody<UpsertBudgetsBody>(response);
  response.json(await budgetsService.upsertBudgets(user.id, body.budgets));
};
