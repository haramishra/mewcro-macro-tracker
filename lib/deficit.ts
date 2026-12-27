import { addDays, formatDate } from "./dates";
import { num } from "./format";
import { KCAL_PER_KG } from "./plan";

type DeficitDay = { date: string; deficit: number };

/** What a day's deficit comes to, in words and as a level. `level` is the share of maintenance eaten, 0 to 1. */
export type DayGap = {
  kind: "planned" | "unlogged" | "deficit" | "surplus";
  figure: number | null;
  label: string;
  note: string;
  level: number;
};

export function dayGap(day: {
  eaten: number;
  logged: boolean;
  isToday: boolean;
  maintenance: number;
  planned: number;
}): DayGap {
  const { logged, isToday, maintenance, planned } = day;
  const eaten = Math.round(day.eaten);
  const target = maintenance - planned;
  const deficit = maintenance - eaten;
  const soFar = isToday ? " so far" : "";

  if (!logged) {
    return isToday
      ? {
          kind: "planned",
          figure: planned,
          label: "kcal deficit planned today",
          note: `Eat up to ${num(target)} kcal to reach it.`,
          level: 0,
        }
      : {
          kind: "unlogged",
          figure: null,
          label: "Nothing logged",
          note: "Days without meals are left out of your totals.",
          level: 0,
        };
  }
  if (deficit < 0) {
    return {
      kind: "surplus",
      figure: -deficit,
      label: `kcal over maintenance${soFar}`,
      note: `Your target ${isToday ? "is" : "was"} ${num(target)} kcal.`,
      level: 1,
    };
  }
  return {
    kind: "deficit",
    figure: deficit,
    label: `kcal deficit${soFar}`,
    note: note(),
    level: eaten / maintenance,
  };

  function note() {
    // The same cut-off as usableDays.
    if (!isToday && eaten < 0.5 * maintenance) return "Under half of maintenance, so this day isn't counted.";
    const beyond = deficit - planned;
    if (isToday && beyond > 0) return `You can eat ${num(beyond)} more and still keep your planned ${num(planned)}.`;
    if (Math.abs(beyond) <= (isToday ? 0 : 50)) return `Right on your planned ${num(planned)}.`;
    return `${num(Math.abs(beyond))} ${beyond > 0 ? "more than" : "short of"} your planned ${num(planned)}.`;
  }
}

/** One day's part of a tank. `from` and `to` are kcal above the bottom of that tank. */
export type Slab = DeficitDay & { from: number; to: number };

/**
 * Stacks daily deficits into tanks of 7,700 kcal, oldest at the bottom. A
 * surplus takes from the top, so what is left always adds up to the total.
 */
export function fillTanks(days: DeficitDay[], size = KCAL_PER_KG): Slab[][] {
  const stack: (DeficitDay & { left: number })[] = [];
  let owed = 0;
  for (const day of days) {
    if (day.deficit >= 0) {
      const paid = Math.min(owed, day.deficit);
      owed -= paid;
      if (day.deficit > paid) stack.push({ ...day, left: day.deficit - paid });
      continue;
    }
    owed -= day.deficit;
    while (owed > 0 && stack.length > 0) {
      const top = stack.at(-1)!;
      const taken = Math.min(owed, top.left);
      top.left -= taken;
      owed -= taken;
      if (top.left === 0) stack.pop();
    }
  }

  const tanks: Slab[][] = [];
  let filled = 0;
  for (const { left, ...day } of stack) {
    for (let rest = left; rest > 0;) {
      const tank = Math.floor(filled / size);
      const from = filled - tank * size;
      const part = Math.min(rest, size - from);
      (tanks[tank] ??= []).push({ ...day, from, to: from + part });
      filled += part;
      rest -= part;
    }
  }
  return tanks;
}

/** 5 January 1970 was a Monday. */
const WEEKDAYS = Array.from({ length: 7 }, (_, i) => formatDate(addDays("1970-01-05", i), { weekday: "long" }));

/** Average deficit for each day of the week, Monday first. Null until a weekday has been counted twice. */
export function deficitByWeekday(days: DeficitDay[]) {
  return WEEKDAYS.map((name) => {
    const same = days.filter((day) => formatDate(day.date, { weekday: "long" }) === name);
    const average = same.length < 2 ? null : same.reduce((sum, day) => sum + day.deficit, 0) / same.length;
    return { name, count: same.length, average };
  });
}
