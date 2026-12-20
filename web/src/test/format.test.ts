import { describe, expect, it } from "vitest";
import { categoryColor, UNCATEGORIZED_COLOR } from "../lib/categoryColor";
import { formatDate, formatMonth, formatRupiah } from "../lib/format";

describe("formatRupiah", () => {
  it("groups thousands with dots and prefixes Rp", () => {
    expect(formatRupiah(1250000)).toBe("Rp 1.250.000");
    expect(formatRupiah(1234567)).toBe("Rp 1.234.567");
    expect(formatRupiah(1000)).toBe("Rp 1.000");
    expect(formatRupiah(999)).toBe("Rp 999");
    expect(formatRupiah(0)).toBe("Rp 0");
  });

  it("rounds fractions to whole rupiah", () => {
    expect(formatRupiah(1234.6)).toBe("Rp 1.235");
    expect(formatRupiah(0.4)).toBe("Rp 0");
  });

  it("puts the minus sign before Rp for negative amounts", () => {
    expect(formatRupiah(-150000)).toBe("-Rp 150.000");
    expect(formatRupiah(-0.2)).toBe("Rp 0");
  });

  it("falls back to Rp 0 for non-finite input", () => {
    expect(formatRupiah(Number.NaN)).toBe("Rp 0");
    expect(formatRupiah(Number.POSITIVE_INFINITY)).toBe("Rp 0");
  });
});

describe("formatDate", () => {
  it("formats a date-only string as day, short month and year", () => {
    expect(formatDate("2026-12-14")).toBe("14 Dec 2026");
    expect(formatDate("2026-03-05")).toBe("5 Mar 2026");
    expect(formatDate("2026-09-01")).toBe("1 Sep 2026");
  });

  it("reads the calendar day of an ISO timestamp without timezone shifts", () => {
    expect(formatDate("2026-12-14T00:00:00.000Z")).toBe("14 Dec 2026");
    expect(formatDate("2026-12-14T23:59:59.000Z")).toBe("14 Dec 2026");
  });

  it("uses the local calendar day for Date objects", () => {
    expect(formatDate(new Date(2026, 11, 14, 9, 30))).toBe("14 Dec 2026");
  });

  it("can leave the year out", () => {
    expect(formatDate("2026-12-14", { withYear: false })).toBe("14 Dec");
  });

  it("returns an empty string for invalid input", () => {
    expect(formatDate("")).toBe("");
    expect(formatDate("not a date")).toBe("");
    expect(formatDate("2026-13-01")).toBe("");
    expect(formatDate(new Date("invalid"))).toBe("");
  });
});

describe("formatMonth", () => {
  it("formats YYYY-MM as a long or short month name", () => {
    expect(formatMonth("2026-12")).toBe("December 2026");
    expect(formatMonth("2026-02", "short")).toBe("Feb 2026");
  });

  it("returns an empty string for invalid input", () => {
    expect(formatMonth("2026-00")).toBe("");
    expect(formatMonth("december")).toBe("");
  });
});

describe("categoryColor", () => {
  it("returns the same color for the same category", () => {
    expect(categoryColor(7)).toBe(categoryColor(7));
  });

  it("gives neighbouring categories different colors", () => {
    expect(categoryColor(1)).not.toBe(categoryColor(2));
  });

  it("uses a dedicated color for uncategorized spending", () => {
    expect(categoryColor(null)).toBe(UNCATEGORIZED_COLOR);
    expect(categoryColor(3)).not.toBe(UNCATEGORIZED_COLOR);
  });
});
