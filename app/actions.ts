"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { getFoods } from "@/lib/data";
import { longDate, todayIso } from "@/lib/dates";
import { estimateMeals } from "@/lib/gemini";
import { applySavedFood, sumTotals } from "@/lib/nutrition";
import { energySchema, foodSchema, MAX_MEAL_TEXT, mealInputSchema, profileSchema, weighInSchema } from "@/lib/schemas";
import type { FoodInput, MealInput, Profile, WeighInInput } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

type Failure = { ok: false; error: string };
export type Result = { ok: true } | Failure;
export type AnalyzeResult = { ok: true; drafts: MealInput[] } | Failure;

const SIGNED_OUT: Failure = { ok: false, error: "You're signed out. Open the login page in another tab, sign in, then try again here." };
const fail = (error: string): Failure => ({ ok: false, error });
const invalid = (error: z.ZodError) => fail(error.issues[0].message);

async function signedIn() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims ? { supabase, userId: data.claims.sub } : null;
}

const refreshEverything = () => revalidatePath("/", "layout");

/** Returns one draft per meal described, to review. Saves nothing. */
export async function analyzeMeal(text: string): Promise<AnalyzeResult> {
  if (!(await signedIn())) return SIGNED_OUT;
  const parsed = z.string().trim().min(1).max(MAX_MEAL_TEXT).safeParse(text);
  if (!parsed.success) return fail(`Describe what you ate in 1 to ${MAX_MEAL_TEXT} characters.`);

  try {
    const foods = await getFoods();
    const analysis = await estimateMeals(parsed.data, foods);
    const meals = analysis.meals.filter((meal) => meal.items.length > 0);
    if (!analysis.is_food || meals.length === 0) {
      return fail("That doesn't look like food or drink. Describe what you ate and try again.");
    }
    const today = todayIso();
    const future = meals.find((meal) => meal.eaten_on > today);
    if (future) {
      return fail(`That reads as ${longDate(future.eaten_on)}, which is in the future. Log it once you've eaten it.`);
    }
    return {
      ok: true,
      drafts: meals.map((meal) => ({
        ...meal,
        items: meal.items.map((item) => applySavedFood(item, foods)),
        title: meal.title.trim() || "Meal",
        raw_text: parsed.data,
      })),
    };
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Something went wrong. Try again.");
  }
}

/**
 * Updates the meal when the input has an id, creates one otherwise. Totals always come from the items.
 * A new meal can bring its own id, so sending it again after a lost answer doesn't log it twice.
 */
export async function saveMeal(input: MealInput, newId?: string): Promise<Result> {
  const session = await signedIn();
  if (!session) return SIGNED_OUT;
  const parsed = mealInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  if (newId !== undefined && !z.uuid().safeParse(newId).success) return fail("Couldn't save the meal. Try again.");

  const { id, ...meal } = parsed.data;
  const row = { ...meal, ...sumTotals(meal.items) };
  const meals = session.supabase.from("meals");
  const { data, error } = id
    ? await meals.update(row).eq("id", id).select("id")
    : newId
      ? await meals.upsert({ ...row, id: newId, user_id: session.userId }).select("id")
      : await meals.insert({ ...row, user_id: session.userId }).select("id");
  if (error) return fail(`Couldn't save the meal: ${error.message}`);
  if (data.length === 0) return fail("That meal no longer exists.");
  refreshEverything();
  return { ok: true };
}

export async function deleteMeal(id: string): Promise<Result> {
  const session = await signedIn();
  if (!session) return SIGNED_OUT;
  const { error } = await session.supabase.from("meals").delete().eq("id", id);
  if (error) return fail(`Couldn't delete the meal: ${error.message}`);
  refreshEverything();
  return { ok: true };
}

/** Creates a saved food, or updates it when it has an id. Meals already logged keep their numbers. */
export async function saveFood(input: FoodInput): Promise<Result> {
  const session = await signedIn();
  if (!session) return SIGNED_OUT;
  const parsed = foodSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const { id, ...food } = parsed.data;
  const table = session.supabase.from("foods");
  const { data, error } = id
    ? await table.update(food).eq("id", id).select("id")
    : await table.insert({ ...food, user_id: session.userId }).select("id");
  if (error?.code === "23505") return fail(`You already have a food called "${food.name}".`);
  if (error) return fail(`Couldn't save the food: ${error.message}`);
  if (data.length === 0) return fail("That food no longer exists.");
  refreshEverything();
  return { ok: true };
}

export async function deleteFood(id: string): Promise<Result> {
  const session = await signedIn();
  if (!session) return SIGNED_OUT;
  const { error } = await session.supabase.from("foods").delete().eq("id", id);
  if (error) return fail(`Couldn't delete the food: ${error.message}`);
  refreshEverything();
  return { ok: true };
}

/** One weigh-in per date: saving a date again overwrites it. */
export async function saveWeighIn(input: WeighInInput): Promise<Result> {
  const session = await signedIn();
  if (!session) return SIGNED_OUT;
  const parsed = weighInSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const { id, ...entry } = parsed.data;
  const weighIns = session.supabase.from("weigh_ins");
  const { data, error } = await weighIns
    .upsert({ ...entry, user_id: session.userId }, { onConflict: "user_id,weighed_on" })
    .select("id")
    .single();
  if (error) return fail(`Couldn't save the weight: ${error.message}`);
  if (id && id !== data.id) {
    // The date was changed, so the entry now lives under the new date.
    const { error: removeError } = await session.supabase.from("weigh_ins").delete().eq("id", id);
    if (removeError) return fail(`Saved the new date, but couldn't remove the old one: ${removeError.message}`);
  }
  refreshEverything();
  return { ok: true };
}

export async function deleteWeighIn(id: string): Promise<Result> {
  const session = await signedIn();
  if (!session) return SIGNED_OUT;
  const { error } = await session.supabase.from("weigh_ins").delete().eq("id", id);
  if (error) return fail(`Couldn't delete the weigh-in: ${error.message}`);
  refreshEverything();
  return { ok: true };
}

/** End of onboarding: saves the plan and the first weigh-in. */
export async function createProfile(input: Profile): Promise<Result> {
  const session = await signedIn();
  if (!session) return SIGNED_OUT;
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const { supabase, userId } = session;
  // The weigh-in goes first: if the profile then fails, a retry repeats it safely.
  const { error: weighInError } = await supabase
    .from("weigh_ins")
    .upsert(
      { user_id: userId, weighed_on: parsed.data.start_date, weight_kg: parsed.data.start_weight_kg },
      { onConflict: "user_id,weighed_on" }
    );
  if (weighInError) return fail(`Couldn't save your weight: ${weighInError.message}`);
  const { error } = await supabase.from("profile").upsert({ ...parsed.data, user_id: userId });
  if (error) return fail(`Couldn't save your plan: ${error.message}`);
  refreshEverything();
  redirect("/");
}

export async function updateProfile(input: Profile): Promise<Result> {
  const session = await signedIn();
  if (!session) return SIGNED_OUT;
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const { error } = await session.supabase.from("profile").update(parsed.data).eq("user_id", session.userId);
  if (error) return fail(`Couldn't save your plan: ${error.message}`);
  refreshEverything();
  return { ok: true };
}

/** From the maintenance check on Progress. */
export async function updateMaintenance(maintenance: number): Promise<Result> {
  const session = await signedIn();
  if (!session) return SIGNED_OUT;
  const profile = session.supabase.from("profile");
  const { data, error } = await profile.select("deficit_calories").single();
  if (error) return fail(`Couldn't read your plan: ${error.message}`);
  const parsed = energySchema.safeParse({ maintenance_calories: maintenance, ...data });
  if (!parsed.success) return invalid(parsed.error);

  const { error: saveError } = await session.supabase
    .from("profile")
    .update({ maintenance_calories: parsed.data.maintenance_calories })
    .eq("user_id", session.userId);
  if (saveError) return fail(`Couldn't save your maintenance: ${saveError.message}`);
  refreshEverything();
  return { ok: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
