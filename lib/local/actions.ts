import type * as z from "zod";
import { findScanned, foodsToAdd } from "../known-foods";
import { sumTotals } from "../nutrition";
import { productFood, type Product } from "../products";
import { energySchema, foodSchema, mealInputSchema, profileSchema, weighInSchema } from "../schemas";
import type { FoodInput, Item, MealInput, Profile, WeighInInput } from "../schemas";
import type { Change } from "./db";
import { getStaples } from "./staples";
import { commit, getData, newId } from "./store";
import { sync } from "./sync";

/** Everything here is saved on this device first, so it works offline. The server gets it in the background. */

type Failure = { ok: false; error: string };
export type Result = { ok: true } | Failure;

const fail = (error: string): Failure => ({ ok: false, error });
const invalid = (error: z.ZodError) => fail(error.issues[0].message);

async function save(...changes: Change[]): Promise<Result> {
  try {
    await commit(changes);
  } catch {
    return fail("This device couldn't store the change. Free up some space, then try again.");
  }
  sync();
  return { ok: true };
}

/** Updates the meal when the input has an id, creates one otherwise, under `id` if given. Totals always come from the items. Foods seen for the first time are saved too. */
export async function saveMeal(input: MealInput, id = newId()): Promise<Result> {
  const parsed = mealInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const meal = { ...parsed.data, id: parsed.data.id ?? id };
  const before = getData()?.meals.find((other) => other.id === meal.id);
  if (parsed.data.id && !before) return fail("That meal no longer exists.");
  const created_at = before?.created_at ?? new Date().toISOString();
  return save(
    { table: "meals", key: meal.id, row: { ...meal, ...sumTotals(meal.items), created_at } },
    ...newFoods(meal.items, before?.items)
  );
}

function newFoods(items: Item[], before: Item[] = []): Change[] {
  const staples = getStaples();
  // Without the starter foods, there's no telling which ones are new.
  if (staples.foods.size === 0) return [];
  return foodsToAdd(items, before, staples, getData()?.foods ?? []).map((food) => {
    const id = food.id ?? newId();
    return { table: "foods", key: id, row: { ...food, id } };
  });
}

export const deleteMeal = (id: string) => save({ table: "meals", key: id, row: null });

/** Creates a saved food, or updates it when it has an id. Meals already logged keep their numbers. */
export async function saveFood(input: FoodInput): Promise<Result> {
  const parsed = foodSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const food = { ...parsed.data, id: parsed.data.id ?? newId() };
  const name = food.name.toLowerCase();
  if (getData()?.foods.some((other) => other.id !== food.id && other.name.toLowerCase() === name)) {
    return fail(`You already have a food called "${food.name}".`);
  }
  return save({ table: "foods", key: food.id, row: food });
}

/** Keeps a scanned packet as a saved food, unless it's there already. */
export async function saveScanned(product: Product): Promise<Result> {
  const food = productFood(product);
  const data = getData();
  if (!food || !data || findScanned(food, data.foods)) return { ok: true };
  const id = newId();
  return save({ table: "foods", key: id, row: { ...food, id } });
}

export const deleteFood = (id: string) => save({ table: "foods", key: id, row: null });

/** One weigh-in per date: saving a date again overwrites it. `editedDate` is the date it had before an edit. */
export async function saveWeighIn(input: WeighInInput, editedDate = input.weighed_on): Promise<Result> {
  const parsed = weighInSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { weighed_on } = parsed.data;
  const moved: Change[] = editedDate === weighed_on ? [] : [{ table: "weigh_ins", key: editedDate, row: null }];
  return save({ table: "weigh_ins", key: weighed_on, row: parsed.data }, ...moved);
}

export const deleteWeighIn = (date: string) => save({ table: "weigh_ins", key: date, row: null });

export async function updateProfile(input: Profile): Promise<Result> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return save({ table: "profile", key: "me", row: { ...getData()?.profile, ...parsed.data } });
}

/** From the maintenance check on Progress. */
export async function updateMaintenance(maintenance: number): Promise<Result> {
  const profile = getData()!.profile;
  const parsed = energySchema.safeParse({ ...profile, maintenance_calories: maintenance });
  if (!parsed.success) return invalid(parsed.error);
  return save({ table: "profile", key: "me", row: { ...profile, ...parsed.data } });
}
