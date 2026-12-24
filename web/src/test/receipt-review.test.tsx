import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { ReceiptReviewPage } from "../pages/ReceiptReviewPage";
import type { ReceiptReview } from "../types/receipt";

const api = vi.hoisted(() => ({ request: vi.fn() }));
const receipt: ReceiptReview = {
  id: "receipt-1",
  status: "NEEDS_REVIEW",
  merchantName: "Corner shop",
  purchaseDate: "2026-12-01T00:00:00.000Z",
  totalAmount: 12500,
  categoryId: null,
  duplicateOf: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  items: [],
  warnings: [
    {
      code: "TOTAL_ITEMS_MISMATCH",
      field: "totalAmount",
      message: "Total does not match items",
      severity: "error",
    },
  ],
  latestOcr: {
    engine: "tesseract",
    fields: {
      merchant: { value: "Corner shop", confidence: 0.79 },
      date: { value: "2026-12-01", confidence: 0.8 },
      total: { value: 12500, confidence: 0.95 },
      items: [],
    },
    durationMs: 200,
  },
};

vi.mock("../lib/api", () => ({
  apiRequest: api.request,
  getAccessToken: () => null,
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  api.request.mockImplementation((path: string, options?: RequestInit) => {
    if (path === "/receipts/receipt-1") return Promise.resolve(receipt);
    if (path === "/categories") return Promise.resolve([]);
    if (options?.method === "PATCH" || options?.method === "PUT") {
      return Promise.resolve({});
    }
    return Promise.reject(new Error(`Unexpected request: ${path}`));
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      blob: () => Promise.resolve(new Blob(["receipt image"])),
    }),
  );
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:receipt");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
});

describe("receipt review page", () => {
  it("highlights fields below 0.8 confidence and disables confirm for errors", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const router = createMemoryRouter(
      [{ path: "/receipts/:id/review", element: <ReceiptReviewPage /> }],
      { initialEntries: ["/receipts/receipt-1/review"] },
    );

    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await screen.findByRole("heading", { name: "Review receipt" });
    expect(screen.getByRole("textbox", { name: "Merchant name" })).toHaveClass(
      "border-amber-500",
      "bg-amber-50",
    );
    expect(screen.getByLabelText("Purchase date")).not.toHaveClass(
      "border-amber-500",
    );
    expect(
      screen.getByRole("button", { name: "Konfirmasi" }),
    ).toBeDisabled();
    expect(screen.getAllByText("Perlu dicek")).toHaveLength(1);
    expect(
      screen.getByText("Fix the errors listed above the form."),
    ).toBeInTheDocument();
  });

  it("compares the items sum with the receipt total and explains why confirm is disabled", async () => {
    const user = userEvent.setup();
    const withItems: ReceiptReview = {
      ...receipt,
      warnings: [],
      items: [
        {
          id: "item-1",
          name: "Milk",
          qty: 1,
          unitPrice: 5000,
          lineTotal: 5000,
          categoryId: null,
        },
      ],
      latestOcr: {
        engine: "tesseract",
        fields: {
          merchant: { value: "Corner shop", confidence: 0.95 },
          date: { value: "2026-12-01", confidence: 0.95 },
          total: { value: 12500, confidence: 0.95 },
          items: [{ confidence: 0.5 }],
        },
        durationMs: 200,
      },
    };
    api.request.mockImplementation((path: string) => {
      if (path === "/receipts/receipt-1") return Promise.resolve(withItems);
      if (path === "/categories") return Promise.resolve([]);
      return Promise.reject(new Error(`Unexpected request: ${path}`));
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const router = createMemoryRouter(
      [{ path: "/receipts/:id/review", element: <ReceiptReviewPage /> }],
      { initialEntries: ["/receipts/receipt-1/review"] },
    );

    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await screen.findByRole("heading", { name: "Review receipt" });
    expect(await screen.findByText("Totals do not match.")).toBeInTheDocument();
    expect(screen.getByText(/difference Rp 7\.500/)).toBeInTheDocument();
    expect(screen.getAllByText("Perlu dicek")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Konfirmasi" })).toBeEnabled();

    const lineTotal = screen.getByRole("spinbutton", {
      name: "Item 1 line total",
    });
    await user.clear(lineTotal);
    await user.type(lineTotal, "12500");

    expect(
      await screen.findByText("Items match the receipt total."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Totals do not match.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Konfirmasi" })).toBeDisabled();
    expect(screen.getByText("Save your changes first.")).toBeInTheDocument();
  });

  it("saves field edits through PATCH and replaces items through PUT", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const router = createMemoryRouter(
      [{ path: "/receipts/:id/review", element: <ReceiptReviewPage /> }],
      { initialEntries: ["/receipts/receipt-1/review"] },
    );

    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await screen.findByRole("heading", { name: "Review receipt" });
    const merchant = screen.getByRole("textbox", { name: "Merchant name" });
    await user.clear(merchant);
    await user.type(merchant, "Updated shop");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(api.request).toHaveBeenCalledWith(
        "/receipts/receipt-1",
        expect.objectContaining({ method: "PATCH" }),
      );
      expect(api.request).toHaveBeenCalledWith(
        "/receipts/receipt-1/items",
        expect.objectContaining({ method: "PUT" }),
      );
    });
  });
});
