import { describe, expect, it } from "vitest";
import {
  hammingDistance,
  isDuplicate,
  trigramSimilarity,
} from "./duplicates.js";

describe("hammingDistance", () => {
  it("counts differing bits with BigInt", () => {
    expect(hammingDistance("0", "ffffffffffffffff")).toBe(64);
    expect(hammingDistance("0x10000000000000000", "0")).toBe(1);
  });

  it("returns null when either hash is missing", () => {
    expect(hammingDistance(null, "0")).toBeNull();
    expect(hammingDistance("0", null)).toBeNull();
  });

  it("rejects malformed hexadecimal hashes", () => {
    expect(() => hammingDistance("xyz", "0")).toThrow(TypeError);
  });
});

describe("trigramSimilarity", () => {
  it("compares unique padded word trigrams", () => {
    expect(trigramSimilarity("MIXUE", "MIXUE")).toBe(1);
    expect(trigramSimilarity("BURGER BANGOR", "STEAK 21")).toBe(0);
    expect(trigramSimilarity("é", "é")).toBe(1);
  });

  it("returns null for missing values and zero for empty strings", () => {
    expect(trigramSimilarity(null, "shop")).toBeNull();
    expect(trigramSimilarity("", "")).toBe(0);
  });
});

describe("isDuplicate", () => {
  it("returns scores without deciding before thresholds are supplied", () => {
    const result = isDuplicate(
      {
        imageHash: "0",
        merchantName: "SHOP",
        purchaseDate: "2026-01-01",
        totalAmount: 100,
      },
      {
        imageHash: "3",
        merchantName: "SHOP",
        purchaseDate: "2026-01-02",
        totalAmount: 125,
      },
    );

    expect(result).toEqual({
      isDuplicate: false,
      reason: null,
      scores: {
        imageHammingDistance: 2,
        merchantSimilarity: 1,
        purchaseDateDifferenceDays: 1,
        totalAmountDifference: 25,
      },
    });
  });
});
