export type AnalyticsSummary = {
  month: string;
  totalAmount: number;
  receiptCount: number;
  averageAmount: number;
  change: {
    amount: number;
    percentage: number | null;
  };
};

export type CategorySpending = {
  categoryId: number | null;
  categoryName: string | null;
  totalAmount: number;
  receiptCount: number;
};

export type TrendPeriod = {
  period: string;
  totalAmount: number;
  receiptCount: number;
};

export type AnalyticsTrend = {
  granularity: "week" | "month";
  periods: TrendPeriod[];
};

export type TopMerchant = {
  merchantName: string;
  totalAmount: number;
  receiptCount: number;
};
