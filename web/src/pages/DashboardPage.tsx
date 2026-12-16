import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Minus,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Card } from "../components/ui";
import { CategoryChart, TrendChart } from "../components/AnalyticsCharts";
import { BudgetsSection } from "../components/BudgetsSection";
import { apiRequest } from "../lib/api";
import { formatRupiah } from "../lib/format";
import type { Category } from "../types/receipt";
import type {
  AnalyticsSummary,
  AnalyticsTrend,
  CategorySpending,
  TopMerchant,
} from "../types/analytics";
import type { BudgetInput, BudgetSummary, SavedBudget } from "../types/budgets";

const currentUtcMonth = () => new Date().toISOString().slice(0, 7);

const shiftMonth = (month: string, offset: number): string => {
  const date = new Date(`${month}-01T00:00:00.000Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
};

const getMonthRange = (month: string) => {
  const firstDay = new Date(`${month}-01T00:00:00.000Z`);
  const lastDay = new Date(firstDay);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  return {
    from: `${month}-01`,
    to: lastDay.toISOString().slice(0, 10),
  };
};

function DashboardControls({
  month,
  currentMonth,
  onMonthChange,
}: {
  month: string;
  currentMonth: string;
  onMonthChange: (month: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          Your confirmed spending at a glance
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button
          aria-label="Previous month"
          className="border border-slate-300 bg-white px-3 text-slate-800 hover:bg-slate-100"
          onClick={() => onMonthChange(shiftMonth(month, -1))}
        >
          <ChevronLeft size={18} />
        </Button>
        <label className="sr-only" htmlFor="dashboard-month">
          Select month
        </label>
        <input
          id="dashboard-month"
          aria-label="Select month"
          type="month"
          value={month}
          onChange={(event) => {
            if (event.currentTarget.value) onMonthChange(event.currentTarget.value);
          }}
          className="min-h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
        />
        <Button
          aria-label="Next month"
          disabled={month >= currentMonth}
          className="border border-slate-300 bg-white px-3 text-slate-800 hover:bg-slate-100"
          onClick={() => onMonthChange(shiftMonth(month, 1))}
        >
          <ChevronRight size={18} />
        </Button>
        <Button
          disabled={month === currentMonth}
          className="border border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
          onClick={() => onMonthChange(currentMonth)}
        >
          Current
        </Button>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-label="Loading dashboard" aria-busy="true" className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Card key={index} className="h-28 animate-pulse bg-slate-100 p-4">
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="mt-5 h-6 w-32 rounded bg-slate-200" />
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <Card key={index} className="h-80 animate-pulse bg-slate-100 p-4">
            <div className="h-full" />
          </Card>
        ))}
      </div>
      <Card className="h-56 animate-pulse bg-slate-100 p-4">
        <div className="h-full" />
      </Card>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: React.ReactNode;
}) {
  return (
    <Card className="p-4">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      {detail && <div className="mt-2 text-xs text-slate-500">{detail}</div>}
    </Card>
  );
}

function ChangeIndicator({ summary }: { summary: AnalyticsSummary }) {
  const { amount, percentage } = summary.change;
  const positive = amount > 0;
  const negative = amount < 0;
  const color = positive
    ? "text-rose-700"
    : negative
      ? "text-emerald-700"
      : "text-slate-500";
  const Icon = positive ? ArrowUpRight : negative ? ArrowDownRight : Minus;
  const description = positive
    ? "Up versus previous month"
    : negative
      ? "Down versus previous month"
      : "No change versus previous month";

  return (
    <div className={`flex items-center gap-1 ${color}`} aria-label={description}>
      <Icon aria-hidden="true" size={15} />
      <span>{formatRupiah(Math.abs(amount))}</span>
      {percentage === null ? (
        <span className="text-slate-500">· no previous-month comparison</span>
      ) : (
        <span>
          · {percentage > 0 ? "+" : ""}
          {percentage}% vs previous month
        </span>
      )}
    </div>
  );
}

function DashboardError({ onRetry }: { onRetry: () => void }) {
  return (
    <Card className="p-8 text-center">
      <p role="alert" className="text-sm text-red-700">
        Could not load dashboard analytics. Please try again.
      </p>
      <Button className="mt-4" onClick={onRetry}>
        Retry
      </Button>
    </Card>
  );
}

function DashboardEmptyState() {
  return (
    <Card className="p-8 text-center">
      <h2 className="text-lg font-semibold">Nothing to analyze yet</h2>
      <p className="mt-2 text-sm text-slate-500">
        No confirmed receipts for this month.
      </p>
      <Link
        to="/receipts"
        className="mt-4 inline-flex min-h-10 items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
      >
        Upload a receipt
      </Link>
    </Card>
  );
}

function DashboardData({
  summary,
  trend,
  categories,
  merchants,
  onCategoryClick,
}: {
  summary: AnalyticsSummary;
  trend: AnalyticsTrend;
  categories: CategorySpending[];
  merchants: TopMerchant[];
  onCategoryClick: (categoryId: number) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          label="Total spending"
          value={formatRupiah(summary.totalAmount)}
        />
        <SummaryCard
          label="Confirmed receipts"
          value={summary.receiptCount.toLocaleString("id-ID")}
        />
        <SummaryCard
          label="Average per receipt"
          value={formatRupiah(summary.averageAmount)}
        />
        <SummaryCard
          label="Change vs previous month"
          value={formatRupiah(summary.change.amount)}
          detail={<ChangeIndicator summary={summary} />}
        />
      </div>

      {summary.receiptCount === 0 ? (
        <DashboardEmptyState />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="min-w-0 p-4">
              <h2 className="font-semibold">Spending trend</h2>
              <p className="mb-3 text-sm text-slate-500">Weekly totals</p>
              <TrendChart granularity={trend.granularity} data={trend.periods} />
            </Card>
            <Card className="min-w-0 p-4">
              <h2 className="font-semibold">Spending by category</h2>
              <p className="mb-3 text-sm text-slate-500">
                Select a category to view its receipts for this month.
              </p>
              {categories.length > 0 ? (
                <CategoryChart
                  data={categories}
                  onCategoryClick={onCategoryClick}
                />
              ) : (
                <p className="py-12 text-center text-sm text-slate-500">
                  No category totals for this month.
                </p>
              )}
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="border-b border-slate-200 p-4">
              <h2 className="font-semibold">Top merchants</h2>
            </div>
            {merchants.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">
                No merchant totals for this month.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[28rem] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Merchant</th>
                      <th className="px-4 py-3 text-right font-medium">
                        Spending
                      </th>
                      <th className="px-4 py-3 text-right font-medium">
                        Receipts
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {merchants.map((merchant) => (
                      <tr
                        key={merchant.merchantName}
                        className="border-t border-slate-100"
                      >
                        <td className="px-4 py-3 font-medium">
                          {merchant.merchantName}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatRupiah(merchant.totalAmount)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {merchant.receiptCount.toLocaleString("id-ID")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

export function DashboardPage() {
  const [month, setMonth] = useState(currentUtcMonth);
  const currentMonth = currentUtcMonth();
  const range = getMonthRange(month);
  const params = new URLSearchParams(range).toString();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const summaryQuery = useQuery({
    queryKey: ["analytics", "summary", month],
    queryFn: () => apiRequest<AnalyticsSummary>(`/analytics/summary?month=${month}`),
  });
  const categoryQuery = useQuery({
    queryKey: ["analytics", "by-category", month],
    queryFn: () =>
      apiRequest<CategorySpending[]>(`/analytics/by-category?${params}`),
  });
  const trendQuery = useQuery({
    queryKey: ["analytics", "trend", month],
    queryFn: () =>
      apiRequest<AnalyticsTrend>(
        `/analytics/trend?granularity=week&${params}`,
      ),
  });
  const merchantsQuery = useQuery({
    queryKey: ["analytics", "top-merchants", month],
    queryFn: () => apiRequest<TopMerchant[]>(`/analytics/top-merchants?${params}`),
  });
  const budgetsQuery = useQuery({
    queryKey: ["budgets", month],
    queryFn: () => apiRequest<BudgetSummary[]>(`/budgets?month=${month}`),
  });
  const budgetCategoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiRequest<Category[]>("/categories"),
  });
  const budgetMutation = useMutation({
    mutationFn: (budgets: BudgetInput[]) =>
      apiRequest<SavedBudget[]>("/budgets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ budgets }),
      }),
    onSuccess: async () =>
      queryClient.invalidateQueries({ queryKey: ["budgets", month] }),
  });

  const queries = [
    summaryQuery,
    categoryQuery,
    trendQuery,
    merchantsQuery,
  ];
  const retry = () => {
    void Promise.all(queries.map((query) => query.refetch()));
  };
  const onCategoryClick = (categoryId: number) => {
    const receiptParams = new URLSearchParams({
      categoryId: String(categoryId),
      ...range,
    });
    navigate(`/receipts?${receiptParams.toString()}`);
  };

  let content: React.ReactNode;
  if (
    summaryQuery.isSuccess &&
    categoryQuery.isSuccess &&
    trendQuery.isSuccess &&
    merchantsQuery.isSuccess
  ) {
    content = (
      <DashboardData
        summary={summaryQuery.data}
        categories={categoryQuery.data}
        trend={trendQuery.data}
        merchants={merchantsQuery.data}
        onCategoryClick={onCategoryClick}
      />
    );
  } else if (queries.some((query) => query.isError)) {
    content = <DashboardError onRetry={retry} />;
  } else {
    content = <DashboardSkeleton />;
  }

  return (
    <div className="space-y-5">
      <DashboardControls
        month={month}
        currentMonth={currentMonth}
        onMonthChange={setMonth}
      />
      {content}
      <BudgetsSection
        month={month}
        budgets={budgetsQuery.data ?? []}
        categories={budgetCategoriesQuery.data ?? []}
        isLoading={budgetsQuery.isPending || budgetCategoriesQuery.isPending}
        isSaving={budgetMutation.isPending}
        error={
          budgetsQuery.isError || budgetCategoriesQuery.isError
            ? "Could not load budgets. Please try again."
            : undefined
        }
        onSave={async (budgets) => {
          await budgetMutation.mutateAsync(budgets);
        }}
        onRetry={() => {
          void Promise.all([
            budgetsQuery.refetch(),
            budgetCategoriesQuery.refetch(),
          ]);
        }}
      />
    </div>
  );
}
