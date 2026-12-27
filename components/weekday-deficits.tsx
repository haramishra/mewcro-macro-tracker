import type { deficitByWeekday } from "@/lib/deficit";
import { num } from "@/lib/format";
import { Seen } from "./seen";

/** Average deficit for each weekday, on one scale with the plan. */
export function WeekdayDeficits({
  weekdays,
  planned,
}: {
  weekdays: ReturnType<typeof deficitByWeekday>;
  planned: number;
}) {
  const known = weekdays.flatMap(({ name, average }) => (average === null ? [] : [{ name, average }]));
  if (known.length < 7) {
    return (
      <section aria-labelledby="weekdays">
        <h2 id="weekdays" className="title">
          Deficit by weekday
        </h2>
        <p className="mt-2 text-soft">This needs every weekday counted at least twice.</p>
      </section>
    );
  }
  const values = known.map((day) => day.average);
  const min = Math.min(0, ...values);
  const max = Math.max(planned, ...values);
  const at = (kcal: number) => ((kcal - min) / (max - min || 1)) * 100;
  const smallest = known.reduce((a, b) => (b.average < a.average ? b : a));
  const says = Math.round(smallest.average);

  return (
    <section aria-labelledby="weekdays">
      <h2 id="weekdays" className="title text-balance">
        {smallest.name}s {says < 0 ? `run ${num(-says)} over maintenance` : `leave the smallest deficit, ${num(says)}`}
      </h2>
      <p className="mt-2 text-soft">
        Average deficit for each weekday, in kcal. The line is your planned {num(planned)}.
      </p>
      <Seen className="mt-6">
        <dl className="space-y-2.5">
          {known.map(({ name, average }, i) => (
            <div key={name} className="grid grid-cols-[2.75rem_minmax(0,1fr)_3.5rem] items-center gap-3">
              <dt>
                <span aria-hidden>{name.slice(0, 3)}</span>
                <span className="sr-only">{name}</span>
              </dt>
              <dd aria-hidden className="relative h-8">
                <span
                  className={`stretch absolute inset-y-0 rounded-md ${average < 0 ? "bg-ink" : "bg-primary"}`}
                  style={{
                    left: `${at(Math.min(0, average))}%`,
                    width: `${at(Math.max(0, average)) - at(Math.min(0, average))}%`,
                    transformOrigin: average < 0 ? "right" : "left",
                    animationDelay: `${i * 60}ms`,
                  }}
                />
                <span
                  className="absolute -inset-y-1.5 w-0.5 bg-ink outline-1 outline-page"
                  style={{ left: `calc(${at(planned)}% - 2px)` }}
                />
              </dd>
              <dd className="text-right text-lg font-semibold">{num(average)}</dd>
            </div>
          ))}
        </dl>
      </Seen>
    </section>
  );
}
