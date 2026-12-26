import type { MealType } from "./schemas";

// Every date in the app is a plain "YYYY-MM-DD" string in this timezone.
export const APP_TIMEZONE = "Asia/Kolkata";

const DAY_MS = 86_400_000;
const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);

export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** The meal someone is most likely logging at this time of day. Each entry starts at its hour. */
const MEAL_HOURS: [number, MealType][] = [
  [0, "snack"],
  [5, "breakfast"],
  [11, "lunch"],
  [16, "snack"],
  [19, "dinner"],
  [23, "snack"],
];

export function mealTypeAt(now = new Date()): MealType {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: APP_TIMEZONE, hour: "2-digit", hourCycle: "h23" }).format(now)
  );
  return MEAL_HOURS.findLast(([start]) => hour >= start)![1];
}

export function isIsoDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(toUtc(value)) &&
    new Date(toUtc(value)).toISOString().slice(0, 10) === value
  );
}

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to`. Negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** Every date from `from` to `to`, both included. Empty when `to` is earlier. */
export function dateRange(from: string, to: string): string[] {
  const length = Math.max(0, daysBetween(from, to) + 1);
  return Array.from({ length }, (_, i) => addDays(from, i));
}

export function ageOn(birthDate: string, date: string): number {
  const years = Number(date.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return date.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

export function formatDate(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(toUtc(date));
}

/** "Wed 23 Dec" */
export const shortDate = (date: string) =>
  formatDate(date, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");

/** "23 December 2026" */
export const longDate = (date: string) =>
  formatDate(date, { day: "numeric", month: "long", year: "numeric" });
