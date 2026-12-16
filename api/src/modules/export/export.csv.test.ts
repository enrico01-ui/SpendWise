import { describe, expect, it } from "vitest";
import { escapeCsvCell, formatCsvRow } from "./export.csv.js";

describe("CSV formatting", () => {
  it("quotes commas, quotes, and embedded newlines", () => {
    expect(escapeCsvCell("one,two")).toBe('"one,two"');
    expect(escapeCsvCell('say "hello"')).toBe('"say ""hello"""');
    expect(escapeCsvCell("line one\r\nline two")).toBe(
      '"line one\r\nline two"',
    );
    expect(formatCsvRow(["plain", "two,fields"])).toBe(
      'plain,"two,fields"\r\n',
    );
  });

  it.each(["=1+1", "+SUM(A1:A2)", "-1+2", "@SUM(A1:A2)"])(
    "prefixes formula-like cells starting with %s",
    (value) => {
      expect(escapeCsvCell(value)).toBe(`'${value}`);
    },
  );

  it.each(["\tcmd", "\rcmd"])(
    "prefixes cells starting with a tab or carriage return (%j)",
    (value) => {
      expect(escapeCsvCell(value).replace(/^"|"$/g, "")).toBe(`'${value}`);
    },
  );

  it("does not prefix numbers, including negative ones", () => {
    expect(escapeCsvCell(-5000)).toBe("-5000");
    expect(escapeCsvCell(1250)).toBe("1250");
  });

  it("quotes a formula-prefixed cell after adding its safe apostrophe", () => {
    expect(escapeCsvCell("=SUM(1,2)")).toBe("\"'=SUM(1,2)\"");
  });
});
