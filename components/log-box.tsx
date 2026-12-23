"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { analyzeMeal, saveMeal } from "@/app/actions";
import { addDays, shortDate, todayIso } from "@/lib/dates";
import { MAX_MEAL_TEXT, type MealInput } from "@/lib/schemas";
import { Problem } from "./field";
import { MealEditor } from "./meal-editor";
import { Segments } from "./segments";
import { Button } from "./ui/button";

const DAYS = ["Today", "Yesterday"] as const;

type Draft = { id: number; meal: MealInput };

export function LogBox({ viewedDate, today }: { viewedDate: string; today: string }) {
  const [text, setText] = useState("");
  const [day, setDay] = useState<(typeof DAYS)[number]>("Today");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [reviewCount, setReviewCount] = useState(0);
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
      // On "Today" the text can still name another day, such as "Monday's lunch".
      if (result.ok) {
        const yesterday = addDays(todayIso(), -1);
        setDrafts(
          result.drafts.map((meal, id) => ({ id, meal: day === "Yesterday" ? { ...meal, eaten_on: yesterday } : meal }))
        );
        setReviewCount(result.drafts.length);
      } else setProblem(result.error);
    } catch {
      setProblem("Couldn't reach the server. Your text is still here.");
    }
    setBusy(false);
  }

  const removeDraft = (id: number) => setDrafts((current) => current.filter((draft) => draft.id !== id));

  async function save(id: number, meal: MealInput) {
    const result = await saveMeal(meal);
    if (result.ok) {
      removeDraft(id);
      // The text is locked until every draft is dealt with, so this can't lose a meal still in review.
      setText("");
      setSavedOn(meal.eaten_on);
    }
    return result;
  }

  const reviewing = drafts.length > 0;

  return (
    <div className="space-y-5">
      <form onSubmit={analyze} className="surface">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <label htmlFor="meal-text" className="display text-2xl leading-tight">
            What did you eat?
          </label>
          <fieldset
            disabled={busy || reviewing}
            className="w-full rounded-[0.875rem] bg-fill p-1 transition-opacity disabled:opacity-50 sm:w-56"
          >
            <legend className="sr-only">Day you ate it</legend>
            <Segments active={DAYS.indexOf(day)} count={DAYS.length} highlight="bg-popover shadow-[0_1px_2px_oklch(0_0_0/0.1)]">
              {DAYS.map((name) => (
                <label
                  key={name}
                  className="relative rounded-control py-1.5 text-center text-[0.9375rem] font-medium has-checked:font-semibold has-disabled:cursor-default has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
                >
                  <input
                    type="radio"
                    name="meal-day"
                    className="sr-only"
                    checked={day === name}
                    onChange={() => setDay(name)}
                  />
                  {name}
                </label>
              ))}
            </Segments>
          </fieldset>
        </div>
        <textarea
          id="meal-text"
          className="field block h-auto min-h-24 resize-y px-4 py-3 text-lg leading-snug"
          rows={3}
          maxLength={MAX_MEAL_TEXT}
          placeholder="2 rotis, a katori of dal, salad and a glass of buttermilk"
          value={text}
          readOnly={busy || reviewing}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) analyze(event);
          }}
        />
        {!reviewing && (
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
      {drafts.map(({ id, meal }) => (
        <MealEditor
          key={id}
          className="surface motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-97 motion-safe:slide-in-from-top-3 origin-top duration-350 ease-fluid"
          meal={meal}
          today={today}
          heading={
            reviewCount > 1 ? `Meal ${id + 1} of ${reviewCount}. Review and save each one.` : "Review before saving"
          }
          discardLabel="Discard"
          onSave={(edited) => save(id, edited)}
          onDiscard={() => removeDraft(id)}
        />
      ))}
    </div>
  );
}
