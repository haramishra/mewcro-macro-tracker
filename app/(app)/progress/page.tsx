import type { Metadata } from "next";
import { Suspense } from "react";
import { ChangeChart, ChartSection, DeficitBars, Key, WeightChart, type WeightDay } from "@/components/charts";
import { Loading } from "@/components/loading";
import { LogWeight } from "@/components/log-weight";
import { LabelRow } from "@/components/nutrition-label";
import { UpdateMaintenance } from "@/components/update-maintenance";
import { WeighInList } from "@/components/weigh-in-list";
import { getCaloriesSince, getWeighIns, requireProfile } from "@/lib/data";
import { addDays, dateRange, daysBetween, longDate, shortDate, todayIso } from "@/lib/dates";
import { WEIGHT_TRACKING } from "@/lib/features";
import { num, plural } from "@/lib/format";
import { weeklyLossKg } from "@/lib/plan";
import {
  caloriesByDay,
  currentTrend,
  ESTIMATE_DAYS,
  estimatedChange,
  expectedLossKg,
  explainGap,
  goalProgress,
  isFastLoss,
  MAINTENANCE_CHECK_DAYS,
  maintenanceCheck,
  projectGoal,
  recentPace,
  roundChange,
  trendOn,
  usableDays,
} from "@/lib/progress";
import type { Profile, WeighIn } from "@/lib/schemas";

export const metadata: Metadata = { title: "Progress" };

const DEFICIT_CHART_DAYS = 90;

export default function ProgressPage() {
  return (
    <>
      <h1 className="display mb-6 text-4xl leading-none sm:text-5xl">Progress</h1>
      <Suspense fallback={<Loading />}>
        <Progress />
      </Suspense>
    </>
  );
}

async function Progress() {
  const profile = await requireProfile();
  const today = todayIso();
  const start = profile.start_date;
  // The maintenance check looks back 28 days, which can reach past the start date.
  const from = start < addDays(today, -28) ? start : addDays(today, -28);
  const [meals, weighIns] = await Promise.all([getCaloriesSince(from), getWeighIns()]);
  const byDay = caloriesByDay(meals);

  const { start_weight_kg: startKg, goal_weight_kg: goalKg, maintenance_calories: maintenance } = profile;
  const planned = profile.deficit_calories;
  const trend = currentTrend(weighIns, today);
  const actualKg = trend ? startKg - trend.kg : null;
  const usable = usableDays({ byDay, maintenance, from: start, today });
  const counted = usable.days.length;
  const expectedKg = expectedLossKg(usable.totalDeficit);
  const basedOn =
    usable.totalDays > 0
      ? `Based on ${counted} of ${plural(usable.totalDays, "day")}`
      : "Counting starts once your first day is over";

  const estimate = estimatedChange({ byDay, maintenance, from: start, today });
  const recent = recentPace({ days: usable.days, kg: estimate.kg, today });
  // The weight tracking layout keeps its own wording.
  const surplus = !WEIGHT_TRACKING && usable.totalDeficit < 0;

  const trendDays = trend ? daysBetween(start, trend.date) : 0;
  const projection = projectGoal({ weighIns, goalKg, today });
  const check = maintenanceCheck({ byDay, weighIns, maintenance, today });

  const deficits = new Map(usable.days.map((d) => [d.date, d.deficit]));
  const deficitFrom = start > addDays(today, -DEFICIT_CHART_DAYS) ? start : addDays(today, -DEFICIT_CHART_DAYS);
  const deficitDays = dateRange(deficitFrom, addDays(today, -1)).map((date) => ({
    date,
    deficit: deficits.get(date) ?? null,
  }));

  return (
    <div className={WEIGHT_TRACKING ? "grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start" : ""}>
      <div className="min-w-0 space-y-5">
        {WEIGHT_TRACKING && <Headline startKg={startKg} goalKg={goalKg} trend={trend} start={start} today={today} />}

        {!WEIGHT_TRACKING && (
          <section className="lead lg:flex lg:items-center lg:gap-12">
            <div className={counted < ESTIMATE_DAYS ? "" : "lg:w-80 lg:shrink-0"}>
              {counted < ESTIMATE_DAYS ? (
                <>
                  <h2 className="title">Estimated weight change</h2>
                  <p className="mt-1">
                    This needs {ESTIMATE_DAYS} full days of logging. So far there {counted === 1 ? "is" : "are"} {counted}.
                  </p>
                </>
              ) : (
                <EstimateHeadline kg={estimate.kg} start={start} today={today} />
              )}
              <p className="mt-3">
                {basedOn}.
                {usable.totalDays - counted > 0.2 * usable.totalDays && " The missing days could change the picture."}
              </p>
              {counted >= ESTIMATE_DAYS && (
                <p className="mt-1 text-sm text-soft">
                  Worked out from your food log, not a scale. Water can move real weight by a kilo or more, and food that
                  wasn&apos;t logged makes a loss look bigger.
                </p>
              )}
            </div>
            {counted >= ESTIMATE_DAYS && (
              <div className="min-w-0 flex-1 max-lg:mt-8">
                <ChartSection title="Estimated change, kg">
                  <ChangeChart data={estimate.series} />
                </ChartSection>
              </div>
            )}
          </section>
        )}

        {WEIGHT_TRACKING && (
          <div className="surface">
            <ChartSection
              title="Weight, kg"
              keys={
                <>
                  <Key mark="trend">Trend</Key>
                  <Key mark="dot">Weigh-in</Key>
                  <Key mark="dashed">Planned</Key>
                  <Key mark="thin">Goal {num(goalKg, 1)}</Key>
                </>
              }
            >
              <WeightChart data={weightDays(profile, weighIns, today)} goalKg={goalKg} />
            </ChartSection>
          </div>
        )}

        {WEIGHT_TRACKING && (
          <section className="surface">
            <h2 className="title">Expected and actual loss</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3">
              <Figure name="Expected from the log" value={counted ? `${num(expectedKg, 1)} kg` : "–"} />
              <Figure name="Actual on the scale" value={actualKg === null ? "–" : `${num(actualKg, 1)} kg`} />
            </dl>
            <p className="mt-3">
              {actualKg === null
                ? "Log your weight to compare the two."
                : explainGap({ expectedKg, actualKg, counted, total: usable.totalDays })}
            </p>
            <p className="mt-1 text-sm text-soft">{basedOn}</p>
          </section>
        )}

        <div className={WEIGHT_TRACKING ? "space-y-5" : "grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start"}>
          <div className="surface">
            {counted > 0 ? (
              <ChartSection
                title={`Daily deficit${deficitFrom > start ? `, last ${DEFICIT_CHART_DAYS} days` : ""}`}
                keys={
                  <>
                    {usable.days.some((day) => day.deficit < 0) && <Key mark="bg-primary">Surplus</Key>}
                    <Key mark="line">Planned {num(planned)}</Key>
                  </>
                }
              >
                <DeficitBars data={deficitDays} planned={planned} />
              </ChartSection>
            ) : (
              <>
                <h2 className="title">Daily deficit</h2>
                <p className="mt-1">This fills in after your first full day of logging.</p>
              </>
            )}
            <p className="mt-3 text-sm text-soft">
              Left out: today, days with no meals, and days under half of maintenance.
            </p>
          </div>

          <div className="space-y-5">
            {!WEIGHT_TRACKING && counted >= ESTIMATE_DAYS && (
              <section className="surface">
                <h2 className="title">At your recent pace</h2>
                {recent.pace ? (
                  <>
                    <p className="mt-1 text-sm text-soft">
                      Estimated change from today if you keep eating about {num(recent.pace.calories)} kcal a day, your
                      average over {recent.counted} full days in the last 28.
                    </p>
                    <div className="mt-2 -mb-3">
                      <Total name="In 4 weeks" value={changeText(recent.pace.in4Weeks)} />
                      <Total name="In 12 weeks" value={changeText(recent.pace.in12Weeks)} />
                    </div>
                    {isFastLoss(recent.pace.weeklyKg, startKg) && (
                      <p className="mt-4">
                        This is a fast pace. Check that your days are fully logged. If they are, consider eating a little
                        more, and talk to a doctor before keeping it up.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="mt-1">
                    This needs {ESTIMATE_DAYS} full days of logging in the last 28. So far there{" "}
                    {recent.counted === 1 ? "is" : "are"} {recent.counted}.
                  </p>
                )}
              </section>
            )}

            <section className="surface">
              <h2 className="sr-only">Totals</h2>
              <div className="-my-3">
                <Total
                  name={surplus ? "Total surplus" : "Total deficit"}
                  value={counted ? `${num(surplus ? -usable.totalDeficit : usable.totalDeficit)} kcal` : "–"}
                />
                <Total
                  name={surplus ? "Average daily surplus" : "Average daily deficit"}
                  value={counted ? num((surplus ? -usable.totalDeficit : usable.totalDeficit) / counted) : "–"}
                  plan={`planned ${surplus ? "deficit " : ""}${num(planned)}`}
                />
                {WEIGHT_TRACKING && (
                  <>
                    <Total
                      name="Average weekly loss"
                      value={actualKg !== null && trendDays >= 7 ? `${num((actualKg / trendDays) * 7, 2)} kg` : "Needs a week"}
                      plan={`planned ${num(weeklyLossKg(planned), 2)} kg`}
                    />
                    <Total
                      name="Projected goal date"
                      value={
                        projection.status === "ok"
                          ? longDate(projection.date)
                          : projection.status === "reached"
                            ? "Goal reached"
                            : projection.status === "not_losing"
                              ? "No projection at the current pace"
                              : "Not yet"
                      }
                    />
                  </>
                )}
              </div>
              {WEIGHT_TRACKING && projection.status === "not_enough" && (
                <p className="mt-4 text-sm text-soft">
                  The goal date needs weigh-ins spanning 14 days. So far they span {plural(projection.days, "day")}.
                </p>
              )}
            </section>
          </div>
        </div>

        {WEIGHT_TRACKING && (
          <section className="surface">
            <h2 className="title">Maintenance check</h2>
            {check.estimate === null ? (
              <p className="mt-1">
                Needs {MAINTENANCE_CHECK_DAYS} full days of logging and weigh-ins spanning {MAINTENANCE_CHECK_DAYS} days,
                within the last 28. So far: {plural(check.usableDays, "full day")}, and weigh-ins spanning{" "}
                {plural(check.weighInDays, "day")}.
              </p>
            ) : (
              <>
                <dl className="mt-3 grid grid-cols-2 gap-3">
                  <Figure name="Saved" value={num(maintenance)} />
                  <Figure name="Last 28 days" value={num(check.estimate)} />
                </dl>
                <p className="mt-3">
                  {check.differs
                    ? `What you ate and lost points to a maintenance ${num(Math.abs(check.estimate - maintenance))} ${check.estimate > maintenance ? "higher" : "lower"} than the saved number. Updating it recalculates your whole history.`
                    : "The two are within 100, so the saved number holds up."}
                </p>
                <p className="mt-1 text-sm text-soft">
                  Based on {check.usableDays} of {check.totalDays} days
                </p>
                {check.differs && <UpdateMaintenance estimate={check.estimate} />}
              </>
            )}
          </section>
        )}
      </div>

      {WEIGHT_TRACKING && (
        <section className="surface space-y-4">
          <h2 className="title">Weigh-ins</h2>
          <LogWeight key={today} today={today} />
          <WeighInList weighIns={[...weighIns].reverse()} today={today} />
        </section>
      )}
    </div>
  );
}

/** "5" or "1.7", without a sign. */
const kgText = (kg: number) => num(Math.abs(kg), Number.isInteger(kg) ? 0 : 1);

function changeText(kg: number): string {
  const rounded = roundChange(kg, 0.1);
  return rounded === 0 ? "About the same" : `About ${kgText(rounded)} kg ${rounded < 0 ? "loss" : "gain"}`;
}

/** Rounds more coarsely after 12 weeks, when small daily errors have added up. */
function EstimateHeadline({ kg, start, today }: { kg: number; start: string; today: string }) {
  const rounded = roundChange(kg, daysBetween(start, today) > 84 ? 0.5 : 0.1);
  return (
    <h2>
      <span className="display block text-4xl leading-none sm:text-5xl">
        {rounded === 0 ? "About the same" : `About ${kgText(rounded)} kg`}
      </span>
      <span className="mt-2 block text-soft">
        estimated {rounded === 0 ? "weight" : rounded < 0 ? "loss" : "gain"} since {longDate(start)}
      </span>
    </h2>
  );
}

function Headline({
  startKg,
  goalKg,
  trend,
  start,
  today,
}: {
  startKg: number;
  goalKg: number;
  trend: { kg: number; date: string } | null;
  start: string;
  today: string;
}) {
  if (!trend) {
    return (
      <section className="surface">
        <h2 className="display text-3xl leading-none">No weight logged</h2>
        <p className="mt-2">Log your weight to see your progress from {num(startKg, 1)} kg to {num(goalKg, 1)} kg.</p>
      </section>
    );
  }
  const lost = startKg - trend.kg;
  const percent = goalProgress(startKg, goalKg, trend.kg);
  return (
    <section className="surface">
      <h2>
        <span className="display block text-6xl leading-none sm:text-7xl">{num(Math.abs(lost), 1)} kg</span>
        <span className="mt-2 block text-lg text-soft">
          {Math.abs(lost) < 0.05 ? "change" : lost > 0 ? "lost" : "gained"} since {longDate(start)}
        </span>
      </h2>

      <div className="mt-6">
        <p className="w-fit text-sm" style={{ marginLeft: `${percent}%`, transform: `translateX(-${percent}%)` }}>
          <strong className="text-lg">{num(trend.kg, 1)}</strong> trend
          {trend.date !== today && ` on ${shortDate(trend.date)}`}
        </p>
        <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-fill-strong">
          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
        <div className="mt-2 flex justify-between text-sm text-soft">
          <span>
            <strong className="text-ink">{num(startKg, 1)}</strong> start
          </span>
          <span>{num(percent)}% of the way</span>
          <span>
            <strong className="text-ink">{num(goalKg, 1)}</strong> goal
          </span>
        </div>
      </div>
    </section>
  );
}

function Figure({ name, value }: { name: string; value: string }) {
  return (
    <div className="rounded-xl bg-fill px-4 py-3">
      <dt className="text-sm text-soft">{name}</dt>
      <dd className="display text-2xl leading-tight sm:text-3xl">{value}</dd>
    </div>
  );
}

function Total({ name, value, plan }: { name: string; value: string; plan?: string }) {
  return (
    <LabelRow
      name={name}
      detail={
        <>
          <strong className={`text-base ${plan ? "whitespace-nowrap" : ""}`}>{value}</strong>
          {plan && <span className="whitespace-nowrap text-soft"> {plan}</span>}
        </>
      }
    />
  );
}

/** One entry per day from the start, at least four weeks long so the planned pace is visible early on. */
function weightDays(profile: Profile, weighIns: WeighIn[], today: string): WeightDay[] {
  const { start_date: start, start_weight_kg: startKg, goal_weight_kg: goalKg } = profile;
  const weights = new Map(weighIns.map((w) => [w.weighed_on, w.weight_kg]));
  const perDay = weeklyLossKg(profile.deficit_calories) / 7;
  const fourWeeks = addDays(start, 28);
  return dateRange(start, today > fourWeeks ? today : fourWeeks).map((date, i) => ({
    date,
    weight: weights.get(date) ?? null,
    trend: date <= today ? trendOn(weighIns, date) : null,
    planned: Math.max(goalKg, startKg - perDay * i),
  }));
}
