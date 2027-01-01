import { auth } from "@clerk/nextjs/server";
import * as z from "zod";
import type { AnalyzeResult } from "@/lib/analyze";
import { longDate, todayIso } from "@/lib/dates";
import { estimateMeals } from "@/lib/gemini";
import { applySavedFood } from "@/lib/nutrition";
import { MAX_MEAL_TEXT } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { fetchFoods } from "@/lib/tables";

/**
 * Returns one draft per meal described, to review. Saves nothing. A route and not a server action,
 * because the app opens from this device's cache, and an action from an older version can't be called.
 */
export async function POST(request: Request) {
  return Response.json(await analyze(await request.json().catch(() => null)));
}

const fail = (error: string, notFood = false): AnalyzeResult => ({ ok: false, error, notFood });

async function analyze(body: unknown): Promise<AnalyzeResult> {
  const { userId } = await auth();
  if (!userId) return fail("You're signed out. Open the login page in another tab, sign in, then try again here.");
  const parsed = z.object({ text: z.string().trim().min(1).max(MAX_MEAL_TEXT) }).safeParse(body);
  if (!parsed.success) return fail(`Describe what you ate in 1 to ${MAX_MEAL_TEXT} characters.`);
  const { text } = parsed.data;

  try {
    // Foods that came from a meal are estimates too, and the device has matched them already. Sending them all would only cost more.
    const foods = (await fetchFoods(createClient())).filter((food) => food.source !== "meal");
    const analysis = await estimateMeals(text, foods);
    const meals = analysis.meals.filter((meal) => meal.items.length > 0);
    if (!analysis.is_food || meals.length === 0) {
      return fail("That doesn't look like food or drink. Describe what you ate and try again.", true);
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
        raw_text: text,
      })),
    };
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Something went wrong. Try again.");
  }
}
