import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ verifyAccessToken: vi.fn() }));
const analytics = vi.hoisted(() => ({
  getSummary: vi.fn(),
  getByCategory: vi.fn(),
  getTrend: vi.fn(),
  getTopMerchants: vi.fn(),
}));

vi.mock("../auth/auth.service.js", () => auth);
vi.mock("./analytics.service.js", () => analytics);

import { createApp } from "../../app.js";

const app = createApp();
const bearer = { Authorization: "Bearer valid" };
type ApiErrorResponse = {
  requestId: string;
  error: { code: string; message: string };
};

describe("analytics routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.verifyAccessToken.mockReturnValue({ id: "user-1", role: "USER" });
    analytics.getSummary.mockResolvedValue({});
    analytics.getByCategory.mockResolvedValue([]);
    analytics.getTrend.mockResolvedValue({ granularity: "week", periods: [] });
    analytics.getTopMerchants.mockResolvedValue([]);
  });

  it("passes the selected month and authenticated user to the summary service", async () => {
    const response = await request(app)
      .get("/api/v1/analytics/summary?month=2026-02")
      .set(bearer);

    expect(response.status).toBe(200);
    expect(analytics.getSummary).toHaveBeenCalledWith("user-1", {
      month: "2026-02",
    });
  });

  it("defaults the merchant limit and forwards the authenticated user", async () => {
    const response = await request(app)
      .get("/api/v1/analytics/top-merchants?from=2026-02-01&to=2026-02-28")
      .set(bearer);

    expect(response.status).toBe(200);
    expect(analytics.getTopMerchants).toHaveBeenCalledWith("user-1", {
      from: "2026-02-01",
      to: "2026-02-28",
      limit: 10,
    });
  });

  it("requires complete, valid, ordered date ranges and returns standard 422 errors", async () => {
    const missingRange = await request(app)
      .get("/api/v1/analytics/by-category?from=2026-02-01")
      .set(bearer);
    const impossibleDate = await request(app)
      .get(
        "/api/v1/analytics/trend?granularity=week&from=2026-02-30&to=2026-03-01",
      )
      .set(bearer);
    const reversedRange = await request(app)
      .get("/api/v1/analytics/top-merchants?from=2026-03-01&to=2026-02-01")
      .set(bearer);

    for (const response of [missingRange, impossibleDate, reversedRange]) {
      const body = response.body as unknown as ApiErrorResponse;
      expect(response.status).toBe(422);
      expect(body.error).toMatchObject({
        code: "VALIDATION_ERROR",
        message: "Invalid request",
      });
      expect(body.requestId).toBeDefined();
    }
    expect(analytics.getByCategory).not.toHaveBeenCalled();
    expect(analytics.getTrend).not.toHaveBeenCalled();
    expect(analytics.getTopMerchants).not.toHaveBeenCalled();
  });

  it("rejects invalid month, granularity, and limit parameters", async () => {
    const invalidMonth = await request(app)
      .get("/api/v1/analytics/summary?month=2026-13")
      .set(bearer);
    const invalidGranularity = await request(app)
      .get(
        "/api/v1/analytics/trend?granularity=day&from=2026-02-01&to=2026-02-28",
      )
      .set(bearer);
    const invalidLimit = await request(app)
      .get(
        "/api/v1/analytics/top-merchants?from=2026-02-01&to=2026-02-28&limit=0",
      )
      .set(bearer);

    expect(invalidMonth.status).toBe(422);
    expect(invalidGranularity.status).toBe(422);
    expect(invalidLimit.status).toBe(422);
    expect(analytics.getSummary).not.toHaveBeenCalled();
    expect(analytics.getTrend).not.toHaveBeenCalled();
    expect(analytics.getTopMerchants).not.toHaveBeenCalled();
  });

  it("requires authentication", async () => {
    const response = await request(app).get("/api/v1/analytics/summary");

    expect(response.status).toBe(401);
    expect(analytics.getSummary).not.toHaveBeenCalled();
  });
});
