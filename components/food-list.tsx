"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { mealTypeAt } from "@/lib/dates";
import { num } from "@/lib/format";
import { deleteFood, saveFood, saveMeal } from "@/lib/local/actions";
import { foodToMeal } from "@/lib/nutrition";
import { foodSchema, type Food, type FoodInput, type MealInput } from "@/lib/schemas";
import { Field, Problem } from "./field";
import { HereLink } from "./here-link";
import { Loading } from "./loading";
import { MealEditor } from "./meal-editor";
import { SavedElsewhere } from "./saved-elsewhere";
import { Button } from "./ui/button";
import { useData, useToday } from "./use-data";

type Key = Exclude<keyof FoodInput, "id" | "source" | "barcode" | "said">;
type Draft = Record<Key, string>;

const REQUIRED = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "protein_g", label: "Protein", unit: "g" },
  { key: "carbs_g", label: "Carbs", unit: "g" },
  { key: "fat_g", label: "Fat", unit: "g" },
] as const;
const OPTIONAL = [
  { key: "fiber_g", label: "Fiber", unit: "g" },
  { key: "sugar_g", label: "Sugar", unit: "g" },
  { key: "saturated_fat_g", label: "Saturated fat", unit: "g" },
  { key: "sodium_mg", label: "Sodium", unit: "mg" },
] as const;

const text = (value: number | null | undefined) => (value == null ? "" : String(value));
const toDraft = (food?: Food): Draft => ({
  name: food?.name ?? "",
  serving_name: food?.serving_name ?? "",
  serving_grams: text(food?.serving_grams),
  calories: text(food?.calories),
  protein_g: text(food?.protein_g),
  carbs_g: text(food?.carbs_g),
  fat_g: text(food?.fat_g),
  fiber_g: text(food?.fiber_g),
  sugar_g: text(food?.sugar_g),
  saturated_fat_g: text(food?.saturated_fat_g),
  sodium_mg: text(food?.sodium_mg),
});

// An empty required field becomes NaN, which the schema rejects.
const required = (value: string) => (value.trim() ? Number(value) : NaN);
const optional = (value: string) => (value.trim() ? Number(value) : null);
const toInput = (draft: Draft, id?: string): FoodInput => ({
  id,
  name: draft.name,
  serving_name: draft.serving_name,
  serving_grams: required(draft.serving_grams),
  calories: required(draft.calories),
  protein_g: required(draft.protein_g),
  carbs_g: required(draft.carbs_g),
  fat_g: required(draft.fat_g),
  fiber_g: optional(draft.fiber_g),
  sugar_g: optional(draft.sugar_g),
  saturated_fat_g: optional(draft.saturated_fat_g),
  sodium_mg: optional(draft.sodium_mg),
});

export function FoodList({ intro }: { intro: ReactNode }) {
  const data = useData();
  if (!data) {
    return (
      <>
        {intro}
        <Loading />
      </>
    );
  }
  return <Foods foods={data.foods} intro={intro} />;
}

function Foods({ foods, intro }: { foods: Food[]; intro: ReactNode }) {
  const today = useToday();
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-5">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-5 lg:flex-nowrap">
        {intro}
        {!adding && <Button onClick={() => setAdding(true)}>Add a food</Button>}
      </div>
      {adding && (
        <section className="surface">
          <h2 className="title mb-4">Add a food</h2>
          <FoodForm onDone={() => setAdding(false)} />
        </section>
      )}
      {foods.length > 0 ? (
        <ul className="surface py-2 sm:py-3">
          {foods.map((food) => (
            <FoodRow key={food.id} food={food} today={today} />
          ))}
        </ul>
      ) : (
        !adding && <p className="surface text-soft">No saved foods yet. Protein powder is a good first one.</p>
      )}
    </div>
  );
}

function FoodRow({ food, today }: { food: Food; today: string }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [logging, setLogging] = useState<MealInput | null>(null);
  const [savedOn, setSavedOn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function remove() {
    setBusy(true);
    setProblem("");
    const result = await deleteFood(food.id);
    if (!result.ok) setProblem(result.error);
    setBusy(false);
  }

  if (mode === "edit") {
    return (
      <li className="not-first:border-t py-4">
        <FoodForm food={food} onDone={() => setMode("view")} />
      </li>
    );
  }

  if (logging) {
    return (
      <li className="not-first:border-t py-4">
        <MealEditor
          meal={logging}
          today={today}
          heading="Log this food"
          discardLabel="Cancel"
          onSave={async (meal) => {
            const result = await saveMeal(meal);
            if (result.ok) {
              setLogging(null);
              setSavedOn(meal.eaten_on);
            }
            return result;
          }}
          onDiscard={() => setLogging(null)}
        />
      </li>
    );
  }

  return (
    <li className="not-first:border-t py-5">
      <div className="grid gap-x-8 gap-y-3 lg:grid-cols-[minmax(0,1fr)_auto_14rem] lg:items-center">
        <div className="min-w-0">
          <p className="text-xl leading-snug font-semibold break-words">{food.name}</p>
          <p className="text-sm break-words text-soft">
            Per {food.serving_name} ({amount(food.serving_grams)} g)
            {food.source === "scan" && " · Scanned"}
            {food.source === "meal" && " · From a meal you logged"}
          </p>
        </div>
        <dl className="grid grid-cols-4 gap-x-2 lg:grid-cols-[repeat(4,5rem)] lg:text-right">
          <Fact name="Calories" value={num(food.calories)} />
          <Fact name="Protein" color="bg-protein" value={`${amount(food.protein_g)} g`} />
          <Fact name="Carbs" color="bg-carbs" value={`${amount(food.carbs_g)} g`} />
          <Fact name="Fat" color="bg-fat" value={`${amount(food.fat_g)} g`} />
        </dl>
        <div className="flex items-center gap-4 lg:justify-end">
          {mode === "delete" ? (
            <>
              <span className="text-sm font-semibold">Delete it?</span>
              <Button variant="link" size="text" disabled={busy} onClick={remove}>
                {busy ? "Deleting…" : "Delete"}
              </Button>
              <Button variant="link" size="text" disabled={busy} onClick={() => setMode("view")}>
                Keep it
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                aria-label={`Log ${food.name}`}
                onClick={() => {
                  setSavedOn(null);
                  setLogging(foodToMeal(food, mealTypeAt(), today));
                }}
              >
                Log
              </Button>
              <Button variant="link" size="text" aria-label={`Edit ${food.name}`} onClick={() => setMode("edit")}>
                Edit
              </Button>
              <Button variant="link" size="text" aria-label={`Delete ${food.name}`} onClick={() => setMode("delete")}>
                Delete
              </Button>
            </>
          )}
        </div>
      </div>
      {savedOn && (
        <p role="status" className="mt-3 text-sm text-soft">
          {savedOn === today ? (
            <>
              Saved to{" "}
              <HereLink className="underline" href="/">
                Today
              </HereLink>
            </>
          ) : (
            <SavedElsewhere date={savedOn} today={today} />
          )}
        </p>
      )}
      <div className="has-[p]:mt-3 [&>*]:mb-0">
        <Problem>{problem}</Problem>
      </div>
    </li>
  );
}

/** One number from the label, with its name underneath as on Today. */
const Fact = ({ name, value, color }: { name: string; value: string; color?: string }) => (
  <div className="flex flex-col-reverse">
    <dt className="flex items-center gap-1.5 text-[0.8125rem] text-soft lg:justify-end">
      {color && <span aria-hidden className={`size-1.5 rounded-full ${color}`} />}
      {name}
    </dt>
    <dd className="text-lg leading-snug font-semibold">{value}</dd>
  </div>
);

/** Label numbers often have a decimal, such as 1.5 g of fat. */
const amount = (value: number) => num(value, Number.isInteger(value) ? 0 : 1);

function FoodForm({ food, onDone }: { food?: Food; onDone: () => void }) {
  const [draft, setDraft] = useState(() => toDraft(food));
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const field = (key: Key) => ({
    value: draft[key],
    error: errors[key],
    onChange: (event: { target: { value: string } }) => {
      const { value } = event.target;
      setDraft((current) => ({ ...current, [key]: value }));
      setErrors((current) => ({ ...current, [key]: undefined }));
    },
  });
  const number = { type: "number", inputMode: "decimal", step: "any", min: 0 } as const;

  async function save(event: FormEvent) {
    event.preventDefault();
    // Whatever it came from, the person has now checked it.
    const origin = { source: "label", barcode: food?.barcode ?? null, said: food?.said ?? null } as const;
    const parsed = foodSchema.safeParse({ ...toInput(draft, food?.id), ...origin });
    if (!parsed.success) {
      const found: Partial<Record<Key, string>> = {};
      for (const issue of parsed.error.issues) found[issue.path[0] as Key] ??= issue.message;
      setErrors(found);
      return setProblem("Some fields need another look.");
    }
    setBusy(true);
    setProblem("");
    const result = await saveFood(parsed.data);
    if (result.ok) return onDone();
    setProblem(result.error);
    setBusy(false);
  }

  return (
    <form onSubmit={save} noValidate className="@container space-y-5">
      <div className="grid grid-cols-2 items-start gap-4 @xl:grid-cols-4">
        <Field
          className="col-span-2"
          label="Name"
          placeholder="Brand and product, such as MuscleBlaze Whey"
          maxLength={100}
          autoFocus
          {...field("name")}
        />
        <Field label="One serving is a" placeholder="scoop" maxLength={40} {...field("serving_name")} />
        <Field label="Serving weight" unit="g" {...number} {...field("serving_grams")} />
      </div>
      <fieldset>
        <legend className="mb-3 text-sm text-soft">In one serving, from the label</legend>
        <div className="grid grid-cols-2 items-start gap-4 @xl:grid-cols-4">
          {REQUIRED.map(({ key, label, unit }) => (
            <Field key={key} label={label} unit={unit} {...number} {...field(key)} />
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-3 text-sm text-soft">
          Optional. Anything left empty is estimated when you describe a meal, and counts as 0 when you log the food here.
        </legend>
        <div className="grid grid-cols-2 items-start gap-4 @xl:grid-cols-4">
          {OPTIONAL.map(({ key, label, unit }) => (
            <Field key={key} label={label} unit={unit} {...number} {...field(key)} />
          ))}
        </div>
      </fieldset>
      <div>
        <Problem>{problem}</Problem>
        <div className="flex gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save food"}
          </Button>
          <Button variant="outline" disabled={busy} onClick={onDone}>
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
}
