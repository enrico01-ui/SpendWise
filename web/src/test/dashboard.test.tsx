import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { CategoryChart, TrendChart } from "../components/AnalyticsCharts";
import { DashboardPage } from "../pages/DashboardPage";
import { formatRupiah } from "../lib/format";
import { ReceiptsPage } from "../pages/ReceiptsPage";

const api = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  apiRequestBlob: vi.fn(),
  getAccessToken: vi.fn(() => null),
}));
vi.mock("../lib/api", () => api);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function CurrentRoute() {
  const location = useLocation();
  return <div>{`${location.pathname}${location.search}`}</div>;
}

const renderDashboard = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/receipts" element={<div>Receipt upload page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

describe("dashboard", () => {
  it("formats integer rupiah using Indonesian separators", () => {
    const formatted = formatRupiah(1234567);

    expect(formatted).toContain("Rp");
    expect(formatted).toContain("1.234.567");
  });

  it("shows an empty state with a link to upload receipts", async () => {
    const user = userEvent.setup();
    api.apiRequest.mockImplementation((path: string) => {
      if (path.startsWith("/analytics/summary")) {
        return Promise.resolve({
          month: "2026-02",
          totalAmount: 0,
          receiptCount: 0,
          averageAmount: 0,
          change: { amount: 0, percentage: null },
        });
      }
      if (path.startsWith("/analytics/trend")) {
        return Promise.resolve({ granularity: "week", periods: [] });
      }
      return Promise.resolve([]);
    });

    renderDashboard();

    expect(
      await screen.findByText("No confirmed receipts for this month."),
    ).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Budgets" }))
      .toBeInTheDocument();
    expect(api.apiRequest).toHaveBeenCalledWith(
      expect.stringMatching(/^\/budgets\?month=\d{4}-\d{2}$/),
    );
    expect(api.apiRequest).toHaveBeenCalledWith("/categories");
    await user.click(
      await screen.findByRole("link", { name: "Upload your first receipt" }),
    );
    expect(await screen.findByText("Receipt upload page")).toBeInTheDocument();
  });

  it("shows the month total as the headline with the change versus last month", async () => {
    api.apiRequest.mockImplementation((path: string) => {
      if (path.startsWith("/analytics/summary")) {
        return Promise.resolve({
          month: "2026-12",
          totalAmount: 1250000,
          receiptCount: 3,
          averageAmount: 416667,
          change: { amount: 150000, percentage: 13.6 },
        });
      }
      if (path.startsWith("/analytics/trend")) {
        return Promise.resolve({ granularity: "week", periods: [] });
      }
      return Promise.resolve([]);
    });

    renderDashboard();

    expect(await screen.findByText("Rp 1.250.000")).toBeInTheDocument();
    expect(screen.getByText("Rp 150.000")).toBeInTheDocument();
    expect(screen.getByText(/\+13\.6% vs previous month/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Upload receipt" }),
    ).toHaveAttribute("href", "/receipts#upload");
  });

  it("lets a failed section be retried without reloading the page", async () => {
    const user = userEvent.setup();
    let categoryCalls = 0;
    api.apiRequest.mockImplementation((path: string) => {
      if (path.startsWith("/analytics/summary")) {
        return Promise.resolve({
          month: "2026-12",
          totalAmount: 1000,
          receiptCount: 1,
          averageAmount: 1000,
          change: { amount: 0, percentage: null },
        });
      }
      if (path.startsWith("/analytics/by-category")) {
        categoryCalls += 1;
        return categoryCalls === 1
          ? Promise.reject(new Error("boom"))
          : Promise.resolve([
              {
                categoryId: 7,
                categoryName: "Groceries",
                totalAmount: 1000,
                receiptCount: 1,
              },
            ]);
      }
      if (path.startsWith("/analytics/trend")) {
        return Promise.resolve({ granularity: "week", periods: [] });
      }
      return Promise.resolve([]);
    });

    renderDashboard();

    await user.click(
      await screen.findByRole("button", {
        name: "Retry loading spending by category",
      }),
    );

    expect(
      await screen.findByRole("button", { name: /Groceries/ }),
    ).toBeInTheDocument();
  });

  it("renders line and category charts with one data point", async () => {
    const onCategoryClick = vi.fn();
    const { container } = render(
      <div>
        <TrendChart
          granularity="week"
          data={[{ period: "2026-02-02", totalAmount: 1000, receiptCount: 1 }]}
        />
        <CategoryChart
          data={[
            {
              categoryId: 7,
              categoryName: "Groceries",
              totalAmount: 1000,
              receiptCount: 1,
            },
          ]}
          onCategoryClick={onCategoryClick}
        />
      </div>,
    );

    await waitFor(() => {
      expect(container.querySelectorAll(".recharts-surface")).toHaveLength(2);
    });
    const bar = container.querySelector(".recharts-rectangle");
    expect(bar).not.toBeNull();
    if (bar) fireEvent.click(bar);
    expect(onCategoryClick).toHaveBeenCalledWith(7);
  });

  it("requests receipts with the selected category and date range", async () => {
    api.apiRequest.mockImplementation(() =>
      Promise.resolve({ items: [], page: 1, pageSize: 20, total: 0 }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={[
            "/receipts?categoryId=7&from=2026-02-01&to=2026-02-28",
          ]}
        >
          <Routes>
            <Route path="/receipts" element={<ReceiptsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText("No receipts yet.")).toBeInTheDocument();
    expect(api.apiRequest).toHaveBeenCalledWith(
      expect.stringContaining(
        "categoryId=7&from=2026-02-01&to=2026-02-28&page=1&pageSize=20",
      ),
    );
  });

  it("exports a CSV using the selected date range", async () => {
    const user = userEvent.setup();
    api.apiRequest.mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 20,
      total: 0,
    });
    api.apiRequestBlob.mockResolvedValue(
      new Blob(["\uFEFFReceipt ID\r\n"], { type: "text/csv" }),
    );
    const createObjectURL = vi.fn(() => "blob:receipts-export");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={[
            "/receipts?from=2026-02-01&to=2026-02-28",
          ]}
        >
          <Routes>
            <Route path="/receipts" element={<ReceiptsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await screen.findByText("No receipts yet.");
    await user.click(
      screen.getByRole("button", {
        name: "Export CSV (2026-02-01 to 2026-02-28)",
      }),
    );

    await waitFor(() => {
      expect(api.apiRequestBlob).toHaveBeenCalledWith(
        "/export/receipts.csv?from=2026-02-01&to=2026-02-28",
      );
    });
    expect(createObjectURL).toHaveBeenCalled();
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
  });

  it("navigates from a category bar to category and month-filtered receipts", async () => {
    api.apiRequest.mockImplementation((path: string) => {
      if (path.startsWith("/analytics/summary")) {
        return Promise.resolve({
          month: "2026-02",
          totalAmount: 1000,
          receiptCount: 1,
          averageAmount: 1000,
          change: { amount: 0, percentage: null },
        });
      }
      if (path.startsWith("/analytics/by-category")) {
        return Promise.resolve([
          {
            categoryId: 7,
            categoryName: "Groceries",
            totalAmount: 1000,
            receiptCount: 1,
          },
        ]);
      }
      if (path.startsWith("/analytics/trend")) {
        return Promise.resolve({
          granularity: "week",
          periods: [
            { period: "2026-02-02", totalAmount: 1000, receiptCount: 1 },
          ],
        });
      }
      return Promise.resolve([]);
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const month = new Date().toISOString().slice(0, 7);
    const monthStart = new Date(`${month}-01T00:00:00.000Z`);
    monthStart.setUTCMonth(monthStart.getUTCMonth() + 1, 0);
    const monthEnd = monthStart.toISOString().slice(0, 10);

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <Routes>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/receipts" element={<CurrentRoute />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    let bar: Element | null = null;
    await waitFor(() => {
      bar = container.querySelector(".recharts-rectangle");
      expect(bar).not.toBeNull();
    });
    if (bar) fireEvent.click(bar);

    expect(
      await screen.findByText(
        `/receipts?categoryId=7&from=${month}-01&to=${monthEnd}`,
      ),
    ).toBeInTheDocument();
  });
});
