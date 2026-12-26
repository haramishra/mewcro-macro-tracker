"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import type { Result } from "@/app/actions";
import { num } from "@/lib/format";
import { caloriesLookOff, scaleItem, sumTotals, type Nutrient } from "@/lib/nutrition";
import { MEAL_TYPES, type Item, type MealInput, type MealType } from "@/lib/schemas";
import { Problem } from "./field";
import { NumberInput } from "./number-input";
import { Button } from "./ui/button";

const FIELDS: { key: Nutrient; label: string; name: string }[] = [
  { key: "calories", label: "kcal", name: "calories" },
  { key: "protein_g", label: "Protein", name: "protein in grams" },
  { key: "carbs_g", label: "Carbs", name: "carbs in grams" },
  { key: "fiber_g", label: "Fiber", name: "fiber in grams" },
  { key: "sugar_g", label: "Sugar", name: "sugar in grams" },
  { key: "fat_g", label: "Fat", name: "fat in grams" },
  { key: "saturated_fat_g", label: "Sat. fat", name: "saturated fat in grams" },
  { key: "sodium_mg", label: "Sodium mg", name: "sodium in milligrams" },
];

/** `base` is the item before its weight was changed, so weights scale from the original numbers. */
type Row = { id: number; item: Item; base: Item };

export function MealEditor({
  meal,
  today,
  heading,
  discardLabel,
  onSave,
  onDiscard,
  className,
}: {
  meal: MealInput;
  today: string;
  heading: string;
  discardLabel: string;
  onSave: (meal: MealInput) => Promise<Result>;
  onDiscard: () => void;
  className?: string;
}) {
  const id = useId();
  const [mealType, setMealType] = useState(meal.meal_type);
  const [eatenOn, setEatenOn] = useState(meal.eaten_on);
  const [rows, setRows] = useState<Row[]>(() => meal.items.map((item, i) => ({ id: i, item, base: item })));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const totals = sumTotals(rows.map((row) => row.item));

  const change = (rowId: number, update: (row: Row) => Row) =>
    setRows((current) => current.map((row) => (row.id === rowId ? update(row) : row)));

  async function save() {
    if (!eatenOn || eatenOn > today) return setProblem("Choose today or an earlier date.");
    setBusy(true);
    setProblem("");
    try {
      const result = await onSave({
        ...meal,
        meal_type: mealType,
        eaten_on: eatenOn,
        items: rows.map((row) => row.item),
      });
      if (!result.ok) setProblem(result.error);
    } catch {
      setProblem("Couldn't reach the server. Your edits are still here.");
    }
    setBusy(false);
  }

  return (
    <section aria-labelledby={`${id}-title`} className={className}>
      <p className="text-sm text-soft">{heading}</p>
      <h3 id={`${id}-title`} className="display text-2xl leading-tight break-words">
        {meal.title}
      </h3>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <label className="text-sm font-medium">
          Meal
          <span className="relative mt-1.5 block">
            <select
              className="field appearance-none pr-9 font-normal"
              value={mealType}
              onChange={(event) => setMealType(event.target.value as MealType)}
            >
              {MEAL_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type[0].toUpperCase() + type.slice(1)}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-soft"
            />
          </span>
        </label>
        <label className="text-sm font-medium">
          Date
          <input
            type="date"
            className="field mt-1.5 font-normal"
            max={today}
            value={eatenOn}
            onChange={(event) => setEatenOn(event.target.value)}
          />
        </label>
      </div>

      {/* A container, so the columns follow the width of the card and not the window. */}
      <ul className="@container mt-5 border-t">
        {rows.map(({ id: rowId, item }) => (
          <li key={rowId} className="border-b py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold break-words">
                  {item.name}
                  {caloriesLookOff(item) && (
                    <span
                      className="ml-2 inline-block rounded-sm bg-fill-strong px-2 py-0.5 text-xs font-medium whitespace-nowrap"
                      title="The calories don't match the protein, carbs and fat"
                    >
                      Check this
                    </span>
                  )}
                </p>
                <p className="text-sm break-words text-soft">
                  {item.quantity}
                  {item.assumption && ` · ${item.assumption}`}
                </p>
              </div>
              <Button
                variant="link"
                size="text"
                className="-mt-1.5"
                aria-label={`Remove ${item.name}`}
                onClick={() => setRows((current) => current.filter((row) => row.id !== rowId))}
              >
                Remove
              </Button>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 @md:grid-cols-5 @min-[40rem]:grid-cols-9">
              <label className="text-xs whitespace-nowrap text-soft">
                Weight g
                <NumberInput
                  className="field mt-1 block h-10 px-2 font-semibold"
                  aria-label={`${item.name}, weight in grams. Changes all its numbers.`}
                  value={item.grams}
                  onValue={(grams) => change(rowId, (row) => ({ ...row, item: scaleItem(row.base, grams) }))}
                />
              </label>
              {FIELDS.map(({ key, label, name }) => (
                <label key={key} className="text-xs whitespace-nowrap text-soft">
                  {label}
                  <NumberInput
                    className="field mt-1 block h-10 px-2"
                    aria-label={`${item.name}, ${name}`}
                    value={item[key]}
                    onValue={(value) =>
                      change(rowId, (row) => {
                        const edited = { ...row.item, [key]: value };
                        return { ...row, item: edited, base: edited };
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </li>
        ))}
        {rows.length === 0 && <li className="border-b py-4 text-soft">Every item has been removed.</li>}
      </ul>

      <div className="flex items-baseline justify-between gap-3 pt-4" aria-live="polite">
        <span className="title">Meal total</span>
        <span className="display text-3xl leading-none">{num(totals.calories)} kcal</span>
      </div>
      <p className="mt-2 text-sm text-soft">
        Protein {num(totals.protein_g)} g, carbs {num(totals.carbs_g)} g, fat {num(totals.fat_g)} g, fiber{" "}
        {num(totals.fiber_g)} g, sugar {num(totals.sugar_g)} g, saturated fat {num(totals.saturated_fat_g)} g, sodium{" "}
        {num(totals.sodium_mg)} mg
      </p>

      <div className="mt-4">
        <Problem>{problem}</Problem>
        <div className="flex gap-3">
          <Button onClick={save} disabled={busy || rows.length === 0}>
            {busy ? "Saving…" : problem ? "Try saving again" : "Save meal"}
          </Button>
          <Button variant="outline" onClick={onDiscard} disabled={busy}>
            {discardLabel}
          </Button>
        </div>
      </div>
    </section>
  );
}
