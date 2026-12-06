import { describe, expect, it } from "vitest";
import { duplicateThresholds } from "./duplicates.config.js";
import {
  decideDuplicate,
  hammingDistance,
  isDuplicate,
  trigramSimilarity,
  type DuplicateScores,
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

describe("decideDuplicate", () => {
  // Scores that match nothing; each test overrides only what it needs.
  const noMatch: DuplicateScores = {
    imageHammingDistance: 30,
    merchantSimilarity: 0,
    purchaseDateDifferenceDays: 10,
    totalAmountDifference: 5_000,
  };
  const fieldsMatch: DuplicateScores = {
    ...noMatch,
    merchantSimilarity: 1,
    purchaseDateDifferenceDays: 0,
    totalAmountDifference: 0,
  };

  it("does not flag pairs that match on neither stage", () => {
    expect(decideDuplicate(noMatch)).toBe(false);
  });

  it("flags a strict image match even when the fields are missing", () => {
    expect(
      decideDuplicate({
        imageHammingDistance: 0,
        merchantSimilarity: null,
        purchaseDateDifferenceDays: null,
        totalAmountDifference: null,
      }),
    ).toEqual({ reason: "image" });
  });

  it("treats the image threshold as inclusive and rejects anything above it", () => {
    const limit = duplicateThresholds.imageHammingDistance;
    expect(
      decideDuplicate({ ...noMatch, imageHammingDistance: limit }),
    ).toEqual({ reason: "image" });
    expect(
      decideDuplicate({ ...noMatch, imageHammingDistance: limit + 1 }),
    ).toBe(false);
  });

  it("flags a fields match when the image is far apart or missing", () => {
    expect(decideDuplicate(fieldsMatch)).toEqual({ reason: "fields" });
    expect(
      decideDuplicate({ ...fieldsMatch, imageHammingDistance: null }),
    ).toEqual({ reason: "fields" });
  });

  it("requires merchant, date and total to all match", () => {
    expect(
      decideDuplicate({
        ...fieldsMatch,
        merchantSimilarity: duplicateThresholds.merchantSimilarity - 0.01,
      }),
    ).toBe(false);
    expect(
      decideDuplicate({
        ...fieldsMatch,
        purchaseDateDifferenceDays:
          duplicateThresholds.purchaseDateDifferenceDays + 1,
      }),
    ).toBe(false);
    expect(
      decideDuplicate({
        ...fieldsMatch,
        totalAmountDifference: duplicateThresholds.totalAmountDifference + 1,
      }),
    ).toBe(false);
  });

  it("treats the merchant threshold as inclusive", () => {
    expect(
      decideDuplicate({
        ...fieldsMatch,
        merchantSimilarity: duplicateThresholds.merchantSimilarity,
      }),
    ).toEqual({ reason: "fields" });
  });

  it("does not let a missing field score count as a match", () => {
    expect(decideDuplicate({ ...fieldsMatch, merchantSimilarity: null })).toBe(
      false,
    );
    expect(
      decideDuplicate({ ...fieldsMatch, purchaseDateDifferenceDays: null }),
    ).toBe(false);
    expect(
      decideDuplicate({ ...fieldsMatch, totalAmountDifference: null }),
    ).toBe(false);
  });

  it("reports the image when both stages match", () => {
    expect(
      decideDuplicate({ ...fieldsMatch, imageHammingDistance: 0 }),
    ).toEqual({ reason: "image" });
  });
});

describe("isDuplicate", () => {
  it("returns the scores and no decision when neither stage matches", () => {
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

  it("flags a retake with a different hash through matching fields", () => {
    const result = isDuplicate(
      {
        imageHash: "0",
        merchantName: "INDOMARET",
        purchaseDate: "2017-10-07",
        totalAmount: 102_500,
      },
      {
        imageHash: "ffff",
        merchantName: "INDOMAR3T",
        purchaseDate: new Date("2017-10-07T00:00:00.000Z"),
        totalAmount: 102_500,
      },
    );

    expect(result.isDuplicate).toBe(true);
    expect(result.reason).toBe("fields");
  });

  it("flags the same photo uploaded twice even without OCR fields", () => {
    const result = isDuplicate(
      {
        imageHash: "31323f323476cfc1",
        merchantName: null,
        purchaseDate: null,
        totalAmount: null,
      },
      {
        imageHash: "31323f323476cfc1",
        merchantName: null,
        purchaseDate: null,
        totalAmount: null,
      },
    );

    expect(result).toMatchObject({ isDuplicate: true, reason: "image" });
  });
});
