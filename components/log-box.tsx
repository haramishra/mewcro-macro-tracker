"use client";

import { Suspense, use, useId, useState, type FormEvent } from "react";
import { analyzeMeal, saveMeal } from "@/app/actions";
import { addDays, todayIso } from "@/lib/dates";
import { num } from "@/lib/format";
import { mealAgain, type RecentMeal } from "@/lib/nutrition";
import { MAX_MEAL_TEXT, type MealInput } from "@/lib/schemas";
import { Problem } from "./field";
import { MealEditor } from "./meal-editor";
import { SavedElsewhere } from "./saved-elsewhere";
import { Segments } from "./segments";
import { Button } from "./ui/button";

const DAYS = ["Today", "Yesterday"] as const;

type Draft = { id: number; meal: MealInput; again?: boolean };

export function LogBox({
  viewedDate,
  today,
  recent,
}: {
  viewedDate: string;
  today: string;
  recent: Promise<RecentMeal[]>;
}) {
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

  function logAgain(meal: RecentMeal) {
    setProblem("");
    setSavedOn(null);
    setDrafts([{ id: 0, meal: mealAgain(meal, day === "Yesterday" ? addDays(today, -1) : today), again: true }]);
  }

  const removeDraft = (id: number) => setDrafts((current) => current.filter((draft) => draft.id !== id));

  async function save({ id, again }: Draft, meal: MealInput) {
    const result = await saveMeal(meal);
    if (result.ok) {
      removeDraft(id);
      // The text is locked until every draft is dealt with, so this can't lose a meal still in review.
      // A recent meal didn't come from the text, so anything typed stays.
      if (!again) setText("");
      setSavedOn(meal.eaten_on);
    }
    return result;
  }

  const reviewing = drafts.length > 0;

  return (
    <div className="space-y-5">
      <div className="surface">
        <form onSubmit={analyze}>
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
                    className="relative rounded-control py-1.5 text-center text-[0.9375rem] font-medium text-soft transition-colors duration-150 hover:text-ink has-checked:font-semibold has-checked:text-ink has-disabled:hover:text-soft has-checked:has-disabled:hover:text-ink has-disabled:cursor-default has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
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
            className="field block h-auto min-h-24 resize-y px-4 py-3 text-lg leading-snug read-only:resize-none read-only:text-soft read-only:hover:border-input"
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
                  <SavedElsewhere date={savedOn} today={today} />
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
        {!busy && !reviewing && (
          <Suspense fallback={null}>
            <RecentMeals recent={recent} onPick={logAgain} />
          </Suspense>
        )}
      </div>
      {drafts.map((draft) => (
        <MealEditor
          key={draft.id}
          className="surface motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-97 motion-safe:slide-in-from-top-3 origin-top duration-350 ease-fluid"
          meal={draft.meal}
          today={today}
          heading={
            draft.again
              ? "Log again"
              : reviewCount > 1
                ? `Meal ${draft.id + 1} of ${reviewCount}. Review and save each one.`
                : "Review before saving"
          }
          discardLabel={draft.again ? "Cancel" : "Discard"}
          onSave={(edited) => save(draft, edited)}
          onDiscard={() => removeDraft(draft.id)}
        />
      ))}
    </div>
  );
}

function RecentMeals({ recent, onPick }: { recent: Promise<RecentMeal[]>; onPick: (meal: RecentMeal) => void }) {
  const id = useId();
  const meals = use(recent);
  if (meals.length === 0) return null;
  return (
    <section aria-labelledby={id} className="mt-5 border-t pt-4">
      <h2 id={id} className="mb-3 text-sm font-medium text-soft">
        Log a recent meal
      </h2>
      {/* One row to swipe on phones, so the day's numbers stay close to the top. */}
      <ul className="flex gap-2 max-sm:-mx-5 max-sm:-my-1 max-sm:overflow-x-auto max-sm:px-5 max-sm:py-1 max-sm:[scrollbar-width:none] sm:flex-wrap">
        {meals.map((meal, i) => (
          <li key={i} className="max-w-full max-sm:max-w-72 max-sm:shrink-0">
            <Button size="sm" variant="outline" className="max-w-full gap-2" onClick={() => onPick(meal)}>
              <span className="truncate">{meal.title}</span>
              <span className="font-normal text-soft">{num(meal.calories)} kcal</span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
