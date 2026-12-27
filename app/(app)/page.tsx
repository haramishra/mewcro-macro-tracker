import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { LogBox } from "@/components/log-box";
import { LogWeight } from "@/components/log-weight";
import { MacroHistory } from "@/components/macro-history";
import { MealList } from "@/components/meal-list";
import { Bar, NutritionLabel } from "@/components/nutrition-label";
import { WeekSoFar } from "@/components/week-so-far";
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
    <Suspense fallback={<Loading />}>
      <Today searchParams={searchParams} />
    </Suspense>
  );
}

async function Today({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const profile = await requireProfile();
  const today = todayIso();
  const { date: asked } = await searchParams;
  const date = isIsoDate(asked) && asked < today ? asked : today;
  const [meals, weighIns] = await Promise.all([getMeals(date, date), getWeighIns()]);
  const month = getMeals(addDays(today, -29), today);
  const trend = currentTrend(weighIns, today);
  const { start_weight_kg: startKg, goal_weight_kg: goalKg } = profile;

  return (
    <>
      <DateNav date={date} today={today} />
      <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr]">
        <div className="min-w-0 lg:col-start-2">
          <LogBox viewedDate={date} today={today} recent={loadRecentMeals(month)} known={loadKnownFoods(month)} />
        </div>

        <div className="lg:col-start-1 lg:row-span-3 lg:row-start-1">
          <div className="lg:sticky lg:top-24">
            <NutritionLabel
              key={date}
              date={date}
              isToday={date === today}
              totals={sumTotals(meals)}
              mealCount={meals.length}
              profile={profile}
            />
          </div>
        </div>

        {WEIGHT_TRACKING && (
          <section aria-label="Weight" className="surface space-y-5 lg:col-start-2">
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

        <div className="min-w-0 space-y-5 lg:col-start-2">
          <Suspense fallback={<Loading />}>
            <WeekSoFar profile={profile} today={today} />
          </Suspense>
          <MealList meals={meals} today={today} />
          <Suspense fallback={<Loading />}>
            <MacroChart today={today} />
          </Suspense>
        </div>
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
    "grid size-10 place-items-center rounded-control bg-fill transition-[scale,background-color] duration-150 hover:bg-fill-strong active:scale-95 motion-reduce:active:scale-100";
  return (
    <div className="mb-6 flex items-center justify-between gap-4">
      <h1 className="display text-4xl leading-none sm:text-5xl">
        {isToday ? "Today" : formatDate(date, { weekday: "short", day: "numeric", month: "short" })}
      </h1>
      <nav aria-label="Day" className="flex items-center gap-2">
        {!isToday && (
          <Link className={`${step} w-auto px-4 text-sm font-semibold`} href="/" aria-label="Back to today">
            Today
          </Link>
        )}
        <Link className={step} href={`/?date=${addDays(date, -1)}`} aria-label="Previous day">
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
        {isToday ? (
          <span aria-hidden className="grid size-10 place-items-center rounded-control bg-fill opacity-40">
            <ChevronRight className="size-5" />
          </span>
        ) : (
          <Link className={step} href={next === today ? "/" : `/?date=${next}`} aria-label="Next day">
            <ChevronRight aria-hidden className="size-5" />
          </Link>
        )}
      </nav>
    </div>
  );
}
