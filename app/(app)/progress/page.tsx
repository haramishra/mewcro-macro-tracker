import type { Metadata } from "next";
import { Suspense } from "react";
import { ChangeChart, ChartSection, DeficitBars, Key, WeightChart, type WeightDay } from "@/components/charts";
import { KiloTanks } from "@/components/kilo-tanks";
import { Loading } from "@/components/loading";
import { LogWeight } from "@/components/log-weight";
import { LabelRow } from "@/components/nutrition-label";
import { Page } from "@/components/page";
import { Seen } from "@/components/seen";
import { UpdateMaintenance } from "@/components/update-maintenance";
import { WeekdayDeficits } from "@/components/weekday-deficits";
import { WeighInList } from "@/components/weigh-in-list";
import { getCaloriesSince, getWeighIns, requireProfile } from "@/lib/data";
import { addDays, dateRange, daysBetween, longDate, shortDate, todayIso } from "@/lib/dates";
import { deficitByWeekday } from "@/lib/deficit";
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

export const metadata: Metadata = { title: "Deficit" };

const DEFICIT_CHART_DAYS = 90;

export default function ProgressPage() {
  return (
    <Page>
      <div className="wrap pt-6 sm:pt-10">
        <Suspense
          fallback={
            <>
              <h1 className="title">Deficit</h1>
              <Loading />
            </>
          }
        >
          <Progress />
        </Suspense>
      </div>
    </Page>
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

  const total = surplus ? -usable.totalDeficit : usable.totalDeficit;
  const met = usable.days.filter((day) => day.deficit >= planned).length;
  const missing = usable.totalDays - counted;

  return (
    <div className="space-y-20 lg:space-y-28">
      <section className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] lg:items-end">
        <div>
          <h1 className="title">
            {surplus ? "Surplus" : "Deficit"} since {longDate(start)}
          </h1>
          {counted > 0 && (
            <p className="display mt-6 -ml-[0.04em] text-[min(6.5rem,23vw)] leading-[0.8] sm:text-[10rem] lg:mt-10 lg:text-[clamp(8rem,14.5vw,14rem)]">
              {num(total)}
            </p>
          )}
          <p className="display mt-5 text-2xl leading-tight sm:text-3xl lg:mt-8 lg:text-4xl">
            {counted ? `kcal ${surplus ? "over" : "under"} maintenance` : "No full days yet"}
          </p>
          <p className="mt-2 max-w-md text-lg leading-snug">
            {basedOn}.{missing > 0.2 * usable.totalDays && " The missing days could change the picture."}
          </p>
          {counted > 0 && (
            <dl className="mt-8 grid max-w-md grid-cols-2 gap-x-8 lg:mt-12">
              <Fact name={`a day on average, planned ${num(planned)}`} value={num(usable.totalDeficit / counted)} />
              <Fact name={`of ${plural(counted, "day")} at your plan or better`} value={num(met)} />
            </dl>
          )}
        </div>
        {!surplus && counted > 0 && <KiloTanks days={usable.days} />}
      </section>

      {WEIGHT_TRACKING && <Headline startKg={startKg} goalKg={goalKg} trend={trend} start={start} today={today} />}

      <section>
        {counted > 0 ? (
          <Seen>
            <ChartSection
              title={`Daily deficit${deficitFrom > start ? `, last ${DEFICIT_CHART_DAYS} days` : ""}`}
              keys={
                <>
                  <Key mark="bg-primary">Deficit</Key>
                  {usable.days.some((day) => day.deficit < 0) && <Key mark="bg-ink">Surplus</Key>}
                  <Key mark="line">Planned {num(planned)}</Key>
                </>
              }
            >
              <DeficitBars data={deficitDays} planned={planned} />
            </ChartSection>
          </Seen>
        ) : (
          <>
            <h2 className="title">Daily deficit</h2>
            <p className="mt-1">This fills in after your first full day of logging.</p>
          </>
        )}
        <p className="mt-4 text-soft">Left out: today, days with no meals, and days under half of maintenance.</p>
      </section>

      {counted > 0 && (
        <div className="grid gap-x-16 gap-y-20 lg:grid-cols-2">
          <WeekdayDeficits weekdays={deficitByWeekday(usable.days)} planned={planned} />
          {!WEIGHT_TRACKING && counted >= ESTIMATE_DAYS && (
            <section>
              <h2 className="title">At your recent pace</h2>
              {recent.pace ? (
                <>
                  <p className="mt-2 text-soft">
                    Estimated change from today if you keep eating about {num(recent.pace.calories)} kcal a day, your
                    average over {recent.counted} full days in the last 28.
                  </p>
                  <dl className="mt-8 space-y-8">
                    <Pace name="In 4 weeks" kg={recent.pace.in4Weeks} />
                    <Pace name="In 12 weeks" kg={recent.pace.in12Weeks} />
                  </dl>
                  {isFastLoss(recent.pace.weeklyKg, startKg) && (
                    <p className="mt-6">
                      This is a fast pace. Check that your days are fully logged. If they are, consider eating a little
                      more, and talk to a doctor before keeping it up.
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-2">
                  This needs {ESTIMATE_DAYS} full days of logging in the last 28. So far there{" "}
                  {recent.counted === 1 ? "is" : "are"} {recent.counted}.
                </p>
              )}
            </section>
          )}
        </div>
      )}

      {!WEIGHT_TRACKING && (
        <section className="grid gap-x-16 gap-y-8 lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-center">
          <div>
            {counted < ESTIMATE_DAYS ? (
              <>
                <h2 className="title">Estimated weight change</h2>
                <p className="mt-2">
                  This needs {ESTIMATE_DAYS} full days of logging. So far there {counted === 1 ? "is" : "are"} {counted}
                  .
                </p>
              </>
            ) : (
              <>
                <EstimateHeadline kg={estimate.kg} start={start} today={today} />
                <p className="mt-4 text-soft">
                  Worked out from your food log, not a scale. It allows for your body using a little less energy as it
                  gets lighter. Water can move real weight by a kilo or more, and food that wasn&apos;t logged makes a
                  loss look bigger.
                </p>
              </>
            )}
          </div>
          {counted >= ESTIMATE_DAYS && (
            <Seen className="min-w-0">
              <ChartSection title="Estimated change, kg">
                <ChangeChart data={estimate.series} />
              </ChartSection>
            </Seen>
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
              : explainGap({
                  expectedKg,
                  actualKg,
                  counted,
                  total: usable.totalDays,
                })}
          </p>
          <p className="mt-1 text-sm text-soft">{basedOn}</p>
        </section>
      )}

      {WEIGHT_TRACKING && (
        <section className="surface">
          <h2 className="sr-only">Pace</h2>
          <div className="-my-3">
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
          </div>
          {projection.status === "not_enough" && (
            <p className="mt-4 text-sm text-soft">
              The goal date needs weigh-ins spanning 14 days. So far they span {plural(projection.days, "day")}.
            </p>
          )}
        </section>
      )}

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

const Fact = ({ name, value }: { name: string; value: string }) => (
  <div className="flex flex-col-reverse justify-end">
    <dt className="mt-1 leading-snug text-balance text-soft">{name}</dt>
    <dd className="display text-4xl leading-none sm:text-5xl">{value}</dd>
  </div>
);

/** One projection, as big as it deserves to be. */
function Pace({ name, kg }: { name: string; kg: number }) {
  const rounded = roundChange(kg, 0.1);
  return (
    <div>
      <dt className="text-lg">{name}</dt>
      <dd className="display text-5xl leading-none sm:text-7xl">
        {rounded === 0 ? "About the same" : `${kgText(rounded)} kg`}
        {rounded !== 0 && <span className="ml-3 text-2xl tracking-[-0.02em]">{rounded < 0 ? "loss" : "gain"}</span>}
      </dd>
    </div>
  );
}

/** "5" or "1.7", without a sign. */
const kgText = (kg: number) => num(Math.abs(kg), Number.isInteger(kg) ? 0 : 1);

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
        <p className="mt-2">
          Log your weight to see your progress from {num(startKg, 1)} kg to {num(goalKg, 1)} kg.
        </p>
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
        <p
          className="w-fit text-sm"
          style={{
            marginLeft: `${percent}%`,
            transform: `translateX(-${percent}%)`,
          }}
        >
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
