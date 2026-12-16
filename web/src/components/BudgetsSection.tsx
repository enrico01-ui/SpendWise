import { useState, type FormEvent } from "react";
import { Button, Card, Input } from "./ui";
import { formatRupiah } from "../lib/format";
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

  if (isLoading) {
    return (
      <Card className="p-4" aria-label="Loading budgets" aria-busy="true">
        Loading budgets...
      </Card>
    );
  }
  if (error) {
    return (
      <Card className="space-y-3 p-4">
        <p role="alert" className="text-sm text-red-700">{error}</p>
        <Button onClick={onRetry}>Retry budgets</Button>
      </Card>
    );
  }

  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Budgets</h2>
          <p className="text-sm text-slate-500">{month}</p>
        </div>
        <Button
          className="bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100"
          onClick={openDialog}
        >
          Edit budgets
        </Button>
      </div>

      {budgets.length === 0 ? (
        <p className="text-sm text-slate-500">No budgets set for this month.</p>
      ) : (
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
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <span className="font-medium">{budget.categoryName}</span>
                  <span className="tabular-nums">
                    {formatRupiah(budget.spent)} / {formatRupiah(budget.limitAmount)}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${budget.categoryName} budget usage`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(fill)}
                  className="h-2 overflow-hidden rounded-full bg-slate-100"
                >
                  <div
                    className={`h-full rounded-full ${budgetTone(percentage)}`}
                    style={{ width: `${fill}%` }}
                  />
                </div>
                <div className="flex justify-between gap-2 text-xs text-slate-500">
                  <span>{percentageLabel}</span>
                  <span>Remaining: {formatRupiah(budget.remaining)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {dialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="budgets-dialog-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-xl"
          >
            <form onSubmit={saveBudgets} className="space-y-4">
              <div>
                <h3 id="budgets-dialog-title" className="text-lg font-semibold">
                  Edit budgets
                </h3>
                <p className="text-sm text-slate-500">
                  Set monthly limits for {month}.
                </p>
              </div>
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
                        <label className="self-center text-sm font-medium">
                          {category?.name ?? `Category ${draft.categoryId}`}
                        </label>
                      ) : (
                        <div>
                          <label
                            className="sr-only"
                            htmlFor={`budget-category-${index}`}
                          >
                            Category
                          </label>
                          <select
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
                            className="min-h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                          >
                            {available.map((option) => (
                              <option key={option.id} value={option.id}>
                                {option.name}
                              </option>
                            ))}
                          </select>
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
                          className="bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100"
                          onClick={() =>
                            setDrafts(drafts.filter((_, entryIndex) => entryIndex !== index))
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
                className="bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100"
                disabled={drafts.length >= categories.length}
                onClick={addCategory}
              >
                Add category
              </Button>
              {formError && (
                <p role="alert" className="text-sm text-red-700">{formError}</p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  className="bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100"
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
          </section>
        </div>
      )}
    </Card>
  );
}
