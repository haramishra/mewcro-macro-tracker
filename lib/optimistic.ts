import { sumTotals, type Meal, type Nutrient } from "./nutrition";
import type { MealInput } from "./schemas";

/** A meal being saved or deleted. Only `after` for a new one, only `before` for a deleted one, both for an edit. */
export type MealChange = { before?: Meal; after?: Meal };

/** The id a new meal is saved under. Chosen here, so it's the same meal before and after the server answers. */
export const newMealId = (): string =>
  // crypto.randomUUID is missing on plain http, such as a phone opening the dev server.
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (digit) =>
    (Number(digit) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(digit) / 4)))).toString(16)
  );

/** The meal as the server will store it. */
export const asMeal = (input: MealInput, id: string): Meal => ({ ...input, id, ...sumTotals(input.items) });

/** The meals of `date` once the changes are saved. */
export function changeMeals(meals: Meal[], changes: MealChange[], date: string): Meal[] {
  return changes.reduce((current, { before, after }) => {
    const id = (after ?? before)?.id;
    const here = after?.eaten_on === date ? after : null;
    if (here && current.some((meal) => meal.id === id)) return current.map((meal) => (meal.id === id ? here : meal));
    const others = current.filter((meal) => meal.id !== id);
    return here ? [...others, here] : others;
  }, meals);
}

/** The sums of one day once the changes are saved. Undefined when that leaves nothing logged. */
export function changeDay<K extends Nutrient>(
  day: Record<K, number> | undefined,
  changes: MealChange[],
  date: string,
  keys: readonly K[]
): Record<K, number> | undefined {
  return changes.reduce((current, { before, after }) => {
    const minus = before?.eaten_on === date ? before : null;
    const plus = after?.eaten_on === date ? after : null;
    if (!minus && !plus) return current;
    const next = Object.fromEntries(
      keys.map((key) => [key, Math.max(0, (current?.[key] ?? 0) - (minus?.[key] ?? 0) + (plus?.[key] ?? 0))])
    ) as Record<K, number>;
    // Sums of decimals rarely come back to exactly zero.
    return !plus && keys.every((key) => next[key] < 0.05) ? undefined : next;
  }, day);
}
