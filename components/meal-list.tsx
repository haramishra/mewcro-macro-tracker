"use client";

import { useState } from "react";
import { deleteMeal, saveMeal } from "@/app/actions";
import { num } from "@/lib/format";
import { caloriesLookOff, type Meal } from "@/lib/nutrition";
import { MEAL_TYPES } from "@/lib/schemas";
import { Problem } from "./field";
import { MealEditor } from "./meal-editor";
import { Button } from "./ui/button";

export function MealList({ meals, today }: { meals: Meal[]; today: string }) {
  if (meals.length === 0) {
    return (
      <p className="border-t border-ink py-4 text-soft">
        Nothing logged for this day. Days without meals are left out of your averages.
      </p>
    );
  }
  return (
    <div className="space-y-6">
      {MEAL_TYPES.map((type) => {
        const group = meals.filter((meal) => meal.meal_type === type);
        if (group.length === 0) return null;
        const calories = group.reduce((sum, meal) => sum + meal.calories, 0);
        return (
          <section key={type}>
            <h2 className="flex items-baseline justify-between border-b-4 border-ink pb-1 text-lg font-extrabold">
              <span className="capitalize">{type}</span>
              <span>{num(calories)} kcal</span>
            </h2>
            <ul>
              {group.map((meal) => (
                <MealRow key={meal.id} meal={meal} today={today} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function MealRow({ meal, today }: { meal: Meal; today: string }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function remove() {
    setBusy(true);
    setProblem("");
    try {
      const result = await deleteMeal(meal.id);
      if (!result.ok) setProblem(result.error);
    } catch {
      setProblem("Couldn't reach the server. The meal wasn't deleted.");
    }
    setBusy(false);
  }

  if (mode === "edit") {
    return (
      <li className="py-3">
        <MealEditor
          meal={meal}
          today={today}
          heading="Edit meal"
          discardLabel="Cancel"
          onSave={async (edited) => {
            const result = await saveMeal(edited);
            if (result.ok) setMode("view");
            return result;
          }}
          onDiscard={() => setMode("view")}
        />
      </li>
    );
  }

  return (
    <li className="border-b border-ink">
      <details className="group">
        <summary className="flex list-none items-baseline justify-between gap-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span className="flex font-semibold">
              <span aria-hidden className="w-5 shrink-0">
                <span className="group-open:hidden">+</span>
                <span className="hidden group-open:inline">−</span>
              </span>
              <span className="min-w-0 break-words underline-offset-4 group-hover:underline">{meal.title}</span>
            </span>
            <span className="block pl-5 text-sm text-soft">
              Protein {num(meal.protein_g)} g, carbs {num(meal.carbs_g)} g, fat {num(meal.fat_g)} g
            </span>
          </span>
          <span className="shrink-0 text-lg font-bold">{num(meal.calories)}</span>
        </summary>

        <div className="space-y-4 pb-4 pl-5">
          <ul className="border-t border-ink">
            {meal.items.map((item, i) => (
              <li key={i} className="border-b border-faint py-2">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="min-w-0 break-words">
                    <span className="font-semibold">{item.name}</span>{" "}
                    <span className="text-sm text-soft">
                      {item.quantity}, {num(item.grams)} g
                    </span>
                    {caloriesLookOff(item) && (
                      <span className="ml-2 inline-block border border-ink px-1.5 text-xs font-semibold">Check this</span>
                    )}
                  </span>
                  <span className="shrink-0">{num(item.calories)}</span>
                </div>
                <p className="text-sm">
                  Protein {num(item.protein_g)} g, carbs {num(item.carbs_g)} g, fat {num(item.fat_g)} g, fiber{" "}
                  {num(item.fiber_g)} g
                </p>
                {item.assumption && <p className="text-sm break-words text-soft">{item.assumption}</p>}
              </li>
            ))}
          </ul>
          <p className="text-sm break-words">
            <span className="text-soft">You wrote: </span>
            {meal.raw_text}
          </p>
          {mode === "delete" ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold">Delete this meal?</span>
              <Button size="sm" disabled={busy} onClick={remove}>
                {busy ? "Deleting…" : "Delete"}
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setMode("view")}>
                Keep it
              </Button>
            </div>
          ) : (
            <div className="flex gap-3">
              <Button size="sm" variant="outline" onClick={() => setMode("edit")}>
                Edit
              </Button>
              <Button size="sm" variant="outline" onClick={() => setMode("delete")}>
                Delete
              </Button>
            </div>
          )}
          <Problem>{problem}</Problem>
        </div>
      </details>
    </li>
  );
}
