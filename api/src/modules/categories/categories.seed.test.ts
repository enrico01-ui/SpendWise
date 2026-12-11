import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultCategories } from "../../../prisma/seed/categories.js";

const database = vi.hoisted(() => ({
  category: {
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock("../../database/prisma.js", () => ({ prisma: database }));

import { seedDefaultCategories } from "./categories.seed.js";

describe("seedDefaultCategories", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates missing defaults and updates existing defaults on repeated runs", async () => {
    const saved = new Map<string, number>();
    let nextId = 1;
    database.category.findFirst.mockImplementation(
      ({ where }: { where: { name: string } }) =>
        Promise.resolve(
          saved.has(where.name) ? { id: saved.get(where.name) } : null,
        ),
    );
    database.category.create.mockImplementation(
      ({ data }: { data: { name: string } }) => {
        const id = nextId++;
        saved.set(data.name, id);
        return Promise.resolve({ id });
      },
    );
    database.category.update.mockResolvedValue({});

    await seedDefaultCategories();
    await seedDefaultCategories();

    expect(defaultCategories).toHaveLength(7);
    expect(database.category.create).toHaveBeenCalledTimes(7);
    expect(database.category.update).toHaveBeenCalledTimes(7);
    expect(database.category.findFirst).toHaveBeenCalledTimes(14);
  });
});
