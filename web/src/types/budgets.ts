export type BudgetSummary = {
  categoryId: number;
  categoryName: string;
  month: string;
  limitAmount: number;
  spent: number;
  remaining: number;
};

export type BudgetInput = {
  categoryId: number;
  month: string;
  limitAmount: number;
};

export type SavedBudget = Pick<
  BudgetSummary,
  "categoryId" | "categoryName" | "month" | "limitAmount"
>;
