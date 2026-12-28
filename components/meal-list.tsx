"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { num } from "@/lib/format";
import { caloriesLookOff, mealAgain, type Meal } from "@/lib/nutrition";
import { newMealId } from "@/lib/optimistic";
import type { FoodIndex, KnownFood } from "@/lib/quick-log";
import { MEAL_TYPES, type MealInput } from "@/lib/schemas";
import { useDay } from "./day-meals";
import { Problem } from "./field";
import { MealEditor } from "./meal-editor";
import { SavedElsewhere } from "./saved-elsewhere";
import { Button } from "./ui/button";
import { useFoodIndex } from "./use-food-index";

export function MealList({ today, known }: { today: string; known: Promise<KnownFood[]> }) {
  const { meals } = useDay();
  const foods = useFoodIndex(known);
  if (meals.length === 0) {
    return (
      <p className="surface text-soft">Nothing logged for this day yet</p>
    );
  }
  return (
    <div className="surface space-y-8 pb-2 sm:pb-3">
      {MEAL_TYPES.map((type) => {
        const group = meals.filter((meal) => meal.meal_type === type);
        if (group.length === 0) return null;
        const calories = group.reduce((sum, meal) => sum + meal.calories, 0);
        return (
          <section key={type}>
            <h2 className="flex items-baseline justify-between pb-2 text-lg font-semibold">
              <span className="capitalize">{type}</span>
              {/* With one meal the total would only repeat the row below. */}
              {group.length > 1 && <span className="text-soft">{num(calories)} kcal</span>}
            </h2>
            <ul>
              {group.map((meal) => (
                <MealRow key={meal.id} meal={meal} today={today} foods={foods} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function MealRow({ meal, today, foods }: { meal: Meal; today: string; foods: FoodIndex | null }) {
  const [mode, setMode] = useState<"view" | "add" | "edit" | "again" | "delete">("view");
  const { add, edit, remove, rejections, reject } = useDay();
  const rejection = rejections[meal.id];
  const [savedOn, setSavedOn] = useState<string | null>(null);

  async function removeRow() {
    setMode("view");
    reject(meal.id, null);
    const result = await remove(meal);
    if (!result.ok) reject(meal.id, { error: result.error });
  }

  /** Closes the editor right away. It comes back with the edits if they can't be saved. */
  async function save(edited: MealInput, newId?: string) {
    setMode("view");
    reject(meal.id, null);
    const result = await (newId ? add(edited, newId) : edit(meal, edited));
    if (!result.ok) reject(meal.id, { error: result.error, edited, newId });
    else if (newId) setSavedOn(edited.eaten_on);
  }

  const rejected = rejection?.edited;
  if (rejected || mode === "add" || mode === "edit" || mode === "again") {
    const again = rejected ? rejection.newId !== undefined : mode === "again";
    return (
      <li className="border-t py-4">
        <MealEditor
          key={rejected ? "rejected" : mode}
          meal={rejected ?? (again ? mealAgain(meal, today) : meal)}
          today={today}
          foods={foods}
          initialProblem={rejection?.error}
          startAdding={mode === "add"}
          heading={again ? "Log again" : mode === "add" ? "Add to this meal" : "Edit meal"}
          discardLabel="Cancel"
          onSave={async (edited) => {
            save(edited, again ? (rejection?.newId ?? newMealId()) : undefined);
            return { ok: true };
          }}
          onDiscard={() => {
            setMode("view");
            reject(meal.id, null);
          }}
        />
      </li>
    );
  }

  return (
    <li className="border-t">
      <details className="group">
        <summary className="-mx-2 flex list-none items-baseline justify-between gap-4 rounded-control px-2 py-3 transition-[background-color,opacity] duration-150 hover:bg-fill active:opacity-60 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span className="flex font-medium">
              <ChevronRight
                aria-hidden
                className="mt-1 mr-1 -ml-1 size-4 shrink-0 text-soft transition-[rotate] duration-350 ease-fluid group-open:rotate-90 motion-reduce:transition-none"
              />
              <span className="min-w-0 break-words">{meal.title}</span>
            </span>
            <span className="block pl-4 text-sm text-soft">
              Protein {num(meal.protein_g)} g, carbs {num(meal.carbs_g)} g, fat {num(meal.fat_g)} g
            </span>
          </span>
          <span className="shrink-0 text-lg font-semibold">{num(meal.calories)} kcal</span>
        </summary>

        <div className="space-y-4 pb-4 pl-4">
          <ul className="rounded-2xl bg-fill px-4">
            {meal.items.map((item, i) => (
              <li key={i} className="not-first:border-t py-3">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="min-w-0 break-words">
                    <span className="font-medium">{item.name}</span>{" "}
                    <span className="text-sm text-soft">
                      {item.quantity}, {num(item.grams)} g
                    </span>
                    {caloriesLookOff(item) && (
                      <span className="ml-2 inline-block rounded-sm bg-fill-strong px-2 py-0.5 text-xs font-medium">Check this</span>
                    )}
                  </span>
                  <span className="shrink-0">{num(item.calories)}</span>
                </div>
                <p className="text-sm text-soft">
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
              <Button size="sm" onClick={removeRow}>
                Delete
              </Button>
              <Button size="sm" variant="outline" onClick={() => setMode("view")}>
                Keep it
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSavedOn(null);
                  setMode("add");
                }}
              >
                Add items
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSavedOn(null);
                  setMode("again");
                }}
              >
                Log again
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSavedOn(null);
                  setMode("edit");
                }}
              >
                Edit
              </Button>
              <Button size="sm" variant="outline" onClick={() => setMode("delete")}>
                Delete
              </Button>
            </div>
          )}
        </div>
      </details>
      {/* Outside the details, which are closed again when a deleted meal comes back. */}
      <Problem>{rejection?.error}</Problem>
      {savedOn && savedOn !== meal.eaten_on && (
        <p role="status" className="pb-3 pl-4 text-sm text-soft">
          <SavedElsewhere date={savedOn} today={today} />
        </p>
      )}
    </li>
  );
}
