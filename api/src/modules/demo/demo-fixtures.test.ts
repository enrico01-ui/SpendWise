import { describe, expect, it } from "vitest";
import { createDemoReceiptFixtures } from "./demo-fixtures.js";

describe("createDemoReceiptFixtures", () => {
  it("creates 15 categorized synthetic receipts across the current and prior two months", () => {
    const fixtures = createDemoReceiptFixtures(
      new Date("2027-01-17T12:00:00.000Z"),
    );

    expect(fixtures).toHaveLength(15);
    expect(new Set(fixtures.map((fixture) => fixture.id)).size).toBe(15);
    expect(fixtures.every((fixture) => fixture.id.startsWith("d0000000-"))).toBe(
      true,
    );
    expect(
      [
        ...new Set(
          fixtures.map((fixture) =>
            fixture.purchaseDate.toISOString().slice(0, 7),
          ),
        ),
      ],
    ).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(
      fixtures.every(
        (fixture) =>
          fixture.categoryName.length > 0 &&
          (fixture.merchantName.includes("Demo") ||
            fixture.merchantName.includes("Contoh") ||
            fixture.merchantName.includes("Fiktif")),
      ),
    ).toBe(true);
    expect(
      fixtures.every(
        (fixture) =>
          fixture.purchaseDate.getUTCDate() <=
          new Date(
            Date.UTC(
              fixture.purchaseDate.getUTCFullYear(),
              fixture.purchaseDate.getUTCMonth() + 1,
              0,
            ),
          ).getUTCDate(),
      ),
    ).toBe(true);
  });
});
