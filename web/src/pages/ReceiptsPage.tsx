import { useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { apiRequest, apiRequestBlob } from "../lib/api";
import { formatDate, formatRupiah } from "../lib/format";
import { useMediaQuery } from "../lib/useMediaQuery";
import type { Category, Receipt, ReceiptStatus } from "../types/receipt";
import {
  Button,
  ButtonLink,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
} from "../components/ui";
import { ReceiptFilters, countActiveFilters } from "../components/ReceiptFilters";
import { ReceiptStatusBadge } from "../components/ReceiptStatusBadge";
import { UploadPanel } from "../components/UploadPanel";

type ReceiptList = {
  items: Receipt[];
  page: number;
  pageSize: number;
  total: number;
};

const pendingStatuses: ReceiptStatus[] = ["UPLOADED", "PROCESSING"];

// Local calendar date (not UTC), so the default export range does not shift
// by a day for users in Indonesia between 00:00 and 07:00.
const localDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export const getReceiptRefetchInterval = (items: Receipt[] | undefined) =>
  items?.some((item) => pendingStatuses.includes(item.status)) ? 3000 : false;

const receiptTitle = (receipt: Receipt) =>
  receipt.merchantName ?? "Processing receipt";

const receiptDate = (receipt: Receipt) =>
  formatDate(receipt.purchaseDate ?? new Date(receipt.createdAt));

const receiptTotal = (receipt: Receipt) =>
  typeof receipt.totalAmount === "number"
    ? formatRupiah(receipt.totalAmount)
    : "—";

function ReceiptActions({ receipt }: { receipt: Receipt }) {
  if (receipt.status !== "NEEDS_REVIEW") return null;
  return (
    <ButtonLink
      variant="secondary"
      to={`/receipts/${receipt.id}/review`}
      aria-label={`Review ${receiptTitle(receipt)}`}
    >
      Review
    </ButtonLink>
  );
}

function ReceiptsTable({ items }: { items: Receipt[] }) {
  return (
    <Panel className="overflow-hidden">
      <table className="w-full border-collapse text-left text-sw-sm">
        <caption className="sr-only">Your receipts</caption>
        <thead>
          <tr className="border-b border-line text-sw-xs text-ink-muted">
            <th scope="col" className="px-4 py-3 font-semibold">
              Merchant
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Date
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Total
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Status
            </th>
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {items.map((receipt) => (
            <tr key={receipt.id}>
              <td className="max-w-xs px-4 py-3">
                <Link
                  to={`/receipts/${receipt.id}`}
                  className="block truncate font-semibold text-ink hover:underline"
                >
                  {receiptTitle(receipt)}
                </Link>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                {receiptDate(receipt)}
              </td>
              <td className="sw-money px-4 py-3 text-right font-semibold">
                {receiptTotal(receipt)}
              </td>
              <td className="px-4 py-3">
                <ReceiptStatusBadge status={receipt.status} />
              </td>
              <td className="px-4 py-2 text-right">
                <ReceiptActions receipt={receipt} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function ReceiptsStack({ items }: { items: Receipt[] }) {
  return (
    <ul aria-label="Your receipts" className="m-0 grid list-none gap-3 p-0">
      {items.map((receipt) => (
        <li key={receipt.id}>
          <Panel className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link
                  to={`/receipts/${receipt.id}`}
                  className="block truncate font-semibold text-ink"
                >
                  {receiptTitle(receipt)}
                </Link>
                <p className="m-0 text-sw-sm text-ink-muted">
                  {receiptDate(receipt)}
                </p>
              </div>
              <p className="sw-money m-0 shrink-0 font-semibold">
                {receiptTotal(receipt)}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ReceiptStatusBadge status={receipt.status} />
              <ReceiptActions receipt={receipt} />
            </div>
          </Panel>
        </li>
      ))}
    </ul>
  );
}

export function ReceiptsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [page, setPage] = useState(1);

  const filterValues = {
    categoryId: searchParams.get("categoryId") ?? "",
    from: searchParams.get("from") ?? "",
    to: searchParams.get("to") ?? "",
  };
  const activeFilters = countActiveFilters(filterValues);
  const filters = new URLSearchParams();
  for (const key of ["categoryId", "from", "to"] as const) {
    if (filterValues[key]) filters.set(key, filterValues[key]);
  }
  const filterKey = filters.toString();
  const today = localDate(new Date());
  const currentMonthStart = `${today.slice(0, 7)}-01`;
  const exportFrom = searchParams.get("from") ?? currentMonthStart;
  const exportTo = searchParams.get("to") ?? today;
  const exportParams = new URLSearchParams({
    from: exportFrom,
    to: exportTo,
  }).toString();

  const query = useQuery({
    queryKey: ["receipts", page, filterKey],
    placeholderData: keepPreviousData,
    queryFn: () => {
      const params = new URLSearchParams(filterKey);
      params.set("page", String(page));
      params.set("pageSize", "20");
      return apiRequest<ReceiptList>(`/receipts?${params.toString()}`);
    },
    refetchInterval: (result) =>
      getReceiptRefetchInterval(result.state.data?.items),
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiRequest<Category[]>("/categories"),
  });
  const categories = Array.isArray(categoriesQuery.data)
    ? categoriesQuery.data
    : [];

  const exportMutation = useMutation({
    mutationFn: () => apiRequestBlob(`/export/receipts.csv?${exportParams}`),
    onSuccess: (blob) => {
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `receipts-${exportFrom}-to-${exportTo}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
    },
  });

  const applyFilters = (values: typeof filterValues) => {
    const next = new URLSearchParams();
    for (const key of ["categoryId", "from", "to"] as const) {
      if (values[key]) next.set(key, values[key]);
    }
    setPage(1);
    setSearchParams(next);
  };

  const data = query.data;
  const items = data?.items ?? [];
  const pageCount = data
    ? Math.max(1, Math.ceil((data.total ?? 0) / (data.pageSize || 20)))
    : 1;

  return (
    <div className="space-y-6">
      <h1 className="m-0 text-sw-xl font-bold tracking-tight">Receipts</h1>

      <UploadPanel />

      <section aria-labelledby="receipt-list-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="receipt-list-heading" className="m-0 text-sw-lg font-bold">
            Your receipts
          </h2>
          <Button
            variant="secondary"
            disabled={exportMutation.isPending}
            onClick={() => exportMutation.mutate()}
          >
            {exportMutation.isPending
              ? "Preparing CSV..."
              : `Export CSV (${exportFrom} to ${exportTo})`}
          </Button>
        </div>
        <p className="m-0 text-sw-sm text-ink-muted">
          The export covers {formatDate(exportFrom)} to {formatDate(exportTo)}
          {searchParams.get("from") || searchParams.get("to")
            ? "."
            : " (this month so far). Use the filters to change the range."}
        </p>
        {exportMutation.isError && (
          <ErrorState
            message={
              exportMutation.error instanceof Error
                ? exportMutation.error.message
                : "Could not export receipts."
            }
            action={
              <Button
                variant="secondary"
                onClick={() => exportMutation.mutate()}
              >
                Retry export
              </Button>
            }
          />
        )}

        <ReceiptFilters
          key={filterKey}
          categories={categories}
          values={filterValues}
          onApply={applyFilters}
          onClear={() => applyFilters({ categoryId: "", from: "", to: "" })}
        />

        {query.isPending && <LoadingState label="Loading receipts..." />}
        {query.isError && (
          <ErrorState
            message={
              query.error instanceof Error
                ? query.error.message
                : "Could not load receipts"
            }
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                Retry
              </Button>
            }
          />
        )}
        {data && items.length === 0 && (
          <EmptyState
            title="No receipts yet."
            description={
              activeFilters > 0
                ? "No receipts match these filters."
                : "Upload a JPG or PNG photo of a receipt to get started."
            }
            action={
              activeFilters > 0 ? (
                <Button
                  variant="secondary"
                  onClick={() =>
                    applyFilters({ categoryId: "", from: "", to: "" })
                  }
                >
                  Clear filters
                </Button>
              ) : (
                <Button
                  onClick={() => {
                    const target = document.getElementById("receipt-choose-file");
                    target?.scrollIntoView?.({ block: "center" });
                    target?.focus();
                  }}
                >
                  Upload your first receipt
                </Button>
              )
            }
          />
        )}
        {items.length > 0 &&
          (isDesktop ? (
            <ReceiptsTable items={items} />
          ) : (
            <ReceiptsStack items={items} />
          ))}
        {data && pageCount > 1 && (
          <div className="flex items-center justify-between">
            <Button
              variant="secondary"
              disabled={page === 1}
              onClick={() => setPage((v) => v - 1)}
            >
              Previous
            </Button>
            <span className="text-sw-sm">
              Page {page} of {pageCount}
            </span>
            <Button
              variant="secondary"
              disabled={page >= pageCount}
              onClick={() => setPage((v) => v + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
