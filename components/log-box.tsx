"use client";

import { Suspense, use, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { analyzeMeal, deleteMeal, saveMeal } from "@/app/actions";
import { addDays, mealTypeAt, shortDate, todayIso } from "@/lib/dates";
import { num } from "@/lib/format";
import { mealAgain, sumTotals, type RecentMeal } from "@/lib/nutrition";
import { indexFoods, quickLog, type FoodIndex, type KnownFood } from "@/lib/quick-log";
import { MAX_MEAL_TEXT, type MealInput } from "@/lib/schemas";
import { Problem } from "./field";
import { MealEditor } from "./meal-editor";
import { SavedElsewhere } from "./saved-elsewhere";
import { Segments } from "./segments";
import { Button } from "./ui/button";

const DAYS = ["Today", "Yesterday"] as const;

/** Where meals waiting for review go, under the day's picture. The box itself is too narrow for them. */
export const REVIEW_ID = "meals-to-review";

type Draft = { id: number; meal: MealInput; again?: boolean };

export function LogBox({
  viewedDate,
  today,
  recent,
  known,
}: {
  viewedDate: string;
  today: string;
  recent: Promise<RecentMeal[]>;
  known: Promise<KnownFood[]>;
}) {
  const [text, setText] = useState("");
  const [day, setDay] = useState<(typeof DAYS)[number]>("Today");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [reviewCount, setReviewCount] = useState(0);
  const [doing, setDoing] = useState<"logging" | "undoing" | "asking AI" | null>(null);
  const busy = doing !== null;
  const [problem, setProblem] = useState("");
  const [savedOn, setSavedOn] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: string; text: string } | null>(null);
  const foods = useFoodIndex(known);

  const reviewing = drafts.length > 0;
  const review = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!reviewing) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    review.current?.scrollIntoView({
      block: "start",
      behavior: still ? "auto" : "smooth",
    });
    review.current?.focus({ preventScroll: true });
  }, [reviewing]);
  // Null when it takes AI to understand the text.
  const quick = useMemo(() => {
    if (!foods || !text.trim()) return null;
    const now = todayIso();
    const meal = quickLog(text, foods, { today: now, mealType: mealTypeAt() });
    return meal && day === "Yesterday" ? { ...meal, eaten_on: addDays(now, -1) } : meal;
  }, [foods, text, day]);

  function clearStatus() {
    setProblem("");
    setSavedOn(null);
    setUndo(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (quick) logQuick(quick);
    else analyze();
  }

  async function logQuick(meal: MealInput) {
    if (busy || reviewing) return;
    setDoing("logging");
    clearStatus();
    try {
      const result = await saveMeal(meal);
      if (result.ok) {
        setText("");
        setSavedOn(meal.eaten_on);
        setUndo({ id: result.id, text });
      } else setProblem(result.error);
    } catch {
      setProblem("Couldn't reach the server. Your text is still here.");
    }
    setDoing(null);
  }

  async function undoQuick({ id, text: typed }: { id: string; text: string }) {
    if (busy) return;
    setDoing("undoing");
    setProblem("");
    try {
      const result = await deleteMeal(id);
      if (result.ok) {
        clearStatus();
        // Anything typed since then stays.
        setText((current) => current || typed);
      } else setProblem(result.error);
    } catch {
      setProblem("Couldn't reach the server. The meal is still logged.");
    }
    setDoing(null);
  }

  async function analyze() {
    if (busy || reviewing || !text.trim()) return;
    setDoing("asking AI");
    clearStatus();
    try {
      const result = await analyzeMeal(text);
      // On "Today" the text can still name another day, such as "Monday's lunch".
      if (result.ok) {
        const yesterday = addDays(todayIso(), -1);
        setDrafts(
          result.drafts.map((meal, id) => ({
            id,
            meal: day === "Yesterday" ? { ...meal, eaten_on: yesterday } : meal,
          }))
        );
        setReviewCount(result.drafts.length);
      } else setProblem(result.error);
    } catch {
      setProblem("Couldn't reach the server. Your text is still here.");
    }
    setDoing(null);
  }

  function logAgain(meal: RecentMeal) {
    clearStatus();
    setDrafts([
      {
        id: 0,
        meal: mealAgain(meal, day === "Yesterday" ? addDays(today, -1) : today),
        again: true,
      },
    ]);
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

  return (
    <>
      <div className="rounded-[1.75rem] bg-card p-5 sm:p-6 lg:shadow-[0_24px_60px_-24px_oklch(0.25_0.08_27/0.45)]">
        <form onSubmit={submit}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <label htmlFor="meal-text" className="display text-2xl leading-tight">
              What did you eat?
            </label>
            <fieldset
              disabled={busy || reviewing}
              className="w-full rounded-full bg-fill p-1 transition-opacity disabled:opacity-50 sm:w-52"
            >
              <legend className="sr-only">Day you ate it</legend>
              <Segments
                active={DAYS.indexOf(day)}
                count={DAYS.length}
                highlight="bg-popover shadow-[0_1px_2px_oklch(0_0_0/0.1)]"
              >
                {DAYS.map((name) => (
                  <label
                    key={name}
                    className="relative rounded-full py-1.5 text-center text-[0.9375rem] font-medium text-soft transition-colors duration-150 hover:text-ink has-checked:font-semibold has-checked:text-ink has-disabled:hover:text-soft has-checked:has-disabled:hover:text-ink has-disabled:cursor-default has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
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
            className="field block h-auto min-h-24 resize-y rounded-2xl px-4 py-3 text-lg leading-snug read-only:resize-none read-only:text-soft read-only:hover:border-input"
            rows={3}
            maxLength={MAX_MEAL_TEXT}
            placeholder="2 rotis, a katori of dal, salad and a glass of buttermilk"
            value={text}
            readOnly={busy || reviewing}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) submit(event);
            }}
          />
          {quick && !reviewing && <QuickPreview meal={quick} today={today} />}
          {!reviewing && (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button type="submit" disabled={busy || !text.trim()}>
                {doing === "asking AI"
                  ? "Working it out…"
                  : doing === "logging"
                    ? "Logging…"
                    : quick
                      ? `Log ${num(sumTotals(quick.items).calories)} kcal`
                      : problem
                        ? "Try again"
                        : "Work it out"}
              </Button>
              {quick && !busy && (
                <>
                  <Button
                    variant="link"
                    size="text"
                    onClick={() => {
                      clearStatus();
                      setDrafts([{ id: 0, meal: quick }]);
                      setReviewCount(1);
                    }}
                  >
                    Edit first
                  </Button>
                  <Button variant="link" size="text" onClick={analyze}>
                    Use AI
                  </Button>
                </>
              )}
              <p role="status" className="text-sm text-soft">
                {doing === "undoing" ? (
                  "Undoing…"
                ) : doing === "logging" ? null : busy ? (
                  "Estimating each food. Usually a few seconds, up to a minute or two when Gemini is busy."
                ) : savedOn && savedOn !== viewedDate ? (
                  <SavedElsewhere date={savedOn} today={today} />
                ) : savedOn ? (
                  "Saved"
                ) : quick ? null : (
                  <span className="hidden items-center gap-1 sm:flex">
                    <kbd className="keycap">Cmd or Ctrl</kbd>
                    <kbd className="keycap">Enter</kbd>
                  </span>
                )}
              </p>
              {undo && !busy && (
                <Button variant="link" size="text" onClick={() => undoQuick(undo)}>
                  Undo
                </Button>
              )}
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
      {reviewing &&
        createPortal(
          <div ref={review} tabIndex={-1} className="wrap scroll-mt-24 space-y-5 pt-8 outline-none">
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
          </div>,
          document.getElementById(REVIEW_ID)!
        )}
    </>
  );
}

/** Null until the foods arrive. Text sent before that goes to Gemini, as it does for unknown foods. */
function useFoodIndex(known: Promise<KnownFood[]>): FoodIndex | null {
  const [index, setIndex] = useState<FoodIndex | null>(null);
  useEffect(() => {
    let current = true;
    known.then(
      (list) => current && setIndex(indexFoods(list)),
      () => {}
    );
    return () => {
      current = false;
    };
  }, [known]);
  return index;
}

/** What the text was read as, so a wrong match is easy to spot before logging it. */
function QuickPreview({ meal, today }: { meal: MealInput; today: string }) {
  const totals = sumTotals(meal.items);
  return (
    <div className="mt-3 rounded-2xl bg-fill px-4">
      <ul>
        {meal.items.map((item, i) => (
          <li key={i} className="border-b py-2.5">
            <div className="flex items-baseline justify-between gap-4">
              <span className="min-w-0 break-words">
                <span className="font-medium">{item.name}</span>{" "}
                <span className="text-sm text-soft">{item.quantity}</span>
              </span>
              <span className="shrink-0">{num(item.calories)} kcal</span>
            </div>
            <p className="text-sm break-words text-soft">{item.assumption}</p>
          </li>
        ))}
      </ul>
      <p className="py-2.5 text-sm text-soft">
        <span className="capitalize">{meal.meal_type}</span>
        {meal.eaten_on !== today && `, ${shortDate(meal.eaten_on)}`}. Protein {num(totals.protein_g)} g, carbs{" "}
        {num(totals.carbs_g)} g, fat {num(totals.fat_g)} g
      </p>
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
