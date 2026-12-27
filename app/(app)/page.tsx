import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { GapField } from "@/components/gap-field";
import { LogBox, REVIEW_ID } from "@/components/log-box";
import { LogWeight } from "@/components/log-weight";
import { MacroHistory } from "@/components/macro-history";
import { MealList } from "@/components/meal-list";
import { Bar, MacroPanel } from "@/components/nutrition-label";
import { Page } from "@/components/page";
import { WeekStrip } from "@/components/week-strip";
import { getFoods, getMacrosSince, getMeals, getWeighIns, requireProfile } from "@/lib/data";
import { addDays, dateRange, formatDate, isIsoDate, shortDate, todayIso } from "@/lib/dates";
import { WEIGHT_TRACKING } from "@/lib/features";
import { num } from "@/lib/format";
import { knownFoods } from "@/lib/known-foods";
import { recentMeals, sumTotals, type Macros, type Meal } from "@/lib/nutrition";
import { currentTrend, goalProgress } from "@/lib/progress";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage({ searchParams }: PageProps<"/">) {
  return (
    <Page>
      {/* Before the day is known nothing has been eaten, so the picture is all red. */}
      <Suspense fallback={<div role="status" aria-label="Loading" className="h-[26rem] bg-primary lg:h-[max(38rem,min(100svh-10rem,46rem))]" />}>
        <Today searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function Today({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const profile = await requireProfile();
  const today = todayIso();
  const { date: asked } = await searchParams;
  const date = isIsoDate(asked) && asked < today ? asked : today;
  const [meals, weighIns] = await Promise.all([getMeals(date, date), getWeighIns()]);
  const month = getMeals(addDays(today, -29), today);
  const known = loadKnownFoods(month);
  const trend = currentTrend(weighIns, today);
  const { start_weight_kg: startKg, goal_weight_kg: goalKg } = profile;

  const totals = sumTotals(meals);
  const isToday = date === today;

  return (
    <>
      <GapField
        eaten={totals.calories}
        logged={meals.length > 0}
        isToday={isToday}
        maintenance={profile.maintenance_calories}
        planned={profile.deficit_calories}
        nav={<DateNav date={date} today={today} />}
      >
        <LogBox viewedDate={date} today={today} recent={loadRecentMeals(month)} known={known} />
      </GapField>
      <div id={REVIEW_ID} />

      <div className="wrap mt-16 space-y-20 lg:mt-24 lg:space-y-28">
        <Suspense fallback={<Loading />}>
          <WeekStrip profile={profile} date={date} today={today} />
        </Suspense>

        <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start">
          <MacroPanel date={date} isToday={isToday} totals={totals} mealCount={meals.length} profile={profile} />
          <section aria-labelledby="meals" className="min-w-0">
            <h2 id="meals" className="title mb-6">
              Meals
            </h2>
            <MealList meals={meals} today={today} known={known} />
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

        <Suspense fallback={<Loading />}>
          <MacroChart today={today} />
        </Suspense>
      </div>
    </>
  );
}

/** Both are passed on as promises, so the rest of the page doesn't wait for a month of meals. */
async function loadRecentMeals(month: Promise<Meal[]>) {
  return recentMeals(await month);
}
async function loadKnownFoods(month: Promise<Meal[]>) {
  const [meals, saved] = await Promise.all([month, getFoods()]);
  return knownFoods(meals, saved);
}

/** Always ends today, whichever day is open above. */
async function MacroChart({ today }: { today: string }) {
  const from = addDays(today, -90);
  const byDay = new Map<string, Macros>();
  for (const { eaten_on, protein_g, carbs_g, fat_g } of await getMacrosSince(from)) {
    const sum = byDay.get(eaten_on) ?? { protein_g: 0, carbs_g: 0, fat_g: 0 };
    byDay.set(eaten_on, {
      protein_g: sum.protein_g + protein_g,
      carbs_g: sum.carbs_g + carbs_g,
      fat_g: sum.fat_g + fat_g,
    });
  }
  const data = dateRange(from, today).map((date) => ({ date, isToday: date === today, ...byDay.get(date) }));
  return <MacroHistory data={data} />;
}

function DateNav({ date, today }: { date: string; today: string }) {
  const isToday = date === today;
  const next = addDays(date, 1);
  const step =
    "grid size-10 place-items-center rounded-full transition-[scale,background-color] duration-150 hover:bg-fill-strong active:scale-90 motion-reduce:active:scale-100";
  return (
    <div className="flex w-fit items-center gap-2 text-ink">
      <nav aria-label="Day" className="flex items-center rounded-full bg-card p-1">
        <Link className={step} href={`/?date=${addDays(date, -1)}`} aria-label="Previous day">
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
        <h1 className="min-w-24 px-1 text-center font-semibold">
          {isToday ? "Today" : formatDate(date, { weekday: "short", day: "numeric", month: "short" }).replace(",", "")}
        </h1>
        {isToday ? (
          <span aria-hidden className="grid size-10 place-items-center opacity-30">
            <ChevronRight className="size-5" />
          </span>
        ) : (
          <Link className={step} href={next === today ? "/" : `/?date=${next}`} aria-label="Next day">
            <ChevronRight aria-hidden className="size-5" />
          </Link>
        )}
      </nav>
      {!isToday && (
        <Link
          className="grid h-12 place-items-center rounded-full bg-card px-5 font-semibold transition-[scale] duration-150 active:scale-95 motion-reduce:active:scale-100"
          href="/"
          aria-label="Back to today"
        >
          Today
        </Link>
      )}
    </div>
  );
}
