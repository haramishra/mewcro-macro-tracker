import { describe, expect, it } from "vitest";
import { addDays, dateRange } from "./dates";
import {
  currentTrend,
  expectedLossKg,
  explainGap,
  goalProgress,
  maintenanceCheck,
  projectGoal,
  trendOn,
  usableDays,
} from "./progress";

const TODAY = "2026-03-01";
const weigh = (weighed_on: string, weight_kg: number) => ({ weighed_on, weight_kg });
const eaten = (entries: [string, number][]) => new Map(entries.map(([d, calories]) => [d, { calories }]));

describe("trend weight", () => {
  it("averages the 7 days ending on the date", () => {
    const list = [weigh("2026-02-22", 90), weigh("2026-02-23", 81), weigh("2026-03-01", 79), weigh("2026-03-02", 50)];
    expect(trendOn(list, TODAY)).toBe(80);
  });

  it("is null without a weigh-in in the window", () => {
    expect(trendOn([weigh("2026-02-22", 80)], TODAY)).toBeNull();
  });

  it("falls back to the last weigh-in day for the current trend", () => {
    expect(currentTrend([weigh("2026-02-10", 80), weigh("2026-02-12", 82)], TODAY)).toEqual({ kg: 81, date: "2026-02-12" });
    expect(currentTrend([], TODAY)).toBeNull();
  });
});

describe("usable days", () => {
  it("leaves out today, empty days and days under half of maintenance", () => {
    const byDay = eaten([
      ["2026-02-25", 1800],
      ["2026-02-26", 999], // half logged
      ["2026-02-27", 1000], // exactly half counts
      ["2026-02-28", 2300], // surplus counts
      [TODAY, 1800],
    ]);
    const result = usableDays({ byDay, maintenance: 2000, from: "2026-02-24", today: TODAY });
    expect(result.days.map((d) => d.deficit)).toEqual([200, 1000, -300]);
    expect(result.totalDays).toBe(5);
    expect(result.totalDeficit).toBe(900);
  });

  it("has no days on the start date itself", () => {
    expect(usableDays({ byDay: eaten([]), maintenance: 2000, from: TODAY, today: TODAY }).totalDays).toBe(0);
  });
});

describe("expected and actual loss", () => {
  it("converts a total deficit to kg", () => {
    expect(expectedLossKg(15400)).toBe(2);
    expect(expectedLossKg(-7700)).toBe(-1);
  });

  it("clamps goal progress to 0 to 100", () => {
    expect(goalProgress(80, 70, 77.5)).toBe(25);
    expect(goalProgress(80, 70, 82)).toBe(0);
    expect(goalProgress(80, 70, 69)).toBe(100);
  });

  it("explains the gap", () => {
    const base = { counted: 20, total: 20 };
    expect(explainGap({ ...base, expectedKg: 2, actualKg: 2.1 })).toMatch(/agree/);
    expect(explainGap({ ...base, expectedKg: 1, actualKg: 2 })).toMatch(/water/);
    expect(explainGap({ expectedKg: 1, actualKg: 2, counted: 10, total: 20 })).toMatch(/10 of 20 days/);
    expect(explainGap({ ...base, expectedKg: 2, actualKg: 1 })).toMatch(/behind/);
    expect(explainGap({ expectedKg: 0.3, actualKg: 0.3, counted: 6, total: 6 })).toMatch(/too early/);
    expect(explainGap({ expectedKg: 0, actualKg: 1, counted: 0, total: 3 })).toMatch(/nothing to compare/);
  });
});

/** Daily weigh-ins ending today, changing by `perDay` kg. */
const steady = (days: number, start: number, perDay: number) =>
  dateRange(addDays(TODAY, -days), TODAY).map((date, i) => weigh(date, start + perDay * i));

describe("goal projection", () => {
  it("uses the pace of the last 28 days", () => {
    // Full windows at both ends, so the trend falls exactly 0.1 kg a day.
    const weighIns = steady(40, 80, -0.1); // today 76, trend 76.3
    expect(projectGoal({ weighIns, goalKg: 71.3, today: TODAY })).toEqual({ status: "ok", date: addDays(TODAY, 50) });
  });

  it("needs weigh-ins spanning 14 days", () => {
    expect(projectGoal({ weighIns: steady(13, 80, -0.1), goalKg: 70, today: TODAY })).toEqual({ status: "not_enough", days: 13 });
    expect(projectGoal({ weighIns: steady(14, 80, -0.1), goalKg: 70, today: TODAY }).status).toBe("ok");
    expect(projectGoal({ weighIns: [], goalKg: 70, today: TODAY })).toEqual({ status: "not_enough", days: 0 });
  });

  it("says so when weight is flat or rising", () => {
    expect(projectGoal({ weighIns: steady(28, 80, 0), goalKg: 70, today: TODAY }).status).toBe("not_losing");
    expect(projectGoal({ weighIns: steady(28, 80, 0.05), goalKg: 70, today: TODAY }).status).toBe("not_losing");
  });

  it("knows when the goal is reached", () => {
    expect(projectGoal({ weighIns: steady(3, 70, 0), goalKg: 70, today: TODAY }).status).toBe("reached");
  });
});

describe("maintenance check", () => {
  const days = (count: number, calories: number) =>
    eaten(dateRange(addDays(TODAY, -count), addDays(TODAY, -1)).map((d) => [d, calories]));

  it("adds back the energy lost as weight", () => {
    // 0.05 kg a day is 385 kcal a day on top of 1800 eaten
    const result = maintenanceCheck({ byDay: days(28, 1800), weighIns: steady(40, 80, -0.05), maintenance: 2100, today: TODAY });
    expect(result).toEqual({ usableDays: 28, totalDays: 28, weighInDays: 28, estimate: 2185, differs: false });
  });

  it("flags a difference above 100", () => {
    const input = { byDay: days(28, 1800), weighIns: steady(40, 80, -0.05), today: TODAY };
    expect(maintenanceCheck({ ...input, maintenance: 2085 }).differs).toBe(false);
    expect(maintenanceCheck({ ...input, maintenance: 2084 }).differs).toBe(true);
    expect(maintenanceCheck({ ...input, maintenance: 2400 }).differs).toBe(true);
  });

  it("waits for 21 usable days and weigh-ins spanning 21 days", () => {
    const weighIns = steady(28, 80, -0.05);
    expect(maintenanceCheck({ byDay: days(20, 1800), weighIns, maintenance: 2100, today: TODAY }).estimate).toBeNull();
    expect(maintenanceCheck({ byDay: days(28, 1800), weighIns: steady(20, 80, 0), maintenance: 2100, today: TODAY }).estimate).toBeNull();
    expect(maintenanceCheck({ byDay: days(21, 1800), weighIns: steady(21, 80, 0), maintenance: 2100, today: TODAY }).estimate).toBe(1800);
  });
});
