import { expect, it } from "vitest";
import { addDays, ageOn, dateRange, daysBetween, isIsoDate, mealTypeAt, todayIso } from "./dates";

it("uses the local date in India, not UTC", () => {
  expect(todayIso(new Date("2026-03-01T18:29:59Z"))).toBe("2026-03-01");
  expect(todayIso(new Date("2026-03-01T18:30:00Z"))).toBe("2026-03-02");
});

it("guesses the meal from the time in India", () => {
  const at = (time: string) => mealTypeAt(new Date(`2026-03-01T${time}+05:30`));
  expect(["00:00", "04:59", "05:00", "10:59"].map(at)).toEqual(["snack", "snack", "breakfast", "breakfast"]);
  expect(["11:00", "15:59", "16:00", "18:59"].map(at)).toEqual(["lunch", "lunch", "snack", "snack"]);
  expect(["19:00", "22:59", "23:00", "23:59"].map(at)).toEqual(["dinner", "dinner", "snack", "snack"]);
});

it("rejects impossible dates", () => {
  expect(["2026-02-28", "2026-02-30", "2026-2-3", "", null].map(isIsoDate)).toEqual([true, false, false, false, false]);
});

it("does date arithmetic across months and years", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(daysBetween("2026-02-27", "2026-03-01")).toBe(2);
  expect(dateRange("2026-02-27", "2026-03-01")).toHaveLength(3);
  expect(dateRange("2026-03-02", "2026-03-01")).toEqual([]);
});

it("counts age from the birthday", () => {
  expect(ageOn("1990-06-15", "2026-06-14")).toBe(35);
  expect(ageOn("1990-06-15", "2026-06-15")).toBe(36);
});
