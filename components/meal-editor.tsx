"use client";

import { ChevronDown, PencilLine } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { readMeal } from "@/lib/analyze";
import { num } from "@/lib/format";
import type { Result } from "@/lib/local/actions";
import { caloriesLookOff, scaleItem, sumTotals, withItems, type EditedItem, type Nutrient } from "@/lib/nutrition";
import { quickLog, splitLog, type FoodIndex } from "@/lib/quick-log";
import { MAX_MEAL_TEXT, MEAL_TYPES, type Item, type MealInput, type MealType } from "@/lib/schemas";
import { Problem } from "./field";
import { NumberInput } from "./number-input";
import { ScanFood } from "./scan-food";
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
type Row = EditedItem & {
  id: number;
  base: Item;
  /** Its name and amount are typed here, and its weight changes none of the other numbers. */
  byHand?: boolean;
};

const BLANK: Item = {
  name: "",
  quantity: "",
  grams: 0,
  calories: 0,
  protein_g: 0,
  carbs_g: 0,
  fat_g: 0,
  fiber_g: 0,
  sugar_g: 0,
  saturated_fat_g: 0,
  sodium_mg: 0,
  assumption: null,
};

/** A food typed in by hand goes by its name, in place of the words it would have come from. */
const finished = ({ item, added, byHand }: Row): EditedItem => {
  if (!byHand) return { item, added };
  const name = item.name.trim();
  return { item: { ...item, name, quantity: item.quantity.trim() || "1 serving" }, added: name };
};

export function MealEditor({
  meal,
  today,
  heading,
  discardLabel,
  onSave,
  onDiscard,
  foods = null,
  startAdding = false,
  startByHand = false,
  className,
}: {
  meal: MealInput;
  today: string;
  heading: string;
  discardLabel: string;
  onSave: (meal: MealInput) => Promise<Result>;
  onDiscard: () => void;
  /** Foods that can be added without AI. */
  foods?: FoodIndex | null;
  /** Opens with the cursor in the box for adding food. */
  startAdding?: boolean;
  /** Opens with an empty food to fill in. */
  startByHand?: boolean;
  className?: string;
}) {
  const id = useId();
  const [mealType, setMealType] = useState(meal.meal_type);
  const [eatenOn, setEatenOn] = useState(meal.eaten_on);
  const [rows, setRows] = useState<Row[]>(() => [
    ...meal.items.map((item, i) => ({ id: i, item, base: item })),
    ...(startByHand ? [{ id: meal.items.length, item: BLANK, base: BLANK, byHand: true }] : []),
  ]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [addText, setAddText] = useState("");
  const [adding, setAdding] = useState(false);
  const [addProblem, setAddProblem] = useState("");

  const edited = withItems(meal, rows.map(finished));
  const totals = sumTotals(edited.items);

  const change = (rowId: number, update: (row: Row) => Row) =>
    setRows((current) => current.map((row) => (row.id === rowId ? update(row) : row)));

  const rename = (rowId: number, words: Partial<Pick<Item, "name" | "quantity">>) =>
    change(rowId, (row) => ({ ...row, item: { ...row.item, ...words } }));

  const append = (items: Item[], from: Pick<Row, "added" | "byHand">) =>
    setRows((current) => {
      const next = Math.max(-1, ...current.map((row) => row.id)) + 1;
      return [...current, ...items.map((item, i) => ({ id: next + i, item, base: item, ...from }))];
    });

  /** Only puts the food in the list. Like every other edit here, it's kept by saving the meal. */
  async function add(event: FormEvent) {
    event.preventDefault();
    const text = addText.trim();
    if (busy || adding || !text) return;
    setAdding(true);
    setAddProblem("");
    try {
      const now = { today, mealType };
      const quick = foods && quickLog(text, foods, now);
      const result = quick
        ? { ok: true as const, drafts: [quick], problem: undefined }
        : await readMeal(text, foods && splitLog(text, foods, today), now);
      if (result.ok) {
        append(result.drafts.flatMap((draft) => draft.items), { added: text });
        setAddText("");
        setAddProblem(result.problem ?? "");
      } else setAddProblem(result.error);
    } catch {
      setAddProblem("Couldn't reach the server. Your text is still here.");
    }
    setAdding(false);
  }

  async function save() {
    if (addText.trim()) return setAddProblem("This isn't in the meal yet. Add it or clear the box, then save.");
    if (edited.items.some((item) => !item.name)) return setProblem("Name each food you entered, or remove it.");
    if (!eatenOn || eatenOn > today) return setProblem("Choose today or an earlier date.");
    setBusy(true);
    setProblem("");
    const result = await onSave({ ...edited, meal_type: mealType, eaten_on: eatenOn });
    if (!result.ok) setProblem(result.error);
    setBusy(false);
  }

  return (
    <section aria-labelledby={`${id}-title`} className={className}>
      <p className="text-sm text-soft">{heading}</p>
      <h3 id={`${id}-title`} className="display text-2xl leading-tight break-words">
        {edited.title || "New meal"}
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
        {rows.map(({ id: rowId, item, byHand }) => (
          <li key={rowId} className="border-b py-4">
            <div className="flex items-start justify-between gap-3">
              {byHand ? (
                <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
                  <label className="text-xs text-soft">
                    Food
                    <input
                      className="field mt-1 block h-10 px-2 font-semibold"
                      maxLength={100}
                      placeholder="Poha"
                      autoComplete="off"
                      autoFocus
                      value={item.name}
                      onChange={(event) => rename(rowId, { name: event.target.value })}
                    />
                  </label>
                  <label className="text-xs text-soft">
                    Amount
                    <input
                      className="field mt-1 block h-10 px-2"
                      maxLength={40}
                      placeholder="1 bowl"
                      autoComplete="off"
                      value={item.quantity}
                      onChange={(event) => rename(rowId, { quantity: event.target.value })}
                    />
                  </label>
                </div>
              ) : (
                <div className="min-w-0">
                  <p className="font-semibold break-words">
                    {item.name}
                    {caloriesLookOff(item) && <CheckThis />}
                  </p>
                  <p className="text-sm break-words text-soft">
                    {item.quantity}
                    {item.assumption && ` · ${item.assumption}`}
                  </p>
                </div>
              )}
              <Button
                variant="link"
                size="text"
                className={byHand ? "mt-5.5" : "-mt-1.5"}
                aria-label={`Remove ${item.name || "this food"}`}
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
                  aria-label={`${item.name || "New food"}, weight in grams.${byHand ? "" : " Changes all its numbers."}`}
                  value={item.grams}
                  onValue={(grams) =>
                    change(rowId, (row) =>
                      row.byHand
                        ? { ...row, item: { ...row.item, grams } }
                        : { ...row, item: scaleItem(row.base, grams) }
                    )
                  }
                />
              </label>
              {FIELDS.map(({ key, label, name }) => (
                <label key={key} className="text-xs whitespace-nowrap text-soft">
                  {label}
                  <NumberInput
                    className="field mt-1 block h-10 px-2"
                    aria-label={`${item.name || "New food"}, ${name}`}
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
            {byHand && (
              <p className="mt-3 text-sm text-soft">
                {item.calories > 0 && item.protein_g + item.carbs_g + item.fat_g === 0
                  ? "Without protein, carbs and fat, only its calories count towards your day."
                  : caloriesLookOff(item)
                    ? "The calories don't match the protein, carbs and fat. Worth a second look."
                    : item.grams > 0
                      ? "Next time you can log it by name, without AI."
                      : "The weight is optional. With it, you can log this by name next time, without AI."}
              </p>
            )}
          </li>
        ))}
        {rows.length === 0 && <li className="border-b py-4 text-soft">Every item has been removed.</li>}
      </ul>

      <form onSubmit={add} className="pt-4">
        <label htmlFor={`${id}-add`} className="text-sm font-medium">
          Add food
        </label>
        <div className="mt-1.5 flex items-center gap-3">
          <input
            id={`${id}-add`}
            className="field min-w-0 flex-1 read-only:text-soft"
            maxLength={MAX_MEAL_TEXT}
            placeholder="1 banana"
            autoComplete="off"
            autoFocus={startAdding}
            value={addText}
            readOnly={busy || adding}
            onChange={(event) => {
              setAddText(event.target.value);
              setAddProblem("");
            }}
          />
          <Button type="submit" variant="outline" disabled={busy || adding || !addText.trim()}>
            {adding ? "Adding…" : "Add"}
          </Button>
        </div>
        <p role="status" className="text-sm text-soft not-empty:mt-2">
          {adding && "Estimating each food. Usually a few seconds, up to a minute or two when Gemini is busy."}
        </p>
        <div className="has-[p]:mt-3 [&>*]:mb-0">
          <Problem>{addProblem}</Problem>
        </div>
      </form>
      <div className="flex flex-wrap gap-3 border-b pt-3 pb-4">
        <ScanFood
          disabled={busy || adding}
          addLabel={(item) => `Add ${num(item.calories)} kcal`}
          onAdd={(item) => append([item], { added: item.name })}
          onByHand={() => append([BLANK], { byHand: true })}
        />
        <ByHandButton disabled={busy || adding} onClick={() => append([BLANK], { byHand: true })} />
      </div>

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
          <Button onClick={save} disabled={busy || adding || rows.length === 0}>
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

/** Shown next to a food whose calories can't be right. */
const CheckThis = () => (
  <span
    className="ml-2 inline-block rounded-sm bg-fill-strong px-2 py-0.5 text-xs font-medium whitespace-nowrap"
    title="The calories don't match the protein, carbs and fat"
  >
    Check this
  </span>
);

const ByHandButton = (props: { disabled?: boolean; onClick: () => void }) => (
  <Button size="sm" variant="outline" className="gap-2" {...props}>
    <PencilLine aria-hidden className="size-4" />
    Enter by hand
  </Button>
);
