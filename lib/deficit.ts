import { addDays, formatDate } from "./dates";
import { num } from "./format";
import { KCAL_PER_KG } from "./plan";

type DeficitDay = { date: string; deficit: number };

/**
 * What a day comes to, in words and as a level. Today counts down to the target,
 * a finished day is a deficit or a surplus. `level` is the share of maintenance
 * eaten, 0 to 1.
 */
export type DayGap = {
  /** `left` and `over` are about the target and only used today. A surplus is over maintenance. */
  kind: "left" | "over" | "surplus" | "deficit" | "unlogged";
  figure: number | null;
  label: string;
  note: string;
  level: number;
};

type Day = {
  eaten: number;
  logged: boolean;
  isToday: boolean;
  maintenance: number;
  planned: number;
};

export function dayGap(day: Day): DayGap {
  const eaten = Math.round(day.eaten);
  return day.isToday ? openDay({ ...day, eaten }) : finishedDay({ ...day, eaten });
}

function openDay({ eaten, logged, maintenance, planned }: Day): DayGap {
  const target = maintenance - planned;
  const left = target - eaten;
  const deficit = maintenance - eaten;
  const level = Math.min(1, eaten / maintenance);

  if (!logged) {
    return {
      kind: "left",
      figure: target,
      label: "kcal left today",
      note: `That's your whole target${planned > 0 ? `, for a deficit of ${num(planned)}` : ""}.`,
      level: 0,
    };
  }
  if (left >= 0) {
    return {
      kind: "left",
      figure: left,
      label: "kcal left today",
      note:
        left === 0
          ? `You've reached your ${num(target)} kcal target.`
          : `Your target is ${num(target)} kcal${planned > 0 ? `, for a deficit of ${num(planned)}` : ""}.`,
      level,
    };
  }
  // Still counted from the target, so the figure never drops when more is eaten.
  const over = { figure: -left, label: "kcal over target", level };
  if (deficit < 0) {
    return {
      ...over,
      kind: "surplus",
      note: `${planned > 0 ? num(-deficit) : "All"} of it is over maintenance, so today is a surplus.`,
    };
  }
  return {
    ...over,
    kind: "over",
    note:
      deficit === 0
        ? "That's all of your maintenance, so there is no deficit left."
        : `Still a deficit of ${num(deficit)}, but short of your planned ${num(planned)}.`,
  };
}

function finishedDay({ eaten, logged, maintenance, planned }: Day): DayGap {
  const deficit = maintenance - eaten;

  if (!logged) {
    return {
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
      label: "kcal over maintenance",
      note: `Your target was ${num(maintenance - planned)} kcal.`,
      level: 1,
    };
  }
  return {
    kind: "deficit",
    figure: deficit,
    label: "kcal deficit",
    note: note(),
    level: eaten / maintenance,
  };

  function note() {
    // The same cut-off as usableDays.
    if (eaten < 0.5 * maintenance) return "Under half of maintenance, so this day isn't counted.";
    const beyond = deficit - planned;
    if (Math.abs(beyond) <= 50) return `Right on your planned ${num(planned)}.`;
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
