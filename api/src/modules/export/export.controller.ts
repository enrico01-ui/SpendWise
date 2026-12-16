import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { RequestHandler } from "express";
import { getAuthUser } from "../../common/middleware/require-auth.js";
import { getValidatedQuery } from "../../common/middleware/validate.js";
import type { ExportReceiptsQuery } from "./export.schemas.js";
import * as exportService from "./export.service.js";

export const exportReceiptsCsv: RequestHandler = async (
  request,
  response,
) => {
  const user = getAuthUser(request);
  const range = getValidatedQuery<ExportReceiptsQuery>(response);
  const csv = exportService.streamReceiptsCsv(user.id, range);
  const firstChunk = await csv.next();

  response.status(200);
  response.setHeader("Content-Type", "text/csv; charset=utf-8");
  response.setHeader(
    "Content-Disposition",
    `attachment; filename="receipts-${range.from}-to-${range.to}.csv"`,
  );
  const chunks = Readable.from(
    (async function* () {
      if (!firstChunk.done) yield firstChunk.value;
      yield* csv;
    })(),
  );
  await pipeline(chunks, response);
};
