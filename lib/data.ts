import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { WEIGHT_TRACKING } from "./features";
import type { Macros, Meal } from "./nutrition";
import type { Food, Profile, WeighIn } from "./schemas";
import { createClient } from "./supabase/server";

const PROFILE_COLUMNS =
  "sex, birth_date, height_cm, activity_level, start_weight_kg, start_date, goal_weight_kg, maintenance_calories, deficit_calories, protein_g, carbs_g, fat_g, fiber_g";
const MEAL_COLUMNS =
  "id, raw_text, title, meal_type, eaten_on, items, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, saturated_fat_g, sodium_mg";
const FOOD_COLUMNS =
  "id, name, serving_name, serving_grams, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, saturated_fat_g, sodium_mg";

/** Redirects to /login when signed out. Null when onboarding isn't done. */
export async function loadProfile(): Promise<Profile | null> {
  await connection();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");

  const { data, error } = await supabase.from("profile").select(PROFILE_COLUMNS).maybeSingle();
  if (error) throw new Error(`Could not load your profile: ${error.message}`);
  return data as Profile | null;
}

/** For every page except /login and /onboarding. */
export async function requireProfile(): Promise<Profile> {
  const profile = await loadProfile();
  if (!profile) redirect("/onboarding");
  return profile;
}

/** Meals eaten from `from` to `to`, both included, oldest first. */
export async function getMeals(from: string, to: string): Promise<Meal[]> {
  const supabase = await createClient();
  return allRows<Meal>("meals", (start, end) =>
    supabase
      .from("meals")
      .select(MEAL_COLUMNS)
      .gte("eaten_on", from)
      .lte("eaten_on", to)
      .order("eaten_on")
      .order("created_at")
      .order("id")
      .range(start, end)
  );
}

/** Just enough of each meal to work out daily calories over a long history. */
export async function getCaloriesSince(from: string) {
  const supabase = await createClient();
  return allRows<{ eaten_on: string; calories: number }>("meals", (start, end) =>
    supabase
      .from("meals")
      .select("eaten_on, calories")
      .gte("eaten_on", from)
      .order("eaten_on")
      .order("id")
      .range(start, end)
  );
}

/** Just the macros of each meal, for the chart on Today. */
export async function getMacrosSince(from: string) {
  const supabase = await createClient();
  return allRows<{ eaten_on: string } & Macros>("meals", (start, end) =>
    supabase
      .from("meals")
      .select("eaten_on, protein_g, carbs_g, fat_g")
      .gte("eaten_on", from)
      .order("eaten_on")
      .order("id")
      .range(start, end)
  );
}

/** Every weigh-in, oldest first. None while weight tracking is off. */
export async function getWeighIns(): Promise<WeighIn[]> {
  if (!WEIGHT_TRACKING) return [];
  const supabase = await createClient();
  return allRows<WeighIn>("weigh-ins", (start, end) =>
    supabase.from("weigh_ins").select("id, weighed_on, weight_kg").order("weighed_on").range(start, end)
  );
}

/** Saved foods, by name. */
export async function getFoods(): Promise<Food[]> {
  const supabase = await createClient();
  return allRows<Food>("saved foods", (start, end) =>
    supabase.from("foods").select(FOOD_COLUMNS).order("name").order("id").range(start, end)
  );
}

// Supabase returns at most 1,000 rows per request, which is under a year of meals.
const PAGE = 1000;
async function allRows<T>(
  what: string,
  page: (start: number, end: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  while (true) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(`Could not load your ${what}: ${error.message}`);
    rows.push(...(data as T[]));
    if (!data || data.length < PAGE) return rows;
  }
}
