import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { categoryColor } from "../lib/categoryColor";
import { formatDate, formatMonth, formatRupiah } from "../lib/format";

type TrendChartProps = {
  granularity: "week" | "month";
  data: TrendPeriod[];
};

type CategoryChartProps = {
  data: CategorySpending[];
  onCategoryClick: (categoryId: number) => void;
};

const periodLabel = (value: string, granularity: "week" | "month") =>
  granularity === "week"
    ? formatDate(value, { withYear: false })
    : formatMonth(value.slice(0, 7), "short");

const tooltipMoney = (value: unknown) => formatRupiah(Number(value ?? 0));

const compactNumber = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);

const tickStyle = { fill: "var(--sw-ink-muted)", fontSize: 12 };
const tooltipStyle = {
  border: "1px solid var(--sw-line)",
  borderRadius: "var(--sw-radius-control)",
  color: "var(--sw-ink)",
  fontSize: 14,
};

const truncate = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;

export function TrendChart({ granularity, data }: TrendChartProps) {
  return (
    <>
      <div
        role="img"
        aria-label="Spending trend chart"
        className="h-64 min-w-0"
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart
            data={data}
            margin={{ top: 8, right: 12, bottom: 4, left: 4 }}
          >
            <CartesianGrid
              stroke="var(--sw-line)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="period"
              tickFormatter={(value: string) => periodLabel(value, granularity)}
              tick={tickStyle}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tickFormatter={compactNumber}
              tick={tickStyle}
              tickLine={false}
              axisLine={false}
              width={48}
            />
            <Tooltip
              formatter={tooltipMoney}
              labelFormatter={(label) =>
                `${granularity === "week" ? "Week of " : ""}${periodLabel(String(label), granularity)}`
              }
              contentStyle={tooltipStyle}
            />
            <Line
              type="monotone"
              dataKey="totalAmount"
              name="Total"
              stroke="var(--sw-accent)"
              strokeWidth={2}
              isAnimationActive={false}
              dot={data.length === 1 ? { r: 5 } : false}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Spending trend</caption>
        <thead>
          <tr>
            <th scope="col">{granularity === "week" ? "Week of" : "Month"}</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {data.map((period) => (
            <tr key={period.period}>
              <td>{periodLabel(period.period, granularity)}</td>
              <td>{formatRupiah(period.totalAmount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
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
      className="min-w-0"
      style={{ height: Math.max(120, data.length * 40 + 32) }}
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 16, bottom: 4, left: 4 }}
        >
          <CartesianGrid
            stroke="var(--sw-line)"
            strokeDasharray="3 3"
            horizontal={false}
          />
          <XAxis
            type="number"
            tickFormatter={compactNumber}
            tick={tickStyle}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            type="category"
            dataKey="categoryName"
            tickFormatter={(value: string | null) =>
              truncate(value ?? "Uncategorized", 14)
            }
            tick={tickStyle}
            tickLine={false}
            axisLine={false}
            interval={0}
            width={104}
          />
          <Tooltip
            formatter={tooltipMoney}
            cursor={{ fill: "var(--sw-line)", opacity: 0.5 }}
            contentStyle={tooltipStyle}
          />
          <Bar
            dataKey="totalAmount"
            name="Total"
            barSize={18}
            isAnimationActive={false}
            radius={[0, 5, 5, 0]}
            onClick={(_bar, index) => {
              const category = data[index];
              if (category?.categoryId !== null && category !== undefined) {
                onCategoryClick(category.categoryId);
              }
            }}
          >
            {data.map((category) => (
              <Cell
                key={category.categoryId ?? "uncategorized"}
                fill={categoryColor(category.categoryId)}
                cursor={category.categoryId === null ? "default" : "pointer"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
