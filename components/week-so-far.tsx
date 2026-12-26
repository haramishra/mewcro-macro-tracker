import { getCaloriesSince } from "@/lib/data";
import { plural } from "@/lib/format";
import { calorieTarget } from "@/lib/plan";
import { caloriesByDay, mondayOf, weekSoFar, weekSummary } from "@/lib/progress";
import type { Profile } from "@/lib/schemas";

/** Always the current week, whichever day is open above. */
export async function WeekSoFar({ profile, today }: { profile: Profile; today: string }) {
  const monday = mondayOf(today);
  if (today === monday) return <p className="surface text-soft">This week starts counting after today</p>;

  const { balance, counted, elapsed } = weekSoFar({
    byDay: caloriesByDay(await getCaloriesSince(monday)),
    maintenance: profile.maintenance_calories,
    target: calorieTarget(profile),
    today,
  });
  return (
    <section aria-label="Week so far" className="surface flex flex-wrap items-baseline justify-between gap-x-6 sm:py-5">
      <p className="font-medium">{weekSummary(balance, counted)}</p>
      {counted > 0 && (
        <p className="text-sm text-soft">
          {counted} of {plural(elapsed, "day")} counted
        </p>
      )}
    </section>
  );
}
