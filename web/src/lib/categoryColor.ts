// A category always gets the same color, picked from its id, so the chart,
// the breakdown list and the budgets all agree. The colors live in
// src/index.css as --sw-cat-* tokens.
const CATEGORY_COLORS = [
  "var(--sw-cat-1)",
  "var(--sw-cat-2)",
  "var(--sw-cat-3)",
  "var(--sw-cat-4)",
  "var(--sw-cat-5)",
  "var(--sw-cat-6)",
  "var(--sw-cat-7)",
  "var(--sw-cat-8)",
] as const;

export const UNCATEGORIZED_COLOR = "var(--sw-cat-other)";

export const categoryColor = (categoryId: number | null): string =>
  categoryId === null
    ? UNCATEGORIZED_COLOR
    : CATEGORY_COLORS[Math.abs(categoryId) % CATEGORY_COLORS.length];
