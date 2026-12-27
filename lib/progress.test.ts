import { describe, expect, it } from "vitest";
import { addDays, dateRange } from "./dates";
import {
  caloriesByDay,
  currentTrend,
  estimatedChange,
  expectedLossKg,
  explainGap,
  goalProgress,
  isFastLoss,
  maintenanceCheck,
  projectGoal,
  recentPace,
  roundChange,
  trendOn,
  usableDays,
  weekSoFar,
  weekSummary,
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

describe("estimated change", () => {
  const maintenance = 2000;
  /** The same calories on each of the `count` days before today. */
  const logged = (count: number, calories: number) =>
    eaten(dateRange(addDays(TODAY, -count), addDays(TODAY, -1)).map((d) => [d, calories]));
  const change = (count: number, calories: number) =>
    estimatedChange({ byDay: logged(count, calories), maintenance, from: addDays(TODAY, -count), today: TODAY });

  it("adds up daily calories", () => {
    expect(caloriesByDay([{ eaten_on: TODAY, calories: 300 }, { eaten_on: TODAY, calories: 500 }])).toEqual(
      eaten([[TODAY, 800]])
    );
  });

  it.each([
    [-500, 7, -0.451],
    [-500, 28, -1.75],
    [-500, 84, -4.856],
    [300, 28, 1.05],
    [300, 84, 2.913],
  ])("a balance of %i for %i days is %f kg", (balance, days, kg) => {
    expect(change(days, maintenance + balance).kg).toBeCloseTo(kg, 3);
  });

  it("starts at 0 and ends today on the latest value", () => {
    const { series, kg } = change(7, 1500);
    expect(series).toHaveLength(8);
    expect(series[0]).toEqual({ date: addDays(TODAY, -7), kg: 0 });
    expect(series.at(-1)).toEqual({ date: TODAY, kg });
  });

  it("stays put on a day that doesn't count", () => {
    const byDay = logged(3, 1500);
    byDay.delete(addDays(TODAY, -2));
    const { series, kg } = estimatedChange({ byDay, maintenance, from: addDays(TODAY, -3), today: TODAY });
    expect(series[1].kg).toBeCloseTo(-500 / 7700, 6);
    expect(series[2].kg).toBe(series[1].kg);
    expect(kg).toBeLessThan(series[2].kg);
  });

  it("is 0 at maintenance and without usable days", () => {
    expect(change(28, maintenance).kg).toBeCloseTo(0, 10);
    expect(change(28, 900).kg).toBe(0);
    expect(change(0, 1500)).toEqual({ series: [{ date: TODAY, kg: 0 }], kg: 0 });
  });

  const pace = (count: number, calories: number, kg = 0) =>
    recentPace({
      days: usableDays({ byDay: logged(count, calories), maintenance, from: addDays(TODAY, -count), today: TODAY }).days,
      kg,
      today: TODAY,
    });

  it("needs 7 usable days in the last 28 for a pace", () => {
    expect(pace(6, 1500)).toEqual({ counted: 6, pace: null });
    expect(pace(7, 1500).pace).not.toBeNull();
    const old = usableDays({ byDay: logged(60, 1500), maintenance, from: addDays(TODAY, -60), today: addDays(TODAY, -22) });
    expect(recentPace({ days: old.days, kg: -2, today: TODAY })).toEqual({ counted: 6, pace: null });
  });

  it("projects the average of the last 28 days", () => {
    const { counted, pace: result } = pace(40, 1500);
    expect(counted).toBe(28);
    expect(result!.calories).toBe(1500);
    expect(result!.in4Weeks).toBeCloseTo(-1.75, 3);
    expect(result!.in12Weeks).toBeCloseTo(-4.856, 3);
  });

  it("projects on from the change so far", () => {
    const kg = change(28, 1500).kg;
    expect(kg + pace(28, 1500, kg).pace!.in4Weeks).toBeCloseTo(change(56, 1500).kg, 6);
    // Back at maintenance, weight drifts towards the start.
    expect(pace(28, maintenance, kg).pace!.in4Weeks).toBeGreaterThan(0);
  });

  it("flags a loss above 1 kg or 1% a week, never a gain", () => {
    expect(isFastLoss(-1, 120)).toBe(false);
    expect(isFastLoss(-1.01, 120)).toBe(true);
    expect(isFastLoss(-0.7, 60)).toBe(true);
    expect(isFastLoss(-0.7, 80)).toBe(false);
    expect(isFastLoss(2, 80)).toBe(false);
  });

  it("rounds, and calls a small change 0", () => {
    expect(roundChange(-1.74, 0.1)).toBe(-1.7);
    expect(roundChange(4.8, 0.5)).toBe(5);
    expect(roundChange(0.19, 0.1)).toBe(0);
    expect(roundChange(0.2, 0.1)).toBe(0.2);
  });
});

describe("week so far", () => {
  const week = (today: string, entries: [string, number][]) =>
    weekSoFar({ byDay: eaten(entries), maintenance: 2400, target: 1900, today });

  it("has no days on Monday", () => {
    expect(week("2026-12-21", [["2026-12-20", 1500], ["2026-12-21", 1500]])).toMatchObject({ balance: 0, counted: 0, elapsed: 0 });
  });

  it("runs from Monday to Saturday on Sunday", () => {
    const entries = dateRange("2026-12-20", "2026-12-27").map((d): [string, number] => [d, 2000]);
    expect(week("2026-12-27", entries)).toMatchObject({ balance: 600, counted: 6, elapsed: 6 });
  });

  it("crosses a year boundary", () => {
    // Friday. The week began on Monday 28 December.
    expect(
      week("2027-01-01", [["2026-12-27", 3000], ["2026-12-28", 1800], ["2026-12-31", 1800]])
    ).toMatchObject({ balance: -200, counted: 2, elapsed: 4 });
  });

  it("leaves out missing and half logged days", () => {
    expect(week("2026-12-25", [["2026-12-21", 1580], ["2026-12-22", 1199], ["2026-12-24", 1940]])).toMatchObject({
      balance: -280,
      counted: 2,
      elapsed: 4,
    });
    expect(week("2026-12-25", [])).toMatchObject({ balance: 0, counted: 0, elapsed: 4 });
  });

  it("covers a whole past week when told where it starts", () => {
    const entries = dateRange("2026-12-07", "2026-12-20").map((d): [string, number] => [d, 2000]);
    const input = { byDay: eaten(entries), maintenance: 2400, target: 1900, from: "2026-12-07", today: "2026-12-14" };
    expect(weekSoFar(input)).toMatchObject({ balance: 700, counted: 7, elapsed: 7, totalDeficit: 2800 });
    expect(weekSummary(700, 7, "that week")).toBe("700 kcal over target that week");
  });

  it("says over, under or on target", () => {
    expect(weekSummary(1320, 3)).toBe("1,320 kcal over target so far this week");
    expect(weekSummary(-320, 3)).toBe("320 kcal under target so far this week");
    expect(weekSummary(51, 3)).toMatch(/51 kcal over/);
    expect(weekSummary(50, 3)).toBe("On target so far this week");
    expect(weekSummary(-50, 3)).toBe("On target so far this week");
    expect(weekSummary(0, 0)).toBe("No full days logged so far this week");
  });
});
