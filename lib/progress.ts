import { addDays, dateRange, daysBetween } from "./dates";
import { dateAtRate, KCAL_PER_KG } from "./plan";
import type { WeighIn } from "./schemas";

type Weights = Pick<WeighIn, "weighed_on" | "weight_kg">[];
type Calories = Map<string, { calories: number }>;

/** Average of the weigh-ins in the 7 days ending on `date`. Null when there are none. */
export function trendOn(weighIns: Weights, date: string): number | null {
  const from = addDays(date, -6);
  const recent = weighIns.filter((w) => w.weighed_on >= from && w.weighed_on <= date);
  if (recent.length === 0) return null;
  return recent.reduce((sum, w) => sum + w.weight_kg, 0) / recent.length;
}

/** The trend today or, after a week without weigh-ins, the trend on the last day I weighed in. */
export function currentTrend(weighIns: Weights, today: string): { kg: number; date: string } | null {
  const now = trendOn(weighIns, today);
  if (now !== null) return { kg: now, date: today };
  const last = weighIns.map((w) => w.weighed_on).filter((d) => d <= today).sort().at(-1);
  return last ? { kg: trendOn(weighIns, last)!, date: last } : null;
}

/**
 * Days that count: finished, logged, and at least 50% of maintenance. Below that
 * a day is probably half logged and would fake a huge deficit.
 */
export function usableDays(input: { byDay: Calories; maintenance: number; from: string; today: string }) {
  const all = dateRange(input.from, addDays(input.today, -1));
  const days = all.flatMap((date) => {
    const eaten = input.byDay.get(date)?.calories;
    if (eaten === undefined || eaten < 0.5 * input.maintenance) return [];
    return [{ date, calories: eaten, deficit: input.maintenance - eaten }];
  });
  return { days, totalDays: all.length, totalDeficit: days.reduce((sum, d) => sum + d.deficit, 0) };
}

export const expectedLossKg = (totalDeficit: number) => totalDeficit / KCAL_PER_KG;

/** 0 to 100. */
export function goalProgress(startKg: number, goalKg: number, trendKg: number): number {
  return Math.min(100, Math.max(0, ((startKg - trendKg) / (startKg - goalKg)) * 100));
}

/** Trend weight lost between the first and last weigh-in of the last 28 days. */
function recentLoss(weighIns: Weights, today: string) {
  const dates = weighIns
    .map((w) => w.weighed_on)
    .filter((d) => d >= addDays(today, -28) && d <= today)
    .sort();
  if (dates.length < 2) return { days: 0, kg: 0 };
  const [first, last] = [dates[0], dates.at(-1)!];
  return { days: daysBetween(first, last), kg: trendOn(weighIns, first)! - trendOn(weighIns, last)! };
}

export type Projection =
  | { status: "reached" }
  | { status: "not_enough"; days: number }
  | { status: "not_losing" }
  | { status: "ok"; date: string };

/** Goal date at the actual pace of the last 28 days. Needs weigh-ins spanning 14 days. */
export function projectGoal(input: { weighIns: Weights; goalKg: number; today: string }): Projection {
  const trend = currentTrend(input.weighIns, input.today);
  if (trend && trend.kg <= input.goalKg) return { status: "reached" };
  const loss = recentLoss(input.weighIns, input.today);
  if (!trend || loss.days < 14) return { status: "not_enough", days: loss.days };
  const date = dateAtRate(input.today, trend.kg - input.goalKg, loss.kg / loss.days);
  return date ? { status: "ok", date } : { status: "not_losing" };
}

export const MAINTENANCE_CHECK_DAYS = 21;

/** What maintenance looks like from real intake and weight over the last 28 days. */
export function maintenanceCheck(input: { byDay: Calories; weighIns: Weights; maintenance: number; today: string }) {
  const usable = usableDays({ ...input, from: addDays(input.today, -28) });
  const loss = recentLoss(input.weighIns, input.today);
  const counted = { usableDays: usable.days.length, totalDays: usable.totalDays, weighInDays: loss.days };
  if (usable.days.length < MAINTENANCE_CHECK_DAYS || loss.days < MAINTENANCE_CHECK_DAYS) {
    return { ...counted, estimate: null, differs: false };
  }
  const averageEaten = usable.days.reduce((sum, d) => sum + d.calories, 0) / usable.days.length;
  const estimate = Math.round(averageEaten + (loss.kg * KCAL_PER_KG) / loss.days);
  return { ...counted, estimate, differs: Math.abs(estimate - input.maintenance) > 100 };
}

/** One plain sentence on why the scale and the calorie log disagree. */
export function explainGap(input: { expectedKg: number; actualKg: number; counted: number; total: number }): string {
  const { expectedKg, actualKg, counted, total } = input;
  if (counted === 0) return "No full days are logged yet, so there is nothing to compare.";
  if (counted < 7) return "It's too early to compare them. Water alone can move the scale by a kilo or more in the first week.";
  const gap = actualKg - expectedKg;
  const missing = total - counted;
  if (Math.abs(gap) < 0.3) return "The two agree closely, so your maintenance number looks about right.";
  if (gap > 0) {
    return missing > 0.2 * total
      ? `The scale is ahead, probably because ${missing} of ${total} days aren't counted in the expected number.`
      : "The scale is ahead of the log, which is common early on when some of the loss is water, or your real maintenance is higher than the saved number.";
  }
  return "The scale is behind the log, which can be water for a week or two, or food that wasn't logged, or a real maintenance lower than the saved number.";
}
