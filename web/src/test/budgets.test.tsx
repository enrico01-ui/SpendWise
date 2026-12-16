import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BudgetsSection } from "../components/BudgetsSection";
import type { BudgetSummary } from "../types/budgets";

const budget = (
  categoryId: number,
  categoryName: string,
  spent: number,
): BudgetSummary => ({
  categoryId,
  categoryName,
  month: "2026-02",
  limitAmount: 100,
  spent,
  remaining: 100 - spent,
});

afterEach(cleanup);

describe("budgets section", () => {
  it("uses neutral below 80%, warning from 80% through 100%, and critical above 100%", () => {
    render(
      <BudgetsSection
        month="2026-02"
        budgets={[
          budget(1, "Neutral", 79),
          budget(2, "Warning start", 80),
          budget(3, "Warning limit", 100),
          budget(4, "Critical", 101),
        ]}
        categories={[]}
        isLoading={false}
        isSaving={false}
        onSave={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("progressbar", { name: "Neutral budget usage" })
        .firstElementChild,
    ).toHaveClass("bg-slate-400");
    expect(
      screen.getByRole("progressbar", { name: "Warning start budget usage" })
        .firstElementChild,
    ).toHaveClass("bg-amber-500");
    expect(
      screen.getByRole("progressbar", { name: "Warning limit budget usage" })
        .firstElementChild,
    ).toHaveClass("bg-amber-500");
    expect(
      screen.getByRole("progressbar", { name: "Critical budget usage" })
        .firstElementChild,
    ).toHaveClass("bg-red-600");
  });

  it("edits existing limits and adds a category for the selected month", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <BudgetsSection
        month="2026-02"
        budgets={[budget(1, "Groceries", 40)]}
        categories={[
          { id: 1, name: "Groceries" },
          { id: 2, name: "Transport" },
        ]}
        isLoading={false}
        isSaving={false}
        onSave={onSave}
        onRetry={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Edit budgets" }));
    await user.click(screen.getByRole("button", { name: "Add category" }));
    await user.type(
      screen.getByRole("spinbutton", { name: "Transport monthly limit" }),
      "250",
    );
    await user.click(screen.getByRole("button", { name: "Save budgets" }));

    expect(onSave).toHaveBeenCalledWith([
      { categoryId: 1, month: "2026-02", limitAmount: 100 },
      { categoryId: 2, month: "2026-02", limitAmount: 250 },
    ]);
  });
});
