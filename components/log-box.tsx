"use client";

import { PencilLine } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { readMeal } from "@/lib/analyze";
import { addDays, mealTypeAt, shortDate, todayIso } from "@/lib/dates";
import { num } from "@/lib/format";
import { deleteMeal, saveMeal } from "@/lib/local/actions";
import { newId } from "@/lib/local/store";
import { itemToMeal, mealAgain, sumTotals, type RecentMeal } from "@/lib/nutrition";
import { quickLog, splitLog, type FoodIndex, type SplitLog } from "@/lib/quick-log";
import { MAX_MEAL_TEXT, type Item, type MealInput } from "@/lib/schemas";
import { Problem } from "./field";
import { MealEditor } from "./meal-editor";
import { SavedElsewhere } from "./saved-elsewhere";
import { ScanFood } from "./scan-food";
import { Segments } from "./segments";
import { Button } from "./ui/button";

/** How many recent meals show at once. Typing finds the others. */
const RECENT_SHOWN = 3;

/** Where meals waiting for review go, under the day's picture. The box itself is too narrow for them. */
export const REVIEW_ID = "meals-to-review";

/**
 * `id` becomes the meal's. `position` is among the meals read from `typed`. A meal that didn't come from
 * the text has a `heading` instead.
 */
type Draft = { id: string; meal: MealInput } & (
  | { typed: string; position: number }
  | { typed?: undefined; heading: string; byHand?: boolean }
);
type Undo = { mealId: string; title: string; text: string };

/** Meals are logged to the day on screen, so the day here and the page can't disagree. */
export function LogBox({
  viewedDate,
  today,
  onDay,
  recent,
  foods,
}: {
  viewedDate: string;
  today: string;
  /** Shows another day. */
  onDay: (date: string) => void;
  recent: RecentMeal[];
  foods: FoodIndex;
}) {
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [reviewCount, setReviewCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [savedOn, setSavedOn] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);

  const reviewing = drafts.length > 0;
  const locked = busy || reviewing;
  const review = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!reviewing) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    review.current?.scrollIntoView({
      block: "start",
      behavior: still ? "auto" : "smooth",
    });
    // A food to enter by hand has the cursor in its name already.
    if (!review.current?.contains(document.activeElement)) review.current?.focus({ preventScroll: true });
  }, [reviewing]);
  const isToday = viewedDate === today;
  const yesterday = addDays(today, -1);
  const days = [
    { date: today, name: "Today" },
    { date: yesterday, name: "Yesterday" },
    // An older day that was opened from the page.
    ...(isToday || viewedDate === yesterday ? [] : [{ date: viewedDate, name: shortDate(viewedDate) }]),
  ];
  // Null when it takes AI to understand the text.
  const quick = useMemo(() => {
    if (!text.trim()) return null;
    const meal = quickLog(text, foods, { today: todayIso(), mealType: mealTypeAt() });
    return meal && !isToday ? { ...meal, eaten_on: viewedDate } : meal;
  }, [foods, text, isToday, viewedDate]);
  // The foods that don't need AI, when others in the text do.
  const split = useMemo(() => (quick || !text.trim() ? null : splitLog(text, foods, todayIso())), [foods, text, quick]);
  const found = useMemo(() => findRecent(recent, text), [recent, text]);

  function clearStatus() {
    setProblem("");
    setSavedOn(null);
    setUndo(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (quick) logQuick(quick, text);
    else analyze(split);
  }

  /** `typed` is the text it was read from or found with. A scanned food has none, and leaves the text alone. */
  async function logQuick(meal: MealInput, typed = "") {
    if (busy || reviewing) return;
    const id = newId();
    clearStatus();
    if (typed) setText("");
    const result = await saveMeal(meal, id);
    if (result.ok) {
      setSavedOn(meal.eaten_on);
      setUndo({ mealId: id, title: meal.title, text: typed });
    } else {
      // Anything typed since then stays, so the message says which meal it was.
      setText((current) => current || typed);
      setProblem(`"${meal.title}" isn't logged. ${result.error}`);
    }
  }

  async function undoQuick(undone: Undo) {
    if (busy) return;
    clearStatus();
    const result = await deleteMeal(undone.mealId);
    // Anything typed since then stays.
    if (result.ok) return setText((current) => current || undone.text);
    setProblem(result.error);
    setUndo(undone);
  }

  /** Without `known`, AI reads all of the text. */
  async function analyze(known: SplitLog | null = null) {
    if (busy || reviewing || !text.trim()) return;
    setBusy(true);
    clearStatus();
    try {
      const result = await readMeal(text, known, { today: todayIso(), mealType: mealTypeAt() });
      // On "Today" the text can still name another day, such as "Monday's lunch".
      if (result.ok) {
        const read = result.drafts.map((meal, position) => ({
          id: newId(),
          position,
          typed: text,
          meal: isToday ? meal : { ...meal, eaten_on: viewedDate },
        }));
        setDrafts(read);
        setReviewCount(result.drafts.length);
        setProblem(result.problem ?? "");
      } else setProblem(result.error);
    } catch {
      setProblem("Couldn't reach the server. Your text is still here.");
    }
    setBusy(false);
  }

  // The clock, not `today`, which can be a moment behind it after midnight.
  const chosenDate = () => (isToday ? todayIso() : viewedDate);

  /** Opens a meal that didn't come from the text. */
  function open(heading: string, meal: MealInput, byHand = false) {
    clearStatus();
    setDrafts([{ id: newId(), heading, meal, byHand }]);
  }
  const enterByHand = () =>
    open("Enter by hand", { title: "", raw_text: "", meal_type: mealTypeAt(), eaten_on: chosenDate(), items: [] }, true);
  const scannedMeal = (item: Item) => itemToMeal(item, mealTypeAt(), chosenDate());

  const removeDraft = (id: string) => setDrafts((current) => current.filter((draft) => draft.id !== id));

  /** The draft closes once it's saved. Until then the editor shows what is wrong. */
  async function save({ id, typed }: Draft, meal: MealInput) {
    const result = await saveMeal(meal, id);
    if (!result.ok) return result;
    clearStatus();
    removeDraft(id);
    // The text is locked until every draft is dealt with, so this can't lose a meal still in review.
    // Other meals didn't come from the text, so anything typed stays.
    if (typed !== undefined) setText((current) => (current === typed ? "" : current));
    setSavedOn(meal.eaten_on);
    return result;
  }

  return (
    <>
      <div className="rounded-[1.75rem] bg-card p-5 sm:p-6 lg:shadow-[0_24px_60px_-24px_oklch(0.25_0.08_27/0.45)]">
        <form onSubmit={submit}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <label htmlFor="meal-text" className="display text-2xl leading-tight">
              What did you eat?
            </label>
            <fieldset
              disabled={locked}
              className={`w-full rounded-full bg-fill p-1 transition-opacity disabled:opacity-50 ${days.length === 2 ? "sm:w-48" : ""}`}
            >
              <legend className="sr-only">Day you ate it</legend>
              <Segments
                active={days.findIndex(({ date }) => date === viewedDate)}
                count={days.length}
                highlight="bg-popover shadow-[0_1px_2px_oklch(0_0_0/0.1)]"
              >
                {days.map(({ date, name }) => (
                  <label
                    key={date}
                    className="relative rounded-full py-1.5 text-center text-[0.9375rem] font-medium text-soft transition-colors duration-150 hover:text-ink has-checked:font-semibold has-checked:text-ink has-disabled:hover:text-soft has-checked:has-disabled:hover:text-ink has-disabled:cursor-default has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
                  >
                    <input
                      type="radio"
                      name="meal-day"
                      className="sr-only"
                      checked={date === viewedDate}
                      onChange={() => onDay(date)}
                    />
                    {name}
                  </label>
                ))}
              </Segments>
            </fieldset>
          </div>

          <div className="rounded-3xl border border-input bg-fill transition-colors duration-150 hover:border-ink/25 has-[textarea:focus-visible]:border-ink has-[textarea:focus-visible]:outline has-[textarea:focus-visible]:outline-ink contrast-more:border-ink">
            <textarea
              id="meal-text"
              className="block field-sizing-content max-h-60 min-h-20 w-full resize-none bg-transparent px-4 pt-3.5 pb-1 text-lg leading-snug outline-none placeholder:text-soft read-only:text-soft"
              rows={2}
              maxLength={MAX_MEAL_TEXT}
              placeholder="2 rotis, a katori of dal and salad"
              aria-keyshortcuts="Meta+Enter Control+Enter"
              value={text}
              readOnly={locked}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) submit(event);
              }}
            />
            {quick && !locked && (
              <QuickPreview
                meal={quick}
                today={today}
                onEdit={() => {
                  clearStatus();
                  setDrafts([{ id: newId(), position: 0, typed: text, meal: quick }]);
                  setReviewCount(1);
                }}
                onAskAi={() => analyze()}
              />
            )}
            {split && !locked && <SplitPreview split={split} onAskAi={() => analyze()} />}
            <div className="flex items-center justify-between gap-3 p-2">
              <ScanFood
                iconOnly
                disabled={locked}
                addLabel={(item) => `Log ${num(item.calories)} kcal`}
                onAdd={(item) => logQuick(scannedMeal(item))}
                onEdit={(item) => open("Review before saving", scannedMeal(item))}
                onByHand={enterByHand}
              />
              <Button type="submit" className="h-11 px-5" disabled={locked || !text.trim()}>
                {busy
                  ? "Working it out…"
                  : quick
                    ? `Log ${num(sumTotals(quick.items).calories)} kcal`
                    : problem
                      ? "Try again"
                      : "Work it out"}
              </Button>
            </div>
          </div>

          {!reviewing && (
            <div className="flex items-center justify-between gap-4 has-[p:not(:empty)]:mt-5">
              <p role="status" className="min-w-0 text-sm text-soft">
                {busy ? (
                  "Estimating each food. Usually a few seconds, up to a minute or two when Gemini is busy."
                ) : savedOn && savedOn !== viewedDate ? (
                  <SavedElsewhere date={savedOn} today={today} />
                ) : undo ? (
                  <span className="block truncate">Logged {undo.title}</span>
                ) : (
                  savedOn && "Saved"
                )}
              </p>
              {undo && !busy && (
                <Button variant="link" size="text" className="-my-2 ml-0" onClick={() => undoQuick(undo)}>
                  Undo
                </Button>
              )}
            </div>
          )}
          <div className="has-[p]:mt-3 [&>*]:mb-0">
            <Problem>{problem}</Problem>
          </div>
        </form>
        {!locked && !quick && (
          <Shortcuts
            meals={found}
            underStatus={savedOn !== null}
            onPick={(meal) => logQuick(mealAgain(meal, chosenDate()), text)}
            onByHand={enterByHand}
          />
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
                foods={foods}
                heading={
                  draft.typed === undefined
                    ? draft.heading
                    : reviewCount > 1
                      ? `Meal ${draft.position + 1} of ${reviewCount}. Review and save each one.`
                      : "Review before saving"
                }
                startByHand={draft.typed === undefined && draft.byHand}
                discardLabel={draft.typed === undefined ? "Cancel" : "Discard"}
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

/** Recent meals with every typed word in their title. All of them when nothing is typed. */
function findRecent(meals: RecentMeal[], text: string): RecentMeal[] {
  const words = text.toLowerCase().split(/[\s,]+/).filter(Boolean);
  return meals
    .filter(({ title }) => words.every((word) => title.toLowerCase().includes(word)))
    .slice(0, RECENT_SHOWN);
}

/** What the text was read as, so a wrong match is easy to spot before logging it. */
function QuickPreview({
  meal,
  today,
  onEdit,
  onAskAi,
}: {
  meal: MealInput;
  today: string;
  onEdit: () => void;
  onAskAi: () => void;
}) {
  const totals = sumTotals(meal.items);
  return (
    <div className="mx-4 border-t motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 duration-250 ease-fluid">
      <ul className="pt-1.5">
        {meal.items.map((item, i) => (
          <li key={i} className="py-1.5">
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
      <p className="pt-1.5 text-sm text-soft">
        <span className="capitalize">{meal.meal_type}</span>
        {meal.eaten_on !== today && `, ${shortDate(meal.eaten_on)}`}. Protein {num(totals.protein_g)} g, carbs{" "}
        {num(totals.carbs_g)} g, fat {num(totals.fat_g)} g
      </p>
      <p className="flex items-center gap-5 text-sm text-soft">
        Not right?
        <Button variant="link" size="text" onClick={onEdit}>
          Edit
        </Button>
        <Button variant="link" size="text" onClick={onAskAi}>
          Ask AI
        </Button>
      </p>
    </div>
  );
}

/** Which foods are known and what is left for AI, so a wrong match is easy to spot. */
function SplitPreview({ split, onAskAi }: { split: SplitLog; onAskAi: () => void }) {
  return (
    <div className="mx-4 border-t pt-3 text-sm text-soft">
      <p className="break-words">
        Already known:{" "}
        <span className="text-ink">{split.items.map((item) => `${item.name} (${item.quantity})`).join(", ")}</span>
      </p>
      <p className="mt-1 break-words">
        For AI: <span className="text-ink">{split.rest}</span>
      </p>
      <p className="flex items-center gap-5">
        Not right?
        <Button variant="link" size="text" onClick={onAskAi}>
          Ask AI about all of it
        </Button>
      </p>
    </div>
  );
}

/** Ways to log without describing the meal. A recent one is logged at once and can be undone. */
function Shortcuts({
  meals,
  underStatus,
  onPick,
  onByHand,
}: {
  meals: RecentMeal[];
  /** The status takes the heading's place, so the rows don't move under a finger that just tapped one. */
  underStatus: boolean;
  onPick: (meal: RecentMeal) => void;
  onByHand: () => void;
}) {
  const id = useId();
  const row =
    "-mx-3 flex min-h-11 w-[calc(100%+1.5rem)] items-center gap-4 rounded-control px-3 py-2 text-left transition-[background-color,scale] duration-150 hover:bg-fill active:scale-[0.985] active:bg-fill-strong motion-reduce:active:scale-100";
  return (
    <div className={underStatus ? "mt-1" : "mt-5"}>
      {meals.length > 0 && (
        <section aria-labelledby={id}>
          <h2 id={id} className={underStatus ? "sr-only" : "mb-1 text-sm font-medium text-soft"}>
            Log again
          </h2>
          <ul>
            {meals.map((meal) => (
              <li key={JSON.stringify([meal.title, ...meal.items.map((item) => item.name)])}>
                <button
                  type="button"
                  className={row}
                  // The second click of a double click would log another meal.
                  onClick={(event) => event.detail < 2 && onPick(meal)}
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{meal.title}</span>
                  <span className="shrink-0 text-soft">{num(meal.calories)} kcal</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button type="button" className={`${row} text-soft hover:text-ink`} onClick={onByHand}>
        <span className="flex-1">Enter by hand</span>
        <PencilLine aria-hidden className="size-4" />
      </button>
    </div>
  );
}
