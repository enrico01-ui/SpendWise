import { useId, useState, type ReactNode } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Minus,
  Upload,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  Button,
  ButtonLink,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
} from "../components/ui";
import { CategoryChart, TrendChart } from "../components/AnalyticsCharts";
import { BudgetsSection } from "../components/BudgetsSection";
import { ReceiptStatusBadge } from "../components/ReceiptStatusBadge";
import { apiRequest } from "../lib/api";
import { categoryColor } from "../lib/categoryColor";
import { formatDate, formatMonth, formatRupiah } from "../lib/format";
import type { Category, Receipt } from "../types/receipt";
import type {
  AnalyticsSummary,
  AnalyticsTrend,
  CategorySpending,
} from "../types/analytics";
import type { BudgetInput, BudgetSummary, SavedBudget } from "../types/budgets";

type ReceiptList = {
  items: Receipt[];
  page: number;
  pageSize: number;
  total: number;
};

const UPLOAD_PATH = "/receipts#upload";
const UPLOAD_FIRST_LABEL = "Upload your first receipt";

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

/* ---------- Page header ---------- */

function PageHeader({
  month,
  currentMonth,
  onMonthChange,
}: {
  month: string;
  currentMonth: string;
  onMonthChange: (month: string) => void;
}) {
  return (
    <header className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-sw-xl font-bold tracking-tight">Dashboard</h1>
        <ButtonLink to={UPLOAD_PATH}>
          <Upload size={18} aria-hidden="true" />
          Upload receipt
        </ButtonLink>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          aria-label="Previous month"
          onClick={() => onMonthChange(shiftMonth(month, -1))}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </Button>
        <label className="sr-only" htmlFor="dashboard-month">
          Select month
        </label>
        <Input
          id="dashboard-month"
          type="month"
          value={month}
          onChange={(event) => {
            if (event.currentTarget.value) onMonthChange(event.currentTarget.value);
          }}
          className="w-auto min-w-0 flex-1 sm:flex-none"
        />
        <Button
          variant="secondary"
          aria-label="Next month"
          disabled={month >= currentMonth}
          onClick={() => onMonthChange(shiftMonth(month, 1))}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          disabled={month === currentMonth}
          onClick={() => onMonthChange(currentMonth)}
        >
          Current month
        </Button>
      </div>
    </header>
  );
}

/* ---------- Shared section plumbing ---------- */

function Section({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 border-t border-line pt-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id={headingId} className="m-0 text-sw-lg font-bold">
            {title}
          </h2>
          {subtitle && (
            <p className="m-0 text-sw-sm text-ink-muted">{subtitle}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Loading skeleton, error state with retry, optional empty state, or data. */
function QueryBoundary<T>({
  query,
  label,
  skeleton,
  isEmpty,
  empty,
  children,
}: {
  query: UseQueryResult<T, Error>;
  label: string;
  skeleton: ReactNode;
  isEmpty?: (data: T) => boolean;
  empty?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) {
    return (
      <div role="status" aria-busy="true">
        <span className="sr-only">Loading {label}</span>
        {skeleton}
      </div>
    );
  }
  if (query.isError) {
    return (
      <ErrorState
        message={`Could not load ${label}. Please try again.`}
        action={
          <Button
            variant="secondary"
            aria-label={`Retry loading ${label}`}
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            {query.isFetching ? "Retrying..." : "Retry"}
          </Button>
        }
      />
    );
  }
  const data = query.data as T;
  if (isEmpty?.(data)) return <>{empty}</>;
  return <>{children(data)}</>;
}

const uploadAction = (
  <ButtonLink to={UPLOAD_PATH}>{UPLOAD_FIRST_LABEL}</ButtonLink>
);

/* ---------- Month total ---------- */

function ChangeIndicator({ summary }: { summary: AnalyticsSummary }) {
  const { amount, percentage } = summary.change;
  const positive = amount > 0;
  const negative = amount < 0;
  const color = positive
    ? "text-danger"
    : negative
      ? "text-success"
      : "text-ink-muted";
  const Icon = positive ? ArrowUpRight : negative ? ArrowDownRight : Minus;
  const description = positive
    ? "Up versus previous month"
    : negative
      ? "Down versus previous month"
      : "No change versus previous month";

  return (
    <p className={`m-0 flex flex-wrap items-center gap-x-1 text-sw-sm font-semibold ${color}`}>
      <Icon aria-hidden="true" size={16} />
      <span className="sr-only">{description}: </span>
      <span className="sw-money">{formatRupiah(Math.abs(amount))}</span>
      {percentage === null ? (
        <span className="font-normal text-ink-muted">
          · no previous-month comparison
        </span>
      ) : (
        <span className="sw-money">
          · {percentage > 0 ? "+" : ""}
          {percentage}% vs previous month
        </span>
      )}
    </p>
  );
}

function MonthTotal({
  month,
  query,
}: {
  month: string;
  query: UseQueryResult<AnalyticsSummary, Error>;
}) {
  return (
    <QueryBoundary
      query={query}
      label="the month total"
      skeleton={
        <div className="space-y-3">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-10 w-3/4 max-w-sm" />
          <Skeleton className="h-4 w-64" />
        </div>
      }
    >
      {(summary) => (
        <section className="space-y-2" aria-label="Month total">
          <h2 className="m-0 text-sw-sm font-semibold text-ink-muted">
            Total spending · {formatMonth(month)}
          </h2>
          <p className="sw-hero-amount sw-money">
            {formatRupiah(summary.totalAmount)}
          </p>
          <ChangeIndicator summary={summary} />
          <p className="m-0 text-sw-sm text-ink-muted">
            {summary.receiptCount.toLocaleString("id-ID")} confirmed{" "}
            {summary.receiptCount === 1 ? "receipt" : "receipts"} ·{" "}
            <span className="sw-money">
              {formatRupiah(summary.averageAmount)}
            </span>{" "}
            average per receipt
          </p>
        </section>
      )}
    </QueryBoundary>
  );
}

/* ---------- Category breakdown ---------- */

function CategoryList({
  data,
  onCategoryClick,
}: {
  data: CategorySpending[];
  onCategoryClick: (categoryId: number) => void;
}) {
  const total = data.reduce((sum, category) => sum + category.totalAmount, 0);
  return (
    <ul className="m-0 mt-4 list-none divide-y divide-line p-0">
      {data.map((category) => {
        const name = category.categoryName ?? "Uncategorized";
        const share =
          total > 0 ? Math.round((category.totalAmount / total) * 100) : 0;
        const content = (
          <>
            <span
              className="sw-swatch"
              aria-hidden="true"
              style={{ background: categoryColor(category.categoryId) }}
            />
            <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
            <span className="sw-money text-ink-muted">{share}%</span>
            <span className="sw-money w-28 text-right font-semibold">
              {formatRupiah(category.totalAmount)}
            </span>
          </>
        );
        const { categoryId } = category;
        return (
          <li key={categoryId ?? "uncategorized"}>
            {categoryId === null ? (
              <div className="sw-cat-row">{content}</div>
            ) : (
              <button
                type="button"
                className="sw-cat-row sw-cat-row--action"
                onClick={() => onCategoryClick(categoryId)}
              >
                {content}
                <span className="sr-only"> — view receipts</span>
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function CategorySection({
  query,
  onCategoryClick,
}: {
  query: UseQueryResult<CategorySpending[], Error>;
  onCategoryClick: (categoryId: number) => void;
}) {
  return (
    <Section
      title="Spending by category"
      subtitle="Select a category to view its receipts for this month."
    >
      <QueryBoundary
        query={query}
        label="spending by category"
        skeleton={
          <div className="space-y-3">
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        }
        isEmpty={(data) => data.length === 0}
        empty={
          <EmptyState
            level={3}
            title="No category spending yet"
            description="No category totals for this month."
            action={uploadAction}
          />
        }
      >
        {(data) => (
          <>
            <CategoryChart data={data} onCategoryClick={onCategoryClick} />
            <CategoryList data={data} onCategoryClick={onCategoryClick} />
          </>
        )}
      </QueryBoundary>
    </Section>
  );
}

/* ---------- Trend ---------- */

function TrendSection({
  query,
}: {
  query: UseQueryResult<AnalyticsTrend, Error>;
}) {
  return (
    <Section title="Spending trend" subtitle="Weekly totals">
      <QueryBoundary
        query={query}
        label="the spending trend"
        skeleton={<Skeleton className="h-64 w-full" />}
        isEmpty={(data) =>
          (data.periods ?? []).length === 0 ||
          data.periods.every((period) => period.totalAmount === 0)
        }
        empty={
          <EmptyState
            level={3}
            title="No trend to show yet"
            description="No spending recorded for this period."
            action={uploadAction}
          />
        }
      >
        {(data) => (
          <TrendChart granularity={data.granularity} data={data.periods} />
        )}
      </QueryBoundary>
    </Section>
  );
}

/* ---------- Latest receipts ---------- */

function LatestReceiptsSection({
  query,
  range,
}: {
  query: UseQueryResult<ReceiptList, Error>;
  range: { from: string; to: string };
}) {
  const viewAllParams = new URLSearchParams(range).toString();
  return (
    <Section
      title="Latest receipts"
      action={
        <ButtonLink variant="ghost" to={`/receipts?${viewAllParams}`}>
          View all receipts
        </ButtonLink>
      }
    >
      <QueryBoundary
        query={query}
        label="the latest receipts"
        skeleton={
          <div className="space-y-3">
            {[0, 1, 2].map((row) => (
              <Skeleton key={row} className="h-12 w-full" />
            ))}
          </div>
        }
        isEmpty={(data) => (data?.items ?? []).length === 0}
        empty={
          <EmptyState
            level={3}
            title="No receipts yet"
            description="No receipts in this month yet."
            action={uploadAction}
          />
        }
      >
        {(data) => (
          <ul className="m-0 list-none divide-y divide-line p-0">
            {data.items.map((receipt) => (
              <li key={receipt.id}>
                <Link to={`/receipts/${receipt.id}`} className="sw-row-link">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">
                      {receipt.merchantName ?? "Processing receipt"}
                    </span>
                    <span className="block text-sw-sm text-ink-muted">
                      {formatDate(
                        receipt.purchaseDate ?? new Date(receipt.createdAt),
                      )}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="sw-money font-semibold">
                      {typeof receipt.totalAmount === "number"
                        ? formatRupiah(receipt.totalAmount)
                        : "—"}
                    </span>
                    <ReceiptStatusBadge status={receipt.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
    </Section>
  );
}

/* ---------- Page ---------- */

export function DashboardPage() {
  const [month, setMonth] = useState(currentUtcMonth);
  const currentMonth = currentUtcMonth();
  const range = getMonthRange(month);
  const params = new URLSearchParams(range).toString();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const summaryQuery = useQuery({
    queryKey: ["analytics", "summary", month],
    queryFn: () =>
      apiRequest<AnalyticsSummary>(`/analytics/summary?month=${month}`),
  });
  const categoryQuery = useQuery({
    queryKey: ["analytics", "by-category", month],
    queryFn: () =>
      apiRequest<CategorySpending[]>(`/analytics/by-category?${params}`),
  });
  const trendQuery = useQuery({
    queryKey: ["analytics", "trend", month],
    queryFn: () =>
      apiRequest<AnalyticsTrend>(`/analytics/trend?granularity=week&${params}`),
  });
  const latestQuery = useQuery({
    queryKey: ["receipts", "latest", month],
    queryFn: () =>
      apiRequest<ReceiptList>(`/receipts?${params}&page=1&pageSize=5`),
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

  const onCategoryClick = (categoryId: number) => {
    const receiptParams = new URLSearchParams({
      categoryId: String(categoryId),
      ...range,
    });
    navigate(`/receipts?${receiptParams.toString()}`);
  };

  // A month with no confirmed receipts and no receipts at all gets one empty
  // state instead of three identical ones.
  const summaryIsZero =
    summaryQuery.isSuccess && summaryQuery.data.receiptCount === 0;
  const latestIsEmpty =
    latestQuery.isSuccess && (latestQuery.data?.items ?? []).length === 0;
  const monthIsEmpty = summaryIsZero && latestIsEmpty;
  const waitingForLatest = summaryIsZero && latestQuery.isPending;

  let analytics: ReactNode;
  if (monthIsEmpty) {
    analytics = (
      <section className="border-t border-line pt-6">
        <EmptyState
          title="No receipts this month yet"
          description="No confirmed receipts for this month."
          action={uploadAction}
        />
      </section>
    );
  } else if (waitingForLatest) {
    analytics = (
      <div
        role="status"
        aria-busy="true"
        className="space-y-4 border-t border-line pt-6"
      >
        <span className="sr-only">Loading spending breakdown</span>
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  } else {
    analytics = (
      <div className="grid gap-8 lg:grid-cols-2">
        <CategorySection
          query={categoryQuery}
          onCategoryClick={onCategoryClick}
        />
        <TrendSection query={trendQuery} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-6">
        <PageHeader
          month={month}
          currentMonth={currentMonth}
          onMonthChange={setMonth}
        />
        <MonthTotal month={month} query={summaryQuery} />
      </div>
      {analytics}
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
      {!monthIsEmpty && (
        <LatestReceiptsSection query={latestQuery} range={range} />
      )}
    </div>
  );
}
