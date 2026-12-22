import { expect, it } from "vitest";
import { addDays, ageOn, dateRange, daysBetween, isIsoDate, todayIso } from "./dates";

it("uses the local date in India, not UTC", () => {
  expect(todayIso(new Date("2026-03-01T18:29:59Z"))).toBe("2026-03-01");
  expect(todayIso(new Date("2026-03-01T18:30:00Z"))).toBe("2026-03-02");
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
