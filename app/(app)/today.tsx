"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { GapField } from "@/components/gap-field";
import { HereLink } from "@/components/here-link";
import { LogBox, REVIEW_ID } from "@/components/log-box";
import { LogWeight } from "@/components/log-weight";
import { MacroHistory } from "@/components/macro-history";
import { MealList } from "@/components/meal-list";
import { Bar, MacroPanel } from "@/components/nutrition-label";
import { useData, useStaples, useToday } from "@/components/use-data";
import { WeekStrip } from "@/components/week-strip";
import { addDays, dateRange, formatDate, isIsoDate, shortDate, todayIso } from "@/lib/dates";
import { WEIGHT_TRACKING } from "@/lib/features";
import { num } from "@/lib/format";
import { knownFoods } from "@/lib/known-foods";
import type { Data } from "@/lib/local/store";
import { groupByDay, recentMeals, sumTotals } from "@/lib/nutrition";
import { currentTrend, goalProgress } from "@/lib/progress";

export function Today() {
  const data = useData();
  // Before the day is known nothing has been eaten, so the picture is all red.
  if (!data) {
    return <div role="status" aria-label="Loading" className="h-[26rem] bg-primary lg:h-[max(38rem,min(100svh-10rem,46rem))]" />;
  }
  return <Day data={data} />;
}

/** How many different recent meals typing can find. */
const RECENT_SEARCHED = 40;

/** Changes the day without moving the page, since the control for it is in view. */
const showDay = (date: string) => window.history.pushState(null, "", date === todayIso() ? "/" : `/?date=${date}`);

function Day({ data: { profile, meals, foods, weighIns } }: { data: Data }) {
  const today = useToday();
  const staples = useStaples();
  const asked = useSearchParams().get("date");
  const date = isIsoDate(asked) && asked < today ? asked : today;
  const isToday = date === today;

  const { recent, known } = useMemo(() => {
    const month = meals.filter((meal) => meal.eaten_on >= addDays(today, -29) && meal.eaten_on <= today);
    return { recent: recentMeals(month, RECENT_SEARCHED), known: knownFoods(staples, month, foods) };
  }, [staples, meals, foods, today]);
  const byDay = useMemo(() => groupByDay(meals), [meals]);
  /** Always ends today, whichever day is open above. */
  const history = useMemo(
    () => dateRange(addDays(today, -90), today).map((day) => ({ date: day, isToday: day === today, ...byDay.get(day) })),
    [byDay, today]
  );
  const dayMeals = useMemo(() => meals.filter((meal) => meal.eaten_on === date), [meals, date]);
  const totals = byDay.get(date) ?? sumTotals([]);

  const trend = currentTrend(weighIns, today);
  const { start_weight_kg: startKg, goal_weight_kg: goalKg } = profile;

  return (
    <>
      <GapField
        isToday={isToday}
        logged={dayMeals.length > 0}
        eaten={totals.calories}
        maintenance={profile.maintenance_calories}
        planned={profile.deficit_calories}
        nav={<DateNav date={date} today={today} />}
      >
        <LogBox viewedDate={date} today={today} onDay={showDay} recent={recent} foods={known} />
      </GapField>
      <div id={REVIEW_ID} />

      <div className="wrap mt-16 space-y-20 lg:mt-24 lg:space-y-28">
        <WeekStrip profile={profile} date={date} today={today} eaten={byDay} />

        <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start">
          <MacroPanel date={date} isToday={isToday} profile={profile} totals={totals} mealCount={dayMeals.length} />
          <section aria-labelledby="meals" className="min-w-0">
            <h2 id="meals" className="title mb-6">
              Meals
            </h2>
            <MealList meals={dayMeals} today={today} foods={known} />
          </section>
        </div>

        {WEIGHT_TRACKING && (
          <section aria-label="Weight" className="surface space-y-5">
            {trend ? (
              <div>
                <p className="flex flex-wrap justify-between gap-x-4">
                  <span>
                    Trend<span className="max-sm:hidden"> weight</span> <strong>{num(trend.kg, 1)} kg</strong>
                    {trend.date !== today && <span className="text-soft"> on {shortDate(trend.date)}</span>}
                  </span>
                  <span>Goal {num(goalKg, 1)} kg</span>
                  <strong>{trend.kg > goalKg ? `${num(trend.kg - goalKg, 1)} kg to go` : "Goal reached"}</strong>
                </p>
                <Bar value={goalProgress(startKg, goalKg, trend.kg)} target={100} />
              </div>
            ) : (
              <p className="text-soft">Log your weight to see how far there is to go.</p>
            )}
            <LogWeight key={today} today={today} />
          </section>
        )}

        <MacroHistory data={history} />
      </div>
    </>
  );
}

function DateNav({ date, today }: { date: string; today: string }) {
  const isToday = date === today;
  const next = addDays(date, 1);
  const step =
    "grid size-10 place-items-center rounded-full transition-[scale,background-color] duration-150 hover:bg-fill-strong active:scale-90 motion-reduce:active:scale-100";
  return (
    <div className="flex w-fit items-center gap-2 text-ink">
      <nav aria-label="Day" className="flex items-center rounded-full bg-card p-1">
        <HereLink className={step} href={`/?date=${addDays(date, -1)}`} aria-label="Previous day">
          <ChevronLeft aria-hidden className="size-5" />
        </HereLink>
        <h1 className="min-w-24 px-1 text-center font-semibold">
          {isToday ? "Today" : formatDate(date, { weekday: "short", day: "numeric", month: "short" }).replace(",", "")}
        </h1>
        {isToday ? (
          <span aria-hidden className="grid size-10 place-items-center opacity-30">
            <ChevronRight className="size-5" />
          </span>
        ) : (
          <HereLink className={step} href={next === today ? "/" : `/?date=${next}`} aria-label="Next day">
            <ChevronRight aria-hidden className="size-5" />
          </HereLink>
        )}
      </nav>
      {!isToday && (
        <HereLink
          className="grid h-12 place-items-center rounded-full bg-card px-5 font-semibold transition-[scale] duration-150 active:scale-95 motion-reduce:active:scale-100"
          href="/"
          aria-label="Back to today"
        >
          Today
        </HereLink>
      )}
    </div>
  );
}
