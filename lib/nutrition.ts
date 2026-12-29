import { addDays, dateRange } from "./dates";
import { calorieTarget } from "./plan";
import { trendOn, usableDays } from "./progress";
import {
  MAX_MEAL_TEXT,
  MEAL_TYPES,
  type AnalyzedItem,
  type Food,
  type Item,
  type MealInput,
  type MealType,
  type Profile,
  type WeighIn,
} from "./schemas";

export const NUTRIENTS = [
  "calories",
  "protein_g",
  "carbs_g",
  "fat_g",
  "fiber_g",
  "sugar_g",
  "saturated_fat_g",
  "sodium_mg",
] as const;

export type Nutrient = (typeof NUTRIENTS)[number];
export type Totals = Record<Nutrient, number>;
export type Macros = Pick<Totals, "protein_g" | "carbs_g" | "fat_g">;
export type DayMeal = Totals & { eaten_on: string };
export type Meal = DayMeal & {
  id: string;
  raw_text: string;
  title: string;
  meal_type: MealType;
  items: Item[];
};
/** What it takes to log a meal again, and to list it. */
export type RecentMeal = Pick<Meal, "raw_text" | "title" | "meal_type" | "items" | "calories">;

const round1 = (value: number) => Math.round(value * 10) / 10;
const mapNutrients = (fn: (key: Nutrient) => number) =>
  Object.fromEntries(NUTRIENTS.map((key) => [key, fn(key)])) as Totals;

/** Works for the items of a meal and for the meals of a day. */
export function sumTotals(rows: Totals[]): Totals {
  return mapNutrients((key) => round1(rows.reduce((sum, row) => sum + row[key], 0)));
}

/** Same food, different weight. Always scale from the original item so rounding doesn't build up. */
export function scaleItem(item: Item, grams: number): Item {
  if (item.grams <= 0) return { ...item, grams };
  const ratio = grams / item.grams;
  return { ...item, grams, ...mapNutrients((key) => round1(item[key] * ratio)) };
}

/**
 * Gemini says which saved food an item is and how much was eaten. The nutrition
 * then comes from the label, not from Gemini, except where the label says nothing.
 * `saved_food` counts from 1, in the order the foods were given to Gemini.
 */
export function applySavedFood({ saved_food, ...item }: Item & Pick<AnalyzedItem, "saved_food">, foods: Food[]): Item {
  const food = saved_food === null ? undefined : foods[saved_food - 1];
  if (!food) return item;
  const servings = item.grams / food.serving_grams;
  const fromLabel = mapNutrients((key) => {
    const perServing = food[key];
    return perServing === null ? item[key] : round1(perServing * servings);
  });
  return {
    ...item,
    ...fromLabel,
    name: food.name,
    assumption: [item.assumption, "Uses your saved food"].filter(Boolean).join(" · "),
  };
}

const OPTIONAL_ON_LABEL = [
  ["fiber_g", "fiber"],
  ["sugar_g", "sugar"],
  ["saturated_fat_g", "saturated fat"],
  ["sodium_mg", "sodium"],
] as const;
const orList = new Intl.ListFormat("en-GB", { type: "disjunction" });

/** Says what the label leaves out, because it counts as 0. Null when nothing is missing. */
export function labelNote(label: Record<(typeof OPTIONAL_ON_LABEL)[number][0], number | null>): string | null {
  const missing = OPTIONAL_ON_LABEL.filter(([key]) => label[key] === null).map(([, name]) => name);
  return missing.length ? `The label doesn't give ${orList.format(missing)}` : null;
}

/** One serving of a saved food as a new meal. What the label leaves out counts as 0, and the item says so. */
export function foodToMeal(food: Food, meal_type: MealType, eaten_on: string): MealInput {
  return {
    title: food.name,
    raw_text: food.name,
    meal_type,
    eaten_on,
    items: [
      {
        name: food.name,
        quantity: `1 ${food.serving_name}`,
        grams: food.serving_grams,
        ...mapNutrients((key) => food[key] ?? 0),
        assumption: labelNote(food),
      },
    ],
  };
}

/** A new meal with the same food. Leaves out the id, because saving with one overwrites the original. */
export function mealAgain({ raw_text, title, meal_type, items }: RecentMeal, eaten_on: string): MealInput {
  return { raw_text, title, meal_type, items, eaten_on };
}

/** What the editor has for each item. `added` is the text it came from, when it was added to the meal later. */
export type EditedItem = { item: Item; added?: string };

/** One item as a new meal, named after it. */
export const itemToMeal = (item: Item, meal_type: MealType, eaten_on: string): MealInput => ({
  title: item.name,
  raw_text: item.name,
  meal_type,
  eaten_on,
  items: [item],
});

/** The meal with its edited items. The title and the person's words grow with what was added. */
export function withItems(meal: MealInput, edited: EditedItem[]): MealInput {
  const added = edited.filter((row) => row.added !== undefined);
  const items = edited.map((row) => row.item);
  if (added.length === 0) return { ...meal, items };
  // When nothing is left of the original meal, its title would name food that isn't there.
  const title = added.length < edited.length ? [meal.title] : [];
  return {
    ...meal,
    title: [...title, ...added.map((row) => row.item.name)].filter(Boolean).join(", ").slice(0, 200),
    raw_text: [...new Set([meal.raw_text, ...added.map((row) => row.added)])].filter(Boolean).join(", ").slice(0, MAX_MEAL_TEXT),
    items,
  };
}

/** The latest different meals, newest first. Needs meals oldest first, as getMeals returns them. */
export function recentMeals(meals: Meal[], limit = 6): RecentMeal[] {
  const recent = new Map<string, RecentMeal>();
  for (const { raw_text, title, meal_type, items, calories } of meals.toReversed()) {
    if (recent.size === limit) break;
    const key = JSON.stringify([title, ...items.map((item) => item.name)].map((name) => name.trim().toLowerCase()));
    if (!recent.has(key)) recent.set(key, { raw_text, title, meal_type, items, calories });
  }
  return [...recent.values()];
}

export function macroCalories(t: Pick<Totals, "protein_g" | "carbs_g" | "fat_g">) {
  return { protein: 4 * t.protein_g, carbs: 4 * t.carbs_g, fat: 9 * t.fat_g };
}

/**
 * True when calories are more than 20% away from 4P + 4C + 9F. Gaps under
 * 5 kcal are ignored, otherwise every black coffee would be flagged.
 */
export function caloriesLookOff(item: Item): boolean {
  const { protein, carbs, fat } = macroCalories(item);
  const expected = protein + carbs + fat;
  const gap = Math.abs(item.calories - expected);
  return gap >= 5 && gap > 0.2 * expected;
}

/** Totals per date. A date with no meals has no entry, so it is never mistaken for zero. */
export function groupByDay(meals: DayMeal[]): Map<string, Totals> {
  const byDay = new Map<string, DayMeal[]>();
  for (const meal of meals) byDay.set(meal.eaten_on, [...(byDay.get(meal.eaten_on) ?? []), meal]);
  return new Map([...byDay].map(([date, rows]) => [date, sumTotals(rows)]));
}

/** Averages over logged days only. Null when nothing was logged. */
export function averageDays(byDay: Map<string, Totals>, dates: string[]) {
  const logged = dates.filter((date) => byDay.has(date));
  if (logged.length === 0) return { days: 0, average: null };
  const sum = sumTotals(logged.map((date) => byDay.get(date)!));
  return { days: logged.length, average: mapNutrients((key) => sum[key] / logged.length) };
}

/** Average calories per logged day by meal type, so the four add up to the daily average. */
export function averageByMealType(meals: (DayMeal & { meal_type: MealType })[]) {
  const days = new Set(meals.map((meal) => meal.eaten_on)).size;
  return MEAL_TYPES.map((type) => {
    const total = meals.filter((m) => m.meal_type === type).reduce((sum, m) => sum + m.calories, 0);
    return { type, calories: days ? total / days : 0 };
  });
}

export const caloriesMet = (eaten: number, target: number) => Math.abs(eaten - target) <= 0.1 * target;

const MIN_DAYS_TO_COMPARE = 3;
const COMPARED = ["calories", "protein_g", "carbs_g", "fat_g", "fiber_g"] as const;

/** The last 7 complete days against the 7 before. Needs meals from the last 14 days. */
export function weeklyReport(input: { meals: Meal[]; weighIns: WeighIn[]; profile: Profile; today: string }) {
  const { profile, today } = input;
  const week = dateRange(addDays(today, -7), addDays(today, -1));
  const before = dateRange(addDays(today, -14), addDays(today, -8));
  const byDay = groupByDay(input.meals);
  const now = averageDays(byDay, week);
  const then = averageDays(byDay, before);
  const comparable = now.days >= MIN_DAYS_TO_COMPARE && then.days >= MIN_DAYS_TO_COMPARE;

  const logged = week.filter((date) => byDay.has(date)).map((date) => ({ date, ...byDay.get(date)! }));
  const byCalories = [...logged].sort((a, b) => b.calories - a.calories);
  const usable = usableDays({
    byDay,
    maintenance: profile.maintenance_calories,
    from: week[0],
    today,
  });
  const trendNow = trendOn(input.weighIns, week[6]);
  const trendThen = trendOn(input.weighIns, before[6]);

  return {
    from: week[0],
    to: week[6],
    daysLogged: now.days,
    daysBefore: then.days,
    minDays: MIN_DAYS_TO_COMPARE,
    comparable,
    averages: COMPARED.map((key) => {
      const current = now.average?.[key] ?? null;
      const previous = then.average?.[key] ?? null;
      const change = comparable && current !== null && previous !== null ? current - previous : null;
      return { key, current, previous, change, percent: change !== null && previous ? (change / previous) * 100 : null };
    }),
    averageDeficit: usable.days.length ? usable.totalDeficit / usable.days.length : null,
    deficitDays: usable.days.length,
    trendChange: trendNow !== null && trendThen !== null ? trendNow - trendThen : null,
    met: {
      calories: logged.filter((d) => caloriesMet(d.calories, calorieTarget(profile))).length,
      protein: logged.filter((d) => d.protein_g >= profile.protein_g).length,
      fiber: logged.filter((d) => d.fiber_g >= profile.fiber_g).length,
    },
    highest: byCalories[0] ?? null,
    lowest: byCalories.at(-1) ?? null,
    topProtein: topFoods(input.meals, week, "protein_g"),
    topCalories: topFoods(input.meals, week, "calories"),
  };
}

function topFoods(meals: Meal[], dates: string[], key: "protein_g" | "calories") {
  const foods = new Map<string, { name: string; amount: number }>();
  for (const meal of meals) {
    if (!dates.includes(meal.eaten_on)) continue;
    for (const item of meal.items) {
      const id = item.name.trim().toLowerCase();
      const food = foods.get(id) ?? { name: item.name.trim(), amount: 0 };
      foods.set(id, { ...food, amount: food.amount + item[key] });
    }
  }
  return [...foods.values()]
    .filter((food) => food.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);
}
