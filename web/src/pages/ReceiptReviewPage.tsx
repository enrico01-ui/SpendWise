import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useFieldArray, useForm, type FieldPath } from "react-hook-form";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBlocker, useNavigate, useParams } from "react-router-dom";
import { apiRequest, getAccessToken } from "../lib/api";
import type { Category, ReceiptReview, ReceiptWarning } from "../types/receipt";
import {
  Button,
  Card,
  ErrorState,
  Input,
  LoadingState,
} from "../components/ui";

const baseUrl =
  (import.meta.env.VITE_API_URL as string | undefined) ?? "/api/v1";
const lowConfidenceClass = "border-amber-500 bg-amber-50";

const isValidDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
};

const emptyOrInteger = (message: string, allowNegative = false) =>
  z
    .string()
    .refine(
      (value) =>
        value === "" ||
        ((allowNegative ? /^-?\d+$/.test(value) : /^\d+$/.test(value)) &&
          Number.isSafeInteger(Number(value))),
      message,
    )
    .transform((value) => (value === "" ? null : Number(value)));

const itemSchema = z.object({
  name: z.string().trim().min(1, "Item name is required"),
  qty: z
    .string()
    .refine(
      (value) =>
        value !== "" && Number.isFinite(Number(value)) && Number(value) > 0,
      "Quantity must be greater than zero",
    )
    .transform(Number),
  unitPrice: emptyOrInteger("Unit price must be an integer"),
  lineTotal: z
    .string()
    .refine(
      (value) => /^\d+$/.test(value) && Number.isSafeInteger(Number(value)),
      "Line total must be a non-negative integer",
    )
    .transform(Number),
  categoryId: z
    .string()
    .refine(
      (value) =>
        value === "" ||
        (/^\d+$/.test(value) &&
          Number.isSafeInteger(Number(value)) &&
          Number(value) > 0),
      "Choose a valid item category",
    )
    .transform((value) => (value === "" ? null : Number(value))),
});

const reviewFormSchema = z.object({
  merchantName: z.string().trim().max(200, "Merchant name is too long"),
  purchaseDate: z
    .string()
    .refine((value) => value === "" || isValidDate(value), "Enter a valid date")
    .transform((value) => (value === "" ? null : value)),
  totalAmount: emptyOrInteger("Total must be an integer", true),
  categoryId: z
    .string()
    .refine(
      (value) =>
        value === "" ||
        (/^\d+$/.test(value) &&
          Number.isSafeInteger(Number(value)) &&
          Number(value) > 0),
      "Choose a valid category",
    )
    .transform((value) => (value === "" ? null : Number(value))),
  items: z.array(itemSchema),
});

type ReviewFormInput = z.input<typeof reviewFormSchema>;
type ReviewFormOutput = z.output<typeof reviewFormSchema>;
type ReceiptList = { items: ReceiptReview[] };

export const isLowConfidence = (
  confidence: number | null | undefined,
): boolean =>
  confidence !== null && confidence !== undefined && confidence < 0.8;

export const hasBlockingWarning = (
  warnings: readonly ReceiptWarning[],
): boolean => warnings.some((warning) => warning.severity === "error");

const formValues = (receipt: ReceiptReview): ReviewFormInput => ({
  merchantName: receipt.merchantName ?? "",
  purchaseDate: receipt.purchaseDate?.slice(0, 10) ?? "",
  totalAmount:
    receipt.totalAmount === null || receipt.totalAmount === undefined
      ? ""
      : String(receipt.totalAmount),
  categoryId:
    receipt.categoryId === null || receipt.categoryId === undefined
      ? ""
      : String(receipt.categoryId),
  items: receipt.items.map((item) => ({
    name: item.name,
    qty: String(item.qty),
    unitPrice:
      item.unitPrice === null || item.unitPrice === undefined
        ? ""
        : String(item.unitPrice),
    lineTotal: String(item.lineTotal),
    categoryId:
      item.categoryId === null || item.categoryId === undefined
        ? ""
        : String(item.categoryId),
  })),
});

const jsonOptions = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export function ReceiptReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [processed, setProcessed] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState("");
  const [duplicateImageUrl, setDuplicateImageUrl] = useState("");
  const [duplicateImageLoading, setDuplicateImageLoading] = useState(false);
  const [duplicateImageError, setDuplicateImageError] = useState("");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [reprocessOpen, setReprocessOpen] = useState(false);
  const [engine, setEngine] = useState("tesseract");
  const [notice, setNotice] = useState("");
  const dragStart = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
  } | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    getValues,
    setError,
    formState: { errors, isDirty },
  } = useForm<ReviewFormInput>({
    defaultValues: {
      merchantName: "",
      purchaseDate: "",
      totalAmount: "",
      categoryId: "",
      items: [],
    },
  });
  const itemFields = useFieldArray({ control, name: "items" });

  const receiptQuery = useQuery({
    queryKey: ["receipt", id],
    enabled: Boolean(id),
    queryFn: () => apiRequest<ReceiptReview>(`/receipts/${id}`),
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiRequest<Category[]>("/categories"),
  });
  const receipt = receiptQuery.data;

  useEffect(() => {
    if (receipt && !isDirty) reset(formValues(receipt));
  }, [receipt, isDirty, reset]);

  useEffect(() => {
    if (!isDirty) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [isDirty]);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!id) return;
    let active = true;
    const controller = new AbortController();
    setImageLoading(true);
    setImageError("");
    setImageUrl("");
    const headers = new Headers();
    const token = getAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);

    void fetch(
      `${baseUrl}/receipts/${id}/image${processed ? "?processed=true" : ""}`,
      { credentials: "include", headers, signal: controller.signal },
    )
      .then((response) => {
        if (!response.ok) throw new Error("Could not load receipt image");
        return response.blob();
      })
      .then((blob) => {
        if (active) setImageUrl(URL.createObjectURL(blob));
      })
      .catch((error: unknown) => {
        if (active && !controller.signal.aborted) {
          setImageError(
            error instanceof Error
              ? error.message
              : "Could not load receipt image",
          );
        }
      })
      .finally(() => {
        if (active) setImageLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [id, processed]);

  useEffect(() => {
    const duplicateId = receipt?.duplicateOf?.id;
    if (!duplicateId) {
      setDuplicateImageUrl("");
      setDuplicateImageLoading(false);
      setDuplicateImageError("");
      return;
    }

    let active = true;
    const controller = new AbortController();
    setDuplicateImageLoading(true);
    setDuplicateImageError("");
    setDuplicateImageUrl("");
    const headers = new Headers();
    const token = getAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);

    void fetch(`${baseUrl}/receipts/${duplicateId}/image`, {
      credentials: "include",
      headers,
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("Could not load duplicate image");
        return response.blob();
      })
      .then((blob) => {
        if (active) setDuplicateImageUrl(URL.createObjectURL(blob));
      })
      .catch((error: unknown) => {
        if (active && !controller.signal.aborted) {
          setDuplicateImageError(
            error instanceof Error
              ? error.message
              : "Could not load duplicate image",
          );
        }
      })
      .finally(() => {
        if (active) setDuplicateImageLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [receipt?.duplicateOf?.id]);

  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [imageUrl]);

  useEffect(() => {
    return () => {
      if (duplicateImageUrl) URL.revokeObjectURL(duplicateImageUrl);
    };
  }, [duplicateImageUrl]);

  const invalidateReceiptViews = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["receipt", id] }),
      queryClient.invalidateQueries({ queryKey: ["receipts"] }),
    ]);
  };

  const saveMutation = useMutation({
    mutationFn: async (values: ReviewFormOutput) => {
      if (!id) throw new Error("Receipt ID is missing");
      await apiRequest(
        `/receipts/${id}`,
        jsonOptions("PATCH", {
          merchantName: values.merchantName,
          purchaseDate: values.purchaseDate,
          totalAmount: values.totalAmount,
          categoryId: values.categoryId,
        }),
      );
      return apiRequest(
        `/receipts/${id}/items`,
        jsonOptions("PUT", {
          items: values.items,
        }),
      );
    },
    onSuccess: invalidateReceiptViews,
  });

  const confirmMutation = useMutation({
    mutationFn: () => {
      if (!id) throw new Error("Receipt ID is missing");
      return apiRequest(`/receipts/${id}/confirm`, { method: "POST" });
    },
    onSuccess: async () => {
      await invalidateReceiptViews();
      try {
        const queue = await apiRequest<ReceiptList>(
          "/receipts?status=NEEDS_REVIEW&pageSize=50",
        );
        const nextReceipt = queue.items.find(
          (item) => item.id !== id && item.status === "NEEDS_REVIEW",
        );
        navigate(
          nextReceipt ? `/receipts/${nextReceipt.id}/review` : "/receipts",
          { replace: true },
        );
      } catch (error: unknown) {
        setNotice(
          `Receipt confirmed, but the next review could not be loaded: ${
            error instanceof Error ? error.message : "Request failed"
          }`,
        );
      }
    },
  });

  const reprocessMutation = useMutation({
    mutationFn: () => {
      if (!id) throw new Error("Receipt ID is missing");
      return apiRequest(
        `/receipts/${id}/reprocess`,
        jsonOptions("POST", { engine }),
      );
    },
    onSuccess: async () => {
      setReprocessOpen(false);
      setNotice("Receipt queued for reprocessing.");
      await invalidateReceiptViews();
    },
  });

  const resolveDuplicateMutation = useMutation({
    mutationFn: (action: "keep" | "discard") => {
      if (!id) throw new Error("Receipt ID is missing");
      return apiRequest(
        `/receipts/${id}/resolve-duplicate`,
        jsonOptions("POST", { action }),
      );
    },
    onSuccess: async (_data, action) => {
      await invalidateReceiptViews();
      if (action === "discard") {
        navigate("/receipts", { replace: true });
        return;
      }
      setNotice("Duplicate decision saved.");
    },
  });

  const onSubmit = handleSubmit(async (rawValues) => {
    const parsed = reviewFormSchema.safeParse(rawValues);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        setError(issue.path.join(".") as FieldPath<ReviewFormInput>, {
          type: "validation",
          message: issue.message,
        });
      }
      return;
    }
    try {
      await saveMutation.mutateAsync(parsed.data);
      reset(getValues());
      setNotice("Receipt changes saved.");
    } catch (error: unknown) {
      setNotice(
        `Could not save receipt: ${
          error instanceof Error ? error.message : "Request failed"
        }`,
      );
    }
  });

  const lowConfidence = (field: "merchant" | "date" | "total") =>
    isLowConfidence(receipt?.latestOcr?.fields[field]?.confidence);
  const blockingErrors = hasBlockingWarning(receipt?.warnings ?? []);

  const startPan = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = {
      x: event.clientX,
      y: event.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };
  const movePan = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragStart.current) return;
    setPan({
      x: dragStart.current.panX + event.clientX - dragStart.current.x,
      y: dragStart.current.panY + event.clientY - dragStart.current.y,
    });
  };
  const stopPan = () => {
    dragStart.current = null;
  };
  const adjustZoom = (change: number) =>
    setZoom((current) => Math.min(4, Math.max(0.5, current + change)));

  if (receiptQuery.isPending)
    return <LoadingState label="Loading receipt..." />;
  if (receiptQuery.isError) {
    return (
      <ErrorState
        message={
          receiptQuery.error instanceof Error
            ? receiptQuery.error.message
            : "Could not load receipt"
        }
      />
    );
  }
  if (!receipt) {
    return (
      <Card className="p-8 text-center">
        <p className="mb-4 text-slate-600">Receipt not found.</p>
        <Button onClick={() => navigate("/receipts")}>Back to receipts</Button>
      </Card>
    );
  }

  const fieldClass = (field: "merchant" | "date" | "total") =>
    lowConfidence(field) ? lowConfidenceClass : "";
  const availableEngines = Array.from(
    new Set(
      ["tesseract", receipt.latestOcr?.engine].filter(
        (value): value is string => Boolean(value),
      ),
    ),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Review receipt</h1>
          <p className="text-sm text-slate-500">{receipt.id}</p>
        </div>
        <Button
          className="border border-slate-300 bg-white text-slate-900 hover:bg-slate-100"
          onClick={() => navigate("/receipts")}
        >
          Back to receipts
        </Button>
      </div>

      {receipt.warnings.length > 0 && (
        <section aria-label="Validation warnings" className="space-y-2">
          {receipt.warnings.map((warning, index) => (
            <WarningMessage
              key={`${warning.code}-${warning.field}-${index}`}
              warning={warning}
            />
          ))}
        </section>
      )}
      {receipt.duplicateOf && (
        <Card className="space-y-3 border-amber-300 bg-amber-50 p-4">
          <div>
            <h2 className="font-semibold text-amber-950">
              Possible duplicate receipt
            </h2>
            <p className="text-sm text-amber-900">
              Compare the images, then keep this receipt or discard it.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <figure className="space-y-1">
              <figcaption className="text-sm font-medium">This receipt</figcaption>
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt="This receipt image"
                  className="max-h-80 w-full rounded border bg-white object-contain"
                />
              ) : (
                <p className="rounded border bg-white p-3 text-sm text-slate-600">
                  {imageLoading
                    ? "Loading image..."
                    : imageError || "Image unavailable"}
                </p>
              )}
            </figure>
            <figure className="space-y-1">
              <figcaption className="text-sm font-medium">
                Existing receipt
              </figcaption>
              {duplicateImageUrl ? (
                <img
                  src={duplicateImageUrl}
                  alt="Existing receipt image"
                  className="max-h-80 w-full rounded border bg-white object-contain"
                />
              ) : (
                <p className="rounded border bg-white p-3 text-sm text-slate-600">
                  {duplicateImageLoading
                    ? "Loading image..."
                    : duplicateImageError || "Image unavailable"}
                </p>
              )}
            </figure>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={isDirty || resolveDuplicateMutation.isPending}
              onClick={() => resolveDuplicateMutation.mutate("keep")}
            >
              Keep
            </Button>
            <Button
              className="bg-red-700 hover:bg-red-600"
              disabled={isDirty || resolveDuplicateMutation.isPending}
              onClick={() => resolveDuplicateMutation.mutate("discard")}
            >
              Discard
            </Button>
            {isDirty && (
              <span className="self-center text-sm text-amber-950">
                Save changes before resolving this duplicate.
              </span>
            )}
          </div>
          {resolveDuplicateMutation.isError && (
            <ErrorState
              message={
                resolveDuplicateMutation.error instanceof Error
                  ? resolveDuplicateMutation.error.message
                  : "Could not resolve duplicate"
              }
            />
          )}
        </Card>
      )}
      {notice && (
        <p role="status" className="text-sm text-emerald-700">
          {notice}
        </p>
      )}

      <form
        onSubmit={onSubmit}
        className="grid items-start gap-4 lg:grid-cols-2"
      >
        <Card className="p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Receipt image</h2>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={processed}
                onChange={(event) => {
                  setProcessed(event.target.checked);
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
              />
              Processed image
            </label>
          </div>
          <div className="mb-3 flex gap-2">
            <Button
              aria-label="Zoom out"
              onClick={() => adjustZoom(-0.25)}
              disabled={zoom <= 0.5}
            >
              −
            </Button>
            <Button
              aria-label="Zoom in"
              onClick={() => adjustZoom(0.25)}
              disabled={zoom >= 4}
            >
              +
            </Button>
            <Button
              className="border border-slate-300 bg-white text-slate-900 hover:bg-slate-100"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
            >
              Reset view
            </Button>
            <span className="self-center text-sm text-slate-500">
              {Math.round(zoom * 100)}%
            </span>
          </div>
          <div
            aria-label="Receipt image viewer"
            className="flex h-[60vh] min-h-80 touch-none items-center justify-center overflow-hidden rounded-lg bg-slate-100"
            onPointerDown={startPan}
            onPointerMove={movePan}
            onPointerUp={stopPan}
            onPointerCancel={stopPan}
            onWheel={(event) => {
              event.preventDefault();
              adjustZoom(event.deltaY < 0 ? 0.1 : -0.1);
            }}
          >
            {imageLoading ? (
              <LoadingState label="Loading image..." />
            ) : imageError ? (
              <ErrorState message={imageError} />
            ) : imageUrl ? (
              <img
                src={imageUrl}
                alt={processed ? "Processed receipt" : "Original receipt"}
                draggable={false}
                className="max-h-full max-w-full select-none object-contain"
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: "center",
                }}
              />
            ) : (
              <p className="text-sm text-slate-500">
                No receipt image available.
              </p>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Receipt details</h2>
          <div className="space-y-4">
            <FormField
              label="Merchant name"
              error={errors.merchantName?.message}
            >
              <Input
                aria-label="Merchant name"
                className={fieldClass("merchant")}
                {...register("merchantName")}
              />
            </FormField>
            <FormField
              label="Purchase date"
              error={errors.purchaseDate?.message}
            >
              <Input
                aria-label="Purchase date"
                type="date"
                className={fieldClass("date")}
                {...register("purchaseDate")}
              />
            </FormField>
            <FormField
              label="Total amount (IDR)"
              error={errors.totalAmount?.message}
            >
              <Input
                aria-label="Total amount"
                type="number"
                step="1"
                className={fieldClass("total")}
                {...register("totalAmount")}
              />
            </FormField>
            <FormField label="Category" error={errors.categoryId?.message}>
              <select
                aria-label="Category"
                className="min-h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                {...register("categoryId")}
              >
                <option value="">Uncategorized</option>
                {categoriesQuery.data?.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
                {receipt.categoryId &&
                  !categoriesQuery.data?.some(
                    (category) => category.id === receipt.categoryId,
                  ) && (
                    <option value={receipt.categoryId}>
                      Category {receipt.categoryId}
                    </option>
                  )}
              </select>
              {categoriesQuery.isLoading && (
                <p className="mt-1 text-xs text-slate-500">
                  Loading categories...
                </p>
              )}
              {categoriesQuery.isError && (
                <p role="alert" className="mt-1 text-xs text-red-700">
                  Categories could not be loaded.
                </p>
              )}
              {!categoriesQuery.isLoading &&
                !categoriesQuery.isError &&
                categoriesQuery.data?.length === 0 && (
                  <p className="mt-1 text-xs text-slate-500">
                    No categories are available.
                  </p>
                )}
            </FormField>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-medium">Items</h3>
                <Button
                  onClick={() =>
                    itemFields.append({
                      name: "",
                      qty: "1",
                      unitPrice: "",
                      lineTotal: "0",
                      categoryId: "",
                    })
                  }
                >
                  Add item
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs text-slate-500">
                      <th className="py-2 pr-2">Name</th>
                      <th className="py-2 pr-2">Qty</th>
                      <th className="py-2 pr-2">Unit price</th>
                      <th className="py-2 pr-2">Line total</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itemFields.fields.map((item, index) => {
                      const itemConfidence =
                        receipt.latestOcr?.fields.items?.[index]?.confidence;
                      const itemClass = isLowConfidence(itemConfidence)
                        ? lowConfidenceClass
                        : "";
                      return (
                        <tr key={item.id} className="border-b">
                          <td className="py-2 pr-2">
                            <Input
                              aria-label={`Item ${index + 1} name`}
                              className={itemClass}
                              {...register(`items.${index}.name`)}
                            />
                          </td>
                          <td className="py-2 pr-2">
                            <Input
                              aria-label={`Item ${index + 1} quantity`}
                              type="number"
                              step="any"
                              className={itemClass}
                              {...register(`items.${index}.qty`)}
                            />
                          </td>
                          <td className="py-2 pr-2">
                            <Input
                              aria-label={`Item ${index + 1} unit price`}
                              type="number"
                              step="1"
                              className={itemClass}
                              {...register(`items.${index}.unitPrice`)}
                            />
                          </td>
                          <td className="py-2 pr-2">
                            <Input
                              aria-label={`Item ${index + 1} line total`}
                              type="number"
                              step="1"
                              min="0"
                              className={itemClass}
                              {...register(`items.${index}.lineTotal`)}
                            />
                          </td>
                          <td className="py-2">
                            <Button
                              aria-label={`Remove item ${index + 1}`}
                              className="bg-red-700 hover:bg-red-600"
                              onClick={() => itemFields.remove(index)}
                            >
                              Remove
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                    {itemFields.fields.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-4 text-center text-slate-500"
                        >
                          No items. Add one if needed.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {(saveMutation.isError ||
            confirmMutation.isError ||
            reprocessMutation.isError) && (
            <div className="mt-4">
              <ErrorState
                message={
                  saveMutation.error instanceof Error
                    ? saveMutation.error.message
                    : confirmMutation.error instanceof Error
                      ? confirmMutation.error.message
                      : reprocessMutation.error instanceof Error
                        ? reprocessMutation.error.message
                        : "The action failed."
                }
              />
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving..." : "Save"}
            </Button>
            <Button
              className="bg-emerald-700 hover:bg-emerald-600"
              disabled={
                blockingErrors ||
                isDirty ||
                confirmMutation.isPending ||
                receipt.status === "CONFIRMED"
              }
              onClick={() => confirmMutation.mutate()}
            >
              {confirmMutation.isPending ? "Confirming..." : "Confirm receipt"}
            </Button>
            <Button
              className="border border-slate-300 bg-white text-slate-900 hover:bg-slate-100"
              onClick={() => {
                setEngine(receipt.latestOcr?.engine ?? "tesseract");
                setReprocessOpen(true);
              }}
              disabled={isDirty || reprocessMutation.isPending}
            >
              Reprocess
            </Button>
          </div>
        </Card>
      </form>

      {reprocessOpen && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-slate-950/40 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="reprocess-title"
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"
          >
            <h2 id="reprocess-title" className="mb-4 text-lg font-semibold">
              Reprocess receipt
            </h2>
            <label
              htmlFor="ocr-engine"
              className="mb-1 block text-sm font-medium"
            >
              OCR engine
            </label>
            <select
              id="ocr-engine"
              className="mb-5 min-h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              value={engine}
              onChange={(event) => setEngine(event.target.value)}
            >
              {availableEngines.map((availableEngine) => (
                <option key={availableEngine} value={availableEngine}>
                  {availableEngine}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <Button
                className="border border-slate-300 bg-white text-slate-900 hover:bg-slate-100"
                onClick={() => setReprocessOpen(false)}
              >
                Cancel
              </Button>
              <Button
                disabled={reprocessMutation.isPending}
                onClick={() => reprocessMutation.mutate()}
              >
                {reprocessMutation.isPending
                  ? "Queueing..."
                  : "Start reprocess"}
              </Button>
            </div>
          </section>
        </div>
      )}

      {blocker.state === "blocked" && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/40 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="unsaved-title"
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"
          >
            <h2 id="unsaved-title" className="mb-2 text-lg font-semibold">
              Unsaved changes
            </h2>
            <p className="mb-5 text-sm text-slate-600">
              Leave this page and discard your changes?
            </p>
            <div className="flex justify-end gap-2">
              <Button
                className="border border-slate-300 bg-white text-slate-900 hover:bg-slate-100"
                onClick={() => blocker.reset?.()}
              >
                Stay
              </Button>
              <Button
                className="bg-red-700 hover:bg-red-600"
                onClick={() => blocker.proceed?.()}
              >
                Leave page
              </Button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function FormField({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm font-medium">
      <span className="mb-1 block">{label}</span>
      {children}
      {error && (
        <span role="alert" className="mt-1 block text-xs text-red-700">
          {error}
        </span>
      )}
    </label>
  );
}

function WarningMessage({ warning }: { warning: ReceiptWarning }) {
  const isError = warning.severity === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={`rounded-md border p-3 text-sm ${
        isError
          ? "border-red-200 bg-red-50 text-red-800"
          : "border-amber-200 bg-amber-50 text-amber-800"
      }`}
    >
      <span className="font-semibold">{warning.code}</span>
      <span className="ml-2">{warning.message}</span>
    </div>
  );
}
