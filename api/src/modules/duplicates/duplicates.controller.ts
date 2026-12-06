import type { RequestHandler } from "express";
import { getAuthUser } from "../../common/middleware/require-auth.js";
import {
  getValidatedBody,
  getValidatedParams,
} from "../../common/middleware/validate.js";
import type {
  DuplicateIdParams,
  ResolveDuplicateBody,
} from "./duplicates.schemas.js";
import { resolveDuplicate as resolveDuplicateService } from "./duplicates.service.js";

export const resolveDuplicate: RequestHandler = async (_request, response) => {
  const user = getAuthUser(_request);
  const params = getValidatedParams<DuplicateIdParams>(response);
  const body = getValidatedBody<ResolveDuplicateBody>(response);
  response
    .status(200)
    .json(await resolveDuplicateService(user.id, params.id, body));
};
