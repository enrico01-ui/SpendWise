import type { RequestHandler } from "express";
import { getAuthUser } from "../../common/middleware/require-auth.js";
import {
  getValidatedBody,
  getValidatedParams,
} from "../../common/middleware/validate.js";
import type {
  CategoryIdParams,
  CreateCategoryBody,
  UpdateCategoryBody,
} from "./categories.schemas.js";
import * as categoriesService from "./categories.service.js";

export const listCategories: RequestHandler = async (request, response) => {
  const user = getAuthUser(request);
  response.json(await categoriesService.listCategories(user.id));
};

export const createCategory: RequestHandler = async (request, response) => {
  const user = getAuthUser(request);
  const body = getValidatedBody<CreateCategoryBody>(response);
  response.status(201).json(await categoriesService.createCategory(user.id, body));
};

export const updateCategory: RequestHandler = async (request, response) => {
  const user = getAuthUser(request);
  const params = getValidatedParams<CategoryIdParams>(response);
  const body = getValidatedBody<UpdateCategoryBody>(response);
  response.json(
    await categoriesService.updateCategory(user.id, params.id, body),
  );
};

export const deleteCategory: RequestHandler = async (request, response) => {
  const user = getAuthUser(request);
  const params = getValidatedParams<CategoryIdParams>(response);
  await categoriesService.deleteCategory(user.id, params.id);
  response.status(204).end();
};
