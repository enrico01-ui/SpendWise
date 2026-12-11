import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ verifyAccessToken: vi.fn() }));
const categories = vi.hoisted(() => ({
  listCategories: vi.fn(),
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  deleteCategory: vi.fn(),
}));

vi.mock("../auth/auth.service.js", () => auth);
vi.mock("./categories.service.js", () => categories);

import { createApp } from "../../app.js";

const app = createApp();

describe("category routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.verifyAccessToken.mockReturnValue({ id: "user-1", role: "USER" });
  });

  it("lists categories for the authenticated user", async () => {
    categories.listCategories.mockResolvedValue([{ id: 1, name: "Lainnya" }]);

    const response = await request(app)
      .get("/api/v1/categories")
      .set("Authorization", "Bearer valid");

    expect(response.status).toBe(200);
    expect(response.body).toEqual([{ id: 1, name: "Lainnya" }]);
    expect(categories.listCategories).toHaveBeenCalledWith("user-1");
  });

  it("creates a category and returns 201", async () => {
    categories.createCategory.mockResolvedValue({
      id: 8,
      userId: "user-1",
      name: "Coffee",
      keywords: ["latte"],
    });

    const response = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", "Bearer valid")
      .send({ name: " Coffee ", keywords: [" latte "] });

    expect(response.status).toBe(201);
    expect(categories.createCategory).toHaveBeenCalledWith("user-1", {
      name: "Coffee",
      keywords: ["latte"],
    });
  });

  it("rejects empty or unknown create fields", async () => {
    const emptyName = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", "Bearer valid")
      .send({ name: " " });
    const unknownField = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", "Bearer valid")
      .send({ name: "Coffee", ownerId: "another-user" });

    expect(emptyName.status).toBe(400);
    expect(unknownField.status).toBe(400);
    expect(categories.createCategory).not.toHaveBeenCalled();
  });

  it("updates and deletes categories using numeric IDs", async () => {
    categories.updateCategory.mockResolvedValue({ id: 8, name: "Coffee" });
    const updated = await request(app)
      .patch("/api/v1/categories/8")
      .set("Authorization", "Bearer valid")
      .send({ name: "Coffee" });
    categories.deleteCategory.mockResolvedValue(undefined);
    const deleted = await request(app)
      .delete("/api/v1/categories/8")
      .set("Authorization", "Bearer valid");

    expect(updated.status).toBe(200);
    expect(categories.updateCategory).toHaveBeenCalledWith("user-1", 8, {
      name: "Coffee",
    });
    expect(deleted.status).toBe(204);
    expect(categories.deleteCategory).toHaveBeenCalledWith("user-1", 8);
  });

  it("requires authentication", async () => {
    const response = await request(app).get("/api/v1/categories");

    expect(response.status).toBe(401);
    expect(categories.listCategories).not.toHaveBeenCalled();
  });
});
