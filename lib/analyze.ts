import { getToken } from "@clerk/nextjs";
import { joinLog, type SplitLog } from "./quick-log";
import type { MealInput, MealType } from "./schemas";

export type AnalyzeResult = { ok: true; drafts: MealInput[] } | { ok: false; error: string; notFood?: boolean };

/** `problem` is about a part of the text that was left out. */
export type ReadResult = { ok: true; drafts: MealInput[]; problem?: string } | { ok: false; error: string };

/** Reads a meal that takes AI. Foods that are known, from splitLog, keep their own numbers, and only the rest is sent. */
export async function readMeal(text: string, known: SplitLog | null, now: { today: string; mealType: MealType }): Promise<ReadResult> {
  if (!known) return analyzeMeal(text);
  const result = await analyzeMeal(known.rest);
  if (result.ok) return { ok: true, drafts: joinLog(known, result.drafts, text, now) };
  if (!result.notFood) return result;
  return {
    ok: true,
    drafts: joinLog(known, [], text, now),
    problem: `\u201c${known.rest}\u201d doesn't look like food or drink, so it was left out.`,
  };
}

/** Reads the text with AI, so it needs a connection. Throws when the server can't be reached. */
async function analyzeMeal(text: string): Promise<AnalyzeResult> {
  if (!navigator.onLine) {
    return {
      ok: false,
      error: "You're offline, and this one needs AI. Foods you've logged or saved before still work, with an amount such as \u201c2 eggs\u201d.",
    };
  }
  // The session cookie can be out of date when the app has been in the background. This is always fresh.
  const token = await getToken();
  const response = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ text }),
  });
  if (!response.ok) throw new Error(`The server answered ${response.status}`);
  return response.json();
}
