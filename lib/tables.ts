import type { SupabaseClient } from "@supabase/supabase-js";
import type { Meal } from "./nutrition";
import type { Food, Profile, WeighIn } from "./schemas";

/** `created_at` orders the meals of a day. */
export type StoredMeal = Meal & { created_at: string };

const PROFILE_COLUMNS =
  "sex, birth_date, height_cm, activity_level, start_weight_kg, start_date, goal_weight_kg, maintenance_calories, deficit_calories, protein_g, carbs_g, fat_g, fiber_g";
const MEAL_COLUMNS =
  "id, raw_text, title, meal_type, eaten_on, items, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, saturated_fat_g, sodium_mg, created_at";
const FOOD_COLUMNS =
  "id, name, serving_name, serving_grams, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, saturated_fat_g, sodium_mg, source, barcode, said";

/** Null when onboarding isn't done. */
export async function fetchProfile(supabase: SupabaseClient): Promise<Profile | null> {
  const { data, error } = await supabase.from("profile").select(PROFILE_COLUMNS).maybeSingle();
  if (error) throw new Error(`Could not load your profile: ${error.message}`);
  return data as Profile | null;
}

export const fetchMeals = (supabase: SupabaseClient) =>
  allRows<StoredMeal>("meals", (start, end) =>
    supabase.from("meals").select(MEAL_COLUMNS).order("eaten_on").order("created_at").order("id").range(start, end)
  );

/** Saved foods, by name. */
export const fetchFoods = (supabase: SupabaseClient) =>
  allRows<Food>("saved foods", (start, end) =>
    supabase.from("foods").select(FOOD_COLUMNS).order("name").order("id").range(start, end)
  );

export const fetchWeighIns = (supabase: SupabaseClient) =>
  allRows<WeighIn>("weigh-ins", (start, end) =>
    supabase.from("weigh_ins").select("weighed_on, weight_kg").order("weighed_on").range(start, end)
  );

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
