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
  const safeText = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safeText)
    ? `"${safeText.replace(/"/g, '""')}"`
    : safeText;
};

export const formatCsvRow = (
  values: readonly (string | number | null)[],
): string => `${values.map(escapeCsvCell).join(",")}\r\n`;
