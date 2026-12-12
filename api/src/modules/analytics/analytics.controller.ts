import type { RequestHandler } from "express";
import { getAuthUser } from "../../common/middleware/require-auth.js";
import { getValidatedQuery } from "../../common/middleware/validate.js";
import type {
  DateRangeQuery,
  SummaryQuery,
  TopMerchantsQuery,
  TrendQuery,
} from "./analytics.schemas.js";
import * as analyticsService from "./analytics.service.js";

export const getSummary: RequestHandler = async (request, response) => {
  const user = getAuthUser(request);
  const query = getValidatedQuery<SummaryQuery>(response);
  response.json(await analyticsService.getSummary(user.id, query));
};

export const getByCategory: RequestHandler = async (request, response) => {
  const user = getAuthUser(request);
  const query = getValidatedQuery<DateRangeQuery>(response);
  response.json(await analyticsService.getByCategory(user.id, query));
};

export const getTrend: RequestHandler = async (request, response) => {
  const user = getAuthUser(request);
  const query = getValidatedQuery<TrendQuery>(response);
  response.json(await analyticsService.getTrend(user.id, query));
};

export const getTopMerchants: RequestHandler = async (request, response) => {
  const user = getAuthUser(request);
  const query = getValidatedQuery<TopMerchantsQuery>(response);
  response.json(await analyticsService.getTopMerchants(user.id, query));
};
