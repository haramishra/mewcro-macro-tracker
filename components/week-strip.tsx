"use client";

import Link from "next/link";
import { addDays, dateRange, formatDate, shortDate } from "@/lib/dates";
import { num, plural } from "@/lib/format";
import { changeDay } from "@/lib/optimistic";
import { calorieTarget } from "@/lib/plan";
import { mondayOf, weekSoFar, weekSummary } from "@/lib/progress";
import type { Profile } from "@/lib/schemas";
import { useDay } from "./day-meals";
import { Seen } from "./seen";

/** Room above maintenance for the days that went over it. */
const HEADROOM = 1.3;

/** The week of the day on screen, one vessel a day. Each one opens its day. */
export function WeekStrip({
  profile,
  date,
  today,
  saved,
}: {
  profile: Profile;
  date: string;
  today: string;
  /** Calories by day, from the Monday of that week on. */
  saved: Map<string, { calories: number }>;
}) {
  const { changes } = useDay();
  const monday = mondayOf(date);
  const nextMonday = addDays(monday, 7);
  const isCurrent = today < nextMonday;
  // Finished days are the ones before this.
  const until = isCurrent ? today : nextMonday;
  const dates = dateRange(monday, addDays(monday, 6));
  const byDay = new Map(
    dates.flatMap((day) => {
      const eaten = changeDay(saved.get(day), changes, day, ["calories"]);
      return eaten ? [[day, eaten] as const] : [];
    })
  );
  const { maintenance_calories: maintenance, deficit_calories: planned } = profile;
  const week = weekSoFar({
    byDay,
    maintenance,
    target: calorieTarget(profile),
    today: until,
    from: monday,
  });
  const { days, totalDeficit, balance, elapsed } = week;
  const counted = new Set(days.map((day) => day.date));

  return (
    <section aria-labelledby="week" className="grid gap-x-16 gap-y-8 lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-end">
      <div>
        <h2 id="week" className="title">
          {isCurrent ? "This week" : `Week of ${formatDate(monday, { day: "numeric", month: "long" })}`}
        </h2>
        {days.length > 0 ? (
          <>
            <p className="display mt-4 text-6xl leading-none sm:text-7xl">{num(Math.abs(totalDeficit))}</p>
            <p className="mt-3 text-lg leading-snug">
              kcal {totalDeficit < 0 ? "surplus" : "deficit"} over {plural(days.length, "finished day")}
            </p>
            <p className="mt-1 text-soft">
              {weekSummary(balance, days.length, isCurrent ? "so far" : "that week")}
              {days.length < elapsed && `. ${plural(elapsed - days.length, "day")} left out`}
            </p>
          </>
        ) : (
          <p className="mt-3 text-soft">
            {elapsed === 0 ? "This week starts counting after today" : "No full days logged"}
          </p>
        )}
      </div>
      <Seen>
        <ol className="grid grid-cols-7 gap-1.5 sm:gap-3">
          {dates.map((day, i) => (
            <li key={day}>
              <Vessel
                date={day}
                eaten={byDay.get(day)?.calories}
                maintenance={maintenance}
                planned={planned}
                state={day > today ? "ahead" : day === today ? "open" : counted.has(day) ? "counted" : "left out"}
                isShown={day === date}
                href={day === today ? "/" : `/?date=${day}`}
                delay={i * 60}
              />
            </li>
          ))}
        </ol>
      </Seen>
    </section>
  );
}

function Vessel({
  date,
  eaten,
  maintenance,
  planned,
  state,
  isShown,
  href,
  delay,
}: {
  date: string;
  eaten: number | undefined;
  maintenance: number;
  planned: number;
  state: "ahead" | "open" | "counted" | "left out";
  isShown: boolean;
  href: string;
  delay: number;
}) {
  const share = (kcal: number) => `${(Math.min(HEADROOM, kcal / maintenance) / HEADROOM) * 100}%`;
  const deficit = eaten === undefined ? null : Math.round(maintenance - eaten);
  const picture = (
    <span aria-hidden className="relative block h-44 sm:h-56">
      {deficit === null ? (
        <span
          className="absolute inset-x-0 bottom-0 rounded-lg bg-fill sm:rounded-xl"
          style={{ height: share(maintenance) }}
        />
      ) : (
        <>
          <span
            className={`absolute inset-x-0 bottom-0 overflow-hidden rounded-lg sm:rounded-xl ${deficit <= 0 ? "bg-food" : state === "counted" ? "bg-primary" : "bg-primary/35"}`}
            style={{ height: share(maintenance) }}
          >
            <span
              className="rise absolute -inset-x-px -bottom-px bg-food"
              style={{
                height: `${Math.min(100, (eaten! / maintenance) * 100)}%`,
                animationDelay: `${delay}ms`,
              }}
            />
          </span>
          {deficit < 0 && (
            <span
              className="rise absolute inset-x-0 rounded-md bg-ink sm:rounded-lg"
              style={{
                bottom: `calc(${share(maintenance)} + 3px)`,
                height: `calc(${share(eaten!)} - ${share(maintenance)})`,
                minHeight: 4,
                animationDelay: `${delay + 500}ms`,
              }}
            />
          )}
        </>
      )}
      {planned > 0 && (
        <span className="absolute inset-x-0 h-0.5 bg-ink" style={{ bottom: share(maintenance - planned) }} />
      )}
    </span>
  );
  const words = (
    <span className="mt-2.5 block text-center leading-tight">
      <span
        className={`mx-auto block w-fit rounded-full px-1.5 text-sm sm:px-2.5 sm:text-base ${isShown ? "bg-ink font-semibold text-page" : ""}`}
      >
        {formatDate(date, { weekday: "short" })}
      </span>
      <span
        className={`mt-1 block text-[0.8125rem] sm:text-base ${state === "counted" ? "font-semibold" : "text-soft"}`}
      >
        {deficit === null ? "–" : num(deficit)}
      </span>
    </span>
  );
  if (state === "ahead") {
    return (
      <div aria-hidden className="opacity-60">
        {picture}
        {words}
      </div>
    );
  }
  const said =
    deficit === null
      ? "nothing logged"
      : `${num(Math.abs(deficit))} kcal ${deficit < 0 ? "surplus" : "deficit"}${state === "open" ? " so far" : state === "left out" ? ", not counted" : ""}`;
  return (
    <Link
      href={href}
      aria-label={`${shortDate(date)}, ${said}`}
      aria-current={isShown ? "date" : undefined}
      className="block rounded-xl transition-transform duration-300 ease-fluid hover:-translate-y-1.5 motion-reduce:hover:translate-y-0"
    >
      {picture}
      {words}
    </Link>
  );
}
