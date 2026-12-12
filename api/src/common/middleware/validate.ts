import type { RequestHandler } from "express";
import type { Response } from "express";
import { z, type ZodType } from "zod";
import { AppError } from "../errors/app-error.js";

type ValidationSchemas = {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
};

export const validate =
  (schemas: ValidationSchemas, invalidStatus = 400): RequestHandler =>
  (request, response, next) => {
    const parsed: { body?: unknown; query?: unknown; params?: unknown } = {};

    try {
      if (schemas.body) parsed.body = schemas.body.parse(request.body);
      if (schemas.query) parsed.query = schemas.query.parse(request.query);
      if (schemas.params) parsed.params = schemas.params.parse(request.params);
    } catch (error) {
      if (invalidStatus !== 400 && error instanceof z.ZodError) {
        next(
          new AppError(
            invalidStatus,
            "VALIDATION_ERROR",
            "Invalid request",
            z.flattenError(error),
          ),
        );
        return;
      }
      next(error);
      return;
    }

    response.locals.validated = parsed;
    next();
  };

export const getValidatedBody = <T>(response: Response): T =>
  response.locals.validated.body as T;

export const getValidatedQuery = <T>(response: Response): T =>
  response.locals.validated.query as T;

export const getValidatedParams = <T>(response: Response): T =>
  response.locals.validated.params as T;
