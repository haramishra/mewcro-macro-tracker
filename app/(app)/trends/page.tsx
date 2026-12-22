import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ChartSection, DailyBars, Key, MacroBars, type ChartDay } from "@/components/charts";
import { Loading } from "@/components/loading";
import { getMeals, getWeighIns, requireProfile } from "@/lib/data";
import { addDays, dateRange, shortDate, todayIso } from "@/lib/dates";
import { num, plural, signed } from "@/lib/format";
import { averageByMealType, averageDays, groupByDay, weeklyReport } from "@/lib/nutrition";
import { calorieTarget } from "@/lib/plan";
import type { Profile } from "@/lib/schemas";

export const metadata: Metadata = { title: "Trends" };

const RANGES = [7, 30, 90];

export default function TrendsPage({ searchParams }: PageProps<"/trends">) {
  return (
    <Suspense
      fallback={
        <>
          <Heading />
          <Loading />
        </>
      }
    >
      <Trends searchParams={searchParams} />
    </Suspense>
  );
}

function Heading({ range }: { range?: number }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <h1 className="display text-4xl leading-none sm:text-5xl">Trends</h1>
      <nav aria-label="Range" className="flex">
        {RANGES.map((days) => (
          <Link
            key={days}
            href={`/trends?range=${days}`}
            scroll={false}
            aria-current={days === range ? "true" : undefined}
            className="-ml-px border border-ink bg-label px-4 py-2 font-semibold hover:bg-ink hover:text-label aria-[current=true]:relative aria-[current=true]:border-primary aria-[current=true]:bg-primary aria-[current=true]:text-primary-foreground"
          >
            {days} days
          </Link>
        ))}
      </nav>
    </div>
  );
}

async function Trends({ searchParams }: Pick<PageProps<"/trends">, "searchParams">) {
  const profile = await requireProfile();
  const today = todayIso();
  const asked = Number((await searchParams).range);
  const range = RANGES.includes(asked) ? asked : 30;

  // The range is that many complete days. Today is added to the charts only.
  const dates = dateRange(addDays(today, -range), addDays(today, -1));
  const [meals, weighIns] = await Promise.all([
    getMeals(addDays(today, -Math.max(range, 14)), today),
    getWeighIns(),
  ]);
  const byDay = groupByDay(meals);
  const { days, average } = averageDays(byDay, dates);
  const data: ChartDay[] = [...dates, today].map((date) => ({ date, isToday: date === today, ...byDay.get(date) }));
  const hasData = data.some((day) => day.calories !== undefined);
  const target = calorieTarget(profile);
  const byType = averageByMealType(meals.filter((meal) => meal.eaten_on >= dates[0] && meal.eaten_on < today));
  const largest = Math.max(...byType.map((type) => type.calories));
  const report = weeklyReport({ meals, weighIns, profile, today });

  return (
    <>
      <Heading range={range} />
      <div className="label-surface space-y-6">
        <section>
          <h2 className="sr-only">Daily averages</h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
            <Summary name="Calories a day" value={average ? num(average.calories) : "–"} />
            <Summary name="Protein" value={average ? `${num(average.protein_g)} g` : "–"} />
            <Summary name="Carbs" value={average ? `${num(average.carbs_g)} g` : "–"} />
            <Summary name="Fat" value={average ? `${num(average.fat_g)} g` : "–"} />
            <Summary name="Fiber" value={average ? `${num(average.fiber_g)} g` : "–"} />
            <Summary name="Days logged" value={`${days} of ${range}`} />
          </dl>
          <p className="mt-2 text-sm text-soft">
            Averages use logged days only, and leave out today because it isn&apos;t finished.
          </p>
        </section>

        {hasData ? (
          <>
            <Block>
              <ChartSection title="Calories per day" keys={<Key mark="line">Target {num(target)}</Key>}>
                <DailyBars data={data} nutrient="calories" name="Calories" unit="kcal" target={target} height={260} />
              </ChartSection>
            </Block>
            <Block>
              <ChartSection
                title="Calories from each macro"
                keys={
                  <>
                    <Key mark="bg-protein">Protein</Key>
                    <Key mark="bg-carbs">Carbs</Key>
                    <Key mark="bg-fat">Fat</Key>
                  </>
                }
              >
                <MacroBars data={data} />
              </ChartSection>
            </Block>
            <Block>
              <div className="grid gap-6 md:grid-cols-2">
                <ChartSection
                  title="Protein per day, g"
                  keys={<Key mark="line">Target {num(profile.protein_g)}</Key>}
                >
                  <DailyBars data={data} nutrient="protein_g" name="Protein" unit="g" target={profile.protein_g} height={170} />
                </ChartSection>
                <ChartSection title="Fiber per day, g" keys={<Key mark="line">Target {num(profile.fiber_g)}</Key>}>
                  <DailyBars data={data} nutrient="fiber_g" name="Fiber" unit="g" target={profile.fiber_g} height={170} />
                </ChartSection>
              </div>
            </Block>
          </>
        ) : (
          <Block>
            <p>No meals in this range. Log a meal on Today and the charts start here.</p>
          </Block>
        )}

        {days > 0 && (
          <Block>
            <h2 className="text-lg font-extrabold">Average calories by meal</h2>
            <dl className="mt-2 space-y-2">
              {byType.map(({ type, calories }) => (
                <div key={type} className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
                  <dt className="capitalize">{type}</dt>
                  <dd className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="h-5 bg-primary"
                      style={{ width: `calc((100% - 3.5rem) * ${largest ? calories / largest : 0})` }}
                    />
                    <strong>{num(calories)}</strong>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-sm text-soft">Per logged day, so the four add up to your daily average.</p>
          </Block>
        )}

        <WeeklyReport report={report} profile={profile} />
      </div>
    </>
  );
}

const Block = ({ children }: { children: ReactNode }) => (
  <div className="border-t-[6px] border-ink pt-4">{children}</div>
);

function Summary({ name, value }: { name: string; value: string }) {
  return (
    <div className="border-t border-ink pt-1">
      <dt className="text-sm">{name}</dt>
      <dd className="text-2xl leading-tight font-black whitespace-nowrap">{value}</dd>
    </div>
  );
}

const NAMES = {
  calories: ["Calories", ""],
  protein_g: ["Protein", " g"],
  carbs_g: ["Carbs", " g"],
  fat_g: ["Fat", " g"],
  fiber_g: ["Fiber", " g"],
} as const;

function WeeklyReport({ report, profile }: { report: ReturnType<typeof weeklyReport>; profile: Profile }) {
  const { daysLogged, daysBefore, highest, lowest } = report;
  const cell = "border-t border-ink py-1.5 text-right";
  return (
    <section className="border-t-[10px] border-ink pt-4">
      <h2 className="display text-2xl leading-none sm:text-3xl">Weekly report</h2>
      <p className="mt-2">
        {shortDate(report.from)} to {shortDate(report.to)}, against the 7 days before.
      </p>

      {daysLogged === 0 ? (
        <p className="mt-3">Nothing was logged in the last 7 complete days, so there is no report yet.</p>
      ) : (
        <>
          <table className="mt-3 w-full border-b border-ink">
            <caption className="sr-only">Daily averages, last 7 days against the 7 before</caption>
            <thead className="text-sm">
              <tr>
                <th className="py-1 text-left font-semibold">Average a day</th>
                <th className="py-1 text-right font-semibold">Last 7</th>
                <th className="py-1 text-right font-semibold">Before</th>
                {report.comparable && <th className="py-1 text-right font-semibold">Change</th>}
              </tr>
            </thead>
            <tbody>
              {report.averages.map(({ key, current, previous, change, percent }) => {
                const [name, unit] = NAMES[key];
                return (
                  <tr key={key}>
                    <th scope="row" className="border-t border-ink py-1.5 text-left font-extrabold">
                      {name}
                    </th>
                    <td className={cell}>{current === null ? "–" : `${num(current)}${unit}`}</td>
                    <td className={`${cell} text-soft`}>{previous === null ? "–" : `${num(previous)}${unit}`}</td>
                    {report.comparable && (
                      <td className={`${cell} font-bold`}>
                        {change === null ? "–" : signed(change)}
                        {percent !== null && <span className="font-normal max-sm:block"> ({signed(percent)}%)</span>}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-sm text-soft">
            {report.comparable
              ? `Based on ${plural(daysLogged, "logged day")} against ${daysBefore}.`
              : `Too few days to compare: ${daysLogged} logged in the last 7 and ${daysBefore} in the 7 before. It takes ${report.minDays} in each.`}
          </p>

          <div className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-2">
            <dl className="border-b border-ink">
              <Line name="Average daily deficit">
                {report.averageDeficit === null ? (
                  "No full days"
                ) : (
                  <>
                    <strong>{num(report.averageDeficit)}</strong>{" "}
                    <span className="text-soft">planned {num(profile.deficit_calories)}</span>
                  </>
                )}
              </Line>
              <Line name="Deficit counted">
                {report.deficitDays} of 7 days
              </Line>
              <Line name="Change in trend weight">
                {report.trendChange === null ? (
                  "Not enough weigh-ins"
                ) : (
                  <strong>{signed(report.trendChange, 1)} kg</strong>
                )}
              </Line>
              <Line name="Highest day">
                {highest && (
                  <>
                    <strong>{num(highest.calories)}</strong> {shortDate(highest.date)}
                  </>
                )}
              </Line>
              <Line name="Lowest day">
                {daysLogged < 2 || !lowest ? (
                  "Only one day logged"
                ) : (
                  <>
                    <strong>{num(lowest.calories)}</strong> {shortDate(lowest.date)}
                  </>
                )}
              </Line>
            </dl>
            <dl className="self-start border-b border-ink">
              <Line name="Calories within 10% of target">
                <Met count={report.met.calories} days={daysLogged} />
              </Line>
              <Line name={`Protein at ${num(profile.protein_g)} g or more`}>
                <Met count={report.met.protein} days={daysLogged} />
              </Line>
              <Line name={`Fiber at ${num(profile.fiber_g)} g or more`}>
                <Met count={report.met.fiber} days={daysLogged} />
              </Line>
            </dl>
            <TopFoods title="Most protein from" foods={report.topProtein} unit=" g" />
            <TopFoods title="Most calories from" foods={report.topCalories} unit="" />
          </div>
        </>
      )}
    </section>
  );
}

const Line = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-4 border-t border-ink py-1.5">
    <dt>{name}</dt>
    <dd className="text-right whitespace-nowrap">{children}</dd>
  </div>
);

const Met = ({ count, days }: { count: number; days: number }) => (
  <>
    <strong>{count}</strong> of {plural(days, "day")}
  </>
);

function TopFoods({ title, foods, unit }: { title: string; foods: { name: string; amount: number }[]; unit: string }) {
  return (
    <div>
      <h3 className="font-extrabold">{title}</h3>
      <ol className="mt-1 border-b border-ink">
        {foods.map((food, i) => (
          <li key={food.name} className="flex items-baseline gap-3 border-t border-ink py-1.5">
            <span className="w-4 text-soft">{i + 1}</span>
            <span className="min-w-0 flex-1 break-words">{food.name}</span>
            <strong>
              {num(food.amount)}
              {unit}
            </strong>
          </li>
        ))}
      </ol>
    </div>
  );
}
