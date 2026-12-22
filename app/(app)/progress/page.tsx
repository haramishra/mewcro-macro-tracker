import type { Metadata } from "next";
import { Suspense } from "react";
import { ChartSection, DeficitBars, Key, WeightChart, type WeightDay } from "@/components/charts";
import { Loading } from "@/components/loading";
import { LogWeight } from "@/components/log-weight";
import { LabelRow } from "@/components/nutrition-label";
import { UpdateMaintenance } from "@/components/update-maintenance";
import { WeighInList } from "@/components/weigh-in-list";
import { getCaloriesSince, getWeighIns, requireProfile } from "@/lib/data";
import { addDays, dateRange, daysBetween, longDate, shortDate, todayIso } from "@/lib/dates";
import { num, plural } from "@/lib/format";
import { weeklyLossKg } from "@/lib/plan";
import {
  currentTrend,
  expectedLossKg,
  explainGap,
  goalProgress,
  MAINTENANCE_CHECK_DAYS,
  maintenanceCheck,
  projectGoal,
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

  const byDay = new Map<string, { calories: number }>();
  for (const { eaten_on, calories } of meals) {
    byDay.set(eaten_on, { calories: (byDay.get(eaten_on)?.calories ?? 0) + calories });
  }

  const { start_weight_kg: startKg, goal_weight_kg: goalKg, maintenance_calories: maintenance } = profile;
  const planned = profile.deficit_calories;
  const trend = currentTrend(weighIns, today);
  const actualKg = trend ? startKg - trend.kg : null;
  const usable = usableDays({ byDay, maintenance, from: start, today });
  const counted = usable.days.length;
  const expectedKg = expectedLossKg(usable.totalDeficit);
  const basedOn =
    usable.totalDays > 0
      ? `Based on ${counted} of ${plural(usable.totalDays, "day")}.`
      : "Counting starts once your first day is over.";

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
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="label-surface space-y-6">
        <Headline startKg={startKg} goalKg={goalKg} trend={trend} start={start} today={today} />

        <div className="border-t-[6px] border-ink pt-4">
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

        <section className="border-t-[6px] border-ink pt-4">
          <h2 className="text-lg font-extrabold">Expected and actual loss</h2>
          <dl className="mt-2 grid grid-cols-2 gap-4">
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

        <div className="border-t-[6px] border-ink pt-4">
          {counted > 0 ? (
            <ChartSection
              title={`Daily deficit${deficitFrom > start ? `, last ${DEFICIT_CHART_DAYS} days` : ""}`}
              keys={<Key mark="line">Planned {num(planned)}</Key>}
            >
              <DeficitBars data={deficitDays} planned={planned} />
            </ChartSection>
          ) : (
            <>
              <h2 className="text-lg font-extrabold">Daily deficit</h2>
              <p className="mt-1">This fills in after your first full day of logging.</p>
            </>
          )}
          <p className="mt-2 text-sm text-soft">
            {basedOn} Left out: today, days with no meals, and days under half of maintenance.
          </p>
        </div>

        <section className="border-t-[6px] border-ink">
          <h2 className="sr-only">Totals</h2>
          <div className="-mt-px border-b border-ink">
            <Total name="Total deficit" value={counted ? `${num(usable.totalDeficit)} kcal` : "–"} />
            <Total
              name="Average daily deficit"
              value={counted ? num(usable.totalDeficit / counted) : "–"}
              plan={`planned ${num(planned)}`}
            />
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
            <p className="mt-2 text-sm text-soft">
              The goal date needs weigh-ins spanning 14 days. So far they span {plural(projection.days, "day")}.
            </p>
          )}
        </section>

        <section className="border-t-[6px] border-ink pt-4">
          <h2 className="text-lg font-extrabold">Maintenance check</h2>
          {check.estimate === null ? (
            <p className="mt-1">
              Needs {MAINTENANCE_CHECK_DAYS} full days of logging and weigh-ins spanning {MAINTENANCE_CHECK_DAYS} days,
              within the last 28. So far: {plural(check.usableDays, "full day")}, and weigh-ins spanning{" "}
              {plural(check.weighInDays, "day")}.
            </p>
          ) : (
            <>
              <dl className="mt-2 grid grid-cols-2 gap-4">
                <Figure name="Saved" value={num(maintenance)} />
                <Figure name="Last 28 days" value={num(check.estimate)} />
              </dl>
              <p className="mt-3">
                {check.differs
                  ? `What you ate and lost points to a maintenance ${num(Math.abs(check.estimate - maintenance))} ${check.estimate > maintenance ? "higher" : "lower"} than the saved number. Updating it recalculates your whole history.`
                  : "The two are within 100, so the saved number holds up."}
              </p>
              <p className="mt-1 text-sm text-soft">
                Based on {check.usableDays} of {check.totalDays} days.
              </p>
              {check.differs && <UpdateMaintenance estimate={check.estimate} />}
            </>
          )}
        </section>
      </div>

      <section className="space-y-4">
        <h2 className="border-b-4 border-ink pb-1 text-lg font-extrabold">Weigh-ins</h2>
        <LogWeight key={today} today={today} />
        <WeighInList weighIns={[...weighIns].reverse()} today={today} />
      </section>
    </div>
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
      <section>
        <h2 className="display text-3xl leading-none">No weight logged</h2>
        <p className="mt-2">Log your weight to see your progress from {num(startKg, 1)} kg to {num(goalKg, 1)} kg.</p>
      </section>
    );
  }
  const lost = startKg - trend.kg;
  const percent = goalProgress(startKg, goalKg, trend.kg);
  return (
    <section>
      <h2>
        <span className="display block text-6xl leading-none sm:text-7xl">{num(Math.abs(lost), 1)} kg</span>
        <span className="mt-1 block text-lg font-bold">
          {Math.abs(lost) < 0.05 ? "change" : lost > 0 ? "lost" : "gained"} since {longDate(start)}
        </span>
      </h2>

      <div className="mt-6">
        <p className="w-fit text-sm" style={{ marginLeft: `${percent}%`, transform: `translateX(-${percent}%)` }}>
          <strong className="text-lg">{num(trend.kg, 1)}</strong> trend
          {trend.date !== today && ` on ${shortDate(trend.date)}`}
        </p>
        <div aria-hidden className="relative mt-1 h-3 bg-faint">
          <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
          <div className="absolute -inset-y-1.5 w-1 bg-ink" style={{ left: `${percent}%`, marginLeft: `-${percent / 25}px` }} />
        </div>
        <div className="mt-1.5 flex justify-between text-sm">
          <span>
            <strong>{num(startKg, 1)}</strong> start
          </span>
          <span>{num(percent)}% of the way</span>
          <span>
            <strong>{num(goalKg, 1)}</strong> goal
          </span>
        </div>
      </div>
    </section>
  );
}

function Figure({ name, value }: { name: string; value: string }) {
  return (
    <div className="border-t border-ink pt-1">
      <dt className="text-sm">{name}</dt>
      <dd className="text-3xl leading-tight font-black">{value}</dd>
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
