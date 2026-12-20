import { useId, useState, type FormEvent, type ReactNode } from "react";
import {
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
} from "./ui";
import { categoryColor } from "../lib/categoryColor";
import { formatMonth, formatRupiah } from "../lib/format";
import type { Category } from "../types/receipt";
import type { BudgetInput, BudgetSummary } from "../types/budgets";

type BudgetDraft = {
  categoryId: number;
  limitAmount: string;
  existing: boolean;
};

type BudgetsSectionProps = {
  month: string;
  budgets: BudgetSummary[];
  categories: Category[];
  isLoading: boolean;
  isSaving: boolean;
  error?: string;
  onSave: (budgets: BudgetInput[]) => Promise<void>;
  onRetry: () => void;
};

const budgetTone = (percentage: number): string =>
  percentage > 100
    ? "bg-red-600"
    : percentage >= 80
      ? "bg-amber-500"
      : "bg-slate-400";

const budgetPercentage = (budget: BudgetSummary): number =>
  budget.limitAmount === 0
    ? budget.spent > 0
      ? Number.POSITIVE_INFINITY
      : 0
    : (budget.spent / budget.limitAmount) * 100;

export function BudgetsSection({
  month,
  budgets,
  categories,
  isLoading,
  isSaving,
  error,
  onSave,
  onRetry,
}: BudgetsSectionProps) {
  const headingId = useId();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [drafts, setDrafts] = useState<BudgetDraft[]>([]);
  const [formError, setFormError] = useState("");

  const openDialog = () => {
    setDrafts(
      budgets.map((budget) => ({
        categoryId: budget.categoryId,
        limitAmount: String(budget.limitAmount),
        existing: true,
      })),
    );
    setFormError("");
    setDialogOpen(true);
  };
  const addCategory = () => {
    const category = categories.find(
      (candidate) =>
        !drafts.some((draft) => draft.categoryId === candidate.id),
    );
    if (category) {
      setDrafts([
        ...drafts,
        { categoryId: category.id, limitAmount: "", existing: false },
      ]);
    }
  };
  const saveBudgets = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalidAmount = drafts.some(
      (draft) =>
        draft.limitAmount.trim() === "" ||
        !Number.isInteger(Number(draft.limitAmount)) ||
        Number(draft.limitAmount) < 0,
    );
    if (drafts.length === 0 || invalidAmount) {
      setFormError("Add a category and enter a non-negative whole-number limit.");
      return;
    }
    const entries = drafts.map(
      (draft): BudgetInput => ({
        categoryId: draft.categoryId,
        month,
        limitAmount: Number(draft.limitAmount),
      }),
    );
    try {
      await onSave(entries);
      setDialogOpen(false);
    } catch (saveError: unknown) {
      setFormError(
        saveError instanceof Error ? saveError.message : "Could not save budgets.",
      );
    }
  };

  const hasBudgets = !isLoading && !error && budgets.length > 0;
  let body: ReactNode;
  if (isLoading) {
    body = (
      <div role="status" aria-busy="true" className="space-y-4">
        <span className="sr-only">Loading budgets</span>
        {[0, 1, 2].map((row) => (
          <div key={row} className="space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-2 w-full" />
          </div>
        ))}
      </div>
    );
  } else if (error) {
    body = (
      <ErrorState
        message={error}
        action={
          <Button variant="secondary" onClick={onRetry}>
            Retry budgets
          </Button>
        }
      />
    );
  } else if (budgets.length === 0) {
    body = (
      <EmptyState
        level={3}
        title="Set your first budget"
        description="No budgets set for this month. Add a monthly limit per category to keep track of your spending."
        action={<Button onClick={openDialog}>Set a budget</Button>}
      />
    );
  } else {
    body = (
      <div className="space-y-4">
        {budgets.map((budget) => {
          const percentage = budgetPercentage(budget);
          const fill = Number.isFinite(percentage)
            ? Math.min(100, Math.max(0, percentage))
            : 100;
          const percentageLabel = Number.isFinite(percentage)
            ? `${Math.round(percentage)}% used`
            : "Over budget";
          return (
            <div key={budget.categoryId} className="space-y-1.5">
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-sw-sm">
                <span className="flex items-center gap-2 font-semibold">
                  <span
                    className="sw-swatch"
                    aria-hidden="true"
                    style={{ background: categoryColor(budget.categoryId) }}
                  />
                  {budget.categoryName}
                </span>
                <span className="sw-money">
                  {formatRupiah(budget.spent)} / {formatRupiah(budget.limitAmount)}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`${budget.categoryName} budget usage`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(fill)}
                className="h-2 overflow-hidden rounded-full bg-line"
              >
                <div
                  className={`h-full rounded-full ${budgetTone(percentage)}`}
                  style={{ width: `${fill}%` }}
                />
              </div>
              <div className="flex justify-between gap-2 text-sw-xs text-ink-muted">
                <span>{percentageLabel}</span>
                <span>Remaining: {formatRupiah(budget.remaining)}</span>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <section aria-labelledby={headingId} className="border-t border-line pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id={headingId} className="m-0 text-sw-lg font-bold">
            Budgets
          </h2>
          <p className="m-0 text-sw-sm text-ink-muted">{formatMonth(month)}</p>
        </div>
        {hasBudgets && (
          <Button variant="secondary" onClick={openDialog}>
            Edit budgets
          </Button>
        )}
      </div>
      <div className="mt-4">{body}</div>

      {dialogOpen && (
        <Dialog
          title="Edit budgets"
          description={`Set monthly limits for ${formatMonth(month)}.`}
          onClose={() => {
            if (!isSaving) setDialogOpen(false);
          }}
        >
          <form onSubmit={saveBudgets} className="space-y-4">
            <div className="space-y-3">
              {drafts.map((draft, index) => {
                const category = categories.find(
                  (candidate) => candidate.id === draft.categoryId,
                );
                const available = categories.filter(
                  (candidate) =>
                    candidate.id === draft.categoryId ||
                    !drafts.some(
                      (other, otherIndex) =>
                        otherIndex !== index &&
                        other.categoryId === candidate.id,
                    ),
                );
                return (
                  <div
                    key={`${draft.categoryId}-${index}`}
                    className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
                  >
                    {draft.existing ? (
                      <span className="self-center text-sw-sm font-semibold">
                        {category?.name ?? `Category ${draft.categoryId}`}
                      </span>
                    ) : (
                      <div>
                        <label
                          className="sr-only"
                          htmlFor={`budget-category-${index}`}
                        >
                          Category
                        </label>
                        <Select
                          id={`budget-category-${index}`}
                          value={draft.categoryId}
                          onChange={(event) => {
                            const categoryId = Number(event.currentTarget.value);
                            setDrafts(
                              drafts.map((entry, entryIndex) =>
                                entryIndex === index
                                  ? { ...entry, categoryId }
                                  : entry,
                              ),
                            );
                          }}
                        >
                          {available.map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.name}
                            </option>
                          ))}
                        </Select>
                      </div>
                    )}
                    <label className="sr-only" htmlFor={`budget-limit-${index}`}>
                      Monthly limit
                    </label>
                    <Input
                      id={`budget-limit-${index}`}
                      aria-label={`${category?.name ?? "Category"} monthly limit`}
                      type="number"
                      min={0}
                      step={1}
                      required
                      value={draft.limitAmount}
                      onChange={(event) => {
                        const limitAmount = event.currentTarget.value;
                        setDrafts(
                          drafts.map((entry, entryIndex) =>
                            entryIndex === index
                              ? { ...entry, limitAmount }
                              : entry,
                          ),
                        );
                      }}
                    />
                    {!draft.existing && (
                      <Button
                        variant="secondary"
                        onClick={() =>
                          setDrafts(
                            drafts.filter((_, entryIndex) => entryIndex !== index),
                          )
                        }
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
            <Button
              variant="secondary"
              disabled={drafts.length >= categories.length}
              onClick={addCategory}
            >
              Add category
            </Button>
            {formError && (
              <p role="alert" className="m-0 text-sw-sm text-danger">
                {formError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={isSaving}
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving || drafts.length === 0}>
                {isSaving ? "Saving..." : "Save budgets"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
