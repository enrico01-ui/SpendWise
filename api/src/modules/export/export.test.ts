import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ verifyAccessToken: vi.fn() }));
const exportService = vi.hoisted(() => ({ streamReceiptsCsv: vi.fn() }));

vi.mock("../auth/auth.service.js", () => auth);
vi.mock("./export.service.js", () => exportService);

import { createApp } from "../../app.js";

const app = createApp();

describe("receipt export route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.verifyAccessToken.mockReturnValue({ id: "user-1", role: "USER" });
    exportService.streamReceiptsCsv.mockImplementation(function* () {
      yield "\uFEFFReceipt ID\r\n";
    });
  });

  it("streams an authenticated CSV for the validated date range", async () => {
    const response = await request(app)
      .get("/api/v1/export/receipts.csv?from=2026-02-01&to=2026-02-28")
      .set("Authorization", "Bearer valid");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/csv");
    expect(response.headers["content-disposition"]).toContain(
      "receipts-2026-02-01-to-2026-02-28.csv",
    );
    expect(response.text).toBe("\uFEFFReceipt ID\r\n");
    expect(exportService.streamReceiptsCsv).toHaveBeenCalledWith("user-1", {
      from: "2026-02-01",
      to: "2026-02-28",
    });
  });

  it("rejects invalid date ranges and requires authentication", async () => {
    const invalidRange = await request(app)
      .get("/api/v1/export/receipts.csv?from=2026-02-30&to=2026-02-28")
      .set("Authorization", "Bearer valid");
    const unauthenticated = await request(app).get(
      "/api/v1/export/receipts.csv?from=2026-02-01&to=2026-02-28",
    );

    expect(invalidRange.status).toBe(422);
    expect(unauthenticated.status).toBe(401);
    expect(exportService.streamReceiptsCsv).not.toHaveBeenCalled();
  });
});
