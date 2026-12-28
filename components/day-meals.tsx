"use client";

import { createContext, use, useMemo, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { deleteMeal, saveMeal, type Result } from "@/app/actions";
import { sumTotals, type Meal, type Totals } from "@/lib/nutrition";
import { asMeal, changeMeals, type MealChange } from "@/lib/optimistic";
import type { MealInput, Profile } from "@/lib/schemas";
import { MacroPanel } from "./nutrition-label";

/** A change to a row that the server turned down. `edited` is what to put back in the editor. */
export type Rejection = { error: string; edited?: MealInput; newId?: string };

type Day = {
  /** The meals on screen, with changes shown before the server confirms them. */
  meals: Meal[];
  totals: Totals;
  /** Changes on their way to the server, for what covers more than this day. */
  changes: MealChange[];
  /** Saves a new meal under `id`. Retrying with the same id can't log it twice. */
  add: (input: MealInput, id: string) => Promise<Result>;
  edit: (before: Meal, input: MealInput) => Promise<Result>;
  remove: (meal: Meal) => Promise<Result>;
  /** By the id of the row. Kept here because a row can leave the list and come back. */
  rejections: Record<string, Rejection>;
  reject: (rowId: string, rejection: Rejection | null) => void;
};

const DayContext = createContext<Day | null>(null);
const NO_CHANGES: MealChange[] = [];

export function useDay(): Day {
  const day = use(DayContext);
  if (!day) throw new Error("useDay needs DayMeals around it");
  return day;
}

/**
 * Shows every change to a meal at once, everywhere on Today. A change is dropped when its
 * action ends: by then the page has the saved meal, or the save failed and it goes back.
 */
export function DayMeals({ date, meals: saved, children }: { date: string; meals: Meal[]; children: ReactNode }) {
  const [changes, addChange] = useOptimistic(NO_CHANGES, (current: MealChange[], change: MealChange) => [
    ...current,
    change,
  ]);
  const [, startTransition] = useTransition();
  const [rejections, setRejections] = useState<Record<string, Rejection>>({});

  const day = useMemo<Day>(() => {
    const run = (change: MealChange, action: () => Promise<Result>, unreachable: string) =>
      new Promise<Result>((resolve) => {
        startTransition(async () => {
          addChange(change);
          try {
            resolve(await action());
          } catch {
            resolve({ ok: false, error: unreachable });
          }
        });
      });
    const meals = changeMeals(saved, changes, date);
    return {
      meals,
      totals: sumTotals(meals),
      changes,
      add: (input, id) =>
        run({ after: asMeal(input, id) }, () => saveMeal(input, id), "Couldn't reach the server. The meal wasn't saved."),
      edit: (before, input) =>
        run(
          { before, after: asMeal(input, before.id) },
          () => saveMeal({ ...input, id: before.id }),
          "Couldn't reach the server. Your edits are still here."
        ),
      remove: (meal) =>
        run({ before: meal }, () => deleteMeal(meal.id), "Couldn't reach the server. The meal wasn't deleted."),
      rejections,
      reject: (rowId, rejection) =>
        setRejections((current) => {
          const others = { ...current };
          delete others[rowId];
          return rejection ? { ...others, [rowId]: rejection } : others;
        }),
    };
  }, [saved, changes, date, rejections, addChange]);

  return <DayContext value={day}>{children}</DayContext>;
}

/** MacroPanel for the day on screen. */
export function DayMacros(props: { date: string; isToday: boolean; profile: Profile }) {
  const { meals, totals } = useDay();
  return <MacroPanel {...props} totals={totals} mealCount={meals.length} />;
}
