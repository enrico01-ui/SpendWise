import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UploadPanel } from "../components/UploadPanel";
import { ReceiptsPage } from "../pages/ReceiptsPage";
import { describeUploadFailure } from "../lib/uploadReceipt";

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  uploadReceipt: vi.fn(),
}));

vi.mock("../lib/api", () => ({
  apiRequest: mocks.apiRequest,
  apiRequestBlob: vi.fn(),
  getAccessToken: () => null,
}));

vi.mock("../lib/uploadReceipt", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/uploadReceipt")>()),
  uploadReceipt: mocks.uploadReceipt,
}));

const receipts = [
  {
    id: "r1",
    status: "NEEDS_REVIEW",
    merchantName: "Corner shop",
    purchaseDate: "2026-12-01T00:00:00.000Z",
    totalAmount: 25000,
    createdAt: "2026-12-01T03:00:00.000Z",
    updatedAt: "2026-12-01T03:00:00.000Z",
  },
  {
    id: "r2",
    status: "CONFIRMED",
    merchantName: "Bakery",
    purchaseDate: "2026-12-02T00:00:00.000Z",
    totalAmount: 1250000,
    createdAt: "2026-12-02T03:00:00.000Z",
    updatedAt: "2026-12-02T03:00:00.000Z",
  },
  {
    id: "r3",
    status: "FAILED",
    merchantName: null,
    purchaseDate: null,
    totalAmount: null,
    createdAt: "2026-12-03T03:00:00.000Z",
    updatedAt: "2026-12-03T03:00:00.000Z",
  },
  {
    id: "r4",
    status: "PROCESSING",
    merchantName: null,
    purchaseDate: null,
    totalAmount: null,
    createdAt: "2026-12-04T03:00:00.000Z",
    updatedAt: "2026-12-04T03:00:00.000Z",
  },
];

const renderWithRouter = (ui: React.ReactNode, path = "/receipts") => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/receipts" element={ui} />
          <Route path="/receipts/:id" element={<p>Receipt detail page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  mocks.apiRequest.mockImplementation((path: string) => {
    if (path.startsWith("/categories")) {
      return Promise.resolve([{ id: 1, name: "Food" }]);
    }
    return Promise.resolve({
      items: receipts,
      page: 1,
      pageSize: 20,
      total: receipts.length,
    });
  });
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("receipts list", () => {
  it("shows a table with plain status labels, money and dates", async () => {
    renderWithRouter(<ReceiptsPage />);

    const table = await screen.findByRole("table", { name: "Your receipts" });
    for (const label of [
      "Perlu ditinjau",
      "Terkonfirmasi",
      "Gagal",
      "Diproses",
    ]) {
      expect(within(table).getByText(label)).toBeInTheDocument();
    }
    expect(within(table).getByText("Rp 1.250.000")).toBeInTheDocument();
    expect(within(table).getByText("2 Dec 2026")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Review Corner shop" }),
    ).toHaveAttribute("href", "/receipts/r1/review");
  });

  it("filters by category through the filter form", async () => {
    const user = userEvent.setup();
    renderWithRouter(<ReceiptsPage />);

    await screen.findByRole("table", { name: "Your receipts" });
    const form = screen.getByRole("form", { name: "Receipt filters" });
    await screen.findByRole("option", { name: "Food" });
    await user.selectOptions(within(form).getByLabelText("Category"), "1");
    await user.click(within(form).getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(mocks.apiRequest).toHaveBeenCalledWith(
        expect.stringContaining("categoryId=1&page=1&pageSize=20"),
      );
    });
  });

  it("shows the date range the export will cover", async () => {
    renderWithRouter(
      <ReceiptsPage />,
      "/receipts?from=2026-02-01&to=2026-02-28",
    );

    expect(
      await screen.findByText(/The export covers 1 Feb 2026 to 28 Feb 2026/),
    ).toBeInTheDocument();
  });
});

describe("upload panel", () => {
  const pick = (name: string, type: string) =>
    new File(["receipt"], name, { type });

  it("previews the picked file and rejects unsupported types", async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderWithRouter(<UploadPanel />);

    await user.upload(
      screen.getByTestId("receipt-file-input"),
      pick("notes.gif", "image/gif"),
    );
    expect(
      screen.getByText("Only JPG and PNG files are supported."),
    ).toBeInTheDocument();

    await user.upload(
      screen.getByTestId("receipt-camera-input"),
      pick("receipt.png", "image/png"),
    );
    expect(screen.getByAltText("Receipt preview")).toBeInTheDocument();
    expect(screen.getByText("receipt.png")).toBeInTheDocument();
  });

  it("explains an upload failure and retries with the same file", async () => {
    const user = userEvent.setup();
    mocks.uploadReceipt
      .mockRejectedValueOnce(new Error(describeUploadFailure(413)))
      .mockResolvedValueOnce({ id: "r9" });
    renderWithRouter(<UploadPanel />);

    await user.upload(
      screen.getByTestId("receipt-file-input"),
      pick("receipt.png", "image/png"),
    );
    await user.click(screen.getByRole("button", { name: "Upload" }));

    expect(
      await screen.findByText(/too large/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry upload" }));

    expect(await screen.findByText("Receipt detail page")).toBeInTheDocument();
    expect(mocks.uploadReceipt).toHaveBeenCalledTimes(2);
  });
});

describe("describeUploadFailure", () => {
  it("says what went wrong for common failures", () => {
    expect(describeUploadFailure(0)).toMatch(/Could not reach the server/);
    expect(describeUploadFailure(401)).toMatch(/session has expired/);
    expect(describeUploadFailure(413)).toMatch(/too large/);
    expect(describeUploadFailure(415)).toMatch(/JPG or PNG/);
    expect(describeUploadFailure(503)).toMatch(/error 503/);
  });

  it("prefers the server's own message for other client errors", () => {
    expect(
      describeUploadFailure(422, JSON.stringify({ message: "Image is blurry" })),
    ).toBe("Image is blurry");
    expect(describeUploadFailure(400, "not json")).toBe(
      "The server rejected the upload (error 400).",
    );
  });
});
