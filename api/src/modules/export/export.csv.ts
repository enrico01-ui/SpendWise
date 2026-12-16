export const csvHeaders = [
  "Receipt ID",
  "Date",
  "Merchant",
  "Category",
  "Item",
  "Qty",
  "Unit Price",
  "Line Total",
  "Receipt Total",
];

export const escapeCsvCell = (value: string | number | null): string => {
  const text = value === null ? "" : String(value);
  // Only strings can be read as formulas. Numbers (a negative amount such as
  // -5000) must stay numbers. Tab and carriage return are also on the OWASP
  // list of formula-triggering prefixes.
  const safeText =
    typeof value === "string" && /^[=+\-@\t\r]/.test(text)
      ? `'${text}`
      : text;
  return /[",\r\n]/.test(safeText)
    ? `"${safeText.replace(/"/g, '""')}"`
    : safeText;
};

export const formatCsvRow = (
  values: readonly (string | number | null)[],
): string => `${values.map(escapeCsvCell).join(",")}\r\n`;
