import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ChartSection, DailyBars, GapBars, Key, MacroBars, type ChartDay } from "@/components/charts";
import { Loading } from "@/components/loading";
import { Page } from "@/components/page";
import { Seen } from "@/components/seen";
import { Segments } from "@/components/segments";
import { getMeals, getWeighIns, requireProfile } from "@/lib/data";
import { addDays, dateRange, shortDate, todayIso } from "@/lib/dates";
import { WEIGHT_TRACKING } from "@/lib/features";
import { num, plural, signed } from "@/lib/format";
import { averageByMealType, averageDays, groupByDay, weeklyReport } from "@/lib/nutrition";
import { calorieTarget } from "@/lib/plan";
import { usableDays } from "@/lib/progress";
import type { Profile } from "@/lib/schemas";

export const metadata: Metadata = { title: "Trends" };

const RANGES = [7, 30, 90];

export default function TrendsPage({ searchParams }: PageProps<"/trends">) {
  return (
    <Page>
      <div className="wrap pt-6 sm:pt-10">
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
      </div>
    </Page>
  );
}

function Heading({ range }: { range?: number }) {
  return (
    <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
      <h1 className="display text-5xl leading-none sm:text-7xl">Trends</h1>
      <nav aria-label="Range" className="w-full rounded-full bg-fill p-1 sm:w-80">
        <Segments active={RANGES.indexOf(range ?? -1)} count={RANGES.length} highlight="bg-popover shadow-[0_1px_2px_oklch(0_0_0/0.1)]">
          {RANGES.map((days) => (
            <Link
              key={days}
              href={`/trends?range=${days}`}
              scroll={false}
              aria-current={days === range ? "true" : undefined}
              className="segment py-1.5 text-[0.9375rem]"
            >
              {days} days
            </Link>
          ))}
        </Segments>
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
  const maintenance = profile.maintenance_calories;
  const usable = usableDays({ byDay, maintenance, from: dates[0], today });
  const deficit = usable.days.length > 0 ? usable.totalDeficit / usable.days.length : null;
  const byType = averageByMealType(meals.filter((meal) => meal.eaten_on >= dates[0] && meal.eaten_on < today));
  const largest = Math.max(...byType.map((type) => type.calories));
  const report = weeklyReport({ meals, weighIns, profile, today });

  return (
    <>
      <Heading range={range} />
      <div className="space-y-20 lg:space-y-28">
        <section>
          <h2 className="sr-only">Daily averages</h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
            <Summary
              lead
              name={`kcal ${deficit !== null && deficit < 0 ? "surplus" : "deficit"} a day`}
              value={deficit === null ? "–" : num(Math.abs(deficit))}
            />
            <Summary lead name="kcal eaten a day" value={average ? num(average.calories) : "–"} />
            <div className="col-span-2 grid grid-cols-4 gap-x-3 gap-y-6 self-end lg:col-span-1 lg:grid-cols-2">
              <Summary name="Protein" color="bg-protein" value={average ? `${num(average.protein_g)} g` : "–"} />
              <Summary name="Carbs" color="bg-carbs" value={average ? `${num(average.carbs_g)} g` : "–"} />
              <Summary name="Fat" color="bg-fat" value={average ? `${num(average.fat_g)} g` : "–"} />
              <Summary name="Fiber" color="bg-fiber" value={average ? `${num(average.fiber_g)} g` : "–"} />
            </div>
          </dl>
          <p className="mt-6 max-w-3xl text-soft">
            Averages over {days} logged {days === 1 ? "day" : "days"} of {range}, without today because it isn&apos;t
            finished. The deficit counts the {usable.days.length} with at least half of maintenance logged.
          </p>
        </section>

        {hasData ? (
          <>
            <Block>
              <ChartSection
                title="Eaten and deficit, kcal"
                keys={
                  <>
                    <Key mark="bg-primary">Deficit</Key>
                    <Key mark="bg-food">Eaten</Key>
                    {data.some((day) => (day.calories ?? 0) > maintenance) && <Key mark="bg-ink">Surplus</Key>}
                    <Key mark="line">Target {num(target)}</Key>
                  </>
                }
              >
                <GapBars data={data} maintenance={maintenance} target={target} />
                <p className="mt-4 text-soft">
                  Full bars reach your maintenance of {num(maintenance)}. Lighter days aren&apos;t finished or don&apos;t count.
                </p>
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
              <div className="grid gap-x-16 gap-y-20 md:grid-cols-2">
                <ChartSection
                  title="Protein per day, g"
                  keys={<Key mark="line">Target {num(profile.protein_g)}</Key>}
                >
                  <DailyBars data={data} nutrient="protein_g" name="Protein" target={profile.protein_g} height={200} />
                </ChartSection>
                <ChartSection title="Fiber per day, g" keys={<Key mark="line">Target {num(profile.fiber_g)}</Key>}>
                  <DailyBars data={data} nutrient="fiber_g" name="Fiber" target={profile.fiber_g} height={200} />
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
            <h2 className="title">Average calories by meal</h2>
            <dl className="mt-3 space-y-3">
              {byType.map(({ type, calories }) => (
                <div key={type} className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
                  <dt className="capitalize">{type}</dt>
                  <dd className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className={`stretch h-8 min-w-1 origin-left rounded-md ${calories === largest ? "bg-ink" : "bg-food"}`}
                      style={{ width: `calc((100% - 3.5rem) * ${largest ? calories / largest : 0})` }}
                    />
                    <strong className="text-lg">{num(calories)}</strong>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm text-soft">Per logged day, so the four add up to your daily average</p>
          </Block>
        )}

        <WeeklyReport report={report} profile={profile} />
      </div>
    </>
  );
}

const Block = ({ children }: { children: ReactNode }) => <Seen>{children}</Seen>;

function Summary({
  name,
  value,
  color,
  lead,
}: {
  name: string;
  value: string;
  /** The macro's color, for a dot beside its name. */
  color?: string;
  /** The number the page is about. */
  lead?: boolean;
}) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className={`flex items-center gap-1.5 ${lead ? "mt-3 text-base sm:text-xl" : "mt-0.5 text-sm text-soft"}`}>
        {color && <span aria-hidden className={`size-2 rounded-full ${color}`} />}
        {name}
      </dt>
      <dd
        className={`display whitespace-nowrap ${lead ? "text-[min(4.5rem,17vw)] leading-[0.85] sm:text-8xl sm:leading-[0.85] lg:text-9xl lg:leading-[0.85]" : "text-xl leading-tight sm:text-3xl"}`}
      >
        {value}
      </dd>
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
  const cell = "border-t py-3 text-right";
  return (
    <section className="surface sm:p-10">
      <h2 className="title">Weekly report</h2>
      <p className="mt-1 text-soft">
        {shortDate(report.from)} to {shortDate(report.to)}, against the 7 days before
      </p>

      {daysLogged === 0 ? (
        <p className="mt-3">Nothing was logged in the last 7 complete days, so there is no report yet.</p>
      ) : (
        <>
          <table className="mt-3 w-full border-b">
            <caption className="sr-only">Daily averages, last 7 days against the 7 before</caption>
            <thead className="text-sm text-soft">
              <tr>
                <th className="py-2 text-left font-medium">Average a day</th>
                <th className="py-2 sm:w-1/5 text-right font-medium">Last 7</th>
                <th className="py-2 sm:w-1/5 text-right font-medium">Before</th>
                {report.comparable && <th className="py-2 sm:w-1/4 text-right font-medium">Change</th>}
              </tr>
            </thead>
            <tbody>
              {report.averages.map(({ key, current, previous, change, percent }) => {
                const [name, unit] = NAMES[key];
                return (
                  <tr key={key}>
                    <th scope="row" className="border-t py-3 text-left font-medium">
                      {name}
                    </th>
                    <td className={cell}>{current === null ? "–" : `${num(current)}${unit}`}</td>
                    <td className={`${cell} text-soft`}>{previous === null ? "–" : `${num(previous)}${unit}`}</td>
                    {report.comparable && (
                      <td className={`${cell} font-semibold`}>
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
              ? `Based on ${plural(daysLogged, "logged day")} against ${daysBefore}`
              : `Too few days to compare: ${daysLogged} logged in the last 7 and ${daysBefore} in the 7 before. It takes ${report.minDays} in each.`}
          </p>

          <div className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-2">
            <dl>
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
              {WEIGHT_TRACKING && (
                <Line name="Change in trend weight">
                  {report.trendChange === null ? (
                    "Not enough weigh-ins"
                  ) : (
                    <strong>{signed(report.trendChange, 1)} kg</strong>
                  )}
                </Line>
              )}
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
            <dl className="self-start">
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
  <div className="flex items-baseline justify-between gap-4 not-first:border-t py-3">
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
      <h3 className="font-semibold">{title}</h3>
      <ol className="mt-1">
        {foods.map((food, i) => (
          <li key={food.name} className="flex items-baseline gap-3 not-first:border-t py-3">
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
