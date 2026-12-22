"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { analyzeMeal, saveMeal } from "@/app/actions";
import { shortDate } from "@/lib/dates";
import { MAX_MEAL_TEXT, type MealInput } from "@/lib/schemas";
import { Problem } from "./field";
import { MealEditor } from "./meal-editor";
import { Button } from "./ui/button";

export function LogBox({ viewedDate, today }: { viewedDate: string; today: string }) {
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<MealInput | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [savedOn, setSavedOn] = useState<string | null>(null);

  async function analyze(event?: FormEvent) {
    event?.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    setProblem("");
    setSavedOn(null);
    try {
      const result = await analyzeMeal(text);
      if (result.ok) setDraft(result.draft);
      else setProblem(result.error);
    } catch {
      setProblem("Couldn't reach the server. Your text is still here.");
    }
    setBusy(false);
  }

  async function save(meal: MealInput) {
    const result = await saveMeal(meal);
    if (result.ok) {
      setDraft(null);
      setText("");
      setSavedOn(meal.eaten_on);
    }
    return result;
  }

  return (
    <div className="space-y-5">
      <form onSubmit={analyze} className="surface">
        <label htmlFor="meal-text" className="display mb-3 block text-2xl leading-tight">
          What did you eat?
        </label>
        <textarea
          id="meal-text"
          className="field block h-auto min-h-24 resize-y px-4 py-3 text-lg leading-snug"
          rows={3}
          maxLength={MAX_MEAL_TEXT}
          placeholder="2 rotis, a katori of dal, salad and a glass of buttermilk"
          value={text}
          readOnly={busy || draft !== null}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) analyze(event);
          }}
        />
        {!draft && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="submit" disabled={busy || !text.trim()}>
              {busy ? "Working it out…" : problem ? "Try again" : "Work it out"}
            </Button>
            <p role="status" className="text-sm text-soft">
              {busy ? (
                "Estimating each food. Usually a few seconds, up to a minute or two when Gemini is busy."
              ) : savedOn && savedOn !== viewedDate ? (
                <>
                  Saved to {shortDate(savedOn)}.{" "}
                  <Link className="underline" href={savedOn === today ? "/" : `/?date=${savedOn}`}>
                    See that day
                  </Link>
                </>
              ) : savedOn ? (
                "Saved"
              ) : (
                <span className="hidden items-center gap-1 sm:flex">
                  <kbd className="keycap">Cmd or Ctrl</kbd>
                  <kbd className="keycap">Enter</kbd>
                </span>
              )}
            </p>
          </div>
        )}
        <div className="has-[p]:mt-3 [&>*]:mb-0">
          <Problem>{problem}</Problem>
        </div>
      </form>
      {draft && (
        <MealEditor
          className="surface motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-97 motion-safe:slide-in-from-top-3 origin-top duration-350 ease-fluid"
          meal={draft}
          today={today}
          heading="Review before saving"
          discardLabel="Discard"
          onSave={save}
          onDiscard={() => setDraft(null)}
        />
      )}
    </div>
  );
}
