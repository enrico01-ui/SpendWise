// Shared display formatters. Everything here is deterministic (no Intl, no
// locale data), so the output is identical in browsers, Node and tests.

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** 1250000 -> "1.250.000" */
const groupThousands = (digits: string): string =>
  digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/**
 * Formats a whole-rupiah amount: 1250000 -> "Rp 1.250.000".
 * Fractions are rounded; negatives read "-Rp 150.000".
 */
export const formatRupiah = (amount: number): string => {
  if (!Number.isFinite(amount)) return "Rp 0";
  const rounded = Math.round(Math.abs(amount));
  const sign = amount < 0 && rounded !== 0 ? "-" : "";
  return `${sign}Rp ${groupThousands(String(rounded))}`;
};

type DateParts = { year: number; month: number; day: number };

const toDateParts = (value: string | Date): DateParts | null => {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    // A Date is an instant, so show the viewer's local calendar day.
    return {
      year: value.getFullYear(),
      month: value.getMonth(),
      day: value.getDate(),
    };
  }
  // "2026-12-14" and "2026-12-14T00:00:00.000Z" both mean the calendar day
  // 14 Dec; read it literally so purchase dates never shift by timezone.
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year: Number(match[1]), month, day };
};

/** "14 Dec 2026" (or "14 Dec" with { withYear: false }). "" if invalid. */
export const formatDate = (
  value: string | Date,
  options: { withYear?: boolean } = {},
): string => {
  const { withYear = true } = options;
  const parts = toDateParts(value);
  if (!parts) return "";
  const label = `${parts.day} ${MONTHS_SHORT[parts.month]}`;
  return withYear ? `${label} ${parts.year}` : label;
};

/** "2026-12" -> "December 2026" (or "Dec 2026" with "short"). "" if invalid. */
export const formatMonth = (
  value: string,
  style: "long" | "short" = "long",
): string => {
  const match = /^(\d{4})-(\d{2})/.exec(value);
  if (!match) return "";
  const month = Number(match[2]) - 1;
  if (month < 0 || month > 11) return "";
  const names = style === "long" ? MONTHS_LONG : MONTHS_SHORT;
  return `${names[month]} ${match[1]}`;
};
