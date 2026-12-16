import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ verifyAccessToken: vi.fn() }));
const budgets = vi.hoisted(() => ({
  getBudgets: vi.fn(),
  upsertBudgets: vi.fn(),
}));

vi.mock("../auth/auth.service.js", () => auth);
vi.mock("./budgets.service.js", () => budgets);

import { createApp } from "../../app.js";

const app = createApp();
const bearer = { Authorization: "Bearer valid" };

describe("budget routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.verifyAccessToken.mockReturnValue({ id: "user-1", role: "USER" });
    budgets.getBudgets.mockResolvedValue([]);
    budgets.upsertBudgets.mockResolvedValue([]);
  });

  it("gets budgets for the requested month and authenticated user", async () => {
    const response = await request(app)
      .get("/api/v1/budgets?month=2026-02")
      .set(bearer);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
    expect(budgets.getBudgets).toHaveBeenCalledWith("user-1", {
      month: "2026-02",
    });
  });

  it("upserts a list of budgets for the authenticated user", async () => {
    const entries = [
      { categoryId: 7, month: "2026-02", limitAmount: 500_000 },
    ];

    const response = await request(app)
      .put("/api/v1/budgets")
      .set(bearer)
      .send({ budgets: entries });

    expect(response.status).toBe(200);
    expect(budgets.upsertBudgets).toHaveBeenCalledWith("user-1", entries);
  });

  it("rejects malformed months and invalid budget entries", async () => {
    const invalidMonth = await request(app)
      .get("/api/v1/budgets?month=2026-13")
      .set(bearer);
    const invalidBudget = await request(app)
      .put("/api/v1/budgets")
      .set(bearer)
      .send({
        budgets: [{ categoryId: -1, month: "2026-02", limitAmount: -5 }],
      });

    expect(invalidMonth.status).toBe(422);
    expect(invalidBudget.status).toBe(400);
    expect(budgets.getBudgets).not.toHaveBeenCalled();
    expect(budgets.upsertBudgets).not.toHaveBeenCalled();
  });

  it("requires authentication", async () => {
    const response = await request(app).get("/api/v1/budgets?month=2026-02");

    expect(response.status).toBe(401);
    expect(budgets.getBudgets).not.toHaveBeenCalled();
  });
});
