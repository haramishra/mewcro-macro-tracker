import { getToken } from "@clerk/nextjs";
import type { MealInput } from "./schemas";

export type AnalyzeResult = { ok: true; drafts: MealInput[] } | { ok: false; error: string };

/** Reads the text with AI, so it needs a connection. Throws when the server can't be reached. */
export async function analyzeMeal(text: string): Promise<AnalyzeResult> {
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
