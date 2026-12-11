import { Router } from "express";
import { requireAuth } from "../../common/middleware/require-auth.js";
import { validate } from "../../common/middleware/validate.js";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "./categories.controller.js";
import {
  categoryIdParamsSchema,
  createCategorySchema,
  updateCategorySchema,
} from "./categories.schemas.js";

export const categoriesRouter = Router();

categoriesRouter.use(requireAuth);
categoriesRouter.get("/", listCategories);
categoriesRouter.post(
  "/",
  validate({ body: createCategorySchema }),
  createCategory,
);
categoriesRouter.patch(
  "/:id",
  validate({ params: categoryIdParamsSchema, body: updateCategorySchema }),
  updateCategory,
);
categoriesRouter.delete(
  "/:id",
  validate({ params: categoryIdParamsSchema }),
  deleteCategory,
);
