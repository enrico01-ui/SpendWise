import { useId, useState, type FormEvent } from "react";
import { Filter } from "lucide-react";
import { Button, Input, Select } from "./ui";
import type { Category } from "../types/receipt";

export type ReceiptFilterValues = {
  categoryId: string;
  from: string;
  to: string;
};

type ReceiptFiltersProps = {
  categories: Category[];
  values: ReceiptFilterValues;
  onApply: (values: ReceiptFilterValues) => void;
  onClear: () => void;
};

export const countActiveFilters = (values: ReceiptFilterValues): number =>
  [values.categoryId, values.from, values.to].filter(Boolean).length;

/**
 * Category and date-range filters. On mobile they sit behind a "Filters"
 * button; from md up they are always visible.
 */
export function ReceiptFilters({
  categories,
  values,
  onApply,
  onClear,
}: ReceiptFiltersProps) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(values);
  const active = countActiveFilters(values);
  const rangeInvalid = Boolean(draft.from && draft.to && draft.from > draft.to);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (rangeInvalid) return;
    onApply(draft);
    setOpen(false);
  };

  return (
    <div>
      <Button
        variant="secondary"
        className="md:hidden"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
      >
        <Filter size={18} aria-hidden="true" />
        Filters{active > 0 ? ` (${active})` : ""}
      </Button>

      <form
        id={panelId}
        aria-label="Receipt filters"
        onSubmit={submit}
        className={`mt-3 gap-3 md:mt-0 md:grid md:grid-cols-[1fr_1fr_1fr_auto] md:items-end ${
          open ? "grid" : "hidden"
        }`}
      >
        <label className="grid gap-1 text-sw-sm font-semibold">
          Category
          <Select
            value={draft.categoryId}
            onChange={(event) =>
              setDraft({ ...draft, categoryId: event.currentTarget.value })
            }
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="grid gap-1 text-sw-sm font-semibold">
          From
          <Input
            type="date"
            value={draft.from}
            onChange={(event) =>
              setDraft({ ...draft, from: event.currentTarget.value })
            }
          />
        </label>
        <label className="grid gap-1 text-sw-sm font-semibold">
          To
          <Input
            type="date"
            value={draft.to}
            aria-invalid={rangeInvalid}
            onChange={(event) =>
              setDraft({ ...draft, to: event.currentTarget.value })
            }
          />
        </label>
        <div className="flex gap-2">
          <Button type="submit" disabled={rangeInvalid}>
            Apply
          </Button>
          <Button
            variant="ghost"
            disabled={active === 0 && countActiveFilters(draft) === 0}
            onClick={() => {
              setDraft({ categoryId: "", from: "", to: "" });
              onClear();
              setOpen(false);
            }}
          >
            Clear
          </Button>
        </div>
        {rangeInvalid && (
          <p role="alert" className="m-0 text-sw-sm text-danger md:col-span-4">
            The start date must be on or before the end date.
          </p>
        )}
      </form>
    </div>
  );
}
