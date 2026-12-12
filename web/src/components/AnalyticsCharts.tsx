import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  CategorySpending,
  TrendPeriod,
} from "../types/analytics";
import { formatRupiah } from "../lib/format";

type TrendChartProps = {
  granularity: "week" | "month";
  data: TrendPeriod[];
};

type CategoryChartProps = {
  data: CategorySpending[];
  onCategoryClick: (categoryId: number) => void;
};

const periodLabel = (value: string, granularity: "week" | "month") => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return new Intl.DateTimeFormat("id-ID", {
    day: granularity === "week" ? "numeric" : undefined,
    month: "short",
    timeZone: "UTC",
  }).format(date);
};

const tooltipMoney = (value: unknown) => formatRupiah(Number(value ?? 0));

export function TrendChart({ granularity, data }: TrendChartProps) {
  return (
    <div
      role="img"
      aria-label="Spending trend chart"
      className="h-64 min-w-0"
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="period"
            tickFormatter={(value: string) => periodLabel(value, granularity)}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tickFormatter={(value: number) =>
              new Intl.NumberFormat("id-ID", {
                notation: "compact",
                maximumFractionDigits: 1,
              }).format(value)
            }
            tickLine={false}
            axisLine={false}
            width={48}
          />
          <Tooltip formatter={tooltipMoney} />
          <Line
            type="monotone"
            dataKey="totalAmount"
            name="Total"
            stroke="#0f172a"
            strokeWidth={2}
            isAnimationActive={false}
            dot={data.length === 1 ? { r: 5 } : false}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryChart({
  data,
  onCategoryClick,
}: CategoryChartProps) {
  return (
    <div
      role="img"
      aria-label="Spending by category chart"
      className="h-64 min-w-0"
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart
          data={data}
          margin={{ top: 8, right: 12, bottom: 48, left: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <YAxis
            tickFormatter={(value: number) =>
              new Intl.NumberFormat("id-ID", {
                notation: "compact",
                maximumFractionDigits: 1,
              }).format(value)
            }
            tickLine={false}
            axisLine={false}
            width={48}
          />
          <XAxis
            dataKey="categoryName"
            tickFormatter={(value: string | null) => value ?? "Uncategorized"}
            tickLine={false}
            axisLine={false}
            interval={0}
            angle={-25}
            textAnchor="end"
            height={52}
          />
          <Tooltip formatter={tooltipMoney} />
          <Bar
            dataKey="totalAmount"
            name="Total"
            fill="#0f172a"
            barSize={18}
            isAnimationActive={false}
            radius={[0, 5, 5, 0]}
            onClick={(_bar, index) => {
              const category = data[index];
              if (category?.categoryId !== null && category !== undefined) {
                onCategoryClick(category.categoryId);
              }
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
