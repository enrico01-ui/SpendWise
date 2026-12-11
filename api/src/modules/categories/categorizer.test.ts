import { describe, expect, it } from "vitest";
import { categorize } from "./categorizer.js";
import type { CategorizerCategory } from "./categorizer.js";

const categories: CategorizerCategory[] = [
  {
    id: 1,
    name: "Makanan & Minuman",
    keywords: ["indomie", "mie", "ayam", "kopi", "teh"],
  },
  {
    id: 2,
    name: "Transportasi",
    keywords: ["pertamina", "bensin", "pertamax"],
  },
  {
    id: 3,
    name: "Belanja Harian",
    keywords: ["sabun", "deterjen", "tisu"],
  },
  { id: 7, name: "Lainnya", keywords: [] },
];

describe("categorize", () => {
  it("uses the highest summed matched item totals for a mixed minimarket receipt", () => {
    expect(
      categorize(
        "Indomaret",
        [
          { name: "Indomie Goreng", lineTotal: 12_000 },
          { name: "Sabun Mandi", lineTotal: 24_000 },
          { name: "Tisu Wajah", lineTotal: 8_000 },
        ],
        categories,
      ),
    ).toEqual({
      categoryId: 3,
      score: 32_000,
      matchedKeywords: ["sabun", "tisu"],
    });
  });

  it("uses matched food items for a restaurant receipt", () => {
    expect(
      categorize(
        "Warung Makan",
        [
          { name: "Nasi Ayam", lineTotal: 38_000 },
          { name: "Es Teh", lineTotal: 8_000 },
        ],
        categories,
      ),
    ).toEqual({
      categoryId: 1,
      score: 46_000,
      matchedKeywords: ["ayam", "teh"],
    });
  });

  it("falls back to a fuel merchant when no item keyword matches", () => {
    expect(
      categorize(
        "PERTAMINA",
        [{ name: "Fuel purchase", lineTotal: 100_000 }],
        categories,
      ),
    ).toEqual({
      categoryId: 2,
      score: 0,
      matchedKeywords: ["pertamina"],
    });
  });

  it("breaks equal item totals by the lowest category ID", () => {
    expect(
      categorize(
        null,
        [
          { name: "Indomie", lineTotal: 10_000 },
          { name: "Sabun", lineTotal: 10_000 },
        ],
        categories,
      ),
    ).toEqual({
      categoryId: 1,
      score: 10_000,
      matchedKeywords: ["indomie", "mie"],
    });
  });

  it("falls back to Lainnya when neither merchant nor items match", () => {
    expect(
      categorize(
        "Unknown shop",
        [{ name: "Unrecognized product", lineTotal: 5_000 }],
        categories,
      ),
    ).toEqual({ categoryId: 7, score: 0, matchedKeywords: [] });
  });
});
