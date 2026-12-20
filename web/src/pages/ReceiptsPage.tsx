import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { apiRequest, apiRequestBlob, getAccessToken } from "../lib/api";
import type { Receipt, ReceiptStatus } from "../types/receipt";
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
} from "../components/ui";
import { ReceiptStatusBadge } from "../components/ReceiptStatusBadge";

type ReceiptList = {
  items: Receipt[];
  page: number;
  pageSize: number;
  total: number;
};

const baseUrl =
  (import.meta.env.VITE_API_URL as string | undefined) ?? "/api/v1";
const pendingStatuses: ReceiptStatus[] = ["UPLOADED", "PROCESSING"];

// Local calendar date (not UTC), so the default export range does not shift
// by a day for users in Indonesia between 00:00 and 07:00.
const localDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export const getReceiptRefetchInterval = (items: Receipt[] | undefined) =>
  items?.some((item) => pendingStatuses.includes(item.status)) ? 3000 : false;

export function ReceiptsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const dropzoneRef = useRef<HTMLButtonElement>(null);
  const [page, setPage] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [fileError, setFileError] = useState("");
  const [progress, setProgress] = useState(0);

  // The shell's "Upload" action links to /receipts#upload: bring the upload
  // area into view and focus it.
  useEffect(() => {
    if (location.hash !== "#upload") return;
    dropzoneRef.current?.scrollIntoView?.({ block: "center" });
    dropzoneRef.current?.focus();
  }, [location.hash]);

  const filters = new URLSearchParams();
  for (const key of ["categoryId", "from", "to"]) {
    const value = searchParams.get(key);
    if (value) filters.set(key, value);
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

  const mutation = useMutation({
    mutationFn: (upload: File) =>
      new Promise<{ id: string }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `${baseUrl}/receipts`);
        xhr.withCredentials = true;
        const token = getAccessToken();
        if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable)
            setProgress(Math.round((event.loaded / event.total) * 100));
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300)
            resolve(JSON.parse(xhr.responseText) as { id: string });
          else reject(new Error("Upload failed"));
        };
        xhr.onerror = () => reject(new Error("Upload failed"));
        const form = new FormData();
        form.append("file", upload);
        xhr.send(form);
      }),
    onSuccess: async ({ id }) => {
      setFile(null);
      setPreview("");
      setProgress(0);
      await queryClient.invalidateQueries({ queryKey: ["receipts"] });
      navigate(`/receipts/${id}`);
    },
  });
  const exportMutation = useMutation({
    mutationFn: () =>
      apiRequestBlob(`/export/receipts.csv?${exportParams}`),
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

  const selectFile = (selected: File | undefined) => {
    setFileError("");
    if (!selected) return;
    if (!["image/jpeg", "image/png"].includes(selected.type)) {
      setFileError("Only JPG and PNG files are supported.");
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setFileError("File must be 10 MB or smaller.");
      return;
    }
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
  };
  const drop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    selectFile(event.dataTransfer.files[0]);
  };

  const data = query.data;
  const pageCount = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;
  return (
    <div className="space-y-6">
      <Panel id="upload" className="p-4">
        <h1 className="mb-3 text-sw-lg font-bold">Upload receipt</h1>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png"
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => selectFile(e.target.files?.[0])}
        />
        <button
          ref={dropzoneRef}
          type="button"
          onDragOver={(e) => e.preventDefault()}
          onDrop={drop}
          onClick={() => inputRef.current?.click()}
          className="sw-dropzone"
        >
          {preview ? (
            <img
              src={preview}
              alt="Receipt preview"
              className="mx-auto max-h-64 max-w-full rounded-control object-contain"
            />
          ) : (
            "Drag a JPG or PNG here, or click to choose"
          )}
        </button>
        {fileError && (
          <div className="mt-3">
            <ErrorState message={fileError} />
          </div>
        )}
        {progress > 0 && (
          <div
            role="progressbar"
            aria-label="Upload progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="mt-3 h-2 overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full bg-accent"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
        {mutation.isError && (
          <div className="mt-3">
            <ErrorState
              message={
                mutation.error instanceof Error
                  ? mutation.error.message
                  : "Upload failed"
              }
            />
          </div>
        )}
        {file && (
          <Button
            className="mt-3 w-full sm:w-auto"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate(file)}
          >
            {mutation.isPending ? `Uploading ${progress}%` : "Upload"}
          </Button>
        )}
      </Panel>

      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-sw-lg font-bold">Receipts</h1>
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
        {exportMutation.isError && (
          <div className="mb-3">
            <ErrorState
              message={
                exportMutation.error instanceof Error
                  ? exportMutation.error.message
                  : "Could not export receipts."
              }
            />
          </div>
        )}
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
        {data && data.items.length === 0 && (
          <EmptyState
            title="No receipts yet."
            description="Upload a JPG or PNG photo of a receipt to get started."
            action={
              <Button onClick={() => inputRef.current?.click()}>
                Upload your first receipt
              </Button>
            }
          />
        )}
        {data && data.items.length > 0 && (
          <div className="grid gap-3">
            {data.items.map((receipt) => (
              <Panel
                key={receipt.id}
                className="flex items-center justify-between gap-3 p-4 hover:border-line-strong"
              >
                <button
                  onClick={() => navigate(`/receipts/${receipt.id}`)}
                  className="min-w-0 flex-1 rounded-control text-left"
                >
                  <div>
                    <div className="truncate font-semibold">
                      {receipt.merchantName ?? "Processing receipt"}
                    </div>
                    <div className="text-sw-sm text-ink-muted">
                      {receipt.purchaseDate
                        ? new Date(receipt.purchaseDate).toLocaleDateString()
                        : new Date(receipt.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                </button>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-3">
                  <ReceiptStatusBadge status={receipt.status} />
                  {receipt.status === "NEEDS_REVIEW" && (
                    <Button
                      variant="secondary"
                      onClick={() => navigate(`/receipts/${receipt.id}/review`)}
                    >
                      Review
                    </Button>
                  )}
                </div>
              </Panel>
            ))}
          </div>
        )}
        {data && pageCount > 1 && (
          <div className="mt-4 flex items-center justify-between">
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
      </div>
    </div>
  );
}
