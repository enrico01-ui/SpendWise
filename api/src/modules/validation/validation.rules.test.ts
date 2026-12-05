import { describe, expect, it } from "vitest";
import {
  CONFIDENCE_THRESHOLD,
  MAXIMUM_AGE_DAYS,
  MAXIMUM_TOTAL,
  TOTAL_ITEMS_ROUNDING_TOLERANCE,
} from "./validation.config.js";
import type {
  OcrFields,
  ValidationItem,
  ValidationReceipt,
  ValidationRule,
} from "./validation.types.js";
import { dateInFutureRule } from "./rules/date-in-future.rule.js";
import { dateTooOldRule } from "./rules/date-too-old.rule.js";
import { lowConfidenceFieldRule } from "./rules/low-confidence-field.rule.js";
import { merchantEmptyRule } from "./rules/merchant-empty.rule.js";
import { totalItemsMismatchRule } from "./rules/total-items-mismatch.rule.js";
import { totalNonPositiveRule } from "./rules/total-non-positive.rule.js";
import { totalTooLargeRule } from "./rules/total-too-large.rule.js";

const now = new Date("2026-01-08T00:00:00.000Z");
const baseReceipt: ValidationReceipt = {
  merchantName: "SHOP",
  purchaseDate: new Date("2026-01-08T00:00:00.000Z"),
  totalAmount: 1_000,
};

const runRule = (
  rule: ValidationRule,
  receipt: ValidationReceipt = baseReceipt,
  items: readonly ValidationItem[] = [],
  ocrFields?: OcrFields,
  ruleNow = now,
) => rule(receipt, items, ocrFields, ruleNow);

const codes = (warnings: ReturnType<ValidationRule>) =>
  warnings.map((warning) => warning.code);

describe("total items mismatch rule", () => {
  it("warns when item totals exceed the configured rounding tolerance", () => {
    const warnings = runRule(
      totalItemsMismatchRule,
      { ...baseReceipt, totalAmount: 1_000 },
      [
        { lineTotal: 500 },
        { lineTotal: 500 + TOTAL_ITEMS_ROUNDING_TOLERANCE + 1 },
      ],
    );

    expect(codes(warnings)).toContain("TOTAL_ITEMS_MISMATCH");
    expect(warnings[0]).toMatchObject({
      field: "totalAmount",
      severity: "error",
    });
  });

  it("allows a difference exactly equal to the tolerance", () => {
    const warnings = runRule(
      totalItemsMismatchRule,
      { ...baseReceipt, totalAmount: 1_000 },
      [{ lineTotal: 500 }, { lineTotal: 500 + TOTAL_ITEMS_ROUNDING_TOLERANCE }],
    );

    expect(codes(warnings)).not.toContain("TOTAL_ITEMS_MISMATCH");
  });

  it("skips an empty item list", () => {
    expect(
      codes(runRule(totalItemsMismatchRule, baseReceipt, [])),
    ).not.toContain("TOTAL_ITEMS_MISMATCH");
  });

  it("skips a null total", () => {
    expect(
      codes(
        runRule(totalItemsMismatchRule, { ...baseReceipt, totalAmount: null }, [
          { lineTotal: 1_000 },
        ]),
      ),
    ).not.toContain("TOTAL_ITEMS_MISMATCH");
  });
});

describe("date in future rule", () => {
  it("errors for a purchase date after now", () => {
    const warnings = runRule(dateInFutureRule, {
      ...baseReceipt,
      purchaseDate: new Date("2026-01-09T00:00:00.000Z"),
    });

    expect(codes(warnings)).toContain("DATE_IN_FUTURE");
    expect(warnings[0]).toMatchObject({
      field: "purchaseDate",
      severity: "error",
    });
  });

  it("flags the known 2028-01-08 misread against a 2026 receipt date", () => {
    const warnings = runRule(
      dateInFutureRule,
      { ...baseReceipt, purchaseDate: new Date("2028-01-08T00:00:00.000Z") },
      [],
      undefined,
      new Date("2026-01-08T00:00:00.000Z"),
    );

    expect(codes(warnings)).toContain("DATE_IN_FUTURE");
  });

  it("allows a receipt dated today in Indonesia while UTC is still yesterday", () => {
    // 03:00 on 9 January in WIB is 20:00 on 8 January UTC; the stored date
    // is midnight UTC on 9 January.
    const warnings = runRule(
      dateInFutureRule,
      { ...baseReceipt, purchaseDate: new Date("2026-01-09T00:00:00.000Z") },
      [],
      undefined,
      new Date("2026-01-08T20:00:00.000Z"),
    );

    expect(codes(warnings)).not.toContain("DATE_IN_FUTURE");
  });

  it("allows a date exactly today", () => {
    expect(codes(runRule(dateInFutureRule, baseReceipt))).not.toContain(
      "DATE_IN_FUTURE",
    );
  });

  it("skips a null purchase date", () => {
    expect(
      codes(runRule(dateInFutureRule, { ...baseReceipt, purchaseDate: null })),
    ).not.toContain("DATE_IN_FUTURE");
  });
});

describe("date too old rule", () => {
  const ageBoundary = new Date(now.getTime() - MAXIMUM_AGE_DAYS * 86_400_000);

  it("warns for a purchase date older than the configured maximum age", () => {
    const warnings = runRule(dateTooOldRule, {
      ...baseReceipt,
      purchaseDate: new Date(ageBoundary.getTime() - 1),
    });

    expect(codes(warnings)).toContain("DATE_TOO_OLD");
    expect(warnings[0]).toMatchObject({
      field: "purchaseDate",
      severity: "warning",
    });
  });

  it("allows a purchase date exactly at the maximum-age boundary", () => {
    expect(
      codes(
        runRule(dateTooOldRule, {
          ...baseReceipt,
          purchaseDate: ageBoundary,
        }),
      ),
    ).not.toContain("DATE_TOO_OLD");
  });

  it("skips a null purchase date", () => {
    expect(
      codes(runRule(dateTooOldRule, { ...baseReceipt, purchaseDate: null })),
    ).not.toContain("DATE_TOO_OLD");
  });
});

describe("total non-positive rule", () => {
  it.each([0, -1])("errors for total %s", (totalAmount) => {
    const warnings = runRule(totalNonPositiveRule, {
      ...baseReceipt,
      totalAmount,
    });

    expect(codes(warnings)).toContain("TOTAL_NON_POSITIVE");
    expect(warnings[0]).toMatchObject({
      field: "totalAmount",
      severity: "error",
    });
  });

  it("treats a null total as required", () => {
    expect(
      codes(
        runRule(totalNonPositiveRule, { ...baseReceipt, totalAmount: null }),
      ),
    ).toContain("TOTAL_NON_POSITIVE");
  });

  it("allows a positive total", () => {
    expect(codes(runRule(totalNonPositiveRule, baseReceipt))).not.toContain(
      "TOTAL_NON_POSITIVE",
    );
  });
});

describe("total too large rule", () => {
  it("warns above the configured maximum total", () => {
    const warnings = runRule(totalTooLargeRule, {
      ...baseReceipt,
      totalAmount: MAXIMUM_TOTAL + 1,
    });

    expect(codes(warnings)).toContain("TOTAL_TOO_LARGE");
    expect(warnings[0]).toMatchObject({
      field: "totalAmount",
      severity: "warning",
    });
  });

  it("allows a total exactly equal to the configured maximum", () => {
    expect(
      codes(
        runRule(totalTooLargeRule, {
          ...baseReceipt,
          totalAmount: MAXIMUM_TOTAL,
        }),
      ),
    ).not.toContain("TOTAL_TOO_LARGE");
  });

  it("skips a null total", () => {
    expect(
      codes(runRule(totalTooLargeRule, { ...baseReceipt, totalAmount: null })),
    ).not.toContain("TOTAL_TOO_LARGE");
  });
});

describe("merchant empty rule", () => {
  it.each([null, ""])("warns for merchant %s", (merchantName) => {
    const warnings = runRule(merchantEmptyRule, {
      ...baseReceipt,
      merchantName,
    });

    expect(codes(warnings)).toContain("MERCHANT_EMPTY");
    expect(warnings[0]).toMatchObject({
      field: "merchantName",
      severity: "warning",
    });
  });

  it("allows a non-empty merchant", () => {
    expect(codes(runRule(merchantEmptyRule, baseReceipt))).not.toContain(
      "MERCHANT_EMPTY",
    );
  });
});

describe("low confidence field rule", () => {
  it("warns for a populated field below the configured threshold", () => {
    const ocrFields: OcrFields = {
      merchant: { value: "SHOP", confidence: CONFIDENCE_THRESHOLD - 0.01 },
      date: { value: null, confidence: 0 },
      total: { value: 1_000, confidence: CONFIDENCE_THRESHOLD },
    };
    const warnings = runRule(
      lowConfidenceFieldRule,
      baseReceipt,
      [],
      ocrFields,
    );

    expect(codes(warnings)).toEqual(["LOW_CONFIDENCE_FIELD"]);
    expect(warnings[0]).toMatchObject({
      field: "merchantName",
      severity: "warning",
    });
  });

  it("allows confidence exactly at the threshold", () => {
    const warnings = runRule(lowConfidenceFieldRule, baseReceipt, [], {
      merchant: { value: "SHOP", confidence: CONFIDENCE_THRESHOLD },
    });

    expect(codes(warnings)).not.toContain("LOW_CONFIDENCE_FIELD");
  });

  it("skips null values and does not use item confidence", () => {
    const warnings = runRule(lowConfidenceFieldRule, baseReceipt, [], {
      merchant: { value: null, confidence: 0 },
      date: { value: "2026-01-08", confidence: CONFIDENCE_THRESHOLD },
      total: { value: 1_000, confidence: CONFIDENCE_THRESHOLD },
      items: [{ confidence: 0 }],
    });

    expect(codes(warnings)).not.toContain("LOW_CONFIDENCE_FIELD");
  });
});
